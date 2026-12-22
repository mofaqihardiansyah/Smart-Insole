/**
 * main.cpp — Smart Insole ESP32 Firmware
 *
 * Hardware:
 *   - ESP32-WROOM-32
 *   - 5× FSR 402 per foot: hallux, MT1, MT3, MT5, heel (pin map in pins.h)
 *   - WiFi → Firebase RTDB; credentials via BLE from the dashboard
 *
 * Flow:
 *   1. Sample all five channels at 200 Hz (every 5 ms)
 *   2. Aggregate one second: per site keep the PEAK of the 200 samples
 *   3. Track sustained duration (consecutive seconds above WARNING_PEAK_KPA)
 *   4. Run RandomForest inference → safe / warning
 *   5. Upload the one-second aggregate to Firebase
 *
 * Why 200 Hz but 1 Hz uplink: ulcer risk is about peak load and how long it
 * is held, not about the 5 ms waveform. Sampling fast and sending the peak of
 * each second keeps a momentary spike from being missed by a 1 Hz point
 * sample, without shipping 200 packets a second over WiFi. The raw signal
 * never leaves the device.
 *
 * Sampling and inference never depend on WiFi or Firebase. A dropped
 * connection delays telemetry only; it never stops the verdict from being
 * computed locally.
 *
 * Provisioning: a normal boot uses the network saved in NVS with a bounded
 * 15 s wait. When there is none, or it stops answering, the board opens a BLE
 * window that the dashboard writes the credentials into (see bleProvision.h).
 * Holding the button five seconds and releasing it reboots into that window,
 * and so does typing `prov` here, because the board usually sits inside the
 * printed box with that button out of reach. `raw` prints the five ADC channels
 * once a second for a short bench check, and `diag` streams them at 10 Hz while
 * pausing uploads so TLS cannot stall the loop being inspected. BLE is
 * released before Firebase opens its TLS session, and nothing here waits on
 * it: sampling and inference run through the whole window.
 */

#if defined(__has_include)
#if __has_include("config.h")
#include "config.h"
#else
#error "config.h not found — copy include/config.h.example to include/config.h and fill it in."
#endif
#else
#include "config.h"
#endif

// The default DEVICE_ID lives in config.h, which is git-ignored. The second
// board must publish under a different id, so a -DDEVICE_ID_OVERRIDE flag from
// platformio.ini takes precedence without editing the credential file.
#ifdef DEVICE_ID_OVERRIDE
#undef DEVICE_ID
#define DEVICE_ID DEVICE_ID_OVERRIDE
#endif

// config.h files written before this change still carry WIFI_SSID/PASSWORD and
// the old portal name. Those are unused now; the default below keeps such a
// file building instead of forcing an edit to a credential file.
#ifndef FIREBASE_PUSH_MS
#define FIREBASE_PUSH_MS 1000
#endif
// Reported on the provisioning page, so the operator can tell which build is
// on the board. platformio.ini sets it for every real build.
#ifndef FW_VERSION
#define FW_VERSION "dev"
#endif

#include <Arduino.h>
#include <WiFi.h>
#include <time.h>
#include <Firebase_ESP_Client.h>

#include "RandomForest.h"
// WARNING_PEAK_KPA comes from the generated model data, shared with the
// classifier's own inference so the sustained-duration accumulator and the
// decision can never disagree.
#include "rf-model-data.h"
#include "battery.h"
#include "bleProvision.h"
#include "fsrConversion.h"
#include "pins.h"
#include "windowPolicy.h"
#ifdef BENCH_AP
#include "benchAp.h"
#endif

// ── Cadence ─────────────────────────────────────────────────
static const uint32_t SAMPLE_INTERVAL_US = 5000;  // 200 Hz
static const uint32_t REPORT_INTERVAL_MS = 1000;  // 1 Hz aggregation

// ── Runtime state ───────────────────────────────────────────
static RandomForest rf;
static FirebaseData fbdo;
static FirebaseConfig fbConfig;
static FirebaseAuth fbAuth;

