# TASK.md

Work ledger. The agent updates this after every completed task: add a Done
entry (date + short ref), move items through In progress, and keep Next to the
five nearest items. Cap: about 30 Done entries; older months collapse into one
summary line per month.

## Done

- **2026-12-22 — Label log anatomis dan perbaikan label SAT (working tree).**
  - `firmware/include/pins.h`: `SENSOR_LABEL` menjadi `Hallux, MT1, MT3, MT5,
    Tumit`; urutan `PIN_FSR` tidak berubah. Nomor S1..S5 hanya dipakai untuk
    kolom PCB (S1 Tumit sampai S5 Hallux) sehingga tidak lagi bentrok dengan
    log.
  - `firmware/src/main.cpp`: buffer baris per detik 200 → 240; legenda `diag`
    menyebut nama anatomi dan pemetaan kolom PCB; `secondSaturated` disalin ke
    `satThisSecond` sebelum reset di `closeSecond()` sehingga baris per detik
    mencetak `MT3=SAT/avg`, bukan angka kPa.
  - `docs/guidebook.html`: tabel 5.1 menambah kolom PCB, catatan nama anatomis,
    contoh `diag`/`SAT` diperbarui, tabel situs dan field turunan memakai nama
    anatomis.
  - Verifikasi: `pio run -e esp32dev -e esp32_kanan -e esp32_bench` SUCCESS;
    `pio test -e native` 19/19. Belum di-flash ke board.
  - Sisa: MT1 (GPIO34) belum terbaca, menunggu ukur D34 ke GND dan node S4 ke
    3V3; `window starved` belum diperbaiki.

- **2026-12-21 — Konversi FSR berbasis tegangan, rata-rata serial, dan format
  raw/diag baru (working tree).**
  - `firmware/include/fsrConversion.h` (baru): `RP_OHM` 909 Ω (10k || 1k),
    `KPA_A`/`KPA_B` per kanal (placeholder `{1}`/`{1.2}`), `readFsrRaw`
    median-of-3 (satu jalur baca), `mV = raw × 3300/4095`, `kpaFromMv` dengan
    `Rf = RP_OHM × (3300/mV − 1)`, luas aktif 1,267 cm², rentang 30–3100 mV,
    flag `saturated` mulai raw ≥ 3846 (mV di atas batas lapor 3100).
    `analogReadMilliVolts` dilepas karena memberi offset 142 mV pada kode 0
    (idle terbaca 0,2 kPa) dan menggandakan konversi ADC.
  - `firmware/src/main.cpp`: sampling 200 Hz memakai `fsr::readFsr`; puncak
    1 detik tetap sumber Firebase, rata-rata hanya di log serial; `raw`/`diag`
    mencetak `raw/mV/kPa` dan `SAT` untuk sampel mentok; baris per detik
    mencetak `S3=SAT/rata-rata` bila kanal menyentuh batas lapor.
    `ADC_OFFSET`/`ADC_TO_KPA` tidak lagi dipakai jalur FSR.
  - `firmware/src/benchAp.h`: memakai konversi yang sama, JSON `/data` menambah
    array `sat`, kartu menandai SAT, tidak menyertakan `config.h` lagi.
  - `docs/guidebook.html`: §5.2, §5.6, bench, dan troubleshooting diperbarui.
  - Uji board kiri 2026-12-21 (sebelum perubahan jalur baca): idle 0 raw /
    142 mV / 0,2 kPa; coverage bergantian 165 dan 90 Hz dengan `window starved`
    tiap detik kedua (push TLS menahan loop); S3 mentok 4095/3160 mV lebih awal
    dari kanal lain (dugaan pull-down S3 masih 10k, perlu ukur multimeter).
  - Verifikasi: `pio run -e esp32dev -e esp32_kanan -e esp32_bench` SUCCESS
    (flash normal 1.869.853 B / RAM 61.880 B; bench 943.909 B / RAM 48.248 B);
    `pio test -e native` 19/19. Belum di-flash dengan perubahan jalur baca.
  - Risiko: `RP_OHM` 909 dan `KPA_A`/`KPA_B` belum terkalibrasi; coverage 200 Hz
    dan hilangnya `window starved` perlu dicek ulang di board; Firebase tetap
    menerima 237,3 kPa untuk kanal yang mentok karena skema tidak berubah.

- **2026-12-20 — Bab VI dipindahkan ke Bab IV dan narasi CBA diselaraskan
  dengan screenshot (working tree, di luar repo).**
  - Berkas `Laporan_TA_Smart_Insole_Bab_VI.docx`: `6.1`–`6.3` menjadi
    `4.4`–`4.6` (`4.4.1`–`4.6.8`), Tabel `6.1`–`6.18` menjadi `4.8`–`4.25`,
    Gambar `6.1`–`6.10` menjadi `4.1`–`4.10`; heading Bab VI dihapus,
    Daftar Gambar/Tabel, rujukan dalam teks, dan `1.6` diperbarui.
  - `4.5.8`: teks kini menyajikan angka Step 4 Visual Paradigm apa adanya
    (manfaat tahunan `$503,00`, biaya tahun pertama `$1.500,00`, net benefit
    tahun pertama `−$997,00`, net benefit tahunan `$503,00`, ROI `33,53%`,
    payback `2,98 tahun`, `Recommended`) dan menjelaskan perbedaan akibat
    pemisah ribuan yang terbaca sebagai desimal; perhitungan manual
    `Rp3.500.000` vs `Rp1.500.000` (net `Rp2.000.000`, ROI `133,33%`,
    BCR `2,33`) tetap menjadi dasar kelayakan.
  - Verifikasi: 919 paragraf, 50 tabel, 50 gambar; tidak ada sisa rujukan
    `BAB VI`, `Tabel 6.x`, `Gambar 6.x`, atau `6.1`–`6.3`; PDF 119 halaman
    dirender dan halaman transisi `4.4`, `4.5.8`, serta Bab V diperiksa.
    Cadangan `.bak-restruktur.docx` tersimpan.

- **2026-12-20 — Urutan pin khusus insole-02 untuk `esp32_kanan` (working
  tree).**
  - `firmware/include/pins.h`: tambah array `PIN_FSR` alternatif di bawah
    flag `PIN_FSR_KANAN`; urutan board kanan menjadi Hallux GPIO32, MT1
    GPIO33, MT3 GPIO35, MT5 GPIO34, Tumit GPIO36. Urutan default board kiri
    tidak berubah.
  - `firmware/platformio.ini`: `esp32_kanan` mendapat
    `-DPIN_FSR_KANAN=1`.
  - `docs/guidebook.html` §5.1: catat urutan pin insole-02, cakupan flag,
    dan batasan `esp32_bench` yang masih memakai urutan default.
  - Verifikasi: `pio run -e esp32dev -e esp32_kanan` SUCCESS (flash
    1.866.549 B, RAM 61.848 B); `pio run -e esp32_bench` SUCCESS (flash
    940.609 B, RAM 48.236 B); `pio test -e native` 19/19; cek statis array
    default `S1=36, S2=34, S3=35, S4=32, S5=33` dan `esp32_kanan`
    `S1=32, S2=33, S3=35, S4=34, S5=36`. Perangkat belum di-flash ulang.
  - Sisa: flash `esp32_kanan` ke insole-02 lalu cek `diag` per titik; cek
    mapping insole-01 sebelum menyentuh urutan default; kanal Tumit yang
    jenuh perlu diperiksa terpisah.

- **2026-12-19 — Verifikasi email wajib, pesan UI dirapikan, dan token
  `--warm-dark` diperbaiki (working tree).**
  - `UserContext` dan `useAuth`: tambah `emailVerified` serta
    `refreshEmailVerification()` yang memuat ulang pengguna; `signOut`
    menerima hasil `void | Promise<void>`.
  - `App.tsx`: `ProtectedApp` mengalihkan akun yang belum terverifikasi ke
    `/verify-email` dari semua rute terlindungi termasuk `/admin`; halaman
    verifikasi dan keluar tetap dapat dijangkau.
  - `VerifyEmailPage.tsx`: tombol lewati dihapus; tersedia kirim ulang, periksa
    status, dan "Keluar dan gunakan akun lain". Tautan tidak valid membedakan
    pengguna yang masih masuk dan yang sudah keluar; footer masuk disembunyikan
    saat pengguna masih masuk.
  - `i18n.ts`: seluruh salinan Indonesia dan Inggris dirapikan untuk pengguna
    akhir, istilah internal (Firebase, Realtime Database, ESP32, firmware,
    board, administrator) hilang dari permukaan non-admin, klaim suara
    peringatan landing dikoreksi menjadi suara dasbor/peramban, dan pesan
    verifikasi email ditulis ulang. `i18n.test.js` menambah tes larangan istilah
    internal di luar konsol admin.
  - `index.css` dan `designTokens.test.js`: deklarasi `--warm-dark: 15 23 42;`
    memperbaiki permukaan gelap landing; tes baru memastikan setiap token warna
    Tailwind punya variabel CSS.
  - Tes diperbarui: `authEmail.test.tsx` memakai `useUser`, menguji keluar dan
    ganti akun serta tidak adanya tombol lewati; `App.test.tsx` menguji
    pengalihan 10 rute terlindungi untuk akun belum terverifikasi;
    `HistoryPage.test.tsx` dan `ProvisionPage.test.tsx` mengikuti salinan baru.
  - Verifikasi: `npm test` 57 file / 478 tes, `npm run typecheck`, dan
    `npm run build` lulus. Deploy produksi Vercel
    `dpl_BVMUztqJ9f9j5xMWLNhTYwKTu8Xq` aktif di
    `https://smart-insole.vercel.app`; `/`, `/verify-email`, dan `/history`
    HTTP 200, CSS produksi memuat `--warm-dark`, JS memuat salinan verifikasi
    baru.
  - Sisa: pastikan `smart-insole.vercel.app` terdaftar di Firebase
    Authentication Authorized domains, lalu uji tautan verifikasi nyata.
    Badan email verifikasi masih memakai template bawaan Firebase Console.

- **2026-12-19 — Pesan error dashboard membedakan akun belum terpasang,
  perangkat diam, dan kegagalan Firebase (working tree).**
  - `web-dashboard/src/utils/sourceError.ts`: helper `sourceErrorKind` dan
    `sourceErrorCopy` memetakan `sourceReason` menjadi tiga judul: akses
    perangkat ditolak (`permission_denied`), belum ada data
    (`no-device-data`), dan kegagalan koneksi Firebase.
  - `web-dashboard/src/utils/i18n.ts`: judul/isi `source.permissionTitle` dan
    `source.permissionBody` versi Indonesia dan Inggris; `source.errorBody`
    menyebut koneksi Firebase, bukan perangkat.
  - `DashboardPage`, `MonitoringPage`, `HistoryPage`, `DevicePage`, dan
    `SettingsPage` memakai helper itu untuk banner dan StatePanel error.
  - `web-dashboard/src/utils/sourceError.test.ts`: 3 tes pemetaan alasan.
  - `docs/guidebook.html`: baris "Data tidak tampil" di §12.3 menjelaskan
    arti ketiga pesan.
  - Verifikasi: `npm test` 57 file / 465 tes, `npm run typecheck`, dan
    `npm run build` lulus.
  - Temuan: akun di RTDB hanya 2 admin tanpa `users/<uid>/devices`; data
    terakhir masuk 13:28 (insole-01) dan 13:33 (insole-02), board sedang
    tidak mengirim. Perbaikan utama tetap pairing perangkat ke akun.

- **2026-12-19 — Deploy permanen dashboard ke Vercel (working tree).**
  - `web-dashboard/vercel.json`: build `npm run build`, output `dist`,
    rewrite SPA ke `/index.html`.
  - `.gitignore`: `.vercel/` diabaikan.
  - `docs/guidebook.html`: §9.4 menjelaskan Vercel CLI, URL
    `https://smart-insole.vercel.app`, domain kustom nanti, dan VM sebagai
    jalur cadangan. `READY.md`, `CHANGELOG.md`, dan `README.md` ikut
    memperbarui fakta deployment.
  - Deploy produksi via `npx --yes vercel --prod` (deployment
    `dpl_8zFkmn42EXD4kdCVLgbUF8YxAiHH`). Verifikasi HTTP 200 untuk `/`,
    `/history`, dan `/device/provision` dengan judul aplikasi dan HTTPS aktif.
  - Gate: `npm test` 56 file / 462 tes, `npm run typecheck`, `npm run build`
    lulus.
  - Sisa: tambahkan `smart-insole.vercel.app` ke Firebase Authentication
    Authorized domains, lalu uji login, notifikasi, dan provisioning di URL
    produksi.
  - Catatan: `vercel link` membuat `web-dashboard/.env.local` berisi
    `VERCEL_OIDC_TOKEN` (git-ignored) dan menghubungkan repo GitHub ke proyek
    Vercel secara otomatis.

- **2026-12-19 — Mode bench AP sementara untuk monitor tanpa USB (working
  tree).**
  - `firmware/platformio.ini`: env baru `esp32_bench` (extends `esp32dev`,
    flag `BENCH_AP`) supaya firmware produksi tidak berubah.
  - `firmware/src/benchAp.h`: access point `insole-bench-XXXX` (password
    `insolebench`), server HTTP lokal, halaman monitor lima kanal (kPa dan raw
    ADC, update sekitar 10 Hz) dengan sampling 200 Hz median-of-3. Tidak
    menjalankan BLE, Wi-Fi station, Firebase, atau TLS.
  - `firmware/src/main.cpp`: cabang `#ifdef BENCH_AP` di `setup()` dan
    `loop()`; jalur normal tetap.
  - `docs/guidebook.html`: §5.6 mode bench AP dan baris troubleshooting.
  - Verifikasi: `pio run -e esp32_bench` SUCCESS (flash 940.609 B, RAM
    48.236 B); `pio run -e esp32dev -e esp32_kanan` SUCCESS (flash 1.866.549 B,
    RAM 61.848 B); `pio test -e native` 19/19. Perangkat belum diuji.
  - Sisa: flash `esp32_bench` ke board lalu uji dari HP via `192.168.4.1`.

- **2026-12-17 — Mode diagnostik serial `diag` dan brief konsultasi kondisi
  insole (working tree).**
  - `firmware/src/main.cpp`: perintah serial `diag` menyalakan aliran 10 Hz
    (`[DIAG] t=... S1=raw/kPa ... S5=...`, satu baris tiap 100 ms) dan
    melewati `pushReadings()` selama aktif supaya TLS tidak memblokir loop.
    Ketik `diag` lagi untuk mematikan dan melanjutkan unggahan. `raw` dan
    `prov` tetap.
  - Alasan: log bench insole-01 tersendat karena push TLS menahan loop;
    frekuensi sampel turun ke 1-124 Hz dan ada jeda log sampai sekitar 20
    detik, sementara `raw` satu sampel per detik kurang untuk melihat transisi.
  - `docs/guidebook.html`: §5.2 menjelaskan `diag`, baris troubleshooting
    diperbarui.
  - `docs/brief-konsultasi-antigravity.md`: brief konsultasi eksternal berisi
    peta pin, ringkasan firmware, bukti log insole-01/02, hipotesis, dan
    pertanyaan. Log insole-02 tetap menunjukkan semua kanal naik bersamaan;
    log insole-01 menunjukkan tekanan tunggal mulai terpisah tetapi masih ada
    episode semua kanal naik bersamaan.
  - Verifikasi: `pio run -e esp32dev -e esp32_kanan` SUCCESS (flash
    1.866.549 B, RAM 61.848 B), `pio test -e native` 19/19. Mode `diag` belum
    diuji di perangkat.

- **2026-12-17 — Bab VI §6.3 Manajemen Proyek Menggunakan Jira ditulis ke DOCX
  laporan (working tree, di luar repo).**
  - Berkas `Laporan_TA_Smart_Insole_Bab_VI.docx` diisi 6.3.1–6.3.8 dengan Tabel
    6.12–6.18 dan placeholder Gambar 6.5–6.10 (papan, backlog, detail issue,
    sprint aktif, timeline, laporan sprint); cadangan `.bak.docx` tersimpan.
  - Empat screenshot 6.2 diberi caption Gambar 6.1–6.4; Daftar Gambar dan
    Daftar Tabel diperbarui. Data Jira diambil dari snapshot akhir sesi
    16 Des 2026 karena MCP Atlassian tidak tersedia.
  - Verifikasi: DOCX dibaca ulang (922 paragraf, 50 tabel, 45 gambar) dan
    dirender ke PDF untuk cek layout; paragraf mengikuti gaya 6.2.

