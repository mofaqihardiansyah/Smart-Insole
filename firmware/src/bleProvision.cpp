// bleProvision.cpp — penyiapan Wi-Fi lewat BLE
//
// Protokolnya satu karakteristik dua arah, frame JSON dipisah newline. Web
// Bluetooth tidak memberi kendali atas MTU, jadi kedua arah memakai potongan 20
// byte (batas ATT tanpa negosiasi) dan dirakit ulang sampai newline. Lebih
// membosankan daripada berharap MTU 517, tetapi berjalan di Android maupun
// BlueZ desktop.
//
//   service  6b1d0001-3c1e-4f7a-9b2e-1a2b3c4d5e6f
//     info   6b1d0002-...  read          {"id","fw","network"}
//     prov   6b1d0003-...  write+notify  satu frame JSON per baris
//
//   app  → alat : {"t":"scan"} / {"t":"set","ssid":"..","pass":".."}
//   serial      : baris `prov` = buka ulang jendela penyiapan
//   alat → app  : {"t":"ap",..} / {"t":"scanDone","n"} / {"t":"connecting","ssid"} /
//                 {"t":"ok","ip"} / {"t":"fail","code"}
//
// Password tidak pernah dicetak ke serial dan tidak pernah meninggalkan alat.

#include "bleProvision.h"

#include <BLE2902.h>
#include <BLEDevice.h>
#include <BLESecurity.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <Preferences.h>
#include <WiFi.h>
#include <esp_wifi.h>

#include "pins.h"

