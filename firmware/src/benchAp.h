// benchAp.h — mode bench mandiri lewat access point dan browser
//
// Hanya ikut dikompilasi saat BENCH_AP didefinisikan (environment
// esp32_bench). Board membuka access point sendiri, menyajikan halaman monitor
// kecil, dan menampilkan lima kanal (raw ADC + kPa) sekitar 10 Hz. Tidak ada
// BLE, Wi-Fi station, Firebase, atau TLS, jadi tidak ada provisioning dan tidak
// ada push yang menahan loop. Dipakai untuk menguji sensor tanpa kabel USB;
// setelah selesai, flash kembali firmware normal (esp32dev / esp32_kanan).
#pragma once

#include <Arduino.h>
#include <WebServer.h>
#include <WiFi.h>
#include <esp_mac.h>

#include "fsrConversion.h"
#include "pins.h"

namespace benchAp {

static const uint32_t kSampleIntervalUs = 5000;  // 200 Hz, sama dengan firmware normal
static const char *kApPassword = "insolebench";

static WebServer server(80);
static uint16_t latestRaw[SENSOR_COUNT] = {0, 0, 0, 0, 0};
static float latestKpa[SENSOR_COUNT] = {0, 0, 0, 0, 0};
static bool latestSat[SENSOR_COUNT] = {false, false, false, false, false};
static uint32_t lastSampleUs = 0;
static uint32_t lastHzMs = 0;
static uint32_t sampleCount = 0;
static uint32_t sampleHz = 0;
static char apSsid[32] = "insole-bench";

static const char kPageHtml[] PROGMEM = R"rawliteral(<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Monitor Bench Insole</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0f172a;color:#e2e8f0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:760px;margin:0 auto;padding:20px 16px 32px}
h1{font-size:1.35rem;line-height:1.3;margin:0}
.sub{color:#94a3b8;font-size:.9rem;margin-top:4px}
.status{display:inline-block;margin-top:14px;padding:6px 10px;border-radius:999px;border:1px solid #475569;font-size:.82rem;color:#cbd5e1}
.status.ok{color:#86efac;border-color:#166534;background:#052e16}
.status.bad{color:#fca5a5;border-color:#991b1b;background:#450a0a}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:18px}
.card{background:#1e293b;border:1px solid #334155;border-radius:14px;padding:14px}
.name{font-weight:600;font-size:.95rem;color:#cbd5e1}
.kpa{font-size:1.6rem;font-weight:700;margin:6px 0 2px;font-variant-numeric:tabular-nums}
.unit{font-size:.82rem;font-weight:400;color:#94a3b8}
.raw{font-size:.78rem;color:#94a3b8;font-variant-numeric:tabular-nums}
.bar{height:8px;border-radius:999px;background:#0f172a;overflow:hidden;margin-top:10px}
.fill{height:100%;width:0;background:#38bdf8;transition:width .08s linear}
.card.warn .fill{background:#f59e0b}
.card.warn .kpa{color:#fbbf24}
footer{color:#64748b;font-size:.78rem;line-height:1.5;margin-top:20px}
</style>
</head>
<body>
<main>
<h1>Monitor Bench Insole</h1>
<div class="sub">Data langsung dari sensor, tanpa Firebase dan tanpa USB.</div>
<div id="status" class="status" role="status">Menunggu data...</div>
<div class="grid">
<article class="card" data-i="0"><div class="name">Hallux</div><div class="kpa"><span class="v">0.0</span> <span class="unit">kPa</span></div><div class="raw">raw 0</div><div class="bar"><div class="fill"></div></div></article>
<article class="card" data-i="1"><div class="name">MT1</div><div class="kpa"><span class="v">0.0</span> <span class="unit">kPa</span></div><div class="raw">raw 0</div><div class="bar"><div class="fill"></div></div></article>
<article class="card" data-i="2"><div class="name">MT3</div><div class="kpa"><span class="v">0.0</span> <span class="unit">kPa</span></div><div class="raw">raw 0</div><div class="bar"><div class="fill"></div></div></article>
<article class="card" data-i="3"><div class="name">MT5</div><div class="kpa"><span class="v">0.0</span> <span class="unit">kPa</span></div><div class="raw">raw 0</div><div class="bar"><div class="fill"></div></div></article>
<article class="card" data-i="4"><div class="name">Tumit</div><div class="kpa"><span class="v">0.0</span> <span class="unit">kPa</span></div><div class="raw">raw 0</div><div class="bar"><div class="fill"></div></div></article>
</div>
<footer>Sampling 200 Hz, tampilan sekitar 10 Hz. Nilai mentah ADC 12-bit (0-4095) dan kPa memakai konversi yang sama dengan firmware normal. mV dihitung linier dari raw (3300/4095); analogReadMilliVolts tidak dipakai karena memberi offset 142 mV saat tanpa beban. Label SAT berarti sampel mentok batas lapor 3100 mV. RP_OHM, KPA_A, dan KPA_B di fsrConversion.h masih placeholder sampai kalibrasi. Ambang peringatan 45 kPa.</footer>
</main>
<script>
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
  var statusEl = document.getElementById('status');
  function apply(data) {
    cards.forEach(function (card, i) {
      var kpa = Number(data.kpa[i]) || 0;
      var raw = Number(data.raw[i]) || 0;
      var sat = !!data.sat[i];
      card.querySelector('.v').textContent = kpa.toFixed(1);
      card.querySelector('.raw').textContent = 'raw ' + raw + (sat ? ' SAT' : '');
      var pct = Math.max(0, Math.min(100, (kpa / 348) * 100));
      card.querySelector('.fill').style.width = pct.toFixed(1) + '%';
      card.classList.toggle('warn', kpa >= 45 || sat);
    });
  }
  function poll() {
    fetch('/data', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        apply(data);
        statusEl.textContent = 'Terhubung, ' + data.hz + ' Hz sampling';
        statusEl.className = 'status ok';
      })
      .catch(function () {
        statusEl.textContent = 'Terputus dari board';
        statusEl.className = 'status bad';
      })
      .then(function () {
        setTimeout(poll, 100);
      });
  }
  poll();
})();
</script>
</body>
</html>
)rawliteral";

inline void handleRoot() {
  server.sendHeader("Cache-Control", "no-store");
  server.send_P(200, PSTR("text/html"), kPageHtml);
}

inline void handleData() {
  String json;
  json.reserve(240);
  json += "{\"t\":";
  json += millis();
  json += ",\"hz\":";
  json += sampleHz;
  json += ",\"raw\":[";
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    if (i > 0) json += ',';
    json += latestRaw[i];
  }
  json += "],\"kpa\":[";
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    if (i > 0) json += ',';
    json += String(latestKpa[i], 1);
  }
  json += "],\"sat\":[";
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    if (i > 0) json += ',';
    json += latestSat[i] ? "1" : "0";
  }
  json += "]}";
  server.sendHeader("Cache-Control", "no-store");
  server.send(200, PSTR("application/json"), json);
}

inline void begin() {
  Serial.begin(115200);
  delay(100);

  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);
  for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
    pinMode(PIN_FSR[i], INPUT);
  }

  WiFi.mode(WIFI_AP);
  uint8_t mac[6] = {0, 0, 0, 0, 0, 0};
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  snprintf(apSsid, sizeof(apSsid), "insole-bench-%02X%02X", mac[4], mac[5]);
  if (!WiFi.softAP(apSsid, kApPassword)) {
    Serial.println("[WARN] bench AP failed to start");
  }

  server.on("/", HTTP_GET, handleRoot);
  server.on("/data", HTTP_GET, handleData);
  server.begin();

  Serial.printf("[INFO] Bench AP: %s | password: %s\n", apSsid, kApPassword);
  Serial.printf("[INFO] Buka http://%s/ dari HP atau laptop yang tersambung ke AP itu.\n",
                WiFi.softAPIP().toString().c_str());
  Serial.println("[INFO] Mode bench: BLE, Wi-Fi station, dan Firebase tidak aktif.");

  lastSampleUs = micros();
  lastHzMs = millis();
}

inline void loop() {
  server.handleClient();

  uint32_t nowUs = micros();
  if (nowUs - lastSampleUs >= kSampleIntervalUs) {
    lastSampleUs += kSampleIntervalUs;
    if (nowUs - lastSampleUs > kSampleIntervalUs * 5) lastSampleUs = nowUs;
    for (uint8_t i = 0; i < SENSOR_COUNT; i++) {
      fsr::Reading reading = fsr::readFsr(i);
      latestRaw[i] = (uint16_t)reading.raw;
      latestKpa[i] = reading.kpa;
      latestSat[i] = reading.saturated;
    }
    sampleCount++;
  }

  uint32_t nowMs = millis();
  if (nowMs - lastHzMs >= 1000) {
    sampleHz = sampleCount;
    sampleCount = 0;
    lastHzMs = nowMs;
  }

  delay(1);
}

}  // namespace benchAp