- **2026-12-16 — Jira HAQIH ditata ulang sesuai kondisi proyek (working tree).**
  - Audit via MCP Atlassian: 20 issue lama (0 Done, 5 epic masih To Do, Sprint 1
    12–26 Okt masih `future`), semua child issue tanpa assignee/estimasi/label;
    deskripsi HAQIH-1 usang (3 sensor, Neoprene).
  - Rekonsiliasi: 10 issue lama → Done dengan komentar bukti (HAQIH-9/20/21/22
    model, 10/11/12 web, 23/24 firmware, 19 wiring); HAQIH-25 Bug→Task,
    HAQIH-27 Story→Task; HAQIH-1 dideskripsikan ulang untuk lima FSR + PETG.
    Semua 6 epic → In Progress (termasuk epic baru **HAQIH-28 Laporan & Sidang**).
  - Struktur baru: 24 task tambahan; setiap issue terbuka punya assignee, parent
    epic, label area (`hardware`/`web`/`firmware`/`model`/`testing`/`thesis`),
    prioritas, dan story point. Peta epic → key:
    - `HAQIH-1` Hardware: 6, 7, 18, 19, 29–31
    - `HAQIH-2` Model: 9, 20–22, 39–40
    - `HAQIH-3` Web: 10–12, 32–33, 50–51
    - `HAQIH-16` Firmware: 23–25, 34–38, 52
    - `HAQIH-26` Testing: 27, 41–42
    - `HAQIH-28` Laporan & Sidang: 43–49
  - Sprint: `Sprint 1 — Perencanaan & Dataset (arsip)` ditutup; `Sprint 2 —
    Integrasi & Kalibrasi` (17–28 Des 2026, aktif, 16 issue / 52 SP); `Sprint 3
    — Pengujian, Laporan & Sidang` (29 Des 2026–10 Jan 2027, 10 issue / 37 SP).
    Backlog Low tanpa sprint: HAQIH-50 deploy publik, HAQIH-51 retensi RTDB,
    HAQIH-52 warning C++11.
  - Dependensi: 6 link `Blocks` (34→39 kalibrasi/ambang, 35→41 S3/E2E,
    37→42 flash/pairing, 44→46 dan 45→46 Bab IV/Bab V, 41→48 E2E/gladi).
  - Tersisa manual di UI Jira: rename board `HZ board` dan urutkan kolom
    `To Do → In Progress → Done` (tidak ada operasi MCP untuk update board).
    Snapshot awal: `/tmp/opencode/jira-haqih-snapshot-2026-12-16.json`.

- **2026-12-16 — Bukti model dilengkapi: sensitivitas, determinisme, cermin
  §3.4.5, dan daftar pustaka (working tree).**
  - `docs/perbandingan-algoritma.md` ditulis ulang dari lima ke sepuluh model,
    mencerminkan Tabel 3.12–3.14 §3.4.5: pemetaan sepuluh model ke delapan
    jurnal, tabel protokol, hasil sepuluh model plus baseline aturan murni,
    biaya komputasi, dan tujuh catatan keadilan. Empat catatan yang belum ada di
    tesis ikut ditulis: FCM di sini reimplementasi gradient descent, ambang RF
    hasil tuning 1,0 pada kelima lipatan, satuan `sustained` beda antara data
    latih dan firmware, dan 18 dari 20 pohon memisah pada `sustained > 0`.
  - `scripts/compare-models.py` dapat `--sensitivity`: grid
    `{20,50} x {8,12} x {2,4,5}` pada lipatan yang sama. Keluaran
    `docs/evidence/perbandingan/sensitivity.json`. Kedua belas konfigurasi
    macro-F1 1,000 dengan ambang 1,0 karena setiap pohon berhenti di kedalaman
    1; yang berubah hanya 60 simpul / ±0,6 detik pada 20 pohon versus 150 simpul
    / ±1,5 detik pada 50. Tabel masuk `docs/rf-model-report.md`, dan klaim grid
    `{2, 5}` di `docs/ROADMAP-RF.md` dibetulkan karena nilai produksi (4) tidak
    pernah masuk grid.
  - Determinisme diuji ulang: dua kali jalan memberi `metrics.json` dan
    `config.json` identik setelah `fit_seconds` dikeluarkan. Gambar tidak
    byte-identik karena `dc:date` dan id `clip-path` matplotlib; chart yang
    berubah hanya tanggal dikembalikan, dan hasilnya dicatat di
    `docs/evidence/perbandingan/README.md`.
  - `docs/validation-report.md` dapat §3.4: hasil negatif model sesi DFN vs DM,
    OOF AUC 0,536 terhadap gerbang 0,650, kontrol demografi 0,525, fitur
    tunggal terbaik 0,531. Angka dihasilkan ulang oleh
    `node scripts/train-session-model.js`.
  - `docs/daftar-pustaka.md` dapat enam entri yang dipakai Tabel 3.12 tetapi
    tidak ada di ekspor Mendeley: Anderson 2022, Han 2024, Li 2026, Popa 2023,
    Truong 2021, Wu 2025. Disalin dari Daftar Pustaka laporan, judul
    dinormalkan ke *sentence case* APA 7.
  - Dokumen: guidebook §4.6 (sapuan hiperparameter dan determinisme), §5.2
    (cakupan jendela), §5.5 (19/19), `CHANGELOG.md`, `DECISIONS.md`
    (ADR-035 menimpa ADR-023).

- **2026-12-16 — Jendela 1 detik yang terpotong tidak lagi diunggah
  (working tree).**
  - `firmware/src/main.cpp`: `closeSecond()` menandai `windowStarved` bila
    sampel dalam detik itu di bawah 150 dari nominal 200; jendela seperti itu
    tidak diunggah, tidak memajukan `sustained`, dan dicatat sekali sebagai
    `[WARN] window starved (N of 200 samples), not uploaded`. Penyebabnya push
    TLS yang memblokir loop sehingga jendela tertutup dengan sedikit sampel.
  - `firmware/include/windowPolicy.h` baru: `WINDOW_MIN_SAMPLES` dan
    `windowCovered()` dipisah supaya dapat diuji native, karena
    `closeSecond()` bersifat `static`.
  - `firmware/test/test_firmware.cpp`: dua kasus baru (batas diterima, jendela
    terpotong ditolak). Bukti: `pio test -e native` **19/19**,
    `pio run -e esp32dev -e esp32_kanan` SUCCESS (flash 1.866.133 B,
    RAM 61.840 B).
  - Perbaikan akar (jaringan pindah ke task core-0) sengaja ditunda: menyentuh
    jendela provisioning BLE yang tidak dapat diuji tanpa perangkat.

- **2026-12-15 — Penjaga kanal terputus, antrean retry `/history`, dan
  `HARDWARE-SPEC` diselaraskan dengan `pins.h` (working tree).**
  - `main.cpp`: `sampleAllChannels()` mencatat raw min/max dan jumlah sampel di
    rentang 100–4000 per kanal. Kanal yang menyentuh 4090 dan 100 dalam satu
    detik dengan sampel tengah ≤ 1 ditandai terputus, dikeluarkan dari `peak`,
    `sust`, dan skor, lalu dicatat sekali sebagai `[WARN] Sx sensor open` sampai
    kabelnya kembali. `raw` tetap mencetak angka mentah.
  - `main.cpp`: `pushReadings()` memisahkan `buildReadingJson()` dan
    `postHistory()`; agregat disalin ke `ReadingSample` agar `/history` yang
    gagal dapat diulang dari antrean lima slot, satu per detik setelah pulih.
  - `docs/HARDWARE-SPEC.md`: array `FSR_PIN` lama `{32, 33, 34, 35, 36}` diganti
    `{36, 34, 35, 32, 33}` sesuai harness dan `pins.h`.
  - `docs/guidebook.html`: paragraf penjaga kanal di §5.2, paragraf antrean
    retry di §5.4, cuplikan §5.5 mengikuti `buildReadingJson`/`postHistory`,
    dan jumlah uji native dibetulkan dari 10/10 ke 17/17.
  - Bukti: `pio run -e esp32dev -e esp32_kanan` SUCCESS (flash 1.866.045 B,
    RAM 61.840 B), `pio test -e native` 17/17. Flash board kanan belum jalan:
    saat perintah upload dijalankan tidak ada `/dev/ttyUSB*` maupun chip CH340
    di `lsusb`.
  - Temuan terbuka: perintah kompilasi memasang `-std=gnu++11` sesudah
    `-std=c++17` dari `platformio.ini`, jadi proyek sebenarnya dikompilasi
    sebagai C++11 (peringatan `inline variables are only available with
    -std=c++17` dari `pins.h`); `config.h:36` masih mendefinisikan
    `PIN_FSR_HEEL 32` sehingga memicu peringatan redefinisi, dan nilai
    `pins.h` (33) yang menang karena di-include belakangan.
- **2026-12-15 — BLE terbukti dari HP, perintah serial `prov`/`raw`, dan halaman
  penyiapan dirapikan (`3f244ab2`, `4d46e47a`, working tree).**
  - Penyebab "pindai lama lalu gagal" ternyata bond lama: `peer 44:1C:A8:F3:F7:78`
    masuk sepuluh detik setelah boot tanpa ada yang menyentuh Chrome, jadi satu
    slot koneksi dipegang OS dan frame `ok` hilang sebelum `deinit`. Perbaikan:
    `BLESecurity` tanpa bonding, `ok` dikirim tiga kali (jeda 150 ms) lalu tunggu
    1,2 detik, filter pemilih perangkat menerima `namePrefix` atau UUID, dan
    halaman punya batas 30 detik untuk sambung.
  - Firmware: parser perintah serial pindah ke `main.cpp`; `prov` memanggil
    `bleProvision::requestProvisioning()` dan `raw` mencetak 20 baris berisi
    hitungan ADC mentah + kPa tiap kanal. `readFsrRaw` dan `kpaFromRaw` dipisah
    supaya jalur bench dan telemetri memakai satu konversi.
  - Halaman `/device/provision`: kartu "Urutan penyiapan" (empat langkah) dan
    kartu "Syarat jaringan" dipisah, catatan "lupakan dulu insole-01" menjadi
    bagian tetap karena itu penyebab kegagalan yang paling sering, kata sandi
    memakai `PasswordField` (ada tombol lihat), dan copy browser dibetulkan
    (Chrome/Edge di Android atau Windows; Firefox, Safari, dan Chrome di Linux
    tidak bisa).
  - Bukti: rantai provisioning dari HP selesai penuh menurut log serial (`info
    read`, `notifications enabled`, `scan returned 2 networks`, frame
    20+20+10 B, `WiFi connected: 10.224.96.191`, `BLE released` dengan free heap
    198.116 B), meski halaman sempat melaporkan gagal karena `ok` hilang; itu
    yang diperbaiki. `pio run -e esp32dev` dan `-e esp32_kanan` SUCCESS (flash
    1.865.089 B, RAM 61.560 B), `pio test -e native` 17/17, `npm test`
    56 berkas / 462 tes, `npm run typecheck`, `npm run build`.
  - Dokumen: guidebook §5.3 + dua baris troubleshooting, `CHANGELOG.md`,
    `READY.md` (cloudflared, quick tunnel, `/dev/ttyUSB1` yang lepas pasang,
    tanpa Web Bluetooth di Linux), ADR-034.
  - Sisa risiko: build dengan `raw` dan tanpa bonding belum di-flash karena
    board tidak lagi terdeteksi di USB (`lsusb` tidak memuat chip CP2102), jadi
    pembuktian di perangkat menunggu kabel tersambung lagi.
- **2026-12-15 — Wi-Fi disiapkan lewat BLE, portal WiFiManager dihapus
  (working tree).**
  - `firmware/src/bleProvision.{h,cpp}`: jendela lima menit dengan tiga pemicu
    (boot tanpa kredensial, jaringan tersimpan diam 15 detik, atau BOOT ditahan
    lima detik lalu dilepas), satu service 128-bit berisi karakteristik info
    (baca) dan prov (tulis + notify), frame JSON per baris dipotong 20 byte dua
    arah. Kredensial masuk NVS lewat `WiFi.begin(ssid, pass)`; gagal sambung
    kembali ke jendela dengan batas 120 detik. Flag `force` sekali pakai di
    namespace `insole` membawa permintaan tombol melewati reboot.
  - `main.cpp`: `wm.autoConnect` diganti `bleProvision::begin/poll`, Firebase
    dibuka malas pada tick pertama yang tersambung tanpa jendela BLE, dan
    `maintainWiFi` tidak berjalan selama jendela terbuka. `platformio.ini`
    membuang `tzapu/WiFiManager` dan `WIFI_AP_NAME_OVERRIDE`, menambah
    `FW_VERSION="1.1.0"`; `config.h.example` membuang `WIFI_AP_NAME` dan
    `WIFI_AP_PASSWORD`.
  - Web: `/device/provision` (`ProvisionPage.tsx`), hook `useBleProvision.ts`
    (potong 20 byte, rakit ulang frame, `retry` untuk pindai ulang atau sambung
    ulang), `types/webBluetooth.ts` (delapan anggota API, tanpa paket
    `@types/web-bluetooth`), tautan "Siapkan jaringan" di halaman Perangkat, dan
    ~50 kunci `provision.*` di kedua bahasa.
  - Dokumen: guidebook §5.3 dan baris pemecahan masalah, TRD §3, HARDWARE-SPEC
    (blok pin, troubleshooting, riwayat 1.6), Tabel 3.9 Bab III, serta ADR-033.
  - Bukti: `pio run -e esp32dev` dan `-e esp32_kanan` SUCCESS (flash 1.863.445 B
    dari 3.145.728 B, RAM 61.536 B; nama BLE `insole-01`/`insole-02` dan
    `1.1.0` ada di binernya), `pio test -e native` 17/17, `npm test`
    55 berkas / 456 tes, `npm run typecheck`, `npm run build`.
  - Sisa risiko: jalur BLE belum dicoba pada board fisik (baru build), dan
    `firmware/include/config.h` (rahasia, tidak disentuh) masih memuat komentar
    portal lama.
- **2026-12-15 — Peta pin FSR diselaraskan dengan harness yang terpasang
  (working tree).**
  - `firmware/include/pins.h`: hallux GPIO 36 (VP), MT1 34, MT3 35, MT5 32,
    tumit 33. Kabel mengikuti jalur di dalam insole, jadi nomor pin tidak naik
    mengikuti urutan situs. Semua kanal tetap ADC1; GPIO 34–36 input-only dan
    memang tidak butuh pull-up. `PIN_FSR[]`, kunci payload
    (`s1_hallux_kpa`…`s5_heel_kpa`), model, rules, dan dashboard tidak berubah:
    urutan tetap anatomis, hanya nomor pin per situs yang bergeser.
  - Ikut diselaraskan: `docs/HARDWARE-SPEC.md` (tabel pin, blok ASCII, sketsa
    wiring, sketch uji, riwayat 1.5), `docs/hardware-build-guide.md` + `.html`,
    `docs/guidebook.html`, `docs/TRD.md`,
    `docs/bab-iii-kegiatan-pelaksanaan.md`, dan
    `docs/diagram/gambar-3-15-wiring.svg`.
  - Naskah `..._IK3C_bab3.docx`: Tabel 3.9 (lima baris GPIO) dan Gambar 3.15
    (label 36/34/35/32/33 + ADC1_CH0/6/7/4/5), baris gambar tetap urut situs
    dengan satu kalimat penjelas di paragraf pengantar. Font gambar naik ke
    16 px supaya ≥ 7 pt pada lebar 141 mm; PNG 3600×2800 berbingkai 7 px
    menggantikan `word/media/image37.png`. DOCX tetap 98 hlm.
  - Bukti: `pio run -e esp32dev` dan `pio run -e esp32_kanan` SUCCESS,
    `pio test -e native` 17/17, PDF hlm 70 memuat Tabel 3.9 dan Gambar 3.15
    yang baru.
  - Upload: `upload_speed` turun ke 115200 untuk kedua env; `esp32_kanan`
    tidak lagi menimpa baud. Board kiri (v3.0, MAC 40:22:d8:6d:10:08) menolak
    460800 tepat setelah pindah baud, dan catatan lama menyebut board itu
    sebagai "board kedua/insole-02" — komentarnya dibetulkan. `READY.md` ikut
    diperbarui. Bukti: `pio project config` menunjukkan 115200 di kedua env,
    `pio run -e esp32dev` dan `-e esp32_kanan` SUCCESS, `pio test -e native`
    17/17.
  - Sisa risiko: `firmware/include/config.h` (rahasia, tidak disentuh) masih
    memuat komentar peta tiga titik lama; perlu dicek manual. Tiap kanal punya
    resistor dan FSR sendiri, jadi 45 kPa tetap perlu dicek per kanal.

- **2026-12-14 — Sepuluh gambar Bab III digambar ulang, semua dibingkai
  (working tree).**
  - Gambar 3.4, 3.7, 3.12, 3.15, dan 3.17–3.22 kini SVG tangan
    (`docs/diagram/*.svg`, dibuat lewat `kit.py` + `wirekit.py`), bukan Mermaid.
    Alasannya: Mermaid tidak punya notasi use case (3.2) maupun matriks genap
    3 kolom untuk diagram kelas (3.7) dan ERD (3.12), dan pada lebar 141 mm
    teksnya jatuh di bawah 7 pt. Isi tetap mengikuti kode: 5 FSR, dua level
    risiko, node `incidents`, loop 1 ms / sampling 5 ms / report 1000 ms.
  - Bingkai hitam 0,75 pt dibakar ke PNG (bukan `pic:spPr/a:ln`, yang dibuang
    Word saat menyimpan ulang); gambar 3.4/3.7/3.12/3.15/3.17–3.22 dipasang
    141 mm, 3.16 139,8 mm, `wp:extent` dan `a:ext` disetel bersama. 3.16 yang
    semula mengambang (`wp:anchor`) dijadikan inline agar menempel caption.
  - Tabel 3.7: baris `ALERT` diganti `INCIDENT` di
    `devices/{deviceId}/incidents/{pushId}`. Lebar kolom semua tabel dihitung
    dari kata terpanjang per kolom (sel "numbe r", "Waji b", "Penyimpana n"
    hilang), caption tabel `keepNext`, baris `cantSplit`.
  - Hasil `..._IK3C_bab3.docx` = 98 hlm. Verifikasi visual: 3.4 hlm 60, 3.7
    hlm 63, 3.12 hlm 67, 3.15 hlm 70, 3.16 hlm 71, wireframe hlm 72–75.
    DAFTAR GAMBAR ikut menyesuaikan (field PAGEREF dihitung ulang Word).

