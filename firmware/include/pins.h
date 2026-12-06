// ============================================================
// pins.h — PETA PIN PERANGKAT (Smart Insole, 5 sensor per kaki)
// ============================================================
// Berkas ini SENGAJA tidak berada di config.h. config.h memuat kredensial
// (host Firebase, token) dan di-ignore git; peta pin bukan rahasia dan harus
// ikut versi kode, supaya rangkaian dan firmware tidak bisa berbeda tanpa
// terlihat di diff.
//
// Semua pin sensor berada di ADC1. ADC2 tidak bisa dipakai selama WiFi aktif,
// jadi pin ADC2 tidak boleh muncul di sini.
//
//   S1 Hallux  GPIO32  ADC1_CH4
//   S2 MT1     GPIO33  ADC1_CH5
//   S3 MT3     GPIO34  ADC1_CH6   (input-only)
//   S4 MT5     GPIO35  ADC1_CH7   (input-only)
//   S5 Tumit   GPIO36  ADC1_CH0   (VP, input-only)
//   Baterai    GPIO39  ADC1_CH3   (VN, input-only) — pembagi 10k/10k
//   Buzzer     GPIO27
//   Tombol     GPIO0   (tombol BOOT di board dev)
//
// GPIO34-36 tidak punya pull-up internal; tidak dibutuhkan karena FSR dibaca
// sebagai pembagi tegangan, bukan sebagai saklar.
// ============================================================
#pragma once

#include <stdint.h>

// ---------- Sensor tekanan ----------
#define PIN_FSR_HALLUX 32  // S1
#define PIN_FSR_MT1 33     // S2
#define PIN_FSR_MT3 34     // S3
#define PIN_FSR_MT5 35     // S4
#define PIN_FSR_HEEL 36    // S5

// ---------- aktuator & tombol ----------
#define PIN_ALARM 27       // buzzer aktif, + ke GPIO, − ke GND
#define PIN_SYNC_BUTTON 0  // BOOT; ditahan saat boot = buka portal WiFi

// ---------- baterai ----------
// LiPo 3.7 V -> pembagi 10k/10k -> GPIO39. 4,2 V menjadi 2,10 V, 3,3 V menjadi
// 1,65 V; arus 210 uA. GPIO39 satu-satunya pin ADC1 yang masih bebas.
//
// BATTERY_SENSE_ENABLED = 0 selama pembagi belum disolder. Tanpa pembagi, pin
// melayang dan firmware akan mengirim persentase karangan; dashboard lebih baik
// menampilkan "tidak tersedia" daripada angka palsu. Ubah ke 1 setelah divider
// terpasang dan terukur.
#define PIN_BATTERY 39
#define BATTERY_DIVIDER 2.0f
#define BATTERY_SENSE_ENABLED 0

// ---------- Urutan kanal ----------
// Urutan ini adalah urutan paket dan urutan kolom di dashboard:
// hallux, MT1, MT3, MT5, tumit. Jangan diubah tanpa mengubah
// web-dashboard/src/types/insole.ts.
#define SENSOR_COUNT 5

inline constexpr uint8_t PIN_FSR[SENSOR_COUNT] = {
    PIN_FSR_HALLUX, PIN_FSR_MT1, PIN_FSR_MT3, PIN_FSR_MT5, PIN_FSR_HEEL};

// Nama pendek untuk log serial; urutannya sama dengan PIN_FSR.
inline constexpr const char *SENSOR_LABEL[SENSOR_COUNT] = {"S1", "S2", "S3",
                                                          "S4", "S5"};