static float sustainedDuration = 0.0f;  // seconds above warning threshold
static uint32_t lastSampleUs = 0;
static unsigned long lastReportMs = 0;
static unsigned long lastPushMs = 0;
static unsigned long lastWifiRetryMs = 0;
static unsigned long pushFailStreak = 0;
static uint16_t samplesThisSecond = 0;
// Set when the last closed window had too few samples, for example because a
// TLS push held the loop. Such a window is not uploaded and does not advance
// the sustained duration; the next covered window decides.
static bool windowStarved = false;
// Firebase stays unopened until the board is on a network with BLE released.
// Starting it earlier would put a TLS session next to the Bluetooth stack and
// both would compete for the same heap.
static bool firebaseStarted = false;

// The aggregate of the second being built: per-site peak and sum for the
// serial average. Only the peak is uploaded; the average stays local.
static float windowPeak[SENSOR_COUNT] = {0, 0, 0, 0, 0};
static float windowSumKpa[SENSOR_COUNT] = {0, 0, 0, 0, 0};

// A lead or pull-down joint that makes and breaks jumps between 0 and full
// scale inside one window without ever landing in between. A real foot cannot:
// skin and foam pass through the middle over tens of milliseconds. So a channel
// that touches both ends and has almost no sample in the band is reported as
// open and kept out of the peak, the sustained duration, and the score, instead
// of turning a loose wire into a held warning. The `raw` dump still prints the
// true count, which is what the bench check needs.
static const int FAULT_RAIL_RAW = 4090;   // top of the 12-bit range
static const int FAULT_FLOOR_RAW = 100;   // essentially the pull-down floor
static const int FAULT_BAND_LOW = 100;    // the middle a real press crosses
static const int FAULT_BAND_HIGH = 4000;
static const uint16_t FAULT_BAND_MAX = 1; // at most one stray sample allowed
static uint16_t secondRawMin[SENSOR_COUNT] = {4096, 4096, 4096, 4096, 4096};
static uint16_t secondRawMax[SENSOR_COUNT] = {0, 0, 0, 0, 0};
static uint16_t secondBandCount[SENSOR_COUNT] = {0, 0, 0, 0, 0};
// Any sample in the window that hit the reporting ceiling. The peak still goes
// to Firebase (the schema has no flag), but the serial line prints SAT instead
// of a number that would look like a measurement.
static bool secondSaturated[SENSOR_COUNT] = {false, false, false, false, false};
static bool sensorOpen[SENSOR_COUNT] = {false, false, false, false, false};

// The last completed one-second aggregate, kept so the push cadence can
// outlive the report cadence without re-reading the ADC.
static float lastSite[SENSOR_COUNT] = {0, 0, 0, 0, 0};
static float lastPeak = 0.0f;
static RiskResult lastResult = {RISK_SAFE, 0, 0, 0};
// -1 means "no battery sense": the field is omitted from the packet so the
// dashboard shows "tidak tersedia" instead of a made-up percentage.
static int lastBatteryPercent = -1;

// ── Warning episodes ────────────────────────────────────────
// The dashboard's incident list is per episode, not per second: one row when a
// warning starts, rewritten when the episode gets worse, closed when the foot
// is relieved. Telemetry only; the verdict does not wait on it.
enum IncidentState : uint8_t { INCIDENT_NONE = 0, INCIDENT_OPEN = 1, INCIDENT_CLOSING = 2 };
static IncidentState incidentState = INCIDENT_NONE;
static bool incidentWritten = false;
static int64_t incidentStartMs = 0;
static int64_t incidentEndMs = 0;
static float incidentPeakKpa = 0.0f;
static float incidentMaxSustained = 0.0f;
static int incidentMaxScore = 0;
// What the open row currently holds, so a worsening episode rewrites it and a
// steady one does not burn a write every second.
static float incidentWrittenPeak = 0.0f;
static int incidentWrittenScore = 0;

// ── Helpers ─────────────────────────────────────────────────