- **2026-12-14 — Dashboard disajikan VM kampus, di balik gerbang admin
  (working tree).**
  - **Gerbang A** — `database.rules.json`: node datar `readings` (jalur lama
    tanpa perangkat) kini `role === 'admin'`, bukan "akun aktif mana pun".
    Sebelumnya setiap pendaftar baru (`hooks/useAuth.ts` menulis
    `active: true`) bisa membaca stream subjek asli. Deploy:
    `firebase deploy --only database` ke `sole-3b2e8`. Kedua akun di `users/`
    sudah `role: "admin"`, jadi dashboard pemilik tidak berubah. Bukti: REST
    tanpa token → 401 pada `/readings` dan
    `devices/insole-01/readings/latest`; penolakan untuk akun non-admin belum
    diuji dengan token sungguhan (butuh akun uji).
  - **VM** — `vm-faqih` (Ubuntu 26.04) menyajikan `dist/` statis: nginx host
    `127.0.0.1:8086` → `/var/www/smart-insole`, `try_files` untuk
    `BrowserRouter`, aset `immutable` 1 tahun, `index.html` no-cache, gzip,
    `X-Robots-Tag: noindex`. nginx host sebelumnya disabled; kontainer di
    4000/8080/8081/8082/9000 tidak tersentuh. Rilis berikutnya tanpa sudo.
  - **Repo** — `web-dashboard/deploy/nginx-smart-insole.conf` (identik dengan
    yang terpasang), `deploy/release.sh` (gate → build → `rsync -rlptz
    --chmod` → smoke test), `public/robots.txt`. `--chmod` menutup bug mode
    600 yang membuat `manifest.webmanifest` dijawab 403.
  - Bukti: `npm test` 448 lulus, `typecheck`, `build`, lalu
    `deploy/release.sh` ujung ke ujung. Lewat tunnel `localhost:8086`:
    `/` 200, `/history` 200 (deep link), aset 200 + gzip, manifest
    `application/manifest+json`. Tangkapan headless hanya berhasil di 1280 px
    (auth Firebase menggantung di viewport sempit) — cek 360/768 di browser
    asli sebelum sidang.
  - `docs/guidebook.html` §10.4 (contoh aturan + paragraf di bawahnya) ikut
    diperbarui.

- **2026-12-14 — Buzzer dihapus dari seluruh sistem; setiap gambar dibingkai
  (commit `0e1c232`).** Menggantikan bagian buzzer pada entri Bab IV di bawah
  ("buzzer GPIO27", "alarm tanpa Wi-Fi") dan pada Bab III sebelumnya.
  - **Naskah** `..._IK3C_bab3.docx` (sha `bbc47a04…e6b2`, 742 paragraf, 32
    tabel, 94 hlm): Tabel 3.2 jadi *Kebutuhan Bahan dan Alat Perangkat Keras*,
    21 baris (17 bahan + 3 alat; tali pengaman, lem fox, kain nylon, dan buzzer
    dibuang; kotak 3D filamen dan resistor 10 masuk). Tabel 3.9 kehilangan
    baris `Buzzer | GPIO27`; FR-05, Tabel 3.17 baris 8, dan Tabel 4.2 baris 8
    berbicara soal pencatatan insiden, bukan bunyi. 13 paragraf disunting.
  - **Gambar** — 8 `.mmd` dibersihkan lalu dirender ulang dengan
    `@mermaid-js/mermaid-cli` 12.2.0. 3.3/3.9/3.13 disusun dua baris
    (`subgraph` + `direction LR`, panah antar-subgraph) supaya tidak jadi pita
    tipis: 3.9 1,61 dan 3.13 1,47. Gambar versi lama masih 3 sensor/3 level.
  - **Bingkai** — 31 gambar diberi margin putih 3% lalu garis tepi hitam
    0,75 pt di Word (`pic:spPr/a:ln`); logo halaman judul dilewati. Skrip
    `/tmp/opencode/fasec/frame_figures.py`.
  - **Firmware** — `main.cpp` −51 baris (`updateBuzzer`, `buzzerOn`,
    `lastBuzzerToggleMs`, `pinMode(PIN_ALARM)`, `" | buzzer ON"`); `pins.h`
    kehilangan `PIN_ALARM` dan baris GPIO27. `config.h` tidak disentuh
    (`PIN_BUZZER 27` kini tak terpakai, dicatat sebagai risiko).
  - **Dokumen & 3D** — `guidebook.html`, `HARDWARE-SPEC.md`,
    `hardware-build-guide.md` + `.html`, `bab-iii-kegiatan-pelaksanaan.md`,
    `PRD.md`, `TRD.md`, `thesis-defense.md`, `diagram/README.md`; aset 3D
    dibangun ulang (`contents/legend/annotations/params/build-cad.py`,
    40 render, legenda 20 baris, DXF tanpa buzzer). Sisa klaim "3 FSR" di PRD,
    HARDWARE-SPEC, dan hero guidebook ikut dibetulkan.
  - Bukti: `buzzer`/`alarm`/`GPIO27` = 0 di DOCX dan di repo (kecuali
    `TASK.md`, `CHANGELOG.md`, `DECISIONS.md`, `config.h`); DOCX asli tetap
    `66da5bb6…c523b2`. `pio` absen → firmware hanya diverifikasi lewat diff.
  - **Markdown upkeep** — `CHANGELOG.md` (Removed/Changed), `DECISIONS.md`
    ADR-030, `docs/diagram/README.md`.

- **2026-12-14 — Peta tekanan digambar ulang: siluet union, nilai di chip, dua
  kanal (commit `0e1c232`).** Menggantikan versi pagi ini (angka kPa tercetak di
  dalam titik).
  - **Gambar** — siluet telapak kini satu kontur hasil union badan + lima jari
    (`utils/plantarFootprint.ts`, 116 titik, digenerate sekali dengan shapely),
    bukan lima elips terpisah. Kontur tekanan di-clip lewat mask yang dilembutkan
    sehingga tidak ada bulan sabit di tepi telapak. Peta dibatasi
    `max-w-[520px]` dengan tinggi otomatis; pita keterangan hanya muncul bila ada
    telapak yang belum terukur.
  - **Angka** — keluar dari gambar. Tiap telapak punya baris chip
    `J · MT1 · MT3 · MT5 · T` di bawahnya; titik ≥ 45 kPa diberi cincin lebih
    tebal + denyut halus (mati saat `prefers-reduced-motion`), chip yang dipilih
    diberi ring. Baris bacaan tetap menyebut nama panjang + kPa + status.
  - **Dua kanal** — `InsoleContext` menerima `deviceIds`, membuka langganan
    kedua khusus peta untuk papan kaki seberang, dan mengekspos
    `readingsBySide`. Risiko, riwayat, insiden, dan alarm tetap satu kanal
    (papan aktif); kegagalan kanal kedua tidak mengubah `connectionState`.
  - **Sisi tidak ditebak** — `utils/deviceSide` jadi satu-satunya pemetaan id →
    kaki (`insole-01` kiri, `insole-02` kanan), dipakai juga `DeviceSwitcher`;
    id di luar konvensi → satu telapak tanpa label.
  - **Tiga keadaan** — berisi / "Menunggu data" / "Belum terpasang";
    `readings: null` berarti belum diukur, bukan 0 kPa.
  - Gate: `npm test` 54 berkas/448 tes, `npm run typecheck`, `npm run build`;
    tangkapan 360/768/1280 px.
  - **Markdown upkeep** — `docs/guidebook.html` (fitur heatmap, baris Dashboard,
    §6.1 peta dua kanal, §6.2 listener kedua).

- **2026-12-14 — Bab IV ditulis pada salinan DOCX; studi kasus eksternal masuk
  Bab III (working tree).** `..._IK3C_bab3.docx` kini memuat 4.1, 4.2, dan 4.3.
  DOCX asli tidak berubah (`66da5bb6…c523b2`); salinan `28442df9…b22049`.
  - **4.1** — perangkat keras (lima FSR 402, ADC1 GPIO32–36, buzzer GPIO27,
    TP4056, pouch, EU 42/43), firmware (loop 1 Hz, `ADC_OFFSET`/`ADC_TO_KPA`,
    20 pohon/60 simpul, 18 `sustained` + 2 `peak`, ambang 44,97 kPa, alarm
    tanpa Wi-Fi, `readings/latest` + `history`), dan web PWA 16 halaman.
  - **4.2** — urutan mengikuti §3.5. 4.2.1/4.2.2/4.2.4/4.2.5 berisi narasi
    prosedur + Tabel 4.1/4.2/4.6/4.7 kosong ("—") sampai pengujian asli.
    4.2.3 berisi angka nyata dari `docs/evidence/perbandingan/metrics.json`:
    Tabel 4.3 lima lipatan (16.800/16.800/16.200/15.600/15.600 sampel, semua
    1,000; 4.347 Waspada + 76.653 Aman) dan Tabel 4.4 empat kasus acuan +
    paritas 60 simpul; Tabel 4.5 kosong untuk studi kasus.
  - **Bab III** — §3.5.3 ditambah klausa satu subjek diabetes sebagai studi
    kasus eksternal (persetujuan setelah penjelasan, tanpa klaim generalisasi);
    Tabel 3.17 ditambah baris "Studi kasus eksternal". 38 paragraf kosong di
    ujung Bab III dihapus karena menghasilkan halaman kosong.
  - **Struktur** — Bab IV satu seksi dengan Bab III (header sama); BAB IV dan
    BAB V mulai halaman baru; tujuh entri DAFTAR TABEL baru dengan `PAGEREF
    _RefT4_1…7`. Tabel 4.1–4.7 memakai lebar kolom baru, header berulang,
    baris `cantSplit`, caption `keepNext`.
  - Verifikasi: 742 paragraf, 32 tabel, 212 bookmark unik, XML terbaca,
    0 "Reference source not found". PDF 99 hlm: BAB IV hlm 84–92 (Tabel 4.1
    hlm 86, 4.2 hlm 87, 4.3 hlm 88, 4.4/4.5 hlm 89, 4.6/4.7 hlm 90), BAB V
    hlm 93; dua halaman kosong di akhir sudah ada di dokumen asal. Cadangan
    `.bab3-backup/bab3_preBab4.docx`. DAFTAR ISI masih perlu Ctrl+A lalu F9.
  - **Markdown upkeep** — `DECISIONS.md` (ADR-029).
- **2026-12-14 — Peta tekanan dua telapak dan grafik tren dirapikan (working tree).**
  Peta kini menggambar sepasang telapak: telapak yang memakai insole berisi
  lima titik (nilai kPa tercetak di tiap titik), telapak lain putus-putus dan
  berlabel "Belum terpasang". Sisi mengikuti papan terpasang (`insole-01` kiri,
  `insole-02` kanan), jadi tidak ada lagi tombol kiri/kanan di peta; nilai
  titik bisa dibaca lewat hover, fokus, ketuk, atau tombol panah, dengan baris
  bacaan di bawah peta. Legenda warna tinggal dua zona (Aman/Waspada) karena
  peta tidak punya warna ketiga. `InsoleContext` kini mengekspos `deviceId`.
  Grafik waktu nyata: judul sumbu Y dipindah ke atas plot, label ambang menjadi
  `45 kPa` rata kanan di dalam plot (halo), sumbu X diberi ujung jendela
  ("29 detik lalu" … "Sekarang"). Tombol lompat-ke-peta menyebut dirinya saat
  hover/fokus dan hilang saat peta terlihat. Gate: `npm test` 53 berkas/443
  tes, `npm run typecheck`, `npm run build`.
  - **Markdown upkeep** — `docs/guidebook.html` (fitur heatmap, baris
    Dashboard/Monitoring).

- **2026-12-13 — §3.4.5 direvisi: RF dilatih ulang, kolom Skala (working tree).**
  Tiga paket revisi atas masukan pembaca diterapkan pada salinan Bab III.
  - **P2 (data)** — `scripts/compare-models.py` kini juga melatih Random Forest
    scikit-learn (20 pohon, `max_depth` 8, `min_samples_leaf` 4, bobot kelas
    seimbang), jadi kesepuluh model punya waktu latih. Panel Gambar 3.23 tetap
    sembilan karena RF tidak digambar ulang. Klaim "sebelas jurnal" pada berkas
    HTML/README ikut diganti "delapan jurnal".
  - **Rerun** — 81.000 sampel, 135 pasien, 5 lipatan; anchor gain tetap
    `0,7840631420131574` / `0,8236126270558843`, delta `0,00e+00`; sebaran
    antarmodel maksimum 0,006. Random Forest: macro-F1 1,000, 60 simpul,
    fit 0,56 s; SVM/LR/ANN/FCM 0,995; lainnya 1,000.
  - **P1 (teks)** — §3.4.5: delapan jurnal (bukan sebelas), paragraf
    Naive Bayes/AdaBoost diperbaiki menjadi saturasi ambang (skor tepat
    0,0000/1,0000 dan ±2), presisi/spesifisitas 0,980/0,999, klarifikasi
    60 simpul vs batas 511, penamaan sembilan model vs sepuluh baris tabel,
    `dkk.` → `et al.` di badan dan Tabel 3.12, kalimat retoris dirapikan.
  - **P3 (tabel)** — Tabel 3.14 jadi enam kolom (Skala Ya/Tidak, 9 pt,
    `tblW` 8150) agar tetap satu halaman; baris Random Forest kini 60 simpul
    dan 0,56 s; paritas produksi (3.651 B JSON, 7.888 B header, 1,35 µs)
    pindah ke narasi. Tabel 3.13: `MinMaxScaler`, scikit-learn 1.10.0,
    Random Forest dilatih ulang di Python.
  - Verifikasi: DOCX asli tidak berubah (`66da5bb6…c523b2`), 715 paragraf,
    25 tabel, 0 `dkk.`, 0 "Bahaya", 0 "Reference source not found",
    `document.xml` well-formed, bookmark unik. PDF 86 halaman: §3.4.5 hlm 72,
    Tabel 3.12 hlm 73, 3.13 hlm 74, 3.14 hlm 75 (satu halaman),
    Gambar 3.23 hlm 76, BAB IV hlm 81. Nomor DAFTAR ISI/TABEL/GAMBAR masih
    perlu Ctrl+A lalu F9 di Word.
  - **Markdown upkeep** — `CHANGELOG.md` (comparison retrains RF),
    `READY.md` (Python ML via `uv`, snapshot 13 Dec), `DECISIONS.md`
    (ADR-028), `docs/guidebook.html` §4.6 (sepuluh model, delapan jurnal).

