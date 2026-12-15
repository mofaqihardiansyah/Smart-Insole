// bleProvision.h — penyiapan Wi-Fi lewat BLE
//
// Alat ini tidak punya layar atau papan tombol, jadi jaringan diserahkan dari
// dashboard (Chrome/Edge di Android atau desktop) alih-alih lewat portal
// access point. Jendela penyiapan terbuka saat jaringan tersimpan tidak
// menjawab ketika boot, saat tombol ditahan lima detik lalu dilepas ketika alat
// sedang berjalan, atau saat baris `prov` diketik di monitor serial (tombol di
// dalam kotak sering tidak terjangkau lagi).
//
// BLE selalu dilepas sebelum Firebase membuka sesi TLS, sehingga keduanya
// tidak pernah berebut heap.
#pragma once

#include <Arduino.h>

namespace bleProvision {

/**
 * Menyambung ke jaringan tersimpan, atau membuka jendela penyiapan bila belum
 * ada jaringan, jaringan tidak menjawab, atau boot sebelumnya meminta
 * penyiapan ulang. Dipanggil sekali dari setup(); menunggu paling lama 15 detik.
 */
void begin(const char *deviceId, const char *fwVersion);

/** True selama jendela terbuka: mengiklankan, memindai, atau menyambung. */
bool active();

/**
 * Memajukan jendela, memantau tombol, dan membaca perintah serial. Dipanggil
 * dari loop(); tidak pernah menahan lebih dari satu percobaan sambung Wi-Fi.
 */
void poll(unsigned long nowMs);

}  // namespace bleProvision
