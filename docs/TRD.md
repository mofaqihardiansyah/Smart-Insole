# TRD - Technical Requirement Documentation

> Smart Insole IoT · Kebutuhan teknis sistem.
> Rujukan: [`PRD.md`](PRD.md), [`BSD.md`](BSD.md),
> [`guidebook.html`](guidebook.html), [`../DESIGN.md`](../DESIGN.md).

## 1. Ikhtisar arsitektur

```
[ 5x FSR ] → [ ESP32: inferensi RF + pencatatan insiden ] → [ Firebase RTDB ] → [ React Web ]
```

- Klasifikasi risiko dihitung di ESP32 (alarm lokal) dan di web (tampilan),
  memakai bobot model dan kontrak ambang yang identik.
- Tidak ada server aplikasi: ESP32 menulis langsung ke Firebase, web membaca.

## 2. Hardware

| Komponen | Spesifikasi |
| --- | --- |
| Mikrokontroler | ESP32-WROOM-32 (dual-core 240 MHz, ADC 12-bit) |
| Sensor | 5x FSR 402 per kaki (10 total): hallux, MT1, MT3, MT5, tumit |
| Power | LiPo 3.7V 600 mAh + TP4056 + step-up 5V |
| Alarm | Status Waspada di dashboard dan baris insiden di Realtime Database |
| Insole | Busa EVA 5 mm (dasar) + 2 mm (cover) |

Pin (`firmware/include/pins.h`): hallux GPIO 36 (ADC1_CH0 / VP), MT1 GPIO 34
(ADC1_CH6), MT3 GPIO 35 (ADC1_CH7), MT5 GPIO 32 (ADC1_CH4), tumit GPIO 33
(ADC1_CH5). Urutan pin mengikuti harness terpasang, bukan urutan nomor PCB;
urutan paket tetap anatomis. Gunakan ADC1 karena ADC2 konflik dengan Wi-Fi.
GPIO 34–36 input-only dan tidak punya pull-up internal; keduanya tidak
diperlukan untuk pembagi tegangan.

Lima titik dipilih karena ambang 45 kPa berasal dari tekanan puncak seluruh
telapak; tiga titik membuat area antara titik buta terhadap beban. Model tetap
menerima satu angka puncak (`max` dari kelima titik) sehingga kontrak dua input
tidak berubah. Konsekuensi yang harus diukur ulang: `max` dari lima titik selalu
≥ `max` dari tiga titik, jadi distribusi puncak bergeser naik dan ambang
perangkat perlu diukur ulang pada subjek sebenarnya.

## 3. Firmware

- Bahasa C++17, PlatformIO, dependensi `WiFi.h`, `BLE` (Bluedroid, bawaan
  framework) dan `Firebase_ESP_Client`.
- Sampling berkelanjutan 200 Hz (5 ms) pada kelima kanal, dengan filter
  median-of-3 per pembacaan. Setiap detik, nilai yang dikirim per titik adalah
  **puncak** dari 200 sampel detik itu; rata-rata tidak dikirim. Gelombang 200 Hz
  tidak pernah keluar dari perangkat.
- Partisi `huge_app.csv` (3 MB) karena aplikasi melewati 1.25 MB setelah
  penyiapan jaringan dan Firebase ditambahkan.
- Durasi tumpuan di atas ambang dilaporkan sebagai fitur model, bukan penentu
  tingkat.
- Inferensi `RandomForest` dua kelas tanpa dependensi: tingkat ditentukan
  kontrak `peak >= 45 kPa`, suara pohon hanya menempatkan skor di dalam pita
  tingkat itu.
- Insiden: dibuka saat status Waspada (puncak, durasi, skor), ditutup saat kembali Aman.
- Provisioning Wi-Fi lewat BLE, tanpa portal access point. Jendela penyiapan
  terbuka lima menit saat alat menyala tanpa kredensial tersimpan, saat jaringan
  tersimpan tidak menjawab dalam 15 s, atau saat tombol BOOT ditahan 5 s lalu
  dilepas. Dashboard (Web Bluetooth) membaca daftar jaringan hasil pindai alat
  dan mengirim SSID/password lewat satu karakteristik GATT; kredensial disimpan
  di NVS, jadi alat terkirim tidak perlu di-flash ulang untuk pindah jaringan.
  BLE dilepas sebelum Firebase membuka sesi TLS, dan sampling tetap berjalan
  selama jendela terbuka.
- Push Firebase tiap detik, hanya bila terkonfigurasi, Wi-Fi tersambung, dan
  jam NTP masuk akal.
- Model ter-ekspor dari `models/rf-model.json` ke
  `firmware/include/rf-model-data.h`.

## 4. Cloud dan backend