// True when config.h carries real credentials instead of the template
// placeholders. Unconfigured firmware still decides and prints serial.
static bool firebaseConfigured() {
  return strcmp(FIREBASE_HOST, "your-project.firebaseio.com") != 0 &&
         strcmp(FIREBASE_AUTH, "FIREBASE_DATABASE_SECRET_ANDA") != 0;
}

// Timestamps go out in epoch milliseconds. Without NTP the ESP32 clock is
// near 1970, and a 1970 reading sorts before everything and poisons the
// history — so push waits for a plausible time (2020-09-13 or later).
static bool timeSynced() {
  return time(nullptr) > 1600000000L;
}

// One 200 Hz tick: read every channel and fold it into the running peak and
// serial average. A sample below the current peak is dropped from the peak,
// so the window holds the worst moment of the second, not its average.
static void sampleAllChannels() {
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    fsr::Reading reading = fsr::readFsr(i);
    int raw = reading.raw;
    if (raw < (int)secondRawMin[i]) secondRawMin[i] = (uint16_t)raw;
    if (raw > (int)secondRawMax[i]) secondRawMax[i] = (uint16_t)raw;
    if (raw >= FAULT_BAND_LOW && raw <= FAULT_BAND_HIGH) secondBandCount[i]++;
    if (reading.saturated) secondSaturated[i] = true;

    float kpa = reading.kpa;
    if (kpa > windowPeak[i]) windowPeak[i] = kpa;
    windowSumKpa[i] += kpa;
  }
  samplesThisSecond++;
}

#if BATTERY_SENSE_ENABLED
// Battery once a second: five samples, median, divider undone. Five is enough
// because the pack voltage moves in millivolts over minutes; what moves between
// samples is WiFi-TX droop and ADC noise, and the median ignores both.
static int readBatteryPercent() {
  int samples[5];
  for (uint8_t i = 0; i < 5; i++) samples[i] = analogRead(PIN_BATTERY);

  for (uint8_t i = 1; i < 5; i++) {
    int value = samples[i];
    int j = i;
    while (j > 0 && samples[j - 1] > value) {
      samples[j] = samples[j - 1];
      j--;
    }
    samples[j] = value;
  }

  int mv = batteryMillivoltsFromRaw(samples[2], BATTERY_DIVIDER);
  return batteryPercentFromMillivolts(mv);
}
#endif

// Update the sustained-duration accumulator (seconds above the warning
// threshold, capped at 60 to bound the value).
static void updateSustainedDuration(float peakPressure, float dtSeconds) {
  if (peakPressure >= WARNING_PEAK_KPA) {
    sustainedDuration += dtSeconds;
  } else {
    sustainedDuration = 0.0f;
  }
  if (sustainedDuration > 60.0f) sustainedDuration = 60.0f;
}

// Re-attempt WiFi every 10 s while disconnected. Never blocks the loop:
// sampling and inference keep running while the link is down.
static void maintainWiFi(unsigned long nowMs) {
  if (WiFi.status() == WL_CONNECTED) return;
  if (nowMs - lastWifiRetryMs < 10000) return;
  lastWifiRetryMs = nowMs;
  WiFi.disconnect();
  WiFi.reconnect();
  Serial.println("[INFO] WiFi reconnecting...");
}

