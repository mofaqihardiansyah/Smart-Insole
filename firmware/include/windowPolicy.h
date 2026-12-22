/**
 * windowPolicy.h — cakupan jendela 1 detik.
 *
 * Jendela ditutup tiap detik berdasarkan waktu, bukan berdasarkan jumlah
 * sampel. Saat push TLS memblokir loop, jendela tetap ditutup dengan beberapa
 * sampel saja, sehingga `peak` dan `sustained` dihitung dari data yang tidak
 * lengkap. Fungsi di sini menetapkan satu aturan: jendela yang cakupannya di
 * bawah batas tidak diunggah dan tidak memajukan durasi.
 *
 * Dipisah ke header supaya bisa diuji native; `closeSecond()` di main.cpp
 * adalah fungsi `static` yang tidak terjangkau uji host.
 */

#ifndef WINDOW_POLICY_H
#define WINDOW_POLICY_H

#include <stdint.h>

// Nominal 200 Hz selama satu detik. Batas 150 memberi ruang untuk jitter
// penjadwalan tanpa menerima jendela yang benar-benar terpotong.
static const uint16_t WINDOW_MIN_SAMPLES = 150;

// Cakupan jendela dianggap memadai bila jumlah sampel mencapai batas.
inline bool windowCovered(uint16_t samples) {
  return samples >= WINDOW_MIN_SAMPLES;
}

#endif  // WINDOW_POLICY_H