- Firebase Realtime Database sebagai satu-satunya backend.
- Firebase Authentication untuk akun, verifikasi email, dan reset kata sandi.
- Skema lengkap dan aturan keamanan: lihat [`BSD.md`](BSD.md).
- Kredensial web bersifat public by design; proteksi lewat rules.

## 5. Frontend web

- React 18 + Vite 5 + TypeScript (strict) + Tailwind CSS 3.
- State: `InsoleContext` (pembacaan, risiko, sumber data), `UserContext`
  (listener auth tunggal).
- Layanan: `firebaseConfig.ts`, `firebaseRealtime.ts`.
- Inferensi: `src/utils/randomForestRisk.ts` (satu sumber kebenaran).
- Visualisasi: SVG/Canvas (`PlantarHeatmap`, `TelemetryChart`, `TrendChart`).
- Notifikasi: Web Notification API + Web Audio API.
- Pengujian: Vitest, kolokasi `*.test.*`.

## 6. Kontrak data

Paket JSON per agregat detik dengan field: `deviceId`, `timestamp`, lima field
titik `s1_hallux_kpa`, `s2_mt1_kpa`, `s3_mt3_kpa`, `s4_mt5_kpa`, `s5_heel_kpa`,
tiga field turunan `forefoot_kpa` (`max` S1–S4), `heel_kpa` (= S5) dan
`peak_kpa` (`max` kelima titik), lalu `sustained_duration_sec`, `risk_score`,
`risk_status` (`safe` atau `warning`), `battery_percent` (opsional). Setiap
field bertipe `unknown` di web dan di-koersi defensif. Paket lama tiga region
tetap diterima: `forefoot_kpa` dipetakan ke MT3 dan `heel_kpa` ke tumit, sedangkan
`midfoot_kpa` dibuang. Nilai `risk_status` lama `danger` dipetakan ke `warning`.
Rincian di [`BSD.md`](BSD.md) dan `web-dashboard/src/types/insole.ts`.

## 7. Deployment model Random Forest

- Pelatihan: `scripts/prepare-dataset.py` lalu `scripts/train-model.js`.
- Data: 135 pasien DFN-DS, 81.000 sampel; seluruhnya data latih. Data uji
  eksternal adalah subjek diabetes baru yang direkam sendiri.
- Label: `warning` bila tekanan puncak ≥ 45 kPa (persentil ke-95 DFN-DS),
  `safe` bila di bawahnya. Durasi tidak mengubah label.
- Validasi: 5 lipatan berkelompok per pasien; tiga skema (aturan murni, RF
  berbobot kelas, RF + SMOTE) dijalankan pada lipatan identik; SMOTE hanya di
  sisi latih.
- Model: 20 pohon, kedalaman maksimum 8, minSamples 4, Gini impurity.
- Ekspor: `scripts/export-model-cpp.js` menghasilkan header C++ dan salinan
  JSON web; daun menyimpan hitungan `uint32_t` karena SMOTE melampaui
  `uint16_t`.
- Kontrak: `peak >= 45 kPa → warning`, diterapkan dua arah di web
  (`randomForestRisk.ts`) dan firmware (`RandomForest.cpp`); pita skor aman
  0–47, waspada 48–74. Ambang tidak dapat dikonfigurasi klien.
- Paket bukti: `node scripts/evidence.js` menulis
  `docs/evidence/metrics.json` dan laporan HTML dari protokol yang sama.
- Sinkronisasi model web dan repo dijaga oleh `rf-modelSync.test.js`.

## 8. Kebutuhan non-fungsional

| Aspek | Ketentuan |
| --- | --- |
| Kinerja | Sampel 200 Hz, agregat 1 Hz; push Firebase 1/detik; client inference tanpa server |
| Keandalan | Alarm lokal tidak bergantung Wi-Fi; push gagal dicoba ulang siklus berikutnya |
| Keamanan | `config.h` dan `.env.local` tidak di-commit; rules menolak baca/tulis default |
| Privasi | Pembacaan terikat perangkat yang dipasangkan ke akun |
| Aksesibilitas | Kontras terukur, target 44px, risiko lewat ikon + teks + warna, `aria-live` hanya untuk perubahan level |
| Kompatibilitas | Browser modern Android/iOS/desktop; HTTPS atau localhost untuk notifikasi |
| Internasionalisasi | Permukaan terkirim hanya Indonesia (`LANG-01`) |

## 9. Ketergantungan dan toolchain

- Node v26, npm; build dan uji di `web-dashboard/`.
- Python 3 untuk persiapan dan validasi dataset.
- PlatformIO untuk firmware (`~/.venvs/platformio/bin/pio` bila tidak di PATH).
- Tanpa backend server tambahan.

## 10. Gate verifikasi

```bash
# Web
cd web-dashboard && npm test && npm run typecheck && npm run build

# Firmware
pio test -e native    # bila PlatformIO absen: lewati dan sebutkan
```