namespace {

constexpr const char *kServiceUuid = "6b1d0001-3c1e-4f7a-9b2e-1a2b3c4d5e6f";
constexpr const char *kInfoUuid = "6b1d0002-3c1e-4f7a-9b2e-1a2b3c4d5e6f";
constexpr const char *kProvUuid = "6b1d0003-3c1e-4f7a-9b2e-1a2b3c4d5e6f";

constexpr unsigned long kSavedNetworkWaitMs = 15000;
constexpr unsigned long kWindowMs = 300000;
constexpr unsigned long kRetryWindowMs = 120000;
constexpr unsigned long kHintMs = 60000;
constexpr unsigned long kConnectWaitMs = 20000;
constexpr unsigned long kHoldMs = 5000;

constexpr size_t kChunk = 20;
constexpr size_t kMaxFrame = 192;

enum State : uint8_t { IDLE = 0, WINDOW = 1, CONNECTING = 2 };

State state = IDLE;
unsigned long windowStartedAt = 0;
unsigned long windowLengthMs = kWindowMs;
unsigned long lastHintAt = 0;
unsigned long connectStartedAt = 0;

const char *deviceId = "";
const char *fwVersion = "";

BLEServer *server = nullptr;
BLECharacteristic *provChar = nullptr;

// Frames arrive in the BLE task; replies are written from the loop task, so the
// write callback only records what it wants and `poll` does the work.
char frame[kMaxFrame + 1];
size_t frameLen = 0;
bool subscribed = false;
bool scanWanted = false;
bool credentialsWanted = false;
bool badRequestWanted = false;
char pendingSsid[33] = {0};
char pendingPass[65] = {0};

// Button: the threshold and the release are tracked separately because a
// restart while BOOT is still held drops the chip into ROM download mode.
bool holdTracking = false;
bool holdReached = false;
unsigned long holdStartMs = 0;

// ── JSON, without a parser dependency ───────────────────────

/** Escapes what the browser would otherwise read as structure. */
String jsonEscape(const String &value) {
  String out;
  out.reserve(value.length() + 8);
  for (size_t i = 0; i < value.length(); i++) {
    char c = value[i];
    if (c == '"' || c == '\\') {
      out += '\\';
      out += c;
    } else if ((uint8_t)c >= 0x20) {
      out += c;
    }
  }
  return out;
}

/** Reads one string field. Returns false when the key or its value is absent. */
bool jsonField(const char *source, const char *key, char *out, size_t outSize) {
  char pattern[24];
  snprintf(pattern, sizeof(pattern), "\"%s\":\"", key);
  const char *at = strstr(source, pattern);
  if (at == nullptr) return false;

  at += strlen(pattern);
  size_t n = 0;
  while (*at != '\0' && *at != '"') {
    if (n + 1 >= outSize) {
      out[n] = '\0';
      return false;
    }
    if (*at == '\\' && at[1] != '\0') {
      at++;
      switch (*at) {
        case 'n': out[n++] = '\n'; break;
        case 'r': out[n++] = '\r'; break;
        case 't': out[n++] = '\t'; break;
        default: out[n++] = *at; break;  // \" \\ \/
      }
      at++;
    } else {
      out[n++] = *at++;
    }
  }
  out[n] = '\0';
  return *at == '"';
}

/** Sends one line in 20-byte notifications, paced for a 23-byte ATT MTU. */
void sendLine(const String &payload) {
  if (provChar == nullptr) return;
  String line = payload + "\n";
  for (size_t offset = 0; offset < line.length(); offset += kChunk) {
    size_t remaining = line.length() - offset;
    size_t length = remaining < kChunk ? remaining : kChunk;
    uint8_t buffer[kChunk];
    memcpy(buffer, line.c_str() + offset, length);
    provChar->setValue(buffer, length);
    provChar->notify();
    delay(8);
  }
}

String infoPayload() {
  String network = WiFi.status() == WL_CONNECTED ? WiFi.SSID() : String("");
  return "{\"id\":\"" + jsonEscape(String(deviceId)) + "\",\"fw\":\"" +
         jsonEscape(String(fwVersion)) + "\",\"network\":\"" +
         jsonEscape(network) + "\"}";
}

// ── Wi-Fi ───────────────────────────────────────────────────

void closeWindow();

/** Maps a connect failure to the code the page turns into an instruction. */
const char *failureCode(wl_status_t status) {
  switch (status) {
    case WL_NO_SSID_AVAIL:
      return "notfound";
    case WL_CONNECT_FAILED:
      return "auth";
    default:
      return "timeout";
  }
}

void runScan() {
  Serial.println("[INFO] network scan requested");
  // Blocking for roughly two seconds. Sampling resumes right after; the window
  // is a bench activity, so a short gap here is cheaper than an async scan.
  int found = WiFi.scanNetworks(false, false);
  int reported = 0;
  for (int i = 0; i < found; i++) {
    String ssid = WiFi.SSID(i);
    if (ssid.isEmpty()) continue;
    bool secured = WiFi.encryptionType(i) != WIFI_AUTH_OPEN;
    String line = "{\"t\":\"ap\",\"ssid\":\"" + jsonEscape(ssid) +
                  "\",\"rssi\":" + String(WiFi.RSSI(i)) +
                  ",\"sec\":" + String(secured ? 1 : 0) + "}";
    sendLine(line);
    reported++;
  }
  WiFi.scanDelete();
  Serial.printf("[INFO] scan returned %d networks\n", reported);
  sendLine("{\"t\":\"scanDone\",\"n\":" + String(reported) + "}");
}

void startConnect() {
  credentialsWanted = false;
  WiFi.disconnect(false, false);
  WiFi.begin(pendingSsid, pendingPass);
  state = CONNECTING;
  connectStartedAt = millis();
  Serial.printf("[INFO] connecting to \"%s\"...\n", pendingSsid);
  sendLine("{\"t\":\"connecting\",\"ssid\":\"" + jsonEscape(String(pendingSsid)) +
           "\"}");
}

void failConnect(unsigned long nowMs) {
  const char *code = failureCode(WiFi.status());
  Serial.printf("[WARN] connect failed (%s)\n", code);
  sendLine("{\"t\":\"fail\",\"code\":\"" + String(code) + "\"}");
  WiFi.disconnect(false, false);
  state = WINDOW;
  // A fresh, shorter window lets the page correct the password without asking
  // the user to pick the device again.
  windowStartedAt = nowMs;
  windowLengthMs = kRetryWindowMs;
}

// ── BLE ─────────────────────────────────────────────────────

void dispatchFrame() {
  frame[frameLen] = '\0';
  if (frameLen == 0) return;

  if (strstr(frame, "\"t\":\"scan\"") != nullptr) {
    scanWanted = true;
    return;
  }
  if (strstr(frame, "\"t\":\"set\"") == nullptr) return;

  char ssid[33] = {0};
  char pass[65] = {0};
  if (!jsonField(frame, "ssid", ssid, sizeof(ssid)) || ssid[0] == '\0') {
    badRequestWanted = true;
    return;
  }
  jsonField(frame, "pass", pass, sizeof(pass));
  strlcpy(pendingSsid, ssid, sizeof(pendingSsid));
  strlcpy(pendingPass, pass, sizeof(pendingPass));
  credentialsWanted = true;
}

class ProvServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer * /*server*/) override {
    Serial.println("[INFO] phone connected to BLE");
  }

  // The peer address separates a real phone from a stale link left behind by a
  // previous page, and it is the only way to tell them apart on the bench.
  void onConnect(BLEServer * /*server*/, esp_ble_gatts_cb_param_t *param) override {
    const uint8_t *a = param->connect.remote_bda;
    Serial.printf("[INFO] peer %02X:%02X:%02X:%02X:%02X:%02X\n", a[0], a[1], a[2],
                  a[3], a[4], a[5]);
  }

  void onDisconnect(BLEServer *server) override {
    Serial.println("[INFO] phone disconnected from BLE");
    // Chrome drops the link whenever the tab closes or the phone sleeps. The
    // window stays open and resumes advertising, so a retry needs no button.
    if (state == WINDOW) server->startAdvertising();
  }
};