// Close the one-second window, decide, and keep the result for the push.
static void closeSecond(unsigned long nowMs) {
  float dtSeconds = (nowMs - lastReportMs) / 1000.0f;
  const uint16_t coverage = samplesThisSecond;
  windowStarved = !windowCovered(coverage);
  lastReportMs = nowMs;

  float avgSite[SENSOR_COUNT] = {0, 0, 0, 0, 0};
  // Copied before the reset below, because the serial line further down still
  // needs to know which channels touched the reporting ceiling this second.
  bool satThisSecond[SENSOR_COUNT];
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    satThisSecond[i] = secondSaturated[i];
    bool openLead = secondRawMax[i] >= FAULT_RAIL_RAW &&
                    secondRawMin[i] <= FAULT_FLOOR_RAW &&
                    secondBandCount[i] <= FAULT_BAND_MAX;

    // Log the edge, not every second: a channel left open for a minute would
    // otherwise bury the lines that matter.
    if (openLead != sensorOpen[i]) {
      sensorOpen[i] = openLead;
      if (openLead) {
        Serial.printf("[WARN] %s sensor open (0<->4095 inside 1 s), kept out of "
                      "peak and score\n",
                      SENSOR_LABEL[i]);
      } else {
        Serial.printf("[INFO] %s sensor back\n", SENSOR_LABEL[i]);
      }
    }

    float avg = (coverage > 0) ? windowSumKpa[i] / coverage : 0.0f;
    lastSite[i] = openLead ? 0.0f : windowPeak[i];
    avgSite[i] = openLead ? 0.0f : avg;
    windowPeak[i] = 0.0f;
    windowSumKpa[i] = 0.0f;
    secondRawMin[i] = 4096;
    secondRawMax[i] = 0;
    secondBandCount[i] = 0;
    secondSaturated[i] = false;
  }

  // The forefoot is represented by its worst metatarsal head. These two
  // legacy fields are derived, never measured separately; the model still
  // sees one peak figure, so the 2-input contract is unchanged.
  float forefoot = max(max(lastSite[0], lastSite[1]), max(lastSite[2], lastSite[3]));
  float heel = lastSite[4];
  lastPeak = max(forefoot, heel);

  if (windowStarved) {
    Serial.printf("[WARN] window starved (%u of %u samples), not uploaded\n",
                  coverage, WINDOW_MIN_SAMPLES);
  } else {
    updateSustainedDuration(lastPeak, dtSeconds);
  }
  lastResult = rf.predict(lastPeak, sustainedDuration);

  // Episode edges. Opening keeps the peak and the worst score so the row
  // describes the whole warning, not its last second. Safe -> warning opens;
  // warning -> safe marks the row for closing. Nothing is sent from here.
  if (lastResult.level == RISK_WARNING) {
    if (incidentState == INCIDENT_NONE) {
      incidentState = INCIDENT_OPEN;
      incidentWritten = false;
      incidentEndMs = 0;
      incidentPeakKpa = lastPeak;
      incidentMaxSustained = sustainedDuration;
      incidentMaxScore = lastResult.score;
    } else {
      incidentState = INCIDENT_OPEN;
      incidentEndMs = 0;
      if (lastPeak > incidentPeakKpa) incidentPeakKpa = lastPeak;
      if (sustainedDuration > incidentMaxSustained) {
        incidentMaxSustained = sustainedDuration;
      }
      if (lastResult.score > incidentMaxScore) incidentMaxScore = lastResult.score;
    }
  } else if (incidentState == INCIDENT_OPEN) {
    incidentState = INCIDENT_CLOSING;
  }

#if BATTERY_SENSE_ENABLED
  lastBatteryPercent = readBatteryPercent();
#endif

  // A channel that touched the reporting ceiling prints SAT instead of a
  // peak that would read as a measurement.
  char line[240];
  int len = snprintf(line, sizeof(line), "[%.1fs]", nowMs / 1000.0f);
  for (uint8_t i = 0; i < SENSOR_COUNT && len >= 0 && len < (int)sizeof(line);
       i++) {
    int room = (int)sizeof(line) - len;
    if (satThisSecond[i] && !sensorOpen[i]) {
      len += snprintf(line + len, room, " %s=SAT/%.1f", SENSOR_LABEL[i],
                      avgSite[i]);
    } else {
      len += snprintf(line + len, room, " %s=%.1f/%.1f", SENSOR_LABEL[i],
                      lastSite[i], avgSite[i]);
    }
  }
  if (len < 0) len = 0;
  if (len > (int)sizeof(line) - 1) len = (int)sizeof(line) - 1;
  snprintf(line + len, sizeof(line) - len,
           " kPa (puncak/rata-rata) | peak=%.1f sust=%.1fs | %s (score=%d) | "
           "%u Hz",
           lastPeak, sustainedDuration,
           RandomForest::levelToString(lastResult.level), lastResult.score,
           samplesThisSecond);
  Serial.println(line);
  samplesThisSecond = 0;
}

