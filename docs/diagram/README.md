# Diagram Bab III — Indeks

Kumpulan kode Mermaid untuk gambar Bab III (Kegiatan Pelaksanaan) laporan
Tugas Akhir *Rancang Bangun Smart Insole Berbasis IoT Menggunakan Metode
Algoritma Random Forest untuk Monitoring Tekanan Plantar Pasien Diabetes
Mellitus Menggunakan Platform Web*.

Setiap berkas `.mmd` berisi kode Mermaid murni tanpa pagar kode, sehingga bisa
langsung dirender atau diekspor menjadi PNG/SVG.

## Indeks gambar

| Gambar | Berkas | Bagian laporan | Jenis |
| --- | --- | --- | --- |
| 3.2 | `gambar-3-2-usecase.mmd` | 3.3.1.1 | Use case diagram |
| 3.3 | `gambar-3-3-activity-monitoring.mmd` | 3.3.1.2 | Activity diagram |
| 3.4 | `gambar-3-4-activity-login.mmd` | 3.3.1.2 | Activity diagram |
| 3.5 | `gambar-3-5-sequence-realtime.mmd` | 3.3.1.3 | Sequence diagram |
| 3.6 | `gambar-3-6-sequence-login.mmd` | 3.3.1.3 | Sequence diagram |
| 3.7 | `gambar-3-7-class.mmd` | 3.3.1.4 | Class diagram |
| 3.8 | `gambar-3-8-state-machine.mmd` | 3.3.1.5 | State machine diagram |
| 3.9 | `gambar-3-9-arsitektur-tiga-lapis.mmd` | 3.3.2 | Diagram blok arsitektur |
| 3.10 | `gambar-3-10-component.mmd` | 3.3.2 | Component diagram |
| 3.11 | `gambar-3-11-deployment.mmd` | 3.3.2 | Deployment diagram |
| 3.12 | `gambar-3-12-erd.mmd` | 3.3.3 | ERD |
| 3.13 | `gambar-3-13-flowchart-sistem.mmd` | 3.3.4 | Flowchart sistem |
| 3.14 | `gambar-3-14-flowchart-inferensi.mmd` | 3.3.4 | Flowchart inferensi |

Gambar 3.1 (CRISP-DM) sudah ada di laporan. Gambar 3.15 ke atas (wiring
diagram, desain 3D insole, wireframe) belum dibuat.

## Proporsi gambar

Rasio gambar memengaruhi keterbacaan saat disisipkan ke Word. Angka di bawah
diukur dari render `@mermaid-js/mermaid-cli` 12 dengan `--size 2700`.

| Gambar | Rasio lebar:tinggi | Lebar di laporan |
| --- | --- | --- |
| 3.2 Use case | 1,08 | 14 cm |
| 3.3 Activity monitoring | 1,98 | 14 cm |
| 3.5 Sequence realtime | 1,13 | 14 cm |
| 3.8 State machine | 6,65 | 14 cm, pita tipis |
| 3.9 Diagram blok arsitektur | 1,61 | 14 cm |
| 3.10 Component | 0,52 | 9,8 cm, satu halaman tegak |
| 3.11 Deployment | 1,52 | 14 cm |
| 3.13 Flowchart sistem | 1,47 | 14 cm |

Gambar 3.9 dan 3.13 disusun dua baris: rantai langkah di dalam `subgraph`
bernilai `direction LR`, lalu subgraph itu dirantai atas-bawah. Mermaid
mengabaikan `direction` sebuah subgraph begitu ada node di dalamnya yang
memiliki panah ke luar; karena itu panah antar subgraph dipasang pada
subgraph-nya, bukan pada node. Siklus `delay 50 ms → Loop` ditulis sebagai
teks pada simpul terakhir supaya tidak membalik urutan peringkat.

## Cara merender

Pilihan termudah, tanpa memasang apa pun:

1. Buka <https://mermaid.live>.
2. Salin isi berkas `.mmd`.
3. Tempel ke panel kiri, lalu klik **Actions → PNG** atau **SVG**.
4. Unduh dan sisipkan ke dokumen Word.

Alternatif lewat terminal, bila Mermaid CLI tersedia. Versi 12 tidak lagi
punya opsi `-w`; ukuran kanvas diatur lewat `--size`.

```bash
npx -y @mermaid-js/mermaid-cli -q -i gambar-3-2-usecase.mmd \
  -o gambar-3-2-usecase.png -b white --size 2700
```

Untuk semua berkas sekaligus:

```bash
for f in *.mmd; do
  npx -y @mermaid-js/mermaid-cli -q -i "$f" -o "${f%%.mmd}.png" -b white --size 2700
done
```

## Catatan notasi

- **Use case diagram** memakai `flowchart`, bukan notasi UML asli, karena
  Mermaid belum menyediakan tipe diagram use case. Aktor digambar sebagai node
  bulat, use case sebagai stadium, dan relasi `include`/`extend` sebagai panah
  putus-putus berlabel. Bila pembimbing menuntut bentuk stick-man, gambar ulang
  di draw.io dengan isi yang sama.
- **Component dan deployment diagram** juga memakai `flowchart` dengan
  `subgraph` sebagai node. Notasi `«component»` ditulis di judul tiap kotak.
- **Diagram blok arsitektur (3.9)** memakai `flowchart` dengan tiga kotak
  lapisan. Label sengaja pendek karena Mermaid membungkus teks pada lebar
  sekitar 150 px; rincian tiap lapisan ada di teks 3.3.2, bukan di gambar.
- **Flowchart (3.13)** memakai `flowchart TB` dengan subgraph per fase, dan
  **flowchart inferensi (3.14)** memakai `flowchart TD`. Label juga dipendekkan
  dengan alasan yang sama, dan urutan langkah mengikuti `firmware/src/main.cpp`
  serta `RandomForest.cpp`, bukan urutan yang diidealkan.
- **ERD** adalah model konseptual. Implementasi fisik memakai Firebase
  Realtime Database (pohon JSON) dan Cloud Firestore (koleksi dokumen), jadi
  ERD perlu disertai tabel pemetaan ke node/collection. Tabel itu ada di draf
  Bab III, bagian 3.3.3.
- **State machine** dan **flowchart inferensi** memakai kontrak versi
  firmware (`src/RandomForest.cpp`): dua state, `Waspada` begitu peak >= 45 kPa
  dan `Aman` di bawahnya. Tidak ada state ketiga dan durasi tidak mengubah
  state; suara pohon hanya menempatkan skor di dalam pita level.

## Verifikasi

Seluruh kode sudah dirender dengan `@mermaid-js/mermaid-cli` 12.2.0 di mesin
ini dan tidak menghasilkan galat parse. Kalau ada yang berubah, render ulang
dengan perintah di atas; jalankan Puppeteer dengan Chrome sistem
(`{"executablePath": "/usr/bin/google-chrome-stable", "args": ["--no-sandbox"]}`)
bila unduhan Chromium bawaan gagal.