class ProvCccdCallbacks : public BLEDescriptorCallbacks {
  void onWrite(BLEDescriptor *) override {
    Serial.println("[INFO] notifications enabled by the page");
  }
};

class InfoReadCallbacks : public BLECharacteristicCallbacks {
  void onRead(BLECharacteristic *) override {
    Serial.println("[INFO] info read by the page");
  }
};

class ProvWriteCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *characteristic) override {
    std::string chunk = characteristic->getValue();
    // Length only: this is the one place where the page's progress is visible
    // when a connection succeeds but the reply never comes back.
    Serial.printf("[INFO] prov rx %u B\n", (unsigned)chunk.size());
    for (char c : chunk) {
      if (c == '\n') {
        dispatchFrame();
        frameLen = 0;
      } else if (frameLen < kMaxFrame) {
        frame[frameLen++] = c;
      } else {
        frameLen = 0;  // a frame that no longer fits is dropped whole
        badRequestWanted = true;
      }
    }
  }
};

ProvServerCallbacks serverCallbacks;
ProvWriteCallbacks writeCallbacks;
InfoReadCallbacks infoReadCallbacks;
ProvCccdCallbacks cccdCallbacks;

void openWindow() {
  state = WINDOW;
  windowStartedAt = millis();
  windowLengthMs = kWindowMs;
  subscribed = false;
  lastHintAt = windowStartedAt;

  if (server == nullptr) {
    BLEDevice::init(deviceId);

    // No bonding. A phone that kept a bond reconnects on its own within ten
    // seconds of every boot, and the board's single connection is then held by
    // the operating system while the page waits for a link it cannot get. The
    // board has nothing to protect behind pairing: the password only travels
    // inwards, over a link the user opened on purpose.
    BLESecurity *security = new BLESecurity();
    security->setAuthenticationMode(ESP_LE_AUTH_NO_BOND);
    security->setCapability(ESP_IO_CAP_NONE);
    security->setKeySize(16);

    server = BLEDevice::createServer();
    server->setCallbacks(&serverCallbacks);

    BLEService *service = server->createService(kServiceUuid);

    BLECharacteristic *info =
        service->createCharacteristic(kInfoUuid, BLECharacteristic::PROPERTY_READ);
    String payload = infoPayload();
    info->setValue((uint8_t *)payload.c_str(), payload.length());
    info->setCallbacks(&infoReadCallbacks);

    provChar = service->createCharacteristic(
        kProvUuid,
        BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_NOTIFY);
    // Without the 0x2902 descriptor Chrome cannot enable notifications, and
    // every reply would be dropped by the stack.
    BLE2902 *cccd = new BLE2902();
    cccd->setCallbacks(&cccdCallbacks);
    provChar->addDescriptor(cccd);
    provChar->setCallbacks(&writeCallbacks);

    service->start();

    BLEAdvertising *advertising = BLEDevice::getAdvertising();
    advertising->addServiceUUID(kServiceUuid);
    advertising->setScanResponse(true);
    advertising->start();
  } else {
    server->getAdvertising()->start();
  }

  Serial.printf("[INFO] BLE provisioning window open: %s (%lu s)\n", deviceId,
                kWindowMs / 1000);
  Serial.println("[INFO] Dashboard > Perangkat > Siapkan jaringan.");
  Serial.println("[INFO] Or type \"prov\" + Enter here to reopen it later.");
}

void closeWindow() {
  state = IDLE;
  scanWanted = false;
  credentialsWanted = false;
  badRequestWanted = false;
  frameLen = 0;

  if (server == nullptr) return;
  server->getAdvertising()->stop();
  BLEDevice::deinit(true);
  server = nullptr;
  provChar = nullptr;
  Serial.printf("[INFO] BLE released (free heap %u bytes)\n",
                (unsigned)ESP.getFreeHeap());
}

/**
 * Hold five seconds, then release. The reboot waits for the release on
 * purpose: a reset while GPIO0 is still low lands in the ROM download mode,
 * which would look like the button breaking the board.
 */