// Write one warning episode. The key is the start time in milliseconds, so
// opening and closing address the same row; a failed open is retried on the
// next push instead of being lost.
static void pushIncident(time_t nowSec) {
  int64_t nowMs = (int64_t)nowSec * 1000;
  if (incidentStartMs == 0) incidentStartMs = nowMs;

  bool closing = incidentState == INCIDENT_CLOSING;
  // Freeze the end on the first closing attempt; a retry must not stretch the
  // episode to whenever the network came back.
  if (closing && incidentEndMs == 0) incidentEndMs = nowMs;

  FirebaseJson json;
  json.add("started_at", incidentStartMs);
  json.add("ended_at", closing ? incidentEndMs : 0);
  json.add("peak_kpa", incidentPeakKpa);
  json.add("sustained_duration_sec", incidentMaxSustained);
  json.add("max_risk_score", incidentMaxScore);
  json.add("status", closing ? "closed" : "open");

  String path = String("/devices/") + DEVICE_ID + "/incidents/" +
                String((long long)incidentStartMs);
  if (!Firebase.RTDB.setJSON(&fbdo, path.c_str(), &json)) {
    Serial.printf("[WARN] incident write failed: %s\n",
                  fbdo.errorReason().c_str());
    return;
  }

  if (closing) {
    Serial.printf("[INFO] incident closed: peak=%.1f kPa, %.1fs, score=%d\n",
                  incidentPeakKpa, incidentMaxSustained, incidentMaxScore);
    incidentState = INCIDENT_NONE;
    incidentStartMs = 0;
    incidentEndMs = 0;
    incidentWritten = false;
    incidentPeakKpa = 0.0f;
    incidentMaxSustained = 0.0f;
    incidentMaxScore = 0;
    incidentWrittenPeak = 0.0f;
    incidentWrittenScore = 0;
  } else {
    incidentWritten = true;
    incidentWrittenPeak = incidentPeakKpa;
    incidentWrittenScore = incidentMaxScore;
    Serial.printf("[INFO] incident open: peak=%.1f kPa, score=%d\n",
                  incidentPeakKpa, incidentMaxScore);
  }
}

// One second of readings, copied out of the globals so a write that fails can
// be replayed later without keeping a FirebaseJson alive.
struct ReadingSample {
  int64_t timestampMs;
  float siteKpa[SENSOR_COUNT];
  float peakKpa;
  float sustainedSec;
  int score;
  RiskLevel level;
  int batteryPercent; // -1 when no divider is fitted
};

// Field names match the wire contract in web-dashboard/src/types/insole.ts.
static void buildReadingJson(const ReadingSample &s, FirebaseJson &json) {
  json.add("deviceId", DEVICE_ID);
  json.add("timestamp", s.timestampMs);

  json.add("s1_hallux_kpa", s.siteKpa[0]);
  json.add("s2_mt1_kpa", s.siteKpa[1]);
  json.add("s3_mt3_kpa", s.siteKpa[2]);
  json.add("s4_mt5_kpa", s.siteKpa[3]);
  json.add("s5_heel_kpa", s.siteKpa[4]);

  // Derived, for readers that only know the older forefoot/heel shape.
  float forefoot = max(max(s.siteKpa[0], s.siteKpa[1]),
                       max(s.siteKpa[2], s.siteKpa[3]));
  json.add("forefoot_kpa", forefoot);
  json.add("heel_kpa", s.siteKpa[4]);
  json.add("peak_kpa", s.peakKpa);

  json.add("sustained_duration_sec", s.sustainedSec);
  json.add("risk_score", s.score);
  json.add("risk_status", RandomForest::levelToString(s.level));

  // Omitted while no divider is soldered; the dashboard renders absence as
  // "tidak tersedia" rather than 0 %.
  if (s.batteryPercent >= 0) {
    json.add("battery_percent", s.batteryPercent);
  }
}