- **2026-12-12 — Bab III §3.4.5 ditulis pada salinan DOCX (working tree).**
  Laporan Bab III kini memuat perbandingan sepuluh algoritma di ambang 45 kPa;
  DOCX asli `..._IK3C.docx` tidak diubah (sha256 `66da5bb6…c523b2` sama
  sebelum dan sesudah build), hasilnya `..._IK3C_bab3.docx`.
  - **Subbab** — §3.4.5: rasional perbandingan, Tabel 3.12 (10 model →
    jurnal, plus catatan pengecualian ResNet-18), Tabel 3.13 (protokol
    5-fold GroupKFold per pasien, penskalaan hanya lipatan latih, ambang
    dipilih di lipatan latih dengan macro-F1), Tabel 3.14 (10 model +
    baseline aturan murni, 10 pt agar muat), Gambar 3.23 (batas keputusan
    sembilan model) beserta catatan ambang jenuh Naive Bayes/AdaBoost.
  - **Penomoran** — tabel lama 3.12–3.16 → 3.15–3.19; bookmark `_RefT3_*`
    dan entri DAFTAR TABEL ikut berubah; Gambar 3.23 masuk DAFTAR GAMBAR.
  - **Pustaka** — delapan entri APA alfabetis (Anderson 2022, Chen 2021,
    D'Arco 2022, Han 2024, Li 2026, Popa 2023, Truong 2021, Wu 2025),
    36 → 44.
  - **Konsistensi** — Tabel 2.4 dua level (≥45 kPa Waspada), baris terakhir
    Tabel 3.11, kolom Data Tabel 3.17 (5 lipatan, 26–28 pasien), enam
    paragraf basi (state machine, jangkar 35 kPa, split 80:20, dua level,
    pengujian model, kasus acuan 44,9/45/210), lalu sisa "Bahaya" disapu
    (7 paragraf + FR-04/FR-05/FR-11 + 2 baris Tabel 3.16).
  - **Cacat dokumen asli** — Tabel 3.19 dilengkapi dari
    `docs/bab-iii-kegiatan-pelaksanaan.md` (kemudahan, kejelasan, manfaat,
    UEQ); entri DAFTAR TABEL "Tabel 3.1" yang menunjuk tabel tak ada
    dihapus, jadi daftar mulai dari 3.2.
  - Verifikasi: PDF 87 halaman, 715 paragraf, 25 tabel, 33 gambar,
    0 "Bahaya", 0 "Reference source not found", tidak ada bookmark
    duplikat, `document.xml` well-formed. Nomor halaman DAFTAR ISI/TABEL/
    GAMBAR perlu Ctrl+A lalu F9 di Word.

- **2026-12-12 — Perbandingan sepuluh algoritma pada 45 kPa (working tree).**
  Angka untuk Bab III §3.4.5 dibangun, bukan dikarang.
  - **Model** — `scripts/compare-models.py` melatih sembilan model: Decision
    Tree, Naive Bayes, KNN, SVM linear, Logistic Regression, AdaBoost,
    Gradient Boosting, ANN/MLP, Fuzzy Cognitive Map. Random Forest tetap dari
    pipeline JS sebagai baris acuan, jadi tabel berisi sepuluh model ditambah
    baseline aturan murni.
  - **Sitasi** — referensi diganti ke jurnal yang benar-benar ada di pustaka
    45 entri: Sheikh 2025, Darwich 2023, dan Agrawal 2023 ternyata tidak
    pernah ada di `My Collection.bib`.
  - **Refactor** — pelatihan diangkat keluar dari loop gain (dulu lima kali
    per lipatan). Hasil identik sampai `0,00e+00` pada kelima model lama, dan
    jangkar gain tetap 0,7840631420131574 / 0,8236126270558843.
  - **Hasil** — 81.000 sampel, 135 pasien, 4.347 waspada, 5 lipatan:
    macro-F1 0,995–1,000 di data bersih, turun ke 0,69–0,70 pada gain 1,2.
    KNN menyimpan 129.600 vektor latih sehingga tidak muat di ESP32; itu
    alasan pemilihan Random Forest, bukan akurasinya.
  - Verifikasi: run 2m48s, `metrics.json` 9 model dengan anchor lolos,
    `config.json` `warningKpa 45.0`, sha256 dataset `384aaa10…` tidak
    berubah, 11 grafik SVG/PNG dibangun ulang.

- **2026-12-11 — Rules insiden di-deploy dan target klik dinaikkan (working tree).**
  Dua temuan gerbang layar ber-login ditutup.
  - **Rules** — `firebase-tools` 15.39.0 dipasang di `/tmp/fb` (bukan
    global, tidak menambah dependensi repo), lalu
    `firebase deploy --only database --project sole-3b2e8` merilis
    `database.rules.json`. Sesudahnya tulis ke `devices/insole-uji/incidents`
    dijawab 200 (sebelumnya 401), dan konsol Insiden menampilkan dua baris uji
    dengan tombol "Tandai selesai" yang menulis `triage/` dan `audit/`.
  - **Target klik** — empat kontrol yang terukur 13–27 px kini mengikuti
    kontrak `DESIGN.md`: `min-h-[44px] lg:min-h-[36px]` pada chip filter riwayat,
    header urut riwayat, header urut konsol pengguna, dan tiga tautan navigasi
    di halaman Ringkasan konsol. Diukur ulang: 0 kontrol di bawah 34 px pada
    semua 33 pemuatan (11 rute x 3 lebar); 0 overflow, 0 galat konsol,
    0 exception.
  - Verifikasi: `npm test` 53 berkas / 440 tes, `npm run typecheck` bersih,
    `npm run build` bersih lalu `dist/` dibangun ulang atas permintaan.
  - **dist** — sekarang memuat `assets/index-C6RWiZeQ.js` (bukan build era
    Analytics) dan nol string `googletagmanager`/`google-analytics`/
    `getAnalytics`. Diukur dari `dist/` yang disajikan: chip filter riwayat
    36 px di 1280 dan 44 px di 360, header urut riwayat 36x67, header urut
    konsol pengguna 36 px ketiganya, 0 overflow di 360.
  - Data uji (device `insole-uji`, dua insiden, triage, audit, pairing) sudah
    dihapus lagi; `devices` kembali hanya `insole-01` dan `insole-02`.

- **2026-12-11 — Gerbang UI layar ber-login, 11 rute x 3 lebar (working tree).**
  Akun uji `uji.gerbang.7c41f@example.com` (uid `cmNz5QEIeqYjnzEXFIUTBQ03PfD2`)
  dibuat lewat form `/register`, lalu dijadikan admin di Firestore dan di mirror
  RTDB. Data uji ditulis hanya ke `devices/insole-uji` (paket lima titik, satu
  paket lama tiga region, `latest` baru, satu insiden `open`) dan dihapus lagi
  setelah pengukuran; `devices/insole-01` dan `insole-02` tidak disentuh.
  - **Ukur** — 11 rute (`/`, `/monitoring`, `/history`, `/device`, `/settings`,
    `/profile`, `/notifications`, `/admin`, `/admin/users`, `/admin/devices`,
    `/admin/incidents`) x 360/768/1280 px. Hasil: 0 overflow horizontal di
    semua 33 pemuatan, tepat satu `h1`, 0 galat konsol, 0 exception, dan tidak
    ada permintaan lintas-origin selain Firebase.
  - **Tab** — urutan fokus 22 langkah di dasbor, 20 di riwayat, 20 di konsol
    pengguna, 12 di 360 px; setiap stop punya ring. Satu-satunya stop tanpa ring
    adalah `body` saat siklus fokus berputar, bukan cacat.
  - **Klik nyata** — modal peringatan terbuka dari bacaan `warning` (448x274,
    fokus mendarat di "Mengerti, tutup peringatan"), Escape menutupnya; drawer
    360 px terbuka, fokus pindah ke "Tutup menu navigasi", Escape menutup dan
    fokus kembali ke pemicunya; filter riwayat dan urut kolom bekerja; ekspor
    CSV benar-benar mengunduh `insole-incident-log-2026-12-11.csv`; simpan nama
    profil menulis ke Firestore dan memunculkan "Profil tersimpan."; validasi
    ID perangkat menolak `bukan_perangkat_uji` dengan `aria-invalid="true"` dan
    pesan field, tanpa menulis pairing.
  - **Temuan** — (1) TINGGI: node `devices/<id>/incidents` ada di
    `database.rules.json` (ditambahkan commit `12d833b8`) tetapi tidak pernah
    di-deploy; tulis insiden ditolak 401 padahal `readings`, `triage`, dan
    `audit` lolos, jadi firmware tidak bisa mencatat episode dan konsol insiden
    selalu kosong. (2) SEDANG: target klik di bawah batas `DESIGN.md` baris 504
    (34 px dari `lg`): chip filter riwayat 27 px, header urut riwayat 14 px, tab
    konsol di halaman Ringkasan 21 px, header urut konsol pengguna 13 px.
    (3) RENDAH: `AudioContext` memperingatkan 4 kali di setiap muat dasbor
    karena alarm mencoba berbunyi sebelum ada gestur pengguna.
  - Tidak ada perubahan kode; rules, skema, dan alur auth tidak disentuh.

- **2026-12-11 — Firebase Analytics dihapus dari dashboard (working tree).**
  `src/services/firebaseConfig.ts` tidak lagi mengimpor `firebase/analytics`,
  tidak memanggil `getAnalytics`, dan `measurementId` dibuang dari konfigurasi.
  Alasannya tercatat di komentar berkas: tidak ada satu pun konsumen `analytics`
  di `src/`, dan dashboard kesehatan ini tidak punya layar persetujuan, jadi SDK
  itu hanya mengirim page view ke Google.
  - Bukti: `grep` untuk `getAnalytics`, `analyticsIsSupported`, `measurementId`,
    dan `XBZ6KZ989V` di `src/`, `firmware/`, dan `scripts/` tinggal satu
    kemunculan, yaitu komentar yang menjelaskan ketiadaannya.
  - Bukti runtime: Chrome headless memuat `/` dan `/login` dari `dist/` baru,
    lalu daftar resource lintas-origin kosong (`hosts: []`) dan tidak ada URL
    `googletagmanager`/`google-analytics`. Sebelumnya dua host itu muncul.
  - Ukuran: chunk Firebase 670,09 kB menjadi 637,00 kB (gzip 152,62 menjadi
    146,57 kB).
  - Verifikasi: `npm test` 53 berkas / 440 tes, `npm run typecheck` bersih,
    `npm run build` bersih (dist ikut dibangun ulang), 0 galat konsol, satu `h1`
    per halaman, 0 overflow pada 1280 px.
  - Tidak ada perubahan pada rules, skema, atau alur auth.

- **2026-12-11 — Gerbang UI antislop: font self-hosted, ukuran gambar, label FAQ (working tree).**
  Empat temuan tinjauan UI ditutup berurutan sesuai prioritas.
  - **Gerbang R-35** — diukur dengan Chrome headless lewat CDP pada empat rute
    publik (`/`, `/login`, `/register`, `/forgot-password`) di 360, 768, dan
    1280 px. Hasil: 0 overflow horizontal di semua 12 pemuatan, tepat satu `h1`
    per halaman, 0 galat konsol, 0 exception. Urutan Tab 18 langkah berurutan
    (skip link, logo, lima anchor landing, Masuk, Buat akun, dua CTA hero, dua
    input, tiga preset, tiga FAQ) dan setiap fokus memakai ring. Klik nyata:
    "Masuk" header mendarat di `/login` dengan judul "Masuk ke akun", "Fitur"
    pindah ke `/#fitur`, dan submit kosong menampilkan "Semua kolom harus
    diisi.".
  - **Target sentuh** — tombol header landing dan submit auth mengukur 36–40 px
    pada `lg`, dan kontrol preset 43 px; ini pengecualian yang sudah tertulis di
    `DESIGN.md` baris 504 (44 px untuk sentuh, turun ke 34–40 px dari `lg`),
    jadi tidak diubah.
  - **Font pihak ketiga** — `index.html` tidak lagi memuat stylesheet Google
    Fonts. Tiga WOFF2 variabel latin (DM Sans 400–700, Plus Jakarta Sans
    500–800, Fira Code 400–500) ada di `public/fonts/` bersama provenance dan
    lisensi OFL 1.1, `src/index.css` mendeklarasikan `@font-face` dengan
    `font-display: swap`, dan dua preload dipasang di `index.html`. Build tidak
    lagi menyebut `googleapis`/`gstatic`; yang tersisa hanya
    `firebase.googleapis.com` dan Google Analytics dari SDK.
  - **Ukuran gambar** — sepuluh `<img>` ikon mendapat `width`/`height` yang
    sama dengan ukuran kelasnya, jadi ruangnya dipesan sebelum SVG selesai
    didekode.
  - **Label FAQ** — eyebrow yang hanya mengulang judul ("Pertanyaan umum" /
    "Common questions" di atas "Hal yang sering ditanyakan" / "Questions people
    ask") diganti "Keamanan dan batasan" / "Safety and limits".
  - Verifikasi: `npm test` 53 berkas / 440 tes, `npm run typecheck` bersih,
    `npx vite build --outDir /tmp/si-dist3` bersih (dist tidak disentuh), 12
    pemuatan tanpa galat konsol.
  - Risiko yang dicatat: layar ber-login (dashboard, monitoring, riwayat,
    perangkat, pengaturan, profil, konsol admin) belum diukur karena butuh akun
    uji. SDK Firebase Analytics masih memanggil `googletagmanager.com` dan
    `google-analytics.com`; bukan render-blocking, tetapi keputusan privasi
    untuk aplikasi kesehatan belum diambil.
    (Risiko ini ditutup pada entri di atasnya: Analytics dihapus.)

- **2026-12-06 — Gerbang model, telemetri baterai, insiden per episode, dan perbaikan konsol admin (working tree).**
  - **Gerbang drift/parity** — `scripts/lib/rf-model.js` menjadi satu pemilik baca/flatten/inferensi;
    `scripts/export-model-cpp.js` memakainya ulang (header identik); `scripts/export-parity-vectors.js`
    menghasilkan 966 kasus ke `firmware/test/parity_vectors.h` dan
    `web-dashboard/src/utils/parityVectors.json`; `scripts/check-model-sync.js` memeriksa salinan web
    byte-identik, define, offset, setiap node, dan indeks anak yang harus tinggal di pohonnya; vektor basi
    menggagalkan gerbang. `npm run check:model` ditambahkan. Bug nyata ditemukan: indeks anak bersifat
    lokal per pohon tetapi C++ membacanya sebagai absolut, sehingga 19 pohon membaca daun pohon 0;
    `flattenModel` sekarang me-rebase. Skor C++ juga dipotong, bukan dibulatkan; kini `lround` sama
    dengan `Math.round` web.
  - **Baterai** — `firmware/include/battery.h` (dua konversi murni), `PIN_BATTERY 39`,
    `BATTERY_DIVIDER 2.0`, `BATTERY_SENSE_ENABLED 0` di `pins.h`, `readBatteryPercent()` median-of-5 di
    `main.cpp`. Selama pembagi 10k/10k belum disolder, `battery_percent` tidak dikirim dan dashboard
    menampilkan "tidak tersedia", bukan angka palsu.
  - **Insiden per episode** — firmware menulis `/devices/<id>/incidents/<startedAtMs>`: baris `open` saat
    aman→waspada, ditulis ulang saat puncak/skor naik minimal satu satuan, lalu `closed` saat
    waspada→aman. Waktu tutup dibekukan pada percobaan pertama agar retry jaringan tidak memanjangkan
    episode. `database.rules.json` mendapat node `incidents` mengikuti pola `readings`.
    `subscribeToIncidents` + `mapIncident` menggantikan query 100 baris terakhir; halaman Insiden
    memfilter `status` episode (berlangsung/berakhir/semua), triage tetap di `/triage/<deviceId>/<key>`.
  - **Konsol admin** — arsip/prune dipindai per halaman (`orderByKey` + `startAfter`) dengan batas baris,
    dialog konfirmasi berisi jumlah, tombol terkunci selama proses, dan hasil sebagian dilaporkan; insiden
    `open` tidak pernah dipangkas. "Online" memakai tick 30 detik; error per kartu perangkat; status
    pending per baris di Pengguna dan Insiden (klik ganda tidak menulis dua kali); batas 50 perangkat
    diakui di layar; aksi Pengguna tersedia di kartu mobile; tabel Ringkasan/Insiden/Pengguna berubah
    jadi daftar bertumpuk di bawah `md`; label aksi audit pindah ke i18n; ikon urut panah + `sr-only`;
    field pairing berlabel "ID perangkat" dengan hint dan error di bawah field; `admin.users.showing`,
    tombol coba lagi, dan unit `%` memakai kunci yang benar. `StatePanel.test` menerima `AdminEmpty`
    sebagai primitif state admin, sehingga halaman tidak perlu mempertahankan import mati.
  - Verifikasi: `npm test` 53 berkas / 440 tes, `typecheck` bersih, `build` bersih (dist ikut
    ter-rebuild); `pio test -e native` 17/17; `pio run -e esp32dev` dan `-e esp32_kanan` SUCCESS;
    `node scripts/check-model-sync.js` hijau.
  - Risiko yang dicatat: persentase baterai belum terverifikasi sampai satu perbandingan multimeter;
    ADC nonlinear di sekitar 2,1 V dan drop saat WiFi TX belum diukur. Episode yang terbuka saat
    perangkat reboot tetap `open` (tidak ada penutupan saat boot). Peringatan lama yang hanya ada di
    `history` tidak muncul sebagai insiden; halaman menyebutkannya di state kosong. Retensi masih manual.

- **2026-12-02 — Lima titik tekanan per kaki, sampling 200 Hz, portal WiFiManager (working tree).**
  Kontrak perangkat naik dari tiga region menjadi lima titik: `s1_hallux`,
  `s2_mt1`, `s3_mt3`, `s4_mt5`, `s5_heel`, ditambah turunan `forefoot_kpa`
  (= max S1–S4), `heel_kpa` (= S5), dan `peak_kpa` (= max kelimanya). Model
  **tidak berubah**: tetap dua masukan, `predict(peakPressure,
  sustainedDuration)`. Paket lama 3-region masih dibaca sebagai fallback
  (`forefoot`→MT3, `heel`→S5, `midfoot` dibuang).
  - **Web** — `types/insole.ts`, `firebaseRealtime.ts`, `InsoleContext`,
    `series.ts`, `incidents.ts`, `i18n` (id + en); heatmap lima node;
    `TelemetryChart` menggambar satu titik sekaligus (pemilih titik) dengan
    satu warna seri, karena lima garis berwarna sekaligus melanggar palet;
    riwayat dan CSV lima kolom; Monitoring punya pemilih titik dan jendela.
  - **Firmware** — `include/pins.h` baru (S1 32, S2 33, S3 34, S4 35, S5 36,
    buzzer 27, tombol BOOT 0); `main.cpp` membaca 5 ms (200 Hz), median-of-3,
    menyimpan puncak per detik, lalu inferensi dan uplink 1 Hz; WiFiManager
    membuka portal hanya saat BOOT ditahan atau belum ada kredensial (timeout
    180 s, boot normal 15 s), nama AP bisa ditimpa per board. `platformio.ini`
    menambah `tzapu/WiFiManager ^2.0.17` dan `huge_app.csv` (flash 38,2 % dari
    83 % di partisi lama, yang akan overflow).
  - **Docs** — `TRD.md`, `AFD.md`, `DBD.md`, `guidebook.html` (§2.4–§2.5, §5,
    §10–§13), Bab III (Tabel 3.2/3.4/3.8/3.9/3.12 + class/sequence/activity),
    empat sumber `docs/diagram/*.mmd`, `HARDWARE-SPEC.md` (pin map, penempatan,
    contoh kode, BOM, riwayat versi 1.3), dan `hardware-build-guide.html`/.md
    (kotak perubahan 2 Des, tabel panjang kabel lima titik, tabel sambungan,
    lampiran A, syarat lulus lima kanal, BOM). `DECISIONS.md` mencatat tiga
    ADR: ADR-024 (lima titik, model dua masukan), ADR-025 (200 Hz lokal, 1 Hz
    uplink), ADR-026 (portal WiFiManager).
  - Verifikasi: `npm test` 52 berkas / 433 tes, `typecheck` bersih, `build`
    bersih (dist ikut ter-rebuild); `pio run -e esp32dev` dan `-e esp32kanan`
    SUCCESS, `pio test -e native` 10/10; HTML panduan parse bersih, tabel MD
    dan pagar kode seimbang.
  - Risiko yang dicatat, bukan diperbaiki: `max` lima titik selalu ≥ `max` tiga
    titik, jadi ambang 45 kPa **harus diukur ulang**; FSR 402 jenuh ± 10 N
    (≈ 79 kPa) sementara `ADC_TO_KPA 0.085` menyiratkan 348 kPa, sehingga angka
    di atas ~79 kPa adalah ekstrapolasi; portal WiFi memblokir loop sampai
    180 s.

- **2026-11-24 — Panduan perakitan mencatat soldering yang sudah selesai (working tree).**
  `docs/hardware-build-guide.html` diperbarui: catatan sidebar, kartu status
  §00, catatan urutan §01, tabel bahan §02, fase 1, fase 2, fase 5, dan BOM
  lampiran C. Fase 1 sekarang memuat tiga aturan mengiris alur saat kabel sudah
  terpasang (urutan tertukar dari rencana). Fase 2 mendapat banner status, arti
  "kupas 3 mm itu kabel, bukan sensor", tabel tiga bagian sensor, tabel cara
  membaca multimeter, dan tabel panjang kabel F/M/H (± 35 cm). Fase 5 mendapat
  blok "uji satu kanal dulu" dengan tabel sambungan, sketsa 12 baris, dan tabel
  arti bacaan serial. Salinan `docs/hardware-build-guide.md` ikut disinkronkan
  dan bertanggal 24 November 2026.
  Verifikasi: HTML parse bersih, 21 section, 18 tabel konsisten kolomnya, 23
  tautan internal resolve, tanpa id ganda; MD 4 pagar kode seimbang, semua tabel
  konsisten, sepuluh frasa baru ada di kedua berkas; `git diff --check` bersih.

- **2026-11-22 — Salinan Markdown panduan perakitan (working tree).**
  `docs/hardware-build-guide.md` dibuat dari `hardware-build-guide.html`:
  delapan fase, tujuh lampiran, 13 tabel, 17 gambar (16 render + satu
  skematik), dan 19 kotak syarat lulus ikut seluruhnya. Callout jadi
  blockquote berlabel (Wajib / Perhatian / Saran / Info), sepuluh blok
  `<details>` dibuka jadi subjudul, SVG pembagi tegangan diekstrak ke
  `docs/schematics/fsr-divider.svg`, gambar tetap memakai path relatif.
  Kepala berkas menyebut tanggal salinan karena HTML tetap sumber resmi.
  Verifikasi: 294 potongan teks HTML (sel tabel, butir, paragraf) semuanya ada
  di MD; 48 heading tanpa slug ganda; 23 tautan internal resolve; 17 path
  gambar ada; 13 tabel konsisten kolomnya; tidak ada entitas atau tag HTML
  tersisa.
  Tiga cacat HTML ikut dibetulkan karena terlihat saat konversi:
  `align-items: nilai dasar` (2 tempat, seharusnya `center`), pembungkus hero
  bernama `soket pin` (seharusnya `div`), dan kepala tabel "Syarat lulus
  lulus"; ringkasan tabel bahan juga dikoreksi dari 15 ke 13 baris.

- **2026-11-19 — Rangkuman referensi eksternal per fase perakitan (working tree).**
  `docs/referensi-eksternal.md` baru: 13 panduan luar diringkas satu per satu
  (isi, yang diambil proyek ini, batasnya) dan dipetakan ke delapan fase lewat
  tabel peta cepat, ditambah tiga pencarian YouTube, tabel sumber yang sengaja
  tidak dipakai, dan templat sitasi APA untuk sumber web. Semua 16 tautan
  diperiksa HTTP 200 hari itu. Baris indeks ditambahkan di `docs/README.md`.
  Verifikasi: 0 tautan relatif rusak, 16/16 tautan luar hidup,
  `git diff --check` bersih.

- **2026-11-19 — Panduan perakitan ditulis ulang untuk kondisi nyata + dua versi isi kotak (working tree).**
  `docs/hardware-build-guide.html` diganti seluruhnya: 2.391 baris / 68 subjudul
  menjadi 1.522 baris / 16 subjudul, dengan detail teknis dilipat di `<details>`
  (10 blok) sehingga isi terlihat 1.076 baris. Struktur baru: §00 status nyata
  (pocket koin Rp1000, parit belum, soldering belum), §01 jalur cepat 8 fase,
  §02 meja kerja satu tabel, §03–§11 fase 1–8 plus kaki kedua, §12
  troubleshooting, §13 perawatan, lampiran A–F (diagram kabel, kalibrasi, BOM,
  keselamatan, arsip pouch kain, model 3D).
  Dua versi isi kotak ditulis lengkap: **A** dengan papan bolong 26 × 36 mm
  (3 resistor + header 5 pin, 11 titik solder) dan **B** tanpa papan (tiga
  bundel resistor inline), dengan tabel sambungan yang sama (GPIO 34/35/32,
  rel 3V3, rel GND, B±/OUT±) dan batas ruang hasil hitung model (3,0 mm di atas
  pin ESP32, 1,4 mm di atas tumpukan papan).
  Fase 1 (parit) dan fase 3 (tanam) ditulis untuk keadaan sekarang: aturan shim
  kedalaman 1,2–2 mm dan aturan pemusatan di pocket 24 mm.
  Verifikasi: tag seimbang, 20 section, 12 tabel konsisten, semua anchor TOC
  resolve, penanda `legend:start` utuh dan `annotate.py check` lulus (10 gambar,
  5 komponen), 16 `img` lampiran ada termasuk 6 render `case-*.png`, render
  Chrome headless 1440 px dan 375 px.
  Penyederhanaan bahasa pada hari yang sama: 18 istilah teknis diganti kata
  sehari-hari di bagian 00–13 (`parit` 29×, `pocket` 17×, `takik` 16×, `bibir`
  10×, `header` 9×, `bos` 8×, `lidah` 7×, `shim` 7×, `node` 7×, dan seterusnya)
  sehingga tidak ada lagi istilah itu di jalur kerja; label "Gerbang fase"
  menjadi "Syarat lulus fase". Ditambah **Lampiran G · Kamus istilah** (26
  entri), kotak "enam istilah yang paling sering" di §00, dan catatan di bawah
  tabel legenda bahwa nama di tabel memakai istilah teknis. Tabel legenda yang
  dihasilkan `legend.json` tidak diubah karena nama komponen juga tercetak di
  dalam 10 render. (working tree)

- **2026-11-19 — Panduan build diselaraskan dengan kotak pouch PETG (working tree).**
  §08 `docs/hardware-build-guide.html` ditulis ulang: kotak cetak 3D sebagai jalur
  utama (rongga 68 × 68 × 18, luar 73 × 73 × 20,5, tutup 3 mm, terpasang 23,5),
  urutan cetak dengan kupon uji lebih dulu, tabel dimensi (slot USB 12 × 6 dan
  10 × 6, slot kabel 5 × 4, alur band 44 mm, takik congkel, lidah 1,5 mm), denah
  rongga dengan rentang koordinat, dan perakitan 9 langkah. Jalur kain dipadatkan
  jadi subbagian "Versi kain". Lampiran 3D mendapat subbagian "Kotak cetak 3D"
  dengan enam render `case-*.png` yang sebelumnya tidak dipakai (Gambar 13–18;
  posisi pakai jadi 19–20), plus catatan bahwa baris legenda 9/10/13–14 tetap
  menggambarkan pouch kain karena tabelnya ditulis dari `legend.json`. Angka kain
  yang tertinggal dibersihkan di hero, meta, §00, §02 (neoprene/webbing diganti
  filamen PETG dan band elastis), §09, §11, §12, §13, §14; glosarium menambah
  empat istilah. Verifikasi: 16 `img` lampiran semuanya ada, tidak ada nomor
  gambar ganda, tag seimbang, dan `neoprene`/`65 × 80`/`10 × 8 × 3` hanya tersisa
  di konteks versi kain.

- **2026-11-17 — Kotak pouch cetak 3D: model, STL siap cetak, pemeriksa mesh.**
  Berkas baru `docs/3d/case.scad` (parameter FDM/resin, gerbang `assert`
  dimensi dan tata letak), `docs/3d/check-stl.py` (manifold, tertutup, jumlah
  cangkang, volume, normal), dan `docs/3d/build-case.sh` (gerbang → ekspor →
  periksa → berat → render). Ukuran dari pengukuran 2026-11-16: ESP32 50 × 27
  × 11, baterai 40 × 29 × 5,5, TP4056 20 × 13 × 5, papan bolong 36 × 26.
  Rongga 68 × 68 × 18, luar 73 × 73 × 23,5 mm, dua badan bercermin + satu
  desain tutup, penutup pas-cerat 0,15 mm dengan 2 pin pemandu dan 2 bos
  sekrup cadangan, alur band elastis 44 mm, dua slot USB (TP4056 dan ESP32),
  slot kabel 5 × 4, empat ventilasi Ø 2,5. Keluaran: `docs/3d/cetak/` (4 STL
  biner + 2 DXF + `README.md` lembar spesifikasi) dan 8 render
  `docs/3d/render/case-*.png`. Verifikasi: `build-case.sh` hijau, keempat STL
  LULUS (1 cangkang, 0 sisi batas, 0 degenerate, normal konsisten), bbox cocok
  hitungan, dua gerbang terbukti menolak nilai salah; berat terhitung 45,3 g
  per kotak.
  Tindak lanjut hari yang sama: kupon uji dirapikan (rel curb 41 → 38 mm, bbox
  kupon 60 × 40 × 17, ditambah dua `assert` batas kupon), ringkasan berat
  `build-case.sh` diperbaiki karena sebelumnya hanya menghitung satu tutup
  padahal tutup dicetak dua kali (**dua kotak 90,6 g**, dengan kupon 105,7 g),
  dan `cetak/README.md` mendapat bagian "Tata letak isi" (denah rongga, tabel
  rentang koordinat tiap komponen, tiga catatan praktis) serta tabel berat yang
  dikoreksi.
  Audit ketiga berkas lalu menemukan enam cacat desain dan semuanya diperbaiki:
  (1) soket USB TP4056 2,5 mm terlalu tinggi karena board tidak punya pad;
  (2) lubang pin pemandu menembus tepi luar tutup 0,15 mm sehingga **pin
  dihapus** (`USE_PINS = false`, karena lidah cincin penuh sudah memandu);
  (3) bibir penahan setinggi 1 mm berada di bawah alas board sehingga tidak
  menahan apa pun, kini 3,5 mm (ESP32) dan 2,5 mm (TP4056);
  (4) alur band 1 mm menyisakan lantai 1,5 mm, di bawah `MIN_WALL`, kini 0,8 mm;
  (5) ventilasi berada di area yang tertutup band, kini di y 22–30;
  (6) reses sekrup 2,6 mm menyisakan pelat 0,4 mm, kini 2 mm dengan sekrup
  kepala bulat rendah. Ditambah **takik congkel** Ø 6 mm di dinding bawah,
  TP4056 digeser 2 mm ke dinding (konektor 0,5 mm dari slot), dan tujuh gerbang
  baru di `case.scad` yang semuanya dibuktikan menolak nilai salah di
  `build-case.sh`. Verifikasi: pipeline hijau, keempat STL LULUS, berat 92 g
  (dua kotak) dan 107 g (dengan kupon), render `case-congkel.png` diperiksa.
  Spesifikasi band dilonggarkan dari 30–40 mm menjadi **20–40 mm** setelah
  pengguna membeli velcro 20 mm: alur 44 mm menerima keduanya, jadi tidak ada
  geometri yang berubah. (working tree)

  Temuan: pemeriksaan bentuk di `build-3d.sh` tidak pernah berjalan
  (`openscad --info` tidak pernah memuat `Simple: yes`); diganti `check-stl.py`,
  yang langsung menemukan `stl/insole.stl` memang dua cangkang (cover
  mengambang 0,02 mm, disengaja). `docs/3d/params.md` dan `contents.json`
  diselaraskan; §08 `docs/hardware-build-guide.html` dapat subbagian
  "Alternatif: kotak cetak 3D"; lampiran 3D mencatat empat berkas baru.
  (working tree)

- **2026-11-16 — Perbandingan lima algoritma dari lima jurnal pada data latih DFN-DS.**
  Lima model dilatih dan diuji pada lipatan pasien yang sama dengan Random
  Forest: Decision Tree (Sheikh 2025), ANN/MLP (Darwich 2023), SVM (Agrawal
  2023), AdaBoost (Agrawal 2024), Fuzzy Cognitive Map (Ramirez-Bautista 2022).
  Skrip baru: `scripts/export-folds.js` (memakai `groupedFolds` dari
  `train-model.js`) dan `scripts/compare-models.py` (scikit-learn lewat `uv`,
  versi dipin di `scripts/requirements-ml.txt`). Protokol: grouped 5-fold,
  scaler hanya lipatan latih, ambang keputusan dipilih pada lipatan latih,
  tanpa tuning. Hasil data bersih: DT dan AdaBoost 1,000; ANN, SVM, FCM
  0,995 ± 0,005; AUC 1,000 untuk semua. Sapuan gain: semua model turun ke
  0,61 pada ×1,3, dan baseline aturan mereproduksi 78,41 % (×0,9) serta
  82,36 % (×1,1) dari paket bukti lama dengan selisih nol.
  Temuan yang dicatat: `sustained >= 1` setara dengan `peak >= 45 kPa` pada
  seluruh 81.000 sampel, sehingga masalahnya efektif satu dimensi.
  Keluaran: `docs/evidence/perbandingan/` (index.html 12 bagian, 11 gambar
  SVG+PNG, metrics.json, config.json, README, ringkasan konsultasi) dan
  `docs/perbandingan-algoritma.md`. Verifikasi: dua kali jalan menghasilkan
  JSON identik setelah kolom waktu latih dikeluarkan, 11 SVG lolos parser,
  HTML tanpa tag tak seimbang dan tanpa URL eksternal. (working tree)

- **2026-11-16 — Varian insole "tanpa ceruk, parit tetap" (opsi B).**
  `docs/hardware-build-guide.html` §07: callout "Boleh tidak menceruk?" diganti
  menjadi prosedur tujuh langkah untuk jalur pendek (lewati langkah 1–6, tetap
  buat parit 3–3,5 × 2–2,5 mm, tempel sensor dengan double tape 0,1 mm atau
  B-7000 di tepi film, lem cover 3 mm di sekeliling sensor), plus catatan
  penyimpangan 0,5 mm dan larangan menggeser sensor setelah kalibrasi.
  Pengantar Langkah 3 dan Langkah 4 menyesuaikan ("takik bila memakai ceruk"),
  dan §00 mencatat varian yang dipilih. Verifikasi: parser HTML bersih, 17
  section, 19 tabel, anchor resolve, render Chrome headless 1440 px.
  (working tree)

- **2026-11-16 — Daftar bahan per bagian di panduan hardware.**
  `docs/hardware-build-guide.html`: bagian 05 sampai 11 masing-masing dibuka
  dengan blok "Bahan & alat bagian ini" (kartu Bahan dan Alat), sehingga bahan
  satu tahap bisa disiapkan tanpa membeli seluruh BOM lebih dulu. §05 diberi
  callout bahwa heat shrink 3 mm harus ada sebelum menyolder, dan §00 diberi
  callout belanja yang menyebut heat shrink sebagai satu-satunya penahan tahap
  solder; papan bolong dan B-7000 baru dipakai di §07–§08. Verifikasi: parser
  HTML tanpa tag menggantung, 17 section, 19 tabel, semua anchor resolve,
  render Chrome headless 1440 dan 375 px. (working tree)

- **2026-11-15 — Panduan hardware: status pekerjaan, ceruk/parit, pouch, isi pouch dua versi.**
  `docs/hardware-build-guide.html`: bagian baru §00 "Posisi pekerjaan & sisa
  langkah" (kartu sudah/belum selesai, urutan delapan tahap). §02: FSR harus
  diukur (12,7 vs 14,7 mm), buzzer jadi opsional, LiPo 503040, TP4056 empat pad
  + RPROG, papan fiber single 5 × 7 dua buah, heat shrink 3 mm, header 2,54 mm,
  tambahan B-7000, busa 3 mm, webbing 25 mm, benang nylon, tali pengaman. §04:
  tabel jalur `B±`/`OUT±` dan tabel arus pengisian (2 kΩ = 580 mA). §05: heat
  shrink dipasang sebelum menyolder. §07: ceruk 1 mm dengan pembatas isolasi
  kertas, takik ekor, parit 2–2,5 mm di alas, callout "boleh tidak menceruk",
  catatan penyimpangan 3D, cover 12 jam, uji sebelum/sesudah lem, pola karton.
  §08: pola, pembersihan, prosedur lem Fox, jahitan, tabel tiga lubang, tabel
  sambungan GPIO, isi pouch versi A (papan 3 × 4) dan versi B (inline),
  polaritas JST, penutupan velcro + tali pengaman. §09–§13 dan glosarium
  disesuaikan; daya tahan baterai 8–10 jam dikoreksi menjadi 3–4 jam; semua
  pemeriksaan buzzer jadi bersyarat. Verifikasi: parser HTML tanpa tag
  menggantung, 19 tabel dengan jumlah sel konsisten, semua anchor resolve,
  em dash 4 (tidak bertambah), render Chrome headless di 1440 dan 375 px.
  (working tree)

- **2026-11-15 — Pemilih perangkat (kaki kiri/kanan) di dashboard.**
  `usePairedDevice` kini mengembalikan `{ deviceIds, deviceId, selectDevice }`:
  id diurutkan, pilihan disimpan per akun (`pairedDeviceId:<uid>`), dan pilihan
  yang sudah tidak dipasangkan dibuang. `DeviceSwitcher` muncul di baris header
  desktop dan mobile hanya bila ada dua perangkat atau lebih, dengan label
  "Kaki kiri/kanan" untuk `insole-01/02` dan id mentah untuk id lain.
  `InsoleContext` mereset sampel, riwayat, register insiden, dan verdict saat
  `deviceId` berubah, supaya angka kaki lama tidak tampil di bawah label kaki
  baru selama langganan baru dibuka. Verifikasi: `npm test` 52 berkas /
  434 uji (6 uji hook, 3 uji komponen, 1 uji reset konteks), `tsc --noEmit`
  bersih, `vite build` ke `/tmp` sukses, `web-dashboard/dist` tidak disentuh.
  (working tree)

- **2026-11-15 — `DEVICE_ID` bisa dioverride per board tanpa menyentuh `config.h`.**
  `firmware/src/main.cpp` menerima `-DDEVICE_ID_OVERRIDE` (di-`#undef` lebih
  dulu) sehingga board kedua bisa menulis ke `devices/insole-02/...` tanpa
  mengedit `include/config.h` yang git-ignored. `firmware/platformio.ini`
  menambah environment `esp32_kanan` yang mewarisi `esp32dev` dan menambahkan
  flag itu, jadi tidak ada lagi mengomentari-buka komentar tiap ganti board:
  kaki kiri `-e esp32dev`, kaki kanan `-e esp32_kanan`. Verifikasi:
  `pio run -e esp32_kanan` SUCCESS dan string `insole-02` muncul 1× di ELF;
  `pio run -e esp32dev` SUCCESS tanpa `insole-02` (0×); `pio test -e native`
  10/10 lolos. (working tree)

- **2026-11-14 — Status opsional PCB dan kejujuran jalur daya di panduan hardware.**
  `docs/hardware-build-guide.html`: BOM §02 dapat baris `PCB bolong 5 × 7 cm
  (opsional)` (qty 1, dipotong jadi dua board 2 × 2 cm); §05 langkah 1 diubah
  dari perintah menjadi pilihan, ditambah callout "Tanpa PCB pun bisa"; §08
  menyebut papan resistor sebagai isi pouch; callout buzzer menegaskan sistem
  tetap hidup tanpa buzzer dan tipenya harus aktif 3,3 V; §04 diberi anchor
  `#daya` dan callout uji brownout (AMS1117 butuh ±4,4 V, boost MT3608 hanya
  kalau `3V3` < 3,1 V atau board reboot), dirujuk dari §05 langkah 5.
  `docs/guidebook.html` baris power diselaraskan menjadi
  `TP4056 → VIN (boost 5V hanya jika brownout)`. (working tree)

- **2026-11-13 — Paket bukti 2 kelas + penyelarasan dokumen kontrak.**
  `scripts/evidence.js` ditulis ulang: tidak lagi membaca `data.train` /
  `data.validation` dan tidak lagi membandingkan ambang 200 vs 70 kPa. Validasi
  silang dipanggil dari `scripts/train-model.js` (`crossValidate`), jadi laporan
  dan log pelatihan memakai protokol yang sama. Isi paket: audit data (81.000
  sampel, 4.347 ≥ 45 kPa, 93/135 pasien, rasio 17,6:1), tiga skema pada lipatan
  identik, matriks konfusi, sapuan gain ×0,9–×1,3 (78,4% / 100% / 82,4% / 69,7%
  / 60,9%), uji ketahanan (noise, gain, sensor mati), 8 kasus kontrak, peta
  tingkat, dan DFN vs DM (AUC 0,536; gerbang 0,650 tidak lulus). Grafik baru:
  `ambang-counts`, `confusion`, `cv-skema`, `gain-error`, `ketahanan`,
  `peta-kontrak`; grafik narasi lama (`confusion-70/200`, `peta-ambang-70/200`,
  `perbandingan-model`) dihapus. Keluaran: `docs/evidence/{hasil-pengujian-model.html,
  konsultasi-1-halaman.html,metrics.json,README.md,charts/*}`.
  Dokumen diselaraskan ke kontrak 2 kelas: `DESIGN.md`, `README.md` (root),
  `docs/PRD.md`,
  `docs/TRD.md`, `docs/AFD.md`, `docs/BSD.md`, `docs/DBD.md`, `docs/IPD.md`,
  `docs/ROADMAP-RF.md`, `docs/README.md`, `docs/rf-model-report.md` (ditulis
  ulang), `docs/validation-report.md` (3.2/3.3 ditulis ulang),
  `docs/thesis-defense.md`, `docs/hardware-build-guide.html` (uji alarm, kontrak,
  batas FSR), `models/README.md`, `datasets/README.md`, `docs/diagram/README.md`,
  dan diagram `gambar-3-7/3-8/3-14`. (working tree)

- **2026-11-13 — Propagasi kontrak 2 kelas / 45 kPa ke model, firmware, web, dan dokumen.**
  `models/rf-model.json` v2.0 diekspor ulang (20 pohon, 60 simpul, `rule.warningKpa`
  45, `levels: [safe, warning]`, tanpa `dangerRule`/`effectiveWarningKpa`),
  disalin ke `web-dashboard/src/utils/rf-model.json` (byte-identik, dijaga
  `rf-modelSync.test.js`), dan diekspor ke `firmware/include/rf-model-data.h`
  (`WARNING_PEAK_KPA` 45; `safeCount`/`warningCount` menjadi `uint32_t` karena
  SMOTE membuat populasi daun melewati 65.535).
  Kontrak tingkat dipegang **dua arah** di `randomForestRisk.ts` dan
  `RandomForest.cpp`: `peak >= 45` → warning, selain itu safe; suara pohon hanya
  memetakan skor ke pita level (`alignScoreToLevel`), karena pohon memisah pada
  `sustained > 0` dan tanpa kontrak masukan 40 kPa/12 s di Risk Explorer akan
  tampil Waspada. `levelFromVotes`, level `danger`, meter durasi 20 s, baris
  ambang danger, dan seluruh copy danger dihapus dari `types/insole.ts`,
  `InsoleContext`, `incidents`, `firebaseRealtime`, `AlertModal`, `PlantarHeatmap`,
  `StatusChip`, `HeroTimeline`, `HowItWorks`, `RiskExplorer`, `HistoryPage`,
  `ProfilePage`, `DashboardPage`, `MonitoringPage`, `SettingsPage`, `DevicePage`,
  halaman admin, `audioAlert.ts` (satu nada), dan `i18n.ts` (id+en). Baris
  `danger` lama di RTDB dibaca sebagai `warning`, skor lama dipetakan ke pita
  levelnya.
  Verifikasi: `npm test` 50 berkas / 424 uji lolos, `npm run typecheck` bersih,
  `npm run build` sukses; `pio test -e native` 10/10 lolos (`~/.platformio/penv/bin/pio`).
  `docs/guidebook.html` ditulis ulang ke sistem 2 kelas/45 kPa (dataset, protokol
  validasi silang, kontrak, pita skor, buzzer, Figshare 9,8% ≥ 45 kPa, batasan);
  `DECISIONS.md` ADR-021 (men-supersede ADR-008/019), `READY.md`, `CHANGELOG.md`,
  `docs/bab-iii-kegiatan-pelaksanaan.md`, `docs/thesis-methodology.md`,
  `docs/IPD.md`, dan `docs/ROADMAP-RF.md` diselaraskan. (working tree)

- **2026-11-13 — Dataset 2 kelas (45 kPa) dan pipeline validasi silang.**
  Temuan yang mengubah rencana: run terpanjang di atas 45 kPa di DFN-DS hanya
  **13 sampel (1,3 detik)**, karena dataset ini rekaman berjalan dan satu kaki
  menapak < 1 detik per langkah. Syarat "bertahan 5 detik" karena itu
  menghasilkan **nol** sampel positif, dan aturan lama pun (`sustained >= 20 s`)
  tidak pernah menyala. Aturan label yang dipakai sekarang: `warning <=> peak >=
  45 kPa`; durasi dikeluarkan dari definisi label dan tetap hanya relevan di
  perangkat saat pasien berdiri.
  `scripts/prepare-dataset.py`: `CALIBRATION_ANCHOR_KPA` (35, jangkar skala —
  p75 mentah dipetakan ke 35 kPa) dipisahkan dari `WARNING_KPA` (45, batas
  operasional) supaya mengubah ambang tidak menggeser seluruh dataset;
  `sustained` dihitung ulang di ruang kPa sebagai panjang run di atas 45; split
  107/28 dihapus dan seluruh 135 pasien menjadi `patients`; skema v2.0 dengan
  `labelRule` yang diekspor. Hasil: 81.000 sampel utuh, 4.347 warning (5,4%),
  93/135 pasien, rasio 17,6:1, 0 label tidak konsisten, keluaran deterministik
  (sha256 identik pada dua regenerasi, ~30 detik).
  `scripts/train-model.js` ditulis ulang: `StratifiedGroupKFold` manual 5 lipatan
  (strata = pasien punya warning / tidak, karena 42 dari 135 pasien tidak pernah
  melewati 45 kPa), tiga skema pada lipatan yang sama, dan SMOTE kelas minoritas
  k=5 dengan tetangga hanya dari pasien yang sama, sintesis di ruang 3 region
  lalu `peak` dihitung ulang, dijalankan hanya di dalam lipatan latih, seed 42.
  Hasil: ketiga skema **identik 100%** di kelima lipatan — label berasal dari
  aturan, jadi RF meniru aturan itu, dan SMOTE tidak mengubah apa pun pada
  17,6:1 dengan batas kelas yang bersih. Uji galat penguatan (deret digeser lalu
  `sustained` dihitung ulang, persis seperti firmware menghitungnya) membuat
  ketiganya runtuh bersamaan: x0,9 78,4%, x1,1 82,4% (4.181 alarm palsu),
  x1,2 69,7% (10.067), x1,3 60,9% (16.836). Kesimpulan yang dipakai di Bab IV:
  tidak ada classifier yang membeli ketahanan terhadap galat kalibrasi;
  perbaikannya ada di kalibrasi FSR, bukan di model. `models/rf-model.json`
  tidak ditulis karena kontrak web + firmware masih 3 tingkat. (working tree)

- **2026-11-13 — Lampiran 3D: 10 gambar berlabel + legenda bernomor.**
  `docs/3d/legend.json` (21 komponen, nomor = urutan array + 1) dan
  `annotations.json` (kamera, judul, titik penunjuk tiap gambar) menjadi satu
  sumber untuk semua render. `annotate.py`: badge mengikuti ukuran bola penanda,
  penata letak label berbasis biaya (8 arah × 7 jarak, menghindari label lain,
  badge, dan siluet objek), kanvas/margin per gambar, penempatan label eksplisit,
  alpha bertahap di tepi siluet, dan pemotongan bingkai (silinder penanda
  pergelangan dipotong di garis judul). Tabel legenda di
  `docs/hardware-build-guide.html` ditulis ulang `emit` dari `legend.json` di
  antara penanda `legend:*`, jadi nomor gambar dan nomor tabel tidak bisa
  melenceng. Geometri: `COVER_GAP` 0,02 mm dan `FILM_Z` +0,05 mm menghapus garis
  z-fighting pada cover tembus pandang, `ribbon()` memakai satu `offset()`
  polygon, dan potongan DETAIL mewarnai dinding potongan dengan warna alas.
  Lampiran `#model3d` ditulis ulang: Gambar 5–14 (bahan, terakit, ledak, detail
  midfoot, tampak atas berskala, pouch depan–belakang, isi pouch, posisi pakai ×2),
  tabel legenda 21 baris, bagian "cara membaca gambar", tabel berkas.
  Verifikasi: `build-3d.sh` hijau (emit → check → 10 render → 2 STL), `check`
  melaporkan 10 gambar dan semua penunjuk cocok dengan legenda. (working tree)

- **2026-11-12 — Bab III + 13 diagram Mermaid.**
  `docs/bab-iii-kegiatan-pelaksanaan.md` (531 baris): 3.1 metode (Waterfall +
  CRISP-DM), 3.2 kebutuhan (13 FR, 7 NFR), 3.3 perancangan (UML, arsitektur,
  skema Firebase, flowchart, wiring, antarmuka), 3.4 model Random Forest,
  3.5 rancangan pengujian, plus 16 tabel, Lampiran A–E. `docs/diagram/` kini
  memuat 13 `.mmd` + `README.md`: nomor diurutkan ulang mengikuti urutan
  kemunculan (3.9 diagram blok, 3.10 component, 3.11 deployment, 3.12 ERD,
  3.13 flowchart sistem, 3.14 flowchart inferensi). Keputusan yang dikunci:
  ambang firmware (200 kPa) sebagai acuan sehingga Tabel 2.4 Bab II tinggal
  diubah 70 → 200 kPa (syarat 0,1 detik sudah sesuai `DANGER_SUSTAINED_RAW` = 1),
  ALERT tetap turunan tanpa node baru, 16 halaman (12 publik+pengguna, 4 admin),
  jenjang D3 dengan gelar Ahli Madya. Verifikasi: 13 berkas lolos render Kroki
  (HTTP 200), rasio gambar diukur untuk saran lebar di README, `id_language_check.py`
  bersih dari `kalimat_panjang` dan `konjungsi` (179 temuan sisa semuanya palsu:
  171 nomor subbab, 6 baris lanjutan APA, 1 frekuensi kata "data", 1 peringatan
  generik). Ekspor DOCX belum: `pandoc` tidak terpasang. (working tree)

- **2026-11-12 — Model 3D insole & pouch: OpenSCAD + gambar kerja CADCraft.**
  Folder baru `docs/3d/`: `params.md` (satu sumber angka), `build-cad.py`
  (gambar kerja 2D lewat `cadcraft-cli`: denah insole, potongan, pola pouch,
  perakitan pouch → DXF/SVG/PDF/PNG di `cadcraft/out/`), empat model OpenSCAD
  (`insole.scad` dengan mode `LIFT` dan `GHOST`, `pouch.scad`, `pouch-contents.scad`,
  `assembly.scad`), dan `build-3d.sh` yang membangun ulang semuanya: 4 gambar
  kerja, 6 render (`render/`), 2 STL (`stl/insole.stl`, `stl/pouch-shell.stl`).
  Panduan `docs/hardware-build-guide.html` mendapat lampiran `#model3d`
  (Gambar 5–9) berisi keenam render, tabel letak isi pouch, penyimpangan
  channel, dan cara membangun ulang; `docs/guidebook.html` mencatat folder
  `docs/3d/`. Asumsi yang dipakai: insole EU 42 (L 270, lebar bola 95, tumit
  62), sensor di garis tengah pada 22,5 / 52,5 / 82,5 % dari ujung depan,
  rongga pouch 65 × 80 × 20 mm. Penyimpangan yang disengaja: channel 3,5 × 1,5
  mm (panduan 3 × 1–2) karena bundel 6 inti AWG 30 berukuran Ø ± 3,2 mm;
  kedalaman total tetap 3,0 mm dengan relief 1,5 mm di bawah cover.
  Verifikasi: `./docs/3d/build-3d.sh` selesai tanpa galat, STL dilaporkan
  `Simple: yes` oleh OpenSCAD, keempat DXF lolos `cadcraft-cli info`, dan
  keenam render diperiksa satu per satu. (working tree)

- **2026-11-12 — Paket bukti model RF (`scripts/evidence.js`).**
  Generator baru menghitung ulang semua angka dari `models/training-data.json`
  dan `models/session-dataset.json`, lalu menulis `docs/evidence/` (laporan
  HTML A4, halaman konsultasi satu halaman, `metrics.json`, 12 grafik SVG +
  PNG). Model produksi tidak disentuh. Temuan yang sekarang terbukti dengan
  angka: 0/81.000 sampel mencapai 200 kPa (puncak 87,06 kPa), 31 sampel ≥70 kPa
  hanya di 3 pasien dan semuanya data latih, 0 sampel validasi ≥70 kPa
  (puncak 62,99 kPa), sehingga kelas Bahaya tidak bisa dilatih maupun
  divalidasi. Model 20 pohon ternyata 20 tunggul kedalaman 1 (60 simpul, 19
  split pada `sustained`, 1 pada `peak` 34,97 kPa) — bukti bahwa RF hanya
  menyalin aturan ambang. Uji tambahan: aturan vs pohon tunggal vs RF identik
  (macro-F1 100%), CV 5 lipatan per pasien 100% ± 0, uji ketahanan (gain ×1,2
  mengubah 22,4% keputusan, sensor midfoot mati 0,02%), dan DFN vs DM
  out-of-fold AUC 0,503 (tidak lulus gerbang 0,650; demografi 0,525).
  Dua skenario ambang (200 dan 70 kPa) dilaporkan berdampingan, termasuk
  kontrak klinis `[70 kPa, 1 s]` → Waspada (200) / Bahaya (70).
  Verifikasi: `node scripts/evidence.js` selesai tanpa galat, 12 SVG lolos
  parser XML, 12 PNG tertulis, `undefined`/`NaN` nol di kedua halaman HTML.
  (working tree)

- **2026-11-11 — Sitasi: daftar pustaka terverifikasi, 5 slot `[sitasi]` diisi.**
  Ekspor Mendeley grup TA (`docs/refs/ta.ris`, 19 entri) diurai, lalu setiap
  entri ber-DOI diperiksa ulang ke Crossref/OpenAlex. Hasilnya
  `docs/daftar-pustaka.md`: 23 entri APA 7 + audit metadata. Enam kesalahan
  ekspor dikoreksi (Najafi 2018 sebenarnya *Wound Care Management* 1(1), bukan
  JDST; DOI Ramirez-Bautista, Alali, dan Veran dilengkapi; URI Ahsan rusak;
  `e26161` di `RENCANA-PERBAIKAN.md` keliru, yang benar `10(9), e29672`). Empat
  entri yang sebelumnya belum lengkap dilengkapi: Ahmadinia 2026 (Master's
  thesis, Metropolia University of Applied Sciences, Theseus), Lapono 2024
  (*Jurnal Fisika* 9(2), 6–9), Maharani 2026 (*Jurnal Ilmiah Kesehatan Rustida*
  13(2), 168–185), Supriyatin 2023 (SNPPKM 3(1), 20–26; DOI penerbit 404 di
  doi.org, jadi dipakai URL laman artikel). Empat referensi ditambahkan di luar
  grup: Zhong dkk. 2025 (MSSDA/DFN-DS), Chinarro dkk. 2026 (dataset OptiTrack v2
  di Zenodo, DOI 10.5281/zenodo.22936249), Ngui dkk. 2025 (dataset DFU, DOI
  `10.25954/e6yc-n159`), dan Breiman 2001. `docs/thesis-methodology.md`:
  §3.2.1 → Zhong dkk. 2025, §3.2.2 → Chinarro dkk. 2026, §3.2.3 → Ngui dkk.
  2025, §3.4 → Breiman 2001, §3.9.1 → Castro-Martins dkk. 2024 (kutipan
  verbatim "below 200 kPa" diverifikasi di PMC11064085). `datasets/README.md`
  juga mengoreksi OptiTrack menjadi Zenodo (`10.5281/zenodo.22936249`) dan
  mencatat lisensi ketiga dataset.
  Verifikasi: 19 DOI resolve, `docs/README.md` diberi indeks, code fence
  seimbang, tanpa baris >90 di `thesis-methodology.md`. (working tree)

- **2026-11-11 — Panduan hardware: penyederhanaan bahasa & aturan commit besar.**
  Menulis ulang langkah-langkah di `docs/hardware-build-guide.html` (bahan/elektronik,
  potong kabel silikon 30 AWG & soldering FSR, fabrikasi insole EVA 5 mm & cover 2 mm,
  serta pouch neoprene/rubber sheet) dengan istilah praktis ramah perakit/pemula.
  Menambahkan aturan di `AGENTS.md` agar commit tidak dilakukan terlalu sering untuk
  perubahan kecil, melainkan dikumpulkan menjadi commit bermakna besar saat diminta.
  (working tree)

- **2026-11-10 — Landing: motion dan struktur ulang; konsol admin: copy error.**
  Landing pecah menjadi `components/landing/landingData.ts` (isi), `SectionIntro`
  (pembuka bagian berulang), `HowItWorks` (tiga langkah + vignette), dan
  `hooks/useLandingMotion.ts` (tiga efek); `LandingPage.tsx` tinggal komposisi.
  Motion diperluas, mesinnya CSS saja karena `shell.test.tsx` melarang
  `framer-motion` dan `index.css` sudah punya blok `prefers-reduced-motion`:
  kartu ikut `scale(0.985)`, garis pembuka bagian menggambar `scaleX` 400 md,
  eyebrow/judul/lead masuk berurutan 80/160/240 md, chip level risiko cross-fade
  180 md, skor `RiskExplorer` menghitung naik 300 md hanya saat preset diklik
  (drag slider langsung mengikuti model), sheet menu 160 md, ikon kartu ikut
  terangkat 150 md. `pagesContract.test.js` sekarang memindai
  `components/landing/*` juga, supaya ekstraksi tidak melemahkan gerbang token.
  Konsol admin: `utils/adminErrors.ts` memetakan kode Firestore/RTDB ke
  sebab + langkah berikutnya (tidak pernah mencetak pesan SDK berbahasa Inggris),
  Ringkasan memakai skeleton alih-alih `0`/tanda pisah sebagai klaim, band audit
  kosong membawa `body`, header aksi Insiden memakai kunci sendiri, role tampil
  sebagai "Admin"/"Pengguna", judul perangkat "Perangkat {id}", konfirmasi
  menyebut nama (dan role) akun yang disentuh, kegagalan mirror/audit menjadi
  satu slot peringatan (bukan "tindakan gagal"), target sentuh AdminLayout 44 px.
  Verifikasi: `npm test` 50 file / 430 tes, `tsc --noEmit`, build ke direktori
  sementara. (working tree)

- **2026-11-10 — Audit frontend: klaim landing, motion, dan konsistensi layout.**
  Landing berhenti mengklaim 10 pembacaan/detik (firmware 1 Hz), ambang bahaya
  70 kPa/0,1 dtk (mesin 200 kPa pada satu sampel), dan fitur yang sudah dihapus
  (ambang yang bisa diatur, getaran, notifikasi peramban); tile laju sampel di
  `docs/guidebook.html` ikut 1 Hz. Entrance animation di shell (250 md) dan
  stagger Dasbor (80 md/kartu) dihapus karena `DESIGN.md` melarang entrance
  animation di MOTION 1; kartu fitur landing memindahkan `data-reveal` ke
  wrapper supaya hover kembali 150 md dan shadow tidak melompat. Tombol "Simpan
  profil" kini menyimpan sungguhan: `users/<uid>.displayName` → `updateProfile`
  → state, dengan banner gagal yang jujur, dikunci 3 tes baru di
  `useAuth.test.tsx`. Label ambang Settings dipendekkan dan angka rata bawah,
  tabel admin tidak lagi scroll ganda, sel aksi Dasbor `px-6`, aria durasi
  slider membawa desimal, import `PageHeader` mati dihapus, panel statistik
  Profile memakai "Belum ada insiden tercatat". Verifikasi: `npm test` 49 file /
  426 tes, `tsc --noEmit`, build ke direktori sementara. (working tree)

- **2026-11-10 — Ambang jadi konstanta + hapus akun sungguhan.** Ambang risiko
  (35/200 kPa, 20 dtk) sekarang satu konstanta klinis di web dan firmware:
  editor Settings, override `riskThresholds.v2`, node `config/global`,
  `setGlobalConfig`/`subscribeToGlobalConfig`, halaman dan tab Konfigurasi admin
  dihapus; Settings menampilkan tiga nilai sebagai fakta. Penghapusan akun
  dipindah ke Profile (pemilik): re-auth kata sandi → hapus mirror RTDB
  (termasuk pairing) → hapus dokumen Firestore → `deleteUser`, dengan pemulihan
  profil bila langkah terakhir gagal; akun admin ditolak. Tombol Hapus di konsol
  admin dihapus, Nonaktifkan tetap. Rules `database.rules.json` dan
  `firestore.rules` di-deploy ke `sole-3b2e8`. `DESIGN.md`, `docs/AFD.md`, dan
  `web-dashboard/README.md` diselaraskan (empat tab, Settings baca saja, hapus
  akun); PRD lama `tasks/` dibiarkan sebagai riwayat. Verifikasi: `npm test` 49
  file / 423 tes, `tsc --noEmit`, build ke direktori sementara, rules
  syntax+compile lolos. (working tree)

- **2026-11-08 — Firmware flashed, boot terverifikasi.** Board ESP32-D0WD-V3
  ter-flash dan boot bersih: WiFi tersambung, `Firebase configured`,
  `RandomForest model loaded (20 trees)`, sampel live dengan transisi
  `warning`/`safe` dan buzzer. Tiga penghalang ditutup: port tidak terdeteksi
  (USB dicolok, `/dev/ttyUSB0` CP2102 `10C4:EA60`), izin (`qihh` masuk grup
  `uucp` permanen), dan port sibuk (serial monitor lama, PID 127660). Di
  `firmware/platformio.ini`: `[platformio] default_envs = esp32dev` supaya
  `pio run` tidak ikut membangun env `native` tanpa `main()`, dan
  `upload_speed` 921600 → 460800 karena 921600 gagal `Unable to verify flash
  chip connection`. Flash 83,1% (1089753 / 1310720 byte). `READY.md`
  diselaraskan (path `pio`, grup `uucp`, baud, ambang danger 200 kPa).
  Verifikasi: `pio run` SUCCESS 46,5 s, upload SUCCESS 28,9 s, log boot di
  atas. (working tree)
- **2026-11-08 — Dokumen: batas penggunaan + koreksi klaim metodologi.**
  `docs/thesis-methodology.md`: §3.3 tidak lagi mengklaim label per grup pasien
  (label sebenarnya `peak >= 35 kPa`; klausa `sustained >= 200 sampel` tidak
  pernah tercapai karena run terpanjang 30 sampel), §3.1 laju data 10 Hz
  menjadi 1 Hz, §3.4 mencatat batas yang dipelajari berimpit dengan ambang
  label, §3.5 `minSamples` 2/5 menjadi 4, §3.6 kasus kontrak 80 kPa menjadi
  199/210 kPa, §3.7 dan §3.8 memuat catatan sirkularitas, §3.9 diperluas
  menjadi indikasi, arti ambang di luar populasi, risiko negatif palsu, dan
  prasyarat pemakaian. `docs/guidebook.html` §13 mengikuti. Verifikasi: HTML
  seimbang, code fence seimbang. (working tree)
- **2026-11-08 — Model sesi DFN/DM diuji, gagal gerbang, tidak dipakai.**
  Dua skrip baru: `scripts/prepare-session-dataset.py` membangun
  `models/session-dataset.json` (135 sesi, 1 baris per pasien, 17 fitur
  tekanan), dan `scripts/train-session-model.js` melatihnya dengan 5-fold
  cross-validation berstrata. Gerbang ditetapkan sebelum melihat hasil:
  OOF AUC >= 0,65 **dan** >= AUC fitur tunggal terbaik + 0,03. Hasil: AUC 0,503,
  akurasi 60,7% (baseline mayoritas 69,6%), fitur tunggal terbaik 0,531.
  Kontrol demografi (umur/sex/durasi DM/BMI) hanya 0,525, jadi bukan pipeline
  yang rusak. `models/session-model.json` **tidak diekspor**. Mesin pohon
  diekstrak ke `scripts/lib/forest.js`; `models/rf-model.json` yang dihasilkan
  ulang identik byte-per-byte. (working tree)
- **2026-11-06 — Dokumentasi: aturan guidebook, 6 dokumen spesifikasi baru.**
  `AGENTS.md` ditambah aturan "jaga `docs/guidebook.html` tetap mutakhir pada
  perubahan material" (rules + tabel markdown upkeep; diedit atas permintaan
  pemilik). `docs/` ditambah `PRD.md`, `TRD.md`, `AFD.md`, `DBD.md`, `BSD.md`,
  `IPD.md`; `docs/README.md` dan `CHANGELOG.md` diperbarui; `guidebook.html`
  disinkronkan (struktur folder + tabel dokumen terkait). `README.md` root
  menambah indeks 6 dokumen. Bersih-bersih: `DESIGN1.md` dan `WORKFLOW.md`
  (root, duplikat/scratch, untracked) dihapus. Verifikasi: anchor
  guidebook utuh, 0 em dash, semua code fence `.md` seimbang, tautan internal
  resolve. (working tree)
- **2026-11-06 — Guidebook HTML lengkap di `docs/guidebook.html`.** Satu berkas
  mandiri (tanpa CDN) yang mengikuti token `DESIGN.md`: kanvas `#EFEFEC`, kartu
  putih, aksen sage, tanpa heks liar di komponen. Empat belas bagian untuk tiga
  audiens (dosen/pembimbing, developer, pengguna akhir): gambaran & tujuan,
  dasar teori (DM, DPN, DFU, FSR, agregasi region), arsitektur & alur data,
  metode hybrid Random Forest + aturan klinis (DFN-DS, praproses, konfigurasi,
  pita skor, kontrak klinis, metrik), cara kerja firmware & web, tech stack,
  struktur folder, mulai cepat, kontrak data & Firebase, validasi (OptiTrack,
  Figshare, edge case), troubleshooting, batasan & etika, referensi. Semua
  angka dari `rf-model-report.md`, `validation-report.md`,
  `thesis-methodology.md`, dan `randomForestRisk.ts`. Verifikasi: 14/14 anchor
  TOC cocok, tag seimbang, 0 em dash, render Chrome headless bersih di 1440px.
  Tak ada sumber web yang disentuh; `dist/` utuh. (working tree)
- **2026-11-06 — Desain Dashboard di FigCraft, 1440 + 375.** File baru
  `design/smart-insole-dashboard.figcraft`. Token `DESIGN.md` dibuat sebagai
  variabel warna bernama (koleksi "Token"), semua isian memakai `$var`, tanpa
  heks di layer. Dua artboard mengikuti komposisi `DESIGN.md` §311: header
  (brand pill, nav pill 6 tujuan, cari, lonceng, akun), hero (sapaan, tanggal,
  status berlabel teks, ekspor CSV, tandai dibaca, timeline buffer), meter band
  4 kartu dengan satu kartu terbalik untuk puncak, Station 01/02 tren + beban
  zona, Station 03 feed terbuka, Station 04 peta tekanan + legenda kPa. Ambang
  legenda diambil dari `randomForestRisk.ts` (< 35 / 35–199 / ≥ 200 kPa).
  Catatan: DM Sans dan Plus Jakarta Sans tidak terpasang dan unduhan font
  dimatikan, jadi teks memakai Inter + Fira Code (pengganti). Layar belum
  diverifikasi di browser. Tak ada sumber web yang disentuh, `dist/` utuh.
  (working tree)
- **2026-11-05 — Konsol admin dipisah dari aplikasi pengguna.** `/admin/*`
  memakai `AdminLayout` + `RequireAdmin`: lima tab (Ringkasan, Pengguna,
  Perangkat, Insiden, Konfigurasi), tanpa nav pill, bell, pencarian, atau alert
  modal. `AdminPage.tsx` dihapus. Fitur baru: penegakan `active` (Firestore +
  mirror RTDB + blokir rute + rules), manajemen role dengan anti self-demotion
  dan proteksi admin terakhir, pairing perangkat, armada `/devices`, audit log
  `/audit`, retensi riwayat dengan arsip JSON, dan triase insiden `/triage`.
  `npx vitest run` 48 file / 421 tes, `tsc`, build; `dist/` dikembalikan.
  (working tree)
- **2026-11-05 — Telemetri per-perangkat + editor ambang disembunyikan.**
  Firmware menulis ke `devices/<DEVICE_ID>/readings/{latest,history}`; web
  membaca perangkat yang dipasangkan admin di `users/<uid>/devices`, dengan
  fallback ke `/readings` selama firmware lama masih jalan. Rules baru: reading
  perangkat hanya untuk pemilik, user boleh membaca node `users/<uid>` sendiri.
  Akun non-admin tidak lagi melihat editor ambang sama sekali, hanya dua nilai
  sebagai fakta. Override lokal pindah ke `riskThresholds.v2` agar nilai 70 kPa
  lama tidak bertahan. `npx vitest run` 47 file / 418 tes, `tsc`, build;
  `dist/` dikembalikan. (working tree)
- **2026-11-05 — Akses akun pengguna dijujurkan.** Ambang klinis hanya bisa
  diubah admin; pengguna melihat nilai aktif, field terkunci, dan alasannya.
  Kartu izin notifikasi browser dihapus karena tidak ada pengirim notifikasi
  (`new Notification` nol di `src/`). Tandai-dibaca disimpan di localStorage
  sehingga tidak muncul lagi setelah reload. Ringkasan riwayat menyebut
  "jendela perangkat" saat snapshot terpotong. `npx vitest run` 47 file / 416
  tes, `tsc --noEmit`, build; `dist/` dikembalikan. (working tree)
- **2026-11-05 — Lonceng jadi dialog, Notifikasi masuk Pengaturan.** Bell di
  header desktop dan bar mobile membuka `AlertBell` (dialog ringkas: insiden
  terbaru, status koneksi, tandai dibaca, tautan ke Pengaturan) dengan Escape,
  klik luar, dan fokus kembali ke tombol. Kartu izin browser dan status koneksi
  pindah ke `SettingsPage`; `/notifications` jadi redirect ke `/settings`.
  `npx vitest run` 46 file / 412 tes, `tsc --noEmit`, build; `dist/`
  dikembalikan. (working tree)
- **2026-11-05 — Halaman Riwayat: filter, urut, header lengket.** H-02 filter
  level (Semua/Bahaya/Waspada, `aria-pressed`), H-03 urut kolom Waktu
  (`aria-sort`, default terlama), H-04 `GlassTable maxHeight` dengan header dan
  kolom Waktu beku. Summary tetap menghitung seluruh register; filter kosong
  memakai `StatePanel`. `npx vitest run` 46 file / 414 tes, `tsc --noEmit`,
  build; `dist/` dikembalikan. (working tree)
- **2026-11-05 — Riwayat: batas render + "muat lebih banyak".** Halaman Riwayat
  kini menggambar 20 baris per halaman (PAGE_SIZE), tombol "Muat lebih banyak"
  menambah 20, dan baris keterangan "Menampilkan X dari Y insiden" selalu
  tampil. Ringkasan dan ekspor CSV tetap melihat seluruh register. Kalau
  snapshot perangkat menyentuh `STORED_HISTORY_LIMIT` (200), halaman
  mengakuinya lewat catatan pembatas. 407 tes web (dari 401), typecheck
  bersih, build lolos, `dist/` dikembalikan. (working tree)
- **2026-11-05 — Riwayat insiden bertahan setelah refresh.** Halaman Riwayat
  kini membaca `readings/history` lewat `subscribeToHistory` (sebelumnya tak
  dipanggil siapa pun) dan menyusunnya ulang jadi register insiden di
  `src/utils/incidents.ts`. Register tersimpan dipisah dari `incidentLogs`
  live supaya modal alert tidak muncul lagi saat refresh. Maks 200 baris
  terakhir; insiden = transisi level, bukan tiap sampel; verdict device menang.
  401 tes web (dari 384), typecheck bersih, build lolos, `dist/` dikembalikan
  ke versi commit. (working tree)
- **2026-11-05 — Ambang danger 200 kPa + audit fixes.** Danger naik dari 70
  menjadi 200 kPa (Castro-Martins dkk., Heliyon 2024) dengan satu sumber angka:
  `train-model.js` → `models/rf-model.json` → header C++ dan salinan web. Turut
  ditutup: filter median 3 sampel di ADC firmware, bug count leaf pada fallback
  `train-model.js`, clip class weight 10x, kontrol durasi mati di Settings, dan
  `train-model.js` yang menimpa laporan model. Dokumen diselaraskan (model,
  validasi, roadmap, bab III, slide). `npm test` 384 tes, typecheck, build,
  `pio test -e native` 13/13. (working tree)
- **2026-11-04 — Random Forest only, fuzzy removed.** Deleted
  `fuzzyRisk.ts` and its test; `RISK_THRESHOLDS`, `SCORE_BANDS`, and
  `alignScoreToLevel` moved into `randomForestRisk.ts`. Wire field
  `fuzzy_risk_score` renamed to `risk_score` in firmware, types, and realtime
  mapper. Removed the RF-vs-fuzzy agreement metric from docs; RF accuracy and
  clinical contract remain. 383 web tests pass, typecheck clean, build ok,
  `pio test -e native` 13/13, `dist/` untouched. (working tree)
- **2026-11-03 — Telemetry live from the ESP32.** After the hotspot moved from
  5 GHz to 2,4 GHz (ESP32-WROOM-32 has no 5 GHz radio), the board joined
  `hiqaffyed`, printed `Firebase configured`, and `firebase database:get`
  showed `readings/latest` advancing every 2 s with 80 history rows. One
  transient push failure at boot recovered on its own. (working tree)
- **2026-11-03 — Firmware build and flash verified locally.** PlatformIO 6.2.0
  installed in `~/.venvs/platformio`; `pio test -e native` 13/13, `pio run
  -e esp32dev` ok, image flashed to ESP32-D0WD-V3 (`80:f3:da:5c:c9:28`); serial
  shows boot, model load, and live FSR readings. Telemetry still blocked:
  `config.h` carries the template placeholders. (working tree)
- **2026-11-03 — Markdown upkeep rule.** `AGENTS.md` gained a mandatory
  *Markdown upkeep check*: after every task the agent asks which root `.md`
  files need updating, naming candidates. Living files (`TASK.md`,
  `CHANGELOG.md`, `READY.md`, `DECISIONS.md`) are checked every time; frozen
  files (`AGENTS.md`, `DESIGN.md`, `README.md`, `docs/**`, `tasks/**`) are only
  offered when the task touches what they own. Definition of done gained item
  6. Docs gate passes; no code touched. (working tree)
- **2026-11-03 — One content width.** Device, Settings, Profile, Notifications
  and Admin dropped their own `max-w-3xl`/`max-w-5xl` + `mx-auto` caps, so their
  cards match the 1400px column the nav pill sits in; the freed width went into
  content (threshold form 4 columns from `xl`, Profile fields side by side from
  `sm`, device fact rows label/value from `sm`, prose on `max-w-prose`).
  `DESIGN.md` gained the rule, `DECISIONS.md` ADR-006. 430 tests pass,
  typecheck clean, build ok, `dist/` untouched. (working tree)
- **2026-11-02 — Tests under the type checker.** All 28 `*.test.jsx` renamed to
  `*.test.tsx` so `tsc --noEmit` covers them for the first time (334 errors
  fixed, none by assertion change). `a11y.test.tsx` now sweeps `.jsx` and
  `.tsx` alike, so the outline gate keeps covering the screens; `main.tsx`
  imports `./App` without the stale extension. 430 tests pass, typecheck clean,
  build ok, `dist/` unchanged. (`21235c5b`)
- **2026-11-02 — Data and model provenance.** `datasets/README.md` and
  `models/README.md` document source, licence, schema, and regeneration;
  `rf-model.json` carries a generated `provenance` block; `rf-modelSync.test.js`
  fails if the web copy drifts; `prepare-dataset.py` label/split comments
  corrected (no `danger` samples exist). 430 tests pass. (`1d51b262`)
- **2026-11-02 — Fase 3 validation.** OptiTrack gait check (310 recordings, 902
  stance phases, heel-before-forefoot 99,9%), Figshare DFU thresholds (1.296
  measurements, 1,4% >= 70 kPa), edge cases, and 90,72% RF-vs-rule agreement on
  81.000 samples. New `scripts/validate-datasets.py`,
  `web-dashboard/src/utils/riskAgreement.test.js`, and
  `docs/validation-report.md`. (working tree)

- **2026-11-02 — Fase 6 documentation.** `DESIGN.md` now states the DFN-DS
  training set and the 20x8 forest; added `docs/thesis-methodology.md` (Bab III
  draft) and `docs/thesis-defense.md` (slides 6.3 + demo script 6.4). Roadmap
  checkboxes updated. (working tree)

- **2026-11-02 — Ledger and changelog sync.** Recorded the agent-docs commit
  hash, added the `[Unreleased]` Fixed entries for the audit cleanup, and named
  the Storage-bucket gap in `READY.md`. (working tree)

- **2026-11-01 — Agent documentation.** Created `AGENTS.md`, `READY.md`,
  `TASK.md`, `CHANGELOG.md`, `DECISIONS.md`; linked them from `README.md`.
  (`3d0e97f6`)
- **2026-11-01 — Documentation restructure.** Aligned 8 markdown files with the
  real tree; fixed broken fences, stale paths, stale roadmap checkboxes.
  (`70afbb94`)
- **2026-11-01 — TypeScript migration (web).** Utils/services/i18n,
  contexts/hooks, UI primitives, components/pages, `feedbackState`, test
  environment shim. (`4978dbf0`, `29255cdc`, `fde894d2`, `3004f608`,
  `a6a84e3b`, `375267a6`)
- **2026-11-01 — Firmware fixes.** Dropped unused `subscribeToBattery` from
  `firebaseRealtime.ts`; fixed stale comment in `firmware/src/main.cpp`
  referencing a removed `.js` file. `pio run -e esp32dev` succeeds (run outside
  this machine; `pio` is absent locally). (`e193064e`)
- **2026-11-01 — Audit Tier 2/3.** Removed dead `subscribeToBattery`; firmed
  firmware wire-comment; no speculative debt remains beyond the pre-existing
  scratch page and 28 `.jsx` test files kept on purpose. (`e193064e`)
- **2026-11-01 — Firmware.** Local alarm and Firebase telemetry upload; native
  unit tests build and run; telemetry pushed at the sampling cadence.
  (`5fc266b7`, `b08c4086`, `f049de18`)
- **2026-11-01 — Risk engine.** Configurable peak thresholds, paired verdicts,
  true sustained durations. (`855426bf`)
- **2026-11-01 — Admin and contracts.** AdminPage survives a hard refresh at
  `/admin`; typed firmware-dashboard data contract. (`2b2409f7`, `63cc40a7`)
- **2026-11-01 — Firebase rules.** Versioned RTDB, Firestore, and Storage
  rules. (`b9b83c44`)
- **2026-10-30 — Auth and motion.** Email verification flow, forgot password,
  framer motion on landing and dashboard. (`35133e39`)

## In progress

- **Naskah Bab IV** — bahan sudah ada di repo tetapi belum masuk DOCX tesis:
  paragraf perbandingan (`docs/perbandingan-algoritma.md`), hasil negatif
  DFN vs DM (`docs/validation-report.md` §3.4), dan empat catatan keadilan
  (FCM reimplementasi, ambang RF 1,0, satuan `sustained`, 18 dari 20 pohon)
  yang belum ada di §3.4.5. Tinggal ditempel dan disesuaikan gaya bahasa
  laporan.

- **Deploy publik** — site statis sudah hidup di `vm-faqih:8086`; yang belum:
  beli domain → nameserver ke Cloudflare → `cloudflared tunnel create`,
  `route dns`, `service install` menuju `http://127.0.0.1:8086`, lalu tambahkan
  hostname itu ke *Authentication → Authorized domains*. Sampai itu selesai,
  satu-satunya akses adalah `ssh -L 8086:127.0.0.1:8086 vm-faqih`.

- **Perakitan insole & kotak** — susunan 2 Des 2026 naik ke **lima titik per
  kaki** (hallux, MT1, MT3, MT5, tumit). Dua alas EVA 28 cm sudah dipotong dan
  tiga ceruk lama per alas dicetak dengan koin Rp1000 (Ø ± 24 mm, dalam 1–2 mm);
  dari tiga ceruk itu hanya 6,3 cm (MT3) dan 23,1 cm (tumit) yang dipakai,
  sedangkan tiga ceruk baru (hallux, MT1, MT5) belum diiris. Cover 2 mm sudah
  dipotong; kotak PETG sudah tercetak; tiga dari lima FSR 402 sudah disolder ke
  kabel silikon AWG 30 dan lulus uji kontinuitas; solder, timah, heat shrink
  3 mm, dan 10 resistor 10 kΩ sudah ada. Sisa: alur kabel dan celah ekor (kini
  dengan kabel terpasang), tiga ceruk baru, dua sensor tambahan, uji respons
  tekan tiap sensor, tanam sensor, cover, isi kotak (versi B, tanpa papan),
  band, kalibrasi. Urutannya di §00 `docs/hardware-build-guide.html`.

- **Web live check** — RTDB sudah berisi data perangkat, tetapi akun belum
  dipasangkan ke `insole-01`/`insole-02` dan data terakhir 13:28/13:33. Pairing
  lewat `/admin/users`, lalu refresh untuk memastikan status berubah menjadi
  `live` saat board mengirim lagi. Verifikasi email wajib sudah tayang di
  produksi; uji tautan email nyata menunggu domain `smart-insole.vercel.app`
  terdaftar di Firebase Authorized domains dan akun uji.

## Next

1. **Ukur ulang ambang 45 kPa** — puncak perangkat sekarang `max` dari lima
   titik, bukan tiga, jadi distribusinya bergeser naik. Rekam ulang subjek,
   bandingkan dengan label dataset, lalu tetapkan ambang perangkat yang baru;
   jangan mengubah `WARNING_PEAK_KPA` tanpa data.
2. **Ukur baterai dan regulator** — 3,7 V ke `VIN`, baca pin `3V3` (harus
   ≥ 3,1 V, kalau tidak pakai MT3608), ulangi saat WiFi TX, lalu ukur arus isi
   TP4056 (seri di `B−`, soket 10 A) dan waktu isi penuh. Setelah pembagi
   10k/10k disolder: set `BATTERY_SENSE_ENABLED 1`, bandingkan persentase
   firmware dengan multimeter, lalu catat simpangan di `READY.md`.
3. **Uji subjek diabetes baru** — rekam satu subjek sebagai studi kasus
   eksternal, cocokkan labelnya dengan aturan 45 kPa, lalu laporkan sebagai
   kesesuaian kasus (bukan generalisasi). Paket bukti sudah siap
   (`docs/evidence/hasil-pengujian-model.html`).
4. **Uji hapus akun** — buat akun uji, hapus dari Profile dengan kata sandi,
   lalu pastikan login gagal `auth/user-not-found`; dokumen Firestore dan mirror
   `users/<uid>` harus hilang.
5. **Uji ulang penyiapan BLE setelah bonding dimatikan** — flash build terbaru
   ke board kiri (termasuk `raw`), lupakan `insole-01` sekali di Setelan →
   Bluetooth HP, lalu jalankan `/device/provision` dari Chrome Android:
   perangkat harus muncul di bawah lima detik, halaman menampilkan IP tanpa
   menunggu batas 30 detik, dan serial mencatat `ok sent 3 times`. Setelah itu
   jalankan `raw` untuk anomali S3 (diam ~170 kPa, tekan S2 terbaca di S3).
6. **Pairing** — pasangkan device ke akun
   (`firebase database:set /users/<uid>/devices/insole-01 true`). Firmware
   sudah ter-flash dan menulis ke `devices/<DEVICE_ID>/readings`; tanpa
   pairing dashboard tidak menemukan perangkatnya.
7. **Kalibrasi sensor** — `RP_OHM`, `KPA_A`, dan `KPA_B` di
   `firmware/include/fsrConversion.h` masih placeholder (909 Ω hasil hitung, `{1}`, `{1.2}`).
   Ukur Rp aktual setelah resistor pull-down terpasang, kalibrasi A/B per kanal
   dengan dua beban diketahui, lalu catat konstanta hasil kalibrasi.
8. **Thesis docs** — klaim metodologi sudah dikoreksi 2026-11-08 dan sitasi
   2026-11-11. Sisa: subbab hasil negatif model sesi (OOF AUC 0,536; kontrol
   demografi 0,525; fitur tunggal terbaik 0,617) sebagai alasan memilih
   Bentuk 1 — angkanya sudah tersedia di `docs/evidence/metrics.json` dan
   narasinya di `docs/evidence/hasil-pengujian-model.html`; lalu render slide,
   dan angkat `docs/HARDWARE-SPEC.md` dari Draft setelah perangkat divalidasi.
9. **Riwayat RTDB tumbuh tanpa batas** — arsip/prune manual sudah ada di tab
   Perangkat (insiden `open` tidak pernah dipangkas), tetapi belum ada retensi
   otomatis; putuskan jadwal atau Cloud Function.

> Update rule: Done entries carry a date and a commit hash or `(working tree)`.
> Keep entries short — detail belongs in the commit message or `CHANGELOG.md`.