void watchButton(unsigned long nowMs) {
  bool down = digitalRead(PIN_SYNC_BUTTON) == LOW;

  if (!down) {
    bool ready = holdReached;
    holdTracking = false;
    holdReached = false;
    if (ready) bleProvision::requestProvisioning();
    return;
  }

  if (!holdTracking) {
    holdTracking = true;
    holdStartMs = nowMs;
    return;
  }

  if (!holdReached && nowMs - holdStartMs >= kHoldMs) {
    holdReached = true;
    Serial.println("[INFO] Button held: release it to reopen provisioning");
  }
}

}  // namespace

namespace bleProvision {

/**
 * Writes the one-shot flag and restarts, so the next boot opens the window
 * without waiting on a saved network. Called from the long BOOT press and from
 * the `prov` line typed in the serial monitor.
 */
void requestProvisioning() {
  Preferences prefs;
  prefs.begin("insole", false);
  prefs.putBool("force", true);
  prefs.end();
  Serial.println("[INFO] Rebooting into the BLE provisioning window");
  delay(200);
  ESP.restart();
}

void begin(const char *id, const char *version) {
  deviceId = id;
  fwVersion = version;

  Preferences prefs;
  prefs.begin("insole", false);
  bool forced = prefs.getBool("force", false);
  // One-shot: if provisioning is abandoned, the next boot falls back to the
  // saved network instead of trapping the device in the window.
  if (forced) prefs.remove("force");
  prefs.end();

  WiFi.mode(WIFI_STA);

  bool stored = false;
  if (!forced) {
    wifi_config_t config = {};
    if (esp_wifi_get_config(WIFI_IF_STA, &config) == ESP_OK) {
      stored = config.sta.ssid[0] != '\0';
    }
  }

  if (forced) {
    Serial.println("[INFO] Provisioning requested: saved network skipped");
  } else if (!stored) {
    Serial.println("[INFO] No saved network");
  }

  if (stored) {
    Serial.println("[INFO] WiFi connecting...");
    WiFi.begin();
    unsigned long startedAt = millis();
    while (millis() - startedAt < kSavedNetworkWaitMs) {
      if (WiFi.status() == WL_CONNECTED) break;
      delay(100);
    }
    if (WiFi.status() == WL_CONNECTED) {
      Serial.printf("[INFO] WiFi connected: %s\n",
                    WiFi.localIP().toString().c_str());
      Serial.println("[INFO] Type \"prov\" + Enter to reopen the BLE setup window.");
      return;
    }
    Serial.printf("[WARN] saved network did not answer in %lu s\n",
                  kSavedNetworkWaitMs / 1000);
  }

  openWindow();
}

bool active() { return state != IDLE; }

void poll(unsigned long nowMs) {
  switch (state) {
    case IDLE:
      watchButton(nowMs);
      break;

    case WINDOW:
      if (badRequestWanted) {
        badRequestWanted = false;
        sendLine("{\"t\":\"fail\",\"code\":\"badreq\"}");
      }
      if (scanWanted) {
        scanWanted = false;
        runScan();
      }
      if (credentialsWanted) {
        startConnect();
        break;
      }
      if (nowMs - windowStartedAt >= windowLengthMs) {
        Serial.println("[WARN] provisioning window expired, BLE released");
        closeWindow();
        break;
      }
      if (nowMs - lastHintAt >= kHintMs) {
        lastHintAt = nowMs;
        unsigned long left = (windowLengthMs - (nowMs - windowStartedAt)) / 1000;
        Serial.printf("[INFO] BLE window open, %lu s left\n", left);
      }
      break;

    case CONNECTING:
      if (WiFi.status() == WL_CONNECTED) {
        String ip = WiFi.localIP().toString();
        Serial.printf("[INFO] WiFi connected: %s\n", ip.c_str());
        // Three copies of the one frame the page must not miss. A single
        // notification is dropped often enough on Android that the page reads
        // it as a failed setup, and once the board releases Bluetooth there is
        // no link left to ask again on.
        for (uint8_t i = 0; i < 3; i++) {
          sendLine("{\"t\":\"ok\",\"ip\":\"" + ip + "\"}");
          delay(150);
        }
        Serial.println("[INFO] ok sent 3 times, releasing BLE");
        delay(1200);
        closeWindow();
        break;
      }
      if (nowMs - connectStartedAt >= kConnectWaitMs) {
        failConnect(nowMs);
      }
      break;
  }
}

}  // namespace bleProvision
