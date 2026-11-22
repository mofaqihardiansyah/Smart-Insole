# Dokumentasi Proyek

Folder ini berisi dokumen pendukung Tugas Akhir **Smart Insole IoT**:
spesifikasi hardware, arah desain, roadmap pelatihan model, dan laporan hasil
pelatihan.

## Daftar Dokumen

| Dokumen | Keterangan |
| --- | --- |
| [`HARDWARE-SPEC.md`](HARDWARE-SPEC.md) | Spesifikasi hardware, daftar bahan (BOM), skema wiring, dan panduan perakitan smart insole |
| [`ROADMAP-RF.md`](ROADMAP-RF.md) | Roadmap pelatihan model Random Forest: mulai dari persiapan data hingga integrasi firmware |
| [`rf-model-report.md`](rf-model-report.md) | Laporan hasil pelatihan model: metrik evaluasi, clinical contract, dan rasional dua kelas |
| [`validation-report.md`](validation-report.md) | Laporan validasi Fase 3: pola region OptiTrack, ambang DFU, dan edge case |
| [`evidence/hasil-pengujian-model.html`](evidence/hasil-pengujian-model.html) | Paket bukti model: audit data, label aturan 45 kPa, validasi silang 5 lipatan, sapuan galat gain, kontrak tingkat, uji DFN vs DM, dan seluruh grafik (dihasilkan `scripts/evidence.js`) |
| [`evidence/konsultasi-1-halaman.html`](evidence/konsultasi-1-halaman.html) | Versi satu halaman untuk bimbingan: keputusan yang sudah dijalankan, tiga temuan, dan pertanyaan untuk dosen pembimbing |
| [`evidence/README.md`](evidence/README.md) | Ringkasan isi folder bukti, cara reproduksi, dan batasan |
| [`perbandingan-algoritma.md`](perbandingan-algoritma.md) | Narasi Bab IV: perbandingan lima algoritma dari lima jurnal pada data latih DFN-DS, protokol, hasil, dan batasannya |
| [`evidence/perbandingan/index.html`](evidence/perbandingan/index.html) | Paket bukti perbandingan: 12 bagian, 11 gambar, confusion matrix, kurva ROC/PR, kalibrasi, dan sapuan gain (dihasilkan `scripts/compare-models.py`) |
| [`thesis-methodology.md`](thesis-methodology.md) | Draf Bab III (metodologi): data, praproses, model, evaluasi, hasil, ancaman validitas |
| [`thesis-defense.md`](thesis-defense.md) | Materi sidang: kerangka slide metode Random Forest dan skrip demo ujung-ke-ujung |
| [`daftar-pustaka.md`](daftar-pustaka.md) | Daftar pustaka APA 7 terverifikasi: 23 entri, sumber ekspor Mendeley grup TA, plus catatan koreksi metadata |
| [`guidebook.html`](guidebook.html) | Guidebook lengkap proyek: teori, metode, cara kerja firmware & web, tech stack, kontrak data, validasi, troubleshooting |
| [`hardware-build-guide.html`](hardware-build-guide.html) | Panduan perakitan hardware langkah demi langkah, dengan lampiran model 3D (Gambar 5–9) |
| [`hardware-build-guide.md`](hardware-build-guide.md) | Salinan baca Markdown dari panduan perakitan di atas (dibuat 22 November 2026) untuk dicetak dan diekspor ke Word; HTML tetap sumber resmi |
| [`referensi-eksternal.md`](referensi-eksternal.md) | Rangkuman 13 panduan luar (Adafruit, SparkFun, Interlink, Espressif, Random Nerd, Simplify3D) yang dipetakan ke delapan fase perakitan, plus pencarian video |
| [`3d/params.md`](3d/params.md) | Sumber angka model 3D insole & pouch: dimensi, posisi sensor, asumsi yang dipakai |
| [`PRD.md`](PRD.md) | Product Requirement Documentation: masalah, pengguna, ruang lingkup, dan metrik keberhasilan |
| [`TRD.md`](TRD.md) | Technical Requirement Documentation: stack, arsitektur, dan kebutuhan non-fungsional |
| [`AFD.md`](AFD.md) | App Flow Documentation: peta navigasi dan alur pengguna tiap halaman |
| [`DBD.md`](DBD.md) | Design Brief Documentation: ringkasan arah desain dan tautan ke otoritas `../DESIGN.md` |
| [`BSD.md`](BSD.md) | Backend Schema Documentation: skema Firebase RTDB, aturan, dan kontrak perangkat |
| [`IPD.md`](IPD.md) | Implementation Plan Documentation: fase pengerjaan, status, dan gate verifikasi |
| [`DESIGN-BRIEF.md`](DESIGN-BRIEF.md) | Brief desain web dashboard — dokumen **historis**, digantikan oleh [`../DESIGN.md`](../DESIGN.md) sebagai otoritas desain |

## Struktur Folder

| Path | Keterangan |
| --- | --- |
| `diagrams/` | Diagram blok & flowchart sistem (saat ini placeholder) |
| `schematics/` | Skematik rangkaian: `fsr-divider.svg` (pembagi tegangan FSR 402), pinout ESP32/TP4056 masih placeholder |
| `reference-design/` | Referensi visual dashboard (ekspor Figma) yang menjadi acuan `DESIGN.md` |
| `evidence/` | Keluaran `scripts/evidence.js`: laporan HTML, `metrics.json`, dan grafik SVG/PNG. Jangan diedit manual. |
| `evidence/perbandingan/` | Keluaran `scripts/compare-models.py`: laporan HTML, `metrics.json`, `config.json`, dan 11 grafik. Jangan diedit manual. |
| `3d/` | Model 3D insole & pouch: sumber OpenSCAD, gambar kerja CADCraft, enam render, dan dua STL cek cetak. Bangun ulang dengan `./3d/build-3d.sh`; jangan mengedit berkas di `3d/gen/`, `3d/cadcraft/out/`, `3d/render/`, `3d/stl/`. |

## Daftar Paper Acuan

Berkas PDF paper acuan disimpan di folder induk di luar repositori dan
**sengaja tidak** dimasukkan ke repositori GitHub karena ukurannya dan hak
ciptanya.

| Paper | Topik |
| --- | --- |
| `Ahmadinia_Arash.pdf` | _Pressure distribution in diabetic foot_ |
| `dst-07-1113.pdf` | _Diabetic foot ulcer prevention_ |
| `JHE2022-2437831.pdf` | _Health monitoring_ |
| `cln64_2p0113.pdf` | _Clinical review_ |
| `IJPVM-12-88.pdf` | _Pressure sensor overview_ |
| `ijerph-20-03688.pdf` | _Health telemetry_ |
| `12891_2023_Article_6851.pdf` | _Plantar pressure analysis_ |
| `main.pdf` | Referensi utama |

## Git LFS

Berkas gambar besar sebaiknya di-_track_ dengan [Git LFS](https://git-lfs.com/):

```bash
git lfs install
git lfs track "*.png"
```