// A history write that fails used to drop that second for good, and a burst of
// TLS timeouts then left a hole in the recorded dataset. Five slots of a few
// dozen bytes ride out a short outage; the oldest is dropped only once the link
// has been down long enough to fill all of them.
static const uint8_t HISTORY_QUEUE_MAX = 5;
static ReadingSample historyQueue[HISTORY_QUEUE_MAX];
static uint8_t historyHead = 0;
static uint8_t historyLen = 0;

static bool postHistory(const ReadingSample &s) {
  FirebaseJson json;
  buildReadingJson(s, json);
  String path = String("/devices/") + DEVICE_ID + "/readings/history";
  return Firebase.RTDB.pushJSON(&fbdo, path.c_str(), &json);
}

// Push one packet to Firebase, under this device's own path:
//   devices/<DEVICE_ID>/readings/latest  overwritten (set)
//   devices/<DEVICE_ID>/readings/history appended   (push)
static void pushReadings(time_t timestampSec) {
  ReadingSample sample;
  sample.timestampMs = (int64_t)timestampSec * 1000;
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) sample.siteKpa[i] = lastSite[i];
  sample.peakKpa = lastPeak;
  sample.sustainedSec = sustainedDuration;
  sample.score = lastResult.score;
  sample.level = lastResult.level;
  sample.batteryPercent = lastBatteryPercent;

  FirebaseJson json;
  buildReadingJson(sample, json);

  // Per-device path: the rules only let an account paired with this device
  // read it, so two users can no longer watch the same foot.
  String base = String("/devices/") + DEVICE_ID + "/readings";
  bool latestOk = Firebase.RTDB.setJSON(&fbdo, (base + "/latest").c_str(), &json);
  bool historyOk = postHistory(sample);

  if (historyOk) {
    // One catch-up write per second: on a link that has only just come back,
    // replaying faster would crowd out the live sample.
    if (historyLen > 0 && postHistory(historyQueue[historyHead])) {
      historyHead = (historyHead + 1) % HISTORY_QUEUE_MAX;
      historyLen--;
    }
  } else if (historyLen < HISTORY_QUEUE_MAX) {
    historyQueue[(historyHead + historyLen) % HISTORY_QUEUE_MAX] = sample;
    historyLen++;
  } else {
    // Full: drop the oldest, then append the live sample behind it, so the
    // replay stays in time order.
    historyHead = (historyHead + 1) % HISTORY_QUEUE_MAX;
    historyLen--;
    historyQueue[(historyHead + historyLen) % HISTORY_QUEUE_MAX] = sample;
    historyLen++;
    Serial.println("[WARN] history queue full, oldest sample dropped");
  }

  if (latestOk && historyOk) {
    if (pushFailStreak > 0) {
      Serial.println("[INFO] Firebase push recovered");
    }
    pushFailStreak = 0;
  } else {
    pushFailStreak++;
    // First failure, then every 60th (once a minute at a 1 s cadence).
    if (pushFailStreak == 1 || pushFailStreak % 60 == 0) {
      Serial.printf("[WARN] Firebase push failed: %s\n", fbdo.errorReason().c_str());
    }
  }

  // Warning episodes are separate from the 1 Hz stream: one row per episode,
  // written when it opens, when its peak or score rises by a full unit, and
  // when it closes. A failed write is retried on the next push.
  if (incidentState == INCIDENT_CLOSING) {
    pushIncident(timestampSec);
  } else if (incidentState == INCIDENT_OPEN &&
             (!incidentWritten ||
              incidentPeakKpa >= incidentWrittenPeak + 1.0f ||
              incidentMaxScore >= incidentWrittenScore + 1)) {
    pushIncident(timestampSec);
  }
}

