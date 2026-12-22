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
// Alokasi di bawah mengikuti harness yang benar-benar terpasang (bukan urutan
// nomor pin di PCB): FSR common disambung ke 3V3, titik tengah tiap FSR ke satu
// pin ADC1, lalu resistor 10k ke GND.
//
//   S1 Hallux  GPIO36  ADC1_CH0   (VP, input-only)
//   S2 MT1     GPIO34  ADC1_CH6   (input-only)
//   S3 MT3     GPIO35  ADC1_CH7   (input-only)
//   S4 MT5     GPIO32  ADC1_CH4
//   S5 Tumit   GPIO33  ADC1_CH5
//   Baterai    GPIO39  ADC1_CH3   (VN, input-only) — pembagi 10k/10k
//   Tombol     GPIO0   (tombol BOOT di board dev)
//
// GPIO34-36 tidak punya pull-up internal; tidak dibutuhkan karena FSR dibaca
// sebagai pembagi tegangan, bukan sebagai saklar.
// ============================================================
#pragma once

#include <stdint.h>

// ---------- Sensor tekanan ----------
#define PIN_FSR_HALLUX 36  // S1, VP
#define PIN_FSR_MT1 34     // S2
#define PIN_FSR_MT3 35     // S3
#define PIN_FSR_MT5 32     // S4
#define PIN_FSR_HEEL 33    // S5

// ---------- tombol ----------
// BOOT. Tahan lima detik lalu lepas: alat restart dan membuka jendela
// penyiapan BLE. Jangan menahannya saat menyalakan alat, karena chip akan
// masuk mode unduh, bukan menjalankan firmware.
#define PIN_SYNC_BUTTON 0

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
// web-dashboard/src/types/insole.ts. Nomor pin di PIN_FSR[] tidak berurutan
// karena mengikuti harness terpasang; urutan nama tetap anatomis.
#define SENSOR_COUNT 5

// Insole-02 (esp32_kanan) memakai urutan harness yang berbeda: Hallux di
// GPIO32, MT1 di GPIO33, MT3 di GPIO35, MT5 di GPIO34, Tumit di GPIO36.
// Mapping ini hanya untuk board kanan; urutan default tetap dipakai board kiri.
#ifdef PIN_FSR_KANAN
inline constexpr uint8_t PIN_FSR[SENSOR_COUNT] = {
    PIN_FSR_MT5, PIN_FSR_HEEL, PIN_FSR_MT3, PIN_FSR_MT1, PIN_FSR_HALLUX};
#else
inline constexpr uint8_t PIN_FSR[SENSOR_COUNT] = {
    PIN_FSR_HALLUX, PIN_FSR_MT1, PIN_FSR_MT3, PIN_FSR_MT5, PIN_FSR_HEEL};
#endif

// Nama untuk log serial; urutannya sama dengan PIN_FSR. Log memakai nama
// anatomis, bukan nomor S1..S5, karena nomor itu sudah berarti kolom PCB
// dengan urutan terbalik (S1 Tumit sampai S5 Hallux) dan mudah tertukar saat
// membaca monitor.
inline constexpr const char *SENSOR_LABEL[SENSOR_COUNT] = {
    "Hallux", "MT1", "MT3", "MT5", "Tumit"};
