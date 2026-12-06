/**
 * main.cpp — Smart Insole ESP32 Firmware
 *
 * Hardware:
 *   - ESP32-WROOM-32
 *   - 5× FSR 402 per foot: hallux, MT1, MT3, MT5, heel (pin map in pins.h)
 *   - Active buzzer (local alarm)
 *   - WiFi → Firebase RTDB; credentials via the WiFiManager captive portal
 *
 * Flow:
 *   1. Sample all five channels at 200 Hz (every 5 ms)
 *   2. Aggregate one second: per site keep the PEAK of the 200 samples
 *   3. Track sustained duration (consecutive seconds above WARNING_PEAK_KPA)
 *   4. Run RandomForest inference → safe / warning
 *   5. Drive the local buzzer from that level — works with NO internet
 *   6. Upload the one-second aggregate to Firebase
 *
 * Why 200 Hz but 1 Hz uplink: ulcer risk is about peak load and how long it
 * is held, not about the 5 ms waveform. Sampling fast and sending the peak of
 * each second keeps a momentary spike from being missed by a 1 Hz point
 * sample, without shipping 200 packets a second over WiFi. The raw signal
 * never leaves the device.
 *
 * The alarm path (sensors → inference → buzzer) never depends on WiFi or
 * Firebase. A dropped connection delays telemetry only; it never silences a
 * warning verdict.
 *
 * Provisioning: normal boot uses the credentials saved in NVS with a bounded
 * 15 s wait. The captive portal opens only when (a) the BOOT button is held
 * during boot, or (b) no credentials are stored yet, and it closes itself
 * after 180 s. A delivered device therefore needs no cable and no app: it
 * either has a network already or it alarms locally.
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

// Same reason for the portal name: two boards set up on one bench must not
// advertise the same access point.
#ifdef WIFI_AP_NAME_OVERRIDE
#undef WIFI_AP_NAME
#define WIFI_AP_NAME WIFI_AP_NAME_OVERRIDE
#endif

// config.h files written before WiFiManager still carry WIFI_SSID/PASSWORD and
// the old three-sensor pin macros. Those are now unused; the defaults below
// keep such a file building instead of forcing an edit to a credential file.
#ifndef WIFI_AP_NAME
#define WIFI_AP_NAME "Insole"
#endif
#ifndef WIFI_AP_PASSWORD
#define WIFI_AP_PASSWORD "insolesetup"
#endif
#ifndef FIREBASE_PUSH_MS
#define FIREBASE_PUSH_MS 1000
#endif

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiManager.h>
#include <time.h>
#include <Firebase_ESP_Client.h>

#include "RandomForest.h"
// WARNING_PEAK_KPA comes from the generated model data, shared with the
// classifier's own inference so the sustained-duration accumulator and the
// decision can never disagree.
#include "rf-model-data.h"
#include "battery.h"
#include "pins.h"

// ── Cadence ─────────────────────────────────────────────────
static const uint32_t SAMPLE_INTERVAL_US = 5000;  // 200 Hz
static const uint32_t REPORT_INTERVAL_MS = 1000;  // 1 Hz aggregation
static const unsigned int WIFI_CONNECT_TIMEOUT_S = 15;
static const unsigned int PORTAL_TIMEOUT_S = 180;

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
static unsigned long lastBuzzerToggleMs = 0;
static bool buzzerOn = false;
static unsigned long pushFailStreak = 0;
static uint16_t samplesThisSecond = 0;

// The aggregate of the second being built: per-site peak so far.
static float windowPeak[SENSOR_COUNT] = {0, 0, 0, 0, 0};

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
// is relieved. Telemetry only (the buzzer never waits on it).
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
// placeholders. Unconfigured firmware still alarms and prints serial.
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

// Read one FSR through a 3-sample median, then convert to kPa. At 200 Hz the
// one-second peak picks the largest sample, so a single ADC spike would
// otherwise become the reported value; the median removes it without adding
// lag to a real, held load.
static float readFsrKpa(uint8_t pin) {
  int a = analogRead(pin);
  int b = analogRead(pin);
  int c = analogRead(pin);
  int raw = max(min(a, b), min(max(a, b), c));
  float kPa = (raw - ADC_OFFSET) * ADC_TO_KPA;
  return (kPa > 0.0f) ? kPa : 0.0f;
}

// One 200 Hz tick: read every channel and fold it into the running peak.
// A sample below the current peak is dropped, so the window holds the worst
// moment of the second, not its average.
static void sampleAllChannels() {
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    float kpa = readFsrKpa(PIN_FSR[i]);
    if (kpa > windowPeak[i]) windowPeak[i] = kpa;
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

// Drive the local alarm. Warning: single 100 ms beep every 3 s. Safe: silent.
// Runs every loop tick, offline or online. Tidak ada pola bahaya: level
// tertinggi adalah waspada.
static void updateBuzzer(RiskLevel level, unsigned long nowMs) {
  unsigned long onMs = 0;
  unsigned long offMs = 0;

  switch (level) {
    case RISK_WARNING: onMs = 100; offMs = 2900; break;
    default: break;  // safe: stays silent
  }

  if (onMs == 0) {
    if (buzzerOn) {
      digitalWrite(PIN_ALARM, LOW);
      buzzerOn = false;
    }
    return;
  }

  unsigned long interval = buzzerOn ? onMs : offMs;
  if (nowMs - lastBuzzerToggleMs >= interval) {
    buzzerOn = !buzzerOn;
    digitalWrite(PIN_ALARM, buzzerOn ? HIGH : LOW);
    lastBuzzerToggleMs = nowMs;
  }
}

// Re-attempt WiFi every 10 s while disconnected. Never blocks the loop:
// the alarm keeps running while the link is down.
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
  lastReportMs = nowMs;

  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    lastSite[i] = windowPeak[i];
    windowPeak[i] = 0.0f;
  }

  // The forefoot is represented by its worst metatarsal head. These two
  // legacy fields are derived, never measured separately; the model still
  // sees one peak figure, so the 2-input contract is unchanged.
  float forefoot = max(max(lastSite[0], lastSite[1]), max(lastSite[2], lastSite[3]));
  float heel = lastSite[4];
  lastPeak = max(forefoot, heel);

  updateSustainedDuration(lastPeak, dtSeconds);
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

  Serial.printf("[%.1fs] S1=%.1f S2=%.1f S3=%.1f S4=%.1f S5=%.1f kPa | "
                "peak=%.1f sust=%.1fs | %s (score=%d) | %u Hz%s\n",
                nowMs / 1000.0f, lastSite[0], lastSite[1], lastSite[2],
                lastSite[3], lastSite[4], lastPeak, sustainedDuration,
                RandomForest::levelToString(lastResult.level), lastResult.score,
                samplesThisSecond, buzzerOn ? " | buzzer ON" : "");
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

// Push one packet to Firebase, under this device's own path:
//   devices/<DEVICE_ID>/readings/latest  overwritten (set)
//   devices/<DEVICE_ID>/readings/history appended   (push)
// Field names match the wire contract in
// web-dashboard/src/types/insole.ts.
static void pushReadings(time_t timestampSec) {
  FirebaseJson json;
  json.add("deviceId", DEVICE_ID);
  json.add("timestamp", (int64_t)timestampSec * 1000);

  json.add("s1_hallux_kpa", lastSite[0]);
  json.add("s2_mt1_kpa", lastSite[1]);
  json.add("s3_mt3_kpa", lastSite[2]);
  json.add("s4_mt5_kpa", lastSite[3]);
  json.add("s5_heel_kpa", lastSite[4]);

  // Derived, for readers that only know the older forefoot/heel shape.
  float forefoot = max(max(lastSite[0], lastSite[1]), max(lastSite[2], lastSite[3]));
  json.add("forefoot_kpa", forefoot);
  json.add("heel_kpa", lastSite[4]);
  json.add("peak_kpa", lastPeak);

  json.add("sustained_duration_sec", sustainedDuration);
  json.add("risk_score", lastResult.score);
  json.add("risk_status", RandomForest::levelToString(lastResult.level));

  // Omitted while no divider is soldered; the dashboard renders absence as
  // "tidak tersedia" rather than 0 %.
  if (lastBatteryPercent >= 0) {
    json.add("battery_percent", lastBatteryPercent);
  }

  // Per-device path: the rules only let an account paired with this device
  // read it, so two users can no longer watch the same foot.
  String base = String("/devices/") + DEVICE_ID + "/readings";
  bool latestOk = Firebase.RTDB.setJSON(&fbdo, (base + "/latest").c_str(), &json);
  bool historyOk = Firebase.RTDB.pushJSON(&fbdo, (base + "/history").c_str(), &json);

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

// ── Setup ───────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  delay(100);

  // ADC configuration (ESP32 12-bit, 0-3.3V)
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db); // full 0-3.3V range

  // Sensor pins (input-only pins are still declared for clarity)
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    pinMode(PIN_FSR[i], INPUT);
  }

  // Buzzer: silent until the first verdict
  pinMode(PIN_ALARM, OUTPUT);
  digitalWrite(PIN_ALARM, LOW);

  // BOOT button: held at boot opens the portal on demand, which is the only
  // way to change network after delivery without a cable.
  pinMode(PIN_SYNC_BUTTON, INPUT_PULLUP);

  // Provisioning. A stored network is used with a bounded wait; the portal
  // opens for a forced sync or when there is nothing stored, and closes on
  // its own after PORTAL_TIMEOUT_S. The portal blocks, which is acceptable:
  // it is a bench activity, not a wear activity.
  WiFiManager wm;
  WiFi.mode(WIFI_STA);
  wm.setConfigPortalTimeout(PORTAL_TIMEOUT_S);
  wm.setConnectTimeout(WIFI_CONNECT_TIMEOUT_S);

  bool forced = digitalRead(PIN_SYNC_BUTTON) == LOW;
  if (forced) {
    Serial.println("[INFO] BOOT held — opening WiFi setup portal (180 s)");
  } else {
    Serial.println("[INFO] WiFi connecting...");
  }

  bool connected = wm.autoConnect(WIFI_AP_NAME, WIFI_AP_PASSWORD);
  if (connected) {
    Serial.printf("[INFO] WiFi connected: %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("[WARN] WiFi down — running offline, retrying every 10s");
  }

  // Wall-clock time for reading timestamps. SNTP keeps retrying on its
  // own once the link is up; pushReadings waits for timeSynced().
  configTime(0, 0, NTP_SERVER_1, NTP_SERVER_2);

  if (firebaseConfigured()) {
    fbConfig.database_url = FIREBASE_HOST;
    fbConfig.signer.tokens.legacy_token = FIREBASE_AUTH;
    Firebase.begin(&fbConfig, &fbAuth);
    Serial.println("[INFO] Firebase configured.");
  } else {
    Serial.println("[INFO] Firebase NOT configured (config.h placeholder) — local alarm + serial only.");
  }

  Serial.println("[INFO] Smart Insole ready.");
  Serial.printf("[INFO] Device ID: %s | AP name: %s\n", DEVICE_ID, WIFI_AP_NAME);
  Serial.println("[INFO] 5 sites @ 200 Hz, 1 Hz aggregate.");
  Serial.println("[INFO] RandomForest model loaded (20 trees).");
  Serial.println("---");

  lastSampleUs = micros();
  lastReportMs = millis();
}

// ── Main loop ───────────────────────────────────────────────
void loop() {
  unsigned long now = millis();

  // Alarm first: safety verdicts must not wait on telemetry.
  updateBuzzer(lastResult.level, now);
  maintainWiFi(now);

  // 1. 200 Hz sampling. The cadence is kept by adding the interval instead of
  //    re-basing to `micros()`, so slow passes do not stretch the window; after
  //    a real stall the phase resets rather than replaying missed ticks.
  uint32_t nowUs = micros();
  if (nowUs - lastSampleUs >= SAMPLE_INTERVAL_US) {
    lastSampleUs += SAMPLE_INTERVAL_US;
    if (nowUs - lastSampleUs > SAMPLE_INTERVAL_US * 5) lastSampleUs = nowUs;
    sampleAllChannels();
  }

  // 2. Once a second: fold the window, decide, alarm.
  if (now - lastReportMs >= REPORT_INTERVAL_MS) {
    closeSecond(now);
  }

  // 3. Upload: only when configured, connected, and the clock is plausible.
  //    Telemetry waits; the alarm never does.
  if (firebaseConfigured() &&
      WiFi.status() == WL_CONNECTED &&
      timeSynced() &&
      now - lastPushMs >= FIREBASE_PUSH_MS) {
    lastPushMs = now;
    pushReadings(time(nullptr));
  }

  // Feed the idle task and the WiFi stack. One tick of sleep costs the
  // sampling cadence at most ~1 ms of jitter.
  delay(1);
}