// Opened once, on the first tick that has a network and no BLE window. Doing it
// here rather than in setup() is what keeps the Bluetooth stack and the TLS
// session from sharing the heap: provisioning releases BLE before this runs.
static void startFirebase() {
  firebaseStarted = true;
  if (!firebaseConfigured()) {
    Serial.println("[INFO] Firebase NOT configured (config.h placeholder), serial only.");
    return;
  }
  fbConfig.database_url = FIREBASE_HOST;
  fbConfig.signer.tokens.legacy_token = FIREBASE_AUTH;
  Firebase.begin(&fbConfig, &fbAuth);
  Serial.println("[INFO] Firebase configured.");
}

// ── Bench commands ──────────────────────────────────────────
// The board ends up inside the printed box, upside down, so the USB serial line
// is the only input still reachable. `prov` reopens the setup window, `raw`
// prints the ADC channels for one short measuring round, and `diag` streams
// them at 10 Hz with uploads paused so the loop is not stalled by TLS.
static const uint8_t RAW_ROUNDS = 20;
static const uint32_t DIAG_INTERVAL_MS = 100;
static uint8_t rawRoundsLeft = 0;
static bool diagActive = false;
static unsigned long lastDiagMs = 0;
static char serialLine[12];
static size_t serialLineLen = 0;

// One line per second: the raw count says whether the pin itself sits high,
// the millivolts show the divider, and kPa is what the conversion makes of it.
// A sample at the reporting ceiling prints SAT rather than a capped kPa.
static void printChannelSerial(uint8_t i) {
  fsr::Reading reading = fsr::readFsr(i);
  Serial.printf(" %s=%d/%.0fmV/", SENSOR_LABEL[i], reading.raw, reading.mv);
  if (reading.saturated) {
    Serial.print("SAT");
  } else {
    Serial.printf("%.1fkPa", reading.kpa);
  }
}

static void printRawRound() {
  rawRoundsLeft--;
  Serial.printf("[RAW] %u/%u", (unsigned)(RAW_ROUNDS - rawRoundsLeft),
                (unsigned)RAW_ROUNDS);
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) printChannelSerial(i);
  Serial.println();
}

// One compact 10 Hz line for bench debugging: raw ADC count, millivolts, and
// kPa per channel, so a stuck rail, a floating pin, or cross-channel coupling
// is visible as it happens.
static void printDiagLine(unsigned long now) {
  Serial.printf("[DIAG] t=%lums", now);
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) printChannelSerial(i);
  Serial.println();
}

// A line longer than any command is dropped whole, so a pasted paragraph cannot
// be mistaken for a command by its first few characters.
static void readSerialCommands() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c == '\n') {
      serialLine[serialLineLen] = '\0';
      if (strcmp(serialLine, "prov") == 0) {
        bleProvision::requestProvisioning();
      } else if (strcmp(serialLine, "raw") == 0) {
        rawRoundsLeft = RAW_ROUNDS;
        Serial.printf("[INFO] raw dump: %u lines, one per second\n",
                      (unsigned)RAW_ROUNDS);
      } else if (strcmp(serialLine, "diag") == 0) {
        diagActive = !diagActive;
        if (diagActive) {
          lastDiagMs = millis() - DIAG_INTERVAL_MS;
          Serial.println("[INFO] diag on: 10 Hz ADC stream, uploads paused");
          Serial.println(
              "[INFO] Log memakai nama anatomi: Hallux, MT1, MT3, MT5, Tumit");
          Serial.println(
              "[INFO] Kolom PCB: S1=Tumit S2=MT5 S3=MT3 S4=MT1 S5=Hallux");
          Serial.println("[INFO] SAT = sampel mentok batas lapor 3100 mV");
        } else {
          Serial.println("[INFO] diag off: uploads resumed");
        }
      }
      serialLineLen = 0;
      continue;
    }
    if (serialLineLen < sizeof(serialLine) - 1) {
      serialLine[serialLineLen++] = c;
    } else {
      serialLineLen = 0;
    }
  }
}

