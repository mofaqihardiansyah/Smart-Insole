// fsrConversion.h — konversi FSR 402 dari ADC ke kPa
//
// Satu jalur untuk firmware normal (main.cpp) dan mode bench (benchAp.h),
// supaya keduanya tidak bisa berbeda tafsir untuk sampel yang sama.
//
// Satu sampel dibaca sekali sebagai kode ADC 12-bit, lalu diterjemahkan linier
// ke milivolt. analogReadMilliVolts tidak dipakai: kurva kalibrasi eFuse
// memberi 142 mV pada kode 0, sehingga sensor tanpa beban terbaca 0,2 kPa dan
// raw/mV bisa saling bertentangan. Nilai absolutnya bergeser beberapa persen,
// tetapi RP_OHM dan KPA_A/KPA_B memang harus dikalibrasi, jadi konsistensi
// lebih berguna daripada offset hantu.
//
// RP_OHM, KPA_A, dan KPA_B masih placeholder: ganti RP_OHM dengan hasil ukur
// multimeter, lalu kalibrasi KPA_A/KPA_B per kanal dengan dua beban diketahui.
#pragma once

#include <Arduino.h>
#include <math.h>

#include "pins.h"

namespace fsr {

// Pull-down terpasang: 10k || 1k = 909 ohm. Ganti dengan hasil ukur
// multimeter bila nilainya berbeda.
static const float RP_OHM = 909.0f;

// Placeholder dari saran konsultasi; belum terkalibrasi per kanal.
static const float KPA_A[SENSOR_COUNT] = {1.0f, 1.0f, 1.0f, 1.0f, 1.0f};
static const float KPA_B[SENSOR_COUNT] = {1.2f, 1.2f, 1.2f, 1.2f, 1.2f};

static const float ADC_FULL_SCALE_MV = 3300.0f;
static const float ADC_MAX_CODE = 4095.0f;
static const float MV_PER_CODE = ADC_FULL_SCALE_MV / ADC_MAX_CODE;
static const float MV_DEADBAND = 30.0f;
// Batas pelaporan, bukan batas fisik. Di atas ini hambatan FSR mendekati nol
// dan gaya hasil rumus meledak tanpa arti; sampel seperti itu ditandai
// saturated supaya tidak terbaca sebagai pengukuran biasa.
static const float MV_CEILING = 3100.0f;
static const int SAT_RAW = (int)(MV_CEILING / MV_PER_CODE);
static const float AREA_M2 = 1.267e-4f;  // 1,267 cm^2

static inline int median3Int(int a, int b, int c) {
  if (a > b) {
    int t = a;
    a = b;
    b = t;
  }
  if (b > c) {
    int t = b;
    b = c;
    c = t;
  }
  if (a > b) {
    int t = a;
    a = b;
    b = t;
  }
  return b;
}

// Raw ADC for open-lead detection and serial dumps. Median-of-3 rejects a
// single spike without adding lag; one read per sample keeps the 200 Hz tick
// affordable.
static inline int readFsrRaw(uint8_t pin) {
  return median3Int(analogRead(pin), analogRead(pin), analogRead(pin));
}

static inline float kpaFromMv(uint8_t ch, float mv) {
  if (ch >= SENSOR_COUNT || mv < MV_DEADBAND) return 0.0f;
  float capped = (mv > MV_CEILING) ? MV_CEILING : mv;
  float rf = RP_OHM * (ADC_FULL_SCALE_MV / capped - 1.0f);
  if (!(rf > 0.0f)) return 0.0f;
  float newton = KPA_A[ch] * powf(1000.0f / rf, KPA_B[ch]);
  if (!(newton > 0.0f)) return 0.0f;
  return newton / AREA_M2 / 1000.0f;
}

struct Reading {
  int raw;
  float mv;
  float kpa;
  bool saturated;  // kPa dijepit di MV_CEILING, bukan hasil pengukuran
};

static inline Reading readFsr(uint8_t ch) {
  Reading r;
  r.raw = readFsrRaw(PIN_FSR[ch]);
  r.mv = (float)r.raw * MV_PER_CODE;
  r.saturated = r.raw >= SAT_RAW;
  r.kpa = kpaFromMv(ch, r.mv);
  return r;
}

}  // namespace fsr