// ── Setup ───────────────────────────────────────────────────
void setup() {
#ifdef BENCH_AP
  benchAp::begin();
#else
  Serial.begin(115200);
  delay(100);

  // ADC configuration (ESP32 12-bit, 0-3.3V)
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db); // full 0-3.3V range

  // Sensor pins (input-only pins are still declared for clarity)
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    pinMode(PIN_FSR[i], INPUT);
  }

  // BOOT button: held five seconds and released, it reopens the BLE window,
  // which is the only way to change network after delivery without a cable.
  pinMode(PIN_SYNC_BUTTON, INPUT_PULLUP);

  // Connects to the saved network, or opens the BLE provisioning window when
  // there is none or it stopped answering. Bounded at 15 s; the window itself
  // is advanced from loop(), so sampling is never held hostage by setup().
  bleProvision::begin(DEVICE_ID, FW_VERSION);

  // Wall-clock time for reading timestamps. SNTP keeps retrying on its
  // own once the link is up; pushReadings waits for timeSynced().
  configTime(0, 0, NTP_SERVER_1, NTP_SERVER_2);

  Serial.println("[INFO] Smart Insole ready.");
  Serial.printf("[INFO] Device ID: %s | firmware %s\n", DEVICE_ID, FW_VERSION);
  Serial.println("[INFO] 5 sites @ 200 Hz, 1 Hz aggregate (serial peak/avg kPa; SAT = mentok).");
  Serial.println("[INFO] RandomForest model loaded (20 trees).");
  Serial.println("[INFO] Serial: \"prov\" setup, \"raw\" 20 lines, \"diag\" 10 Hz stream.");
  Serial.println("---");

  lastSampleUs = micros();
  lastReportMs = millis();
#endif
}

// ── Main loop ───────────────────────────────────────────────
void loop() {
#ifdef BENCH_AP
  benchAp::loop();
#else
  unsigned long now = millis();

  readSerialCommands();
  bleProvision::poll(now);
  if (!bleProvision::active()) maintainWiFi(now);

  // Firebase opens on the first tick that has a network with BLE released.
  if (!firebaseStarted && WiFi.status() == WL_CONNECTED &&
      !bleProvision::active()) {
    startFirebase();
  }

  // 1. 200 Hz sampling. The cadence is kept by adding the interval instead of
  //    re-basing to `micros()`, so slow passes do not stretch the window; after
  //    a real stall the phase resets rather than replaying missed ticks.
  uint32_t nowUs = micros();
  if (nowUs - lastSampleUs >= SAMPLE_INTERVAL_US) {
    lastSampleUs += SAMPLE_INTERVAL_US;
    if (nowUs - lastSampleUs > SAMPLE_INTERVAL_US * 5) lastSampleUs = nowUs;
    sampleAllChannels();
  }

  // 2. Optional bench stream, 10 Hz. Uploads are paused while it runs so TLS
  //    cannot hide samples or slow the log being inspected.
  if (diagActive && now - lastDiagMs >= DIAG_INTERVAL_MS) {
    lastDiagMs = now;
    printDiagLine(now);
  }

  // 3. Once a second: fold the window and decide.
  if (now - lastReportMs >= REPORT_INTERVAL_MS) {
    closeSecond(now);
    if (rawRoundsLeft > 0) printRawRound();
  }

  // 4. Upload: only when configured, connected, clock plausible, and no
  //    diagnostic stream is active. Telemetry waits; the verdict never does. A
  //    window that was starved by the previous TLS push is skipped, so every
  //    uploaded row comes from a full window. The push is retried on the next
  //    covered second.
  if (!diagActive &&
      firebaseStarted &&
      firebaseConfigured() &&
      WiFi.status() == WL_CONNECTED &&
      timeSynced() &&
      !windowStarved &&
      now - lastPushMs >= FIREBASE_PUSH_MS) {
    lastPushMs = now;
    pushReadings(time(nullptr));
  }

  // Feed the idle task and the WiFi stack. One tick of sleep costs the
  // sampling cadence at most ~1 ms of jitter.
  delay(1);
#endif
}
