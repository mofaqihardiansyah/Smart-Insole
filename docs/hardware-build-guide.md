# Merakit smart insole dari kondisi sekarang

Panduan perakitan · dua kaki · delapan fase dan tujuh lampiran

- **Target** — ESP32-WROOM-32
- **Sensor** — 5 × FSR 402 per kaki
- **Kotak** — 73 × 73 × 23,5 mm
- **Sisa waktu** — ± 7,5 jam + 12 jam pengeringan

> **Salinan baca dari [`hardware-build-guide.html`](hardware-build-guide.html).**
> HTML tetap sumber resmi dan yang dipakai saat merakit. Salinan Markdown ini
> dibuat 24 November 2026 dan disamakan dengan HTML pada 2 Desember 2026 untuk
> dibaca, dicetak, dan diekspor ke Word; kalau HTML-nya diperbarui lagi, berkas
> ini tidak ikut berubah, jadi periksa tanggalnya dulu sebelum memakai angkanya. Gambar dirujuk dengan path relatif:
> `3d/render/` untuk render 3D dan `schematics/` untuk diagram rangkaian.

Delapan fase, masing-masing dengan satu syarat lulus uji. Bahan EVA dan kotak
3D sudah jadi; sisanya alur kabel, soldering, tanam sensor, isi kotak, lalu
kalibrasi. Versi isi kotak ada dua: dengan papan bolong dan tanpa papan.

## Isi

- [00 · Status dan peta jalan](#00-status-dan-peta-jalan)
- [01 · Jalur cepat](#01-jalur-cepat)
- [02 · Meja kerja dan bahan](#02-meja-kerja-dan-bahan)
- [03 · Fase 1: Alur kabel dan celah ekor](#03-fase-1-alur-kabel-dan-celah-ekor)
- [04 · Fase 2: Solder dan uji ekor sensor](#04-fase-2-solder-dan-uji-ekor-sensor)
- [05 · Fase 3: Tanam sensor](#05-fase-3-tanam-sensor)
- [06 · Fase 4: Cover dan pengeringan](#06-fase-4-cover-dan-pengeringan)
- [07 · Fase 5: Isi kotak, dua versi](#07-fase-5-isi-kotak-dua-versi)
- [08 · Fase 6: Tutup, band, dan tali pengaman](#08-fase-6-tutup-band-dan-tali-pengaman)
- [09 · Fase 7: Flash, pairing, kalibrasi](#09-fase-7-flash-pairing-kalibrasi)
- [10 · Fase 8: Uji dan QC](#10-fase-8-uji-dan-qc)
- [11 · Kaki kedua](#11-kaki-kedua)
- [12 · Troubleshooting](#12-troubleshooting)
- [13 · Perawatan dan batas pakai](#13-perawatan-dan-batas-pakai)
- [Lampiran A · Diagram kabel](#lampiran-a-diagram-kabel)
- [Lampiran B · Prosedur kalibrasi](#lampiran-b-prosedur-kalibrasi)
- [Lampiran C · Daftar bahan lengkap](#lampiran-c-daftar-bahan-lengkap)
- [Lampiran D · Keselamatan kerja](#lampiran-d-keselamatan-kerja)
- [Lampiran E · Pouch kain (arsip)](#lampiran-e-pouch-kain-arsip)
- [Lampiran F · Model 3D dan gambar kerja](#lampiran-f-model-3d-dan-gambar-kerja)
- [Lampiran G · Kamus istilah](#lampiran-g-kamus-istilah)

## 00. Status dan peta jalan

Bagian ini keadaan nyata alat, bukan rencana. Kalau kamu membuka panduan ini dua minggu lagi, mulai dari kartu "belum" dan lompat ke fase yang sesuai. Nomor fase di kartu menunjuk ke bagian di bawah.

### Sudah selesai

- [x] Dua alas EVA 5 mm dipotong mengikuti insole sepatu, panjang 28 cm
- [x] Tiga titik sensor lama ditandai per alas: 6,3 / 14,7 / 23,1 cm dari ujung depan (sejak 2 Des 2026 hanya 6,3 cm dan 23,1 cm yang dipakai dari tiga titik itu)
- [x] Tiga ceruk per alas dicetak dengan koin Rp1000, diameter ± 24 mm, dalam 1–2 mm, tidak tembus (tiga ceruk baru diiris dengan aturan yang sama)
- [x] Dua cover EVA 2 mm dipotong dengan pola yang sama
- [x] Kotak PETG sudah tercetak: dua badan (kiri dan kanan) dan tutup
- [x] Tiga FSR 402, tiga ESP32, dua TP4056, satu baterai 600 mAh, papan bolong
- [x] Solder, timah, heat shrink 3 mm, dan resistor 10 kΩ sudah ada
- [x] Tiga FSR 402 kaki kiri sudah disolder ke dua kabel silikon AWG 30 per sensor (6 sambungan), heat shrink terpasang, kontinuitas < 1 Ω, tidak ada short antar dua kabel

### Belum selesai

- [ ] Alur kabel dan celah ekor belum diiris (fase 1); kabel sensor sudah terpasang, jadi lihat aturan mengiris di fase 1
- [ ] Tiga ceruk baru per alas (hallux, MT1, MT5) belum diiris; aturannya di bagian "Perubahan 2 Desember 2026" di bawah
- [ ] Dua sensor tambahan per kaki belum disolder; resepnya sama dengan yang sudah jadi
- [ ] Respons tekan tiap sensor dan nilai tanpa beban belum dicatat (sisa uji fase 2)
- [ ] Sensor belum ditempel dan cover belum dilem (fase 3–4)
- [ ] Isi kotak belum disusun, dua versi (fase 5)
- [ ] Band elastis, velcro, dan tali pengaman belum dipasang (fase 6)
- [ ] Kalibrasi masih angka contoh di `config.h` (fase 7)
- [ ] Kaki kedua belum dikerjakan (fase 8)
- [ ] Belum dibeli: lem B-7000, band elastis, busa 3 mm, sekrup M3 (opsional)
- [ ] Belum ada cadangan: 5 FSR 402 untuk kaki kanan, satu baterai LiPo kedua, tali pengaman nilon

> **Perubahan 2 Desember 2026 — lima titik per kaki**
>
> Susunan naik dari tiga menjadi lima titik per kaki. Alas yang sudah jadi tetap dipakai: tiga ceruk lama tidak dibuang, tetapi dua di antaranya berganti peran dan satu tidak lagi dipakai. Tiga ceruk baru diiris dengan cara yang sama.
>
> | Titik | GPIO | Ceruk | Tindakan |
> | --- | --- | --- | --- |
> | S1 Hallux | `GPIO 32` | ± 3,0 cm dari ujung depan, garis tengah | Iris baru |
> | S2 MT1 | `GPIO 33` | ± 6,3 cm, geser ± 2,0 cm ke sisi dalam | Iris baru |
> | S3 MT3 | `GPIO 34` | 6,3 cm, garis tengah | Pakai ceruk lama "Depan (F)" |
> | S4 MT5 | `GPIO 35` | ± 7,0 cm, geser ± 2,5 cm ke sisi luar | Iris baru |
> | S5 Tumit | `GPIO 36` | 23,1 cm, garis tengah | Pakai ceruk lama "Tumit (H)" |
>
> - Ceruk lama 14,7 cm ("Tengah (M)") tidak lagi menjadi titik ukur: arch bukan titik risiko pada susunan lima titik. Biarkan kosong atau isi ganjal; label M pada kabel lama sekarang menunjuk MT3.
> - Pusat MT1–MT3–MT5 minimal 24 mm satu sama lain. Dua ceruk Ø 24 mm yang berjarak kurang dari itu akan bertemu dan merusak ganjal. Kalau sol terlalu sempit, pakai ceruk Ø 18 mm dan ganjal seperti biasa.
> - Kabel tetap dua per sensor, jadi sepuluh kabel per kaki. Panjang, warna, dan cara solder di fase 2 tidak berubah; ulangi untuk dua sensor tambahan.
> - Peta pin di fase 5 dan lampiran A sudah diperbarui. Jangan pakai angka GPIO dari ingatan lama: tumit pindah dari GPIO 32 ke GPIO 36, dan GPIO 32 sekarang dipakai hallux.

> **Info — Urutan delapan fase**
>
> **1** alur kabel dan celah → **2** solder dan uji ekor sensor → **3** tanam sensor → **4** lem cover, tunggu 12 jam → **5** isi kotak (versi A atau B) → **6** tutup kotak dan pasang band → **7** flash, pairing, kalibrasi → **8** uji dan QC, lalu ulangi untuk kaki kedua.

> **Saran — Enam istilah yang paling sering muncul**
>
> **Ceruk** cekungan tempat sensor duduk · **celah ekor** alur kecil tempat ekor film keluar · **alur kabel** jalur kabel di dalam alas · **ganjal** potongan penebal di bawah sensor · **pas kencang** ditahan gesekan, bukan sekrup · **syarat lulus** butir yang harus benar sebelum lanjut. Daftar lengkap ada di [lampiran G](#lampiran-g-kamus-istilah).

> **Perhatian — Satu aturan yang tidak boleh dilanggar**
>
> Jangan melem cover sebelum lima sensor lulus uji listrik di fase 2. Setelah cover terpasang, sensor tidak bisa diganti tanpa merusak insole.

## 01. Jalur cepat

Ringkasan seluruh pekerjaan. Kolom gerbang adalah satu-satunya hal yang boleh menghentikanmu: kalau gerbang belum lulus, jangan lanjut.

| Fase | Pekerjaan | Waktu | Syarat lulus |
| --- | --- | --- | --- |
| 1 | Iris alur kabel dan celah ekor di alas | 45 mnt | Kabel contoh Ø 3,2 mm tenggelam, tidak tembus |
| 2 | Solder 10 ekor sensor, uji multimeter | 90 mnt | 5 dari 5 sensor bereaksi, tidak ada short |
| 3 | Tanam sensor, ganjal bila perlu, lem tepi film | 40 mnt | Penggaris melintang tidak bergoyang |
| 4 | Lem cover, beban 2–3 kg, 12 jam | 20 mnt + 12 j | Lima kanal bergerak lewat cover, nilai dasar dicatat |
| 5 | Susun isi kotak: versi A (papan) atau B (tanpa papan) | 60–120 mnt | Serial menampilkan lima kanal masuk akal |
| 6 | Tutup kotak, pasang band dan tali pengaman | 20 mnt | Kocok tidak bergeser, tutup tidak terangkat |
| 7 | Flash, pairing, kalibrasi | 45 mnt | Tanpa beban ± 0 kPa, beban 1 kg dalam ± 15 % |
| 8 | Uji jalan, QC, lalu kaki kedua | 1–2 j | Jalan 10 menit tanpa alarm palsu berulang |

Status 2 Desember 2026: fase 2 sudah dikerjakan untuk tiga dari lima sensor kaki kiri, fase 1 belum. Urutannya tertukar dari rencana; itu tidak merusak apa pun, tetapi fase 1 sekarang diiris dengan kabel sudah terpasang dan ada tiga aturan tambahan di awal fase 1.

## 02. Meja kerja dan bahan

Satu tabel untuk seluruh pekerjaan, kolom terakhir menyebut fase mana yang memakainya. Daftar belanja lengkap ada di lampiran C.

### Daftar bahan dan statusnya (13 baris)

| Bahan / alat | Status | Dipakai di |
| --- | --- | --- |
| Solder 30–60 W, timah, flux | ada | Fase 2, 5 |
| Heat shrink 3 mm | ada | Fase 2, 5 |
| Resistor 10 kΩ × 10 | ada | Fase 5; pas untuk dua kaki, tanpa cadangan |
| Papan bolong | ada | Fase 5 versi A |
| Kotak PETG tercetak | ada | Fase 5–6 |
| Kabel silikon 30 AWG | ada, 6 helai terpakai | Fase 2, 5 |
| Multimeter | ada | Fase 1–7 |
| Cutter, penggaris baja, pulpen | ada | Fase 1, 3 |
| Lem B-7000 | belum | Fase 3 (boleh diganti double tape 0,1 mm) |
| Lem Fox kuning | ada | Fase 4 |
| Busa 3 mm | belum | Fase 5–6 (boleh pakai sisa EVA) |
| Band elastis 20–40 mm + velcro | sebagian | Fase 6 |
| Sekrup M3 × 12 kepala bulat rendah | opsional | Fase 6, hanya bila tutup longgar |

> **Saran — Sebelum mulai, siapkan meja**
>
> Alas koran, wadah kecil untuk sekrup dan sisa potongan, kain lap kering, dan tempat khusus untuk lima sensor yang sudah disolder (misalnya nampan kecil). Sensor yang sudah berekor mudah tersangkut dan putus kalau diletakkan sembarangan di meja.

## 03. Fase 1: Alur kabel dan celah ekor

Alur kabel adalah jalur tempat kabel lewat di dalam alas. Tanpa alur ini, kabel akan menonjol di bawah cover dan tertekuk setiap langkah. Idealnya diiris sebelum menyolder, karena saat itu masih pekerjaan potong tanpa kabel. Di rakit ini soldering terlanjur dikerjakan lebih dulu, jadi iris alurnya dengan kabel sudah terpasang dan ikuti tiga aturan di bawah.

> **Perhatian — Mengiris alur saat kabel sudah terpasang**
>
> Rekatkan ujung kabel ke meja dengan selotip kertas, jangan dibiarkan menggantung. Kabel yang tertarik cutter akan memutus sambungan di pad. Iris menjauhi arah ekor sensor, bukan menuju; cutter yang menyentak ke arah film bisa memotongnya. Jangan mengiris tepat di bawah titik sambungan — geser 1 cm ke arah tumit, lalu rapikan sisa busa dengan cutter yang dimiringkan.

1. **Tandai sisi dan arah** Tulis "KIRI", "KANAN", dan "DEPAN" di sisi bawah tiap alas. Kedua insole adalah cermin; tanpa label kamu akan mengiris alur kabel di sisi yang salah.
2. **Tandai rute alur kabel** Dengan pulpen: dari tepi tiap ceruk, keluar ke sisi dalam (medial), menyatu di lengkung kaki, lalu berhenti di tepi tumit 1,5 cm dari ujung belakang. Jangan berhenti di tengah tumit.
3. **Iris dua garis sejajar** Lebar 3–3,5 mm, dipandu penggaris. Cutter tegak, tekan ringan, dua sampai tiga lintasan. Jangan menusuk langsung ke kedalaman penuh.
4. **Angkat bagian tengah** Dalam 2–2,5 mm, seluruhnya di alas. Miringkan cutter hampir rata, ambil serpihan tipis. Berhenti sebelum 3 mm, karena sisa busa di bawah alur kabel harus tetap ada.
5. **Buat celah ekor** Dari tepi tiap ceruk ke alur kabel, lebar 6 mm, dalam 0,5 mm. Ini jalur keluar ekor film supaya badan sensor tidak duduk miring di atas ekornya.
6. **Uji dengan kabel contoh** Ambil sepotong kabel Ø 3,2 mm (atau enam helai yang diikat), letakkan di alur kabel. Kalau bundel asli sudah terpasang, angkat kabelnya ke dalam alur dan lihat hasilnya: kabel harus tenggelam, bukan menonjol di atas permukaan alas.

### Kenapa kedalamannya 2–2,5 mm, bukan 1–2 mm

Sepuluh kabel per kaki dijalankan sebagai dua bundel (6 + 4), masing-masing di bawah Ø 3,2 mm. Bundel 30 AWG enam inti berdiameter ± 3,2 mm. Kalau alur kabel hanya 1–2 mm, cover 2 mm harus melendut 1–1,5 mm di atas kabel, dan lemnya akan terlepas di sisi kabel. Alur 2–2,5 mm menyisakan 2,5–3 mm busa di bawahnya, cukup kuat menahan injakan.

Yang tidak boleh: memotong alur kabel sampai tembus. Alas 5 mm adalah satu-satunya lapisan yang kaku; kalau tembus, insole akan terlipat di titik itu.

> **Wajib — Syarat lulus fase 1**
>
> Kabel contoh tenggelam di alur kabel · celah ekor ada di tiap ceruk · tidak ada potongan yang tembus ke bawah · tidak ada sambungan sensor yang tertarik atau tertekuk saat mengiris. Kalau kabel belum tenggelam, jangan lanjut ke fase 3.

## 04. Fase 2: Solder dan uji ekor sensor

Sepuluh kabel, lima sensor. Kerjakan di meja, sebelum sensor menyentuh busa, karena pada tahap ini sensor yang rusak masih bisa diganti.

> **Info — Status 2 Desember 2026: tiga dari lima sensor kaki kiri sudah dikerjakan**
>
> Tiga FSR 402 sudah disolder ke dua kabel silikon AWG 30 masing-masing (enam sambungan), heat shrink terpasang, dan semuanya terbaca tersambung di multimeter. Yang belum dicatat: respons tekan tiap sensor dan nilai tanpa beban. Lengkapi dua angka itu sebelum sensor masuk ceruk, karena setelah dilem keduanya tidak bisa diukur lagi.

1. **Ukur panjang kabel di kaki** Pakai kaus kaki dan sepatu. Ukur dari titik sensor di telapak, menyusuri sisi dalam, keluar di tepi tumit, naik ke kotak di pergelangan. Tambahkan 10 cm untuk kelonggaran kabel di dalam kotak. Panjang biasanya 30–40 cm; potong 35 cm kalau tidak mau mengukur.
2. **Potong 10 helai dan beri warna** Lima merah untuk 3V3, lima warna lain untuk sinyal. Label S1–S5 dengan selotip kertas sebelum menyolder, karena setelah heat shrink menutup label tidak bisa dibaca.
3. **Masukkan heat shrink sebelum menyolder** Potong 10–12 mm per sambungan, geser ke kabel. Kalau lupa, sambungan harus dibongkar.
4. **Solder ekor sensor** Yang dikupas 3 mm adalah **isolasi kabel**, bukan sensornya: dua pad logam di ujung ekor sudah terbuka sejak dari pabrik dan tidak dikupas, dipotong, atau diamplas. Urutannya dua tahap: tin kabel sampai seratnya menyatu jadi satu batang, tin pad maksimal 2 detik sampai mengkilap (bukan menggumpal), lalu satukan keduanya dan tahan diam 1 detik. Pin FSR tidak punya polaritas.
5. **Geser dan bakar heat shrink** Tutup sambungan, panaskan dengan ujung solder 1–2 detik. Jangan pakai api lilin langsung.
6. **Uji kontinuitas dan respons** Ujung kabel ke pin harus < 1 Ω. Tanpa tekan: tak terhingga antar dua kabel. Ditekan koin: nilai turun drastis dan kembali saat dilepas.
7. **Uji tarik ringan** Tarik tiap sambungan. Kalau lepas, itu cold joint; ulangi sebelum lanjut.

### Panjang kabel per titik (kaki kiri)

| Titik | Jarak dari ujung depan alas | Panjang kabel | Catatan |
| --- | --- | --- | --- |
| S1 Hallux | ± 3,0 cm | ± 35 cm | Baru; paling jauh dari kotak |
| S2 MT1 | ± 6,3 cm, geser ke dalam | ± 35 cm | Baru; sisi medial bantalan depan |
| S3 MT3 | 6,3 cm, garis tengah | ± 35 cm | Memakai ceruk lama "Depan (F)" |
| S4 MT5 | ± 7,0 cm, geser ke luar | ± 35 cm | Baru; sisi lateral bantalan depan |
| S5 Tumit | 23,1 cm, garis tengah | ± 35 cm | Memakai ceruk lama "Tumit (H)" |

Kelima titik sengaja memakai panjang yang sama supaya kabel bisa saling tukar kalau ada yang rusak. Kelebihan di titik tumit jangan dipotong pendek: kelonggaran itulah yang mencegah kabel tertarik saat insole ditekuk.

### Tiga bagian sensor, dan hanya satu yang disolder

| Bagian | Fungsi | Boleh disolder? |
| --- | --- | --- |
| Lingkaran di tengah film | Area aktif yang merasakan tekanan | Tidak. Panas merusak lapisan sensitifnya, dan lem di situ mematikan sensor |
| Dua kotak logam di ujung ekor | Terminal listrik sensor, seperti garpu dua kaki | Ya, hanya ini. Satu kabel per kotak, tanpa plus-minus |
| Badan film dan jalur peraknya | Penghantar dari pad ke area aktif | Tidak. Jangan ditekuk, digosok, atau dikeruk |

Kalau ada lapisan bening di atas pad, itu pelindung dan bukan isolasi yang harus dikupas. Timah yang menyambung kedua kotak berarti short: pisahkan dengan menyapu ujung solder sekali, atau pakai serap timah.

### Membaca hasil multimeter di fase ini

| Yang terbaca | Arti | Tindakan |
| --- | --- | --- |
| Tak terhingga tanpa tekanan, turun ke puluhan ribu saat ditekan koin | Sensor dan sambungan sehat | Lanjut, dan catat angkanya |
| `0 Ω` terus, ditekan atau tidak | Dua kabel menyatu di suatu titik, atau dua pad tersambung timah | Pisahkan kabel, lalu periksa sambungan di pad |
| Tak terhingga walau ditekan keras | Sambungan hanya menempel di permukaan (cold joint), atau area aktif rusak | Ulangi solder setelah dingin; kalau tetap, ganti sensor |
| Angka melompat saat kabel digoyang | Serat kabel putus di dalam heat shrink | Potong 2 cm, solder ulang |

Probe ditempelkan ke dua ujung tembaga kabel, bukan ke pad yang sudah tertutup timah, dan jangan dipegang dengan jari karena resistansi tubuh ikut terbaca. Uji sensor telanjang tanpa kabel memisahkan dua kemungkinan: kalau sensor telanjang bereaksi tetapi versi berkabel selalu `0 Ω`, masalahnya di kabel, bukan di sensor.

### Kenapa 2 detik, dan apa akibatnya kalau lewat

Dua pin FSR menempel pada film polimer 0,5 mm. Panas di atas 2 detik melepuhkan film, dan area sensor bisa mati permanen. Kalau solderan gagal, tunggu dingin dulu, jangan menambah panas di titik yang sama.

Uji tekan dengan koin, bukan jempol: jempol memberi tekanan tidak merata, sehingga sensor yang lemah bisa terlihat normal.

> **Wajib — Syarat lulus fase 2**
>
> Lima dari lima sensor bereaksi · tidak ada hubungan singkat antar dua kabel · heat shrink menutup penuh · tarikan ringan tidak melepas sambungan · label S1–S5 terpasang sesuai titik · angka tanpa beban dan angka ditekan tercatat per sensor.
>
> Label lama F/M/H diganti: F menjadi **S3 (MT3)**, H menjadi **S5 (tumit)**, dan label M dilepas karena ceruknya tidak lagi dipakai sebagai titik ukur. Sensor berkabel yang dulu berlabel M dipakai untuk salah satu titik baru (S1, S2, atau S4) karena panjang kabelnya sama.

## 05. Fase 3: Tanam sensor

Ceruk-mu dicetak dengan koin Rp1000, jadi diameternya ± 24 mm dan kedalamannya belum tentu sama di tiap titik. Dua dari lima titik memakai ceruk lama; tiga ceruk baru diiris dengan aturan yang sama. Dua aturan berikut menggantikan angka kedalaman yang kaku.

1. **Ukur kedalaman tiap ceruk** Tusuk gigi yang diberi tanda 1 mm, atau penggaris. Catat lima angka per alas. Angka ini masuk Bab III sebagai penyimpangan dari gambar kerja.
2. **Terapkan aturan ganjal** Kedalaman ≤ 1,2 mm: tidak perlu apa-apa. Kedalaman 1,2–2 mm: potong cakram Ø 20 mm dari sisa EVA 2 mm, amplas sampai tebalnya (kedalaman − 0,5) mm, letakkan di dasar ceruk.
3. **Tandai titik tengah** Tusuk peniti di titik tengah ceruk, atau jiplak lingkaran Ø 20 mm di kertas dan lubangi tengahnya. Ceruk 24 mm memberi ruang geser ± 2,5 mm; tanpa tanda, sensor akan miring.
4. **Beri lem hanya di tepi film** B-7000 tipis di pinggir film, area bulat aktif tengah jangan kena lem. Kalau B-7000 belum ada, pakai double tape 0,1 mm di bawah badan film.
5. **Tekan 30 detik** Sejajarkan lingkaran aktif dengan titik tengah, lalu tekan lembut. Jangan digeser setelah lem mengikat.
6. **Masukkan ekor ke celah** Ekor keluar lewat celah ke alur kabel, lalu kunci kabel dengan tape tiap 3 cm. Ekor tidak boleh terlipat di bawah badan sensor.
7. **Uji kerataan dan respons** Letakkan penggaris melintang di atas ceruk: tidak boleh bergoyang dan sensor tidak menonjol. Tekan tiap titik dengan koin sambil membaca multimeter.

### Kenapa ganjal, bukan dibiarkan berlubang

Sensor hanya 0,5 mm. Ceruk 2 mm menyisakan rongga 1,5 mm; cover 2 mm harus melendut dulu sebelum menyentuh sensor. Akibatnya bacaan lemah, lambat, dan pinggir ceruk yang menekan film, bukan area aktifnya. Ganjal membuat permukaan sensor rata dengan permukaan alas.

Kalau terlanjur menempel tanpa ganjal dan bacaannya lemah, jangan dilem ulang; catat sebagai penyimpangan dan kalibrasi ulang. Yang tidak boleh adalah menggeser sensor setelah kalibrasi.

> **Wajib — Syarat lulus fase 3**
>
> Lima sensor duduk rata (penggaris tidak bergoyang) · lima sensor merespons koin di multimeter · ekor masuk celah, kabel tenggelam di alur kabel · kedalaman tiap ceruk tercatat.

## 06. Fase 4: Cover dan pengeringan

Cover 2 mm adalah atap insole. Yang menentukan hasil bukan banyaknya lem, tetapi di mana lem dioleskan dan berapa lama ditunggu sebelum disatukan.

1. **Bersihkan permukaan** Buang remahan busa dengan kuas atau kain kering. Lem tidak menempel di atas debu.
2. **Oles lem di jalur pinggir saja** Lem Fox kuning tipis, selebar 8–10 mm mengikuti tepi alas dan di sekitar luar tiap ceruk. Jangan mengoles di atas lingkaran aktif sensor.
3. **Tunggu 5–10 menit** Sampai setengah kering. Tes dengan punggung kuku: masih lengket, tetapi tidak ada lem yang menempel di kuku. Ini bagian yang paling sering dilewati, dan penyebab nomor satu cover mengelupas.
4. **Tempel dan beri beban** Satukan cover, mulai dari tengah lalu tekan ke tepi. Timpa dengan permukaan rata berbeban 2–3 kg selama 12 jam.
5. **Rapikan pinggir** Setelah kering, potong atau amplas sisa lem dan pinggiran yang belum rata.
6. **Uji tembus cover** Tekan tiap titik di atas cover sambil membaca serial atau multimeter. Catat nilai dasar tiap kanal, karena cover dan lem menambah tekanan awal.

> **Perhatian — Jangan menjahit atau menekuk insole setelah cover dilem**
>
> Kabel di dalam alur kabel akan tertekuk di titik yang sama dan putus. Kalau cover belum kering dan kamu perlu memindahkannya, angkat dengan kedua telapak, jangan dipegang di satu sudut.

> **Wajib — Syarat lulus fase 4**
>
> Penggaris melintang tidak bergoyang · lima kanal bergerak saat ditekan di atas cover · nilai dasar tiap kanal tercatat · tidak ada lem meluber ke area aktif.

## 07. Fase 5: Isi kotak, dua versi

Pilih satu versi, jangan campur. Keduanya memakai sensor, pin ESP32, dan jalur daya yang sama; bedanya hanya di mana resistor pembagi dipasang. Urutan pasang mekanisnya juga sama.

| Hal | Versi A · papan bolong | Versi B · tanpa papan |
| --- | --- | --- |
| Resistor 10 kΩ | Di papan 26 × 36 mm | Di jalur kabel, lima bundel |
| Titik solder | ± 17 | ± 15, tetapi tersebar |
| Tinggi terpakai | Baterai + busa 2 + papan + resistor ≈ 15,1 mm | Baterai + bundel ≈ 9 mm |
| Servis | Mudah: cabut soket pin, ganti papan | Sulit: bongkar bundel satu per satu |
| Cocok untuk | Dipakai berulang, banyak perbaikan | Perakitan cepat, ruang lega |

### Urutan mekanis (berlaku untuk keduanya)

1. **Buka tutup lewat lekuk congkel** Masukkan kuku atau uang logam ke lekukan Ø 6 mm di dinding bawah, lalu ungkit tepi tutup.
2. **Letakkan baterai di kolom kiri** Baterai 29 × 40 mm masuk ke lekuknya. Celah jari 14 mm ada di sisi atas, untuk mencabutnya nanti.
3. **Beri busa 2 mm di atas baterai** Ini ganjal untuk papan atau bundel kabel, sekaligus mencegah gesekan pada sel.
4. **Pasang ESP32 di kolom kanan atas** Di atas empat pad, dengan **pin menghadap ke atas**. Posisi inilah yang membuat soket micro-USB jatuh tepat di depan slot 12 × 6 mm.
5. **Pasang TP4056 di kolom kanan bawah** Di atas empat pad, port USB-C menghadap slot 10 × 6 mm di dinding samping, di belakang dua tepi penahan.
6. **Masukkan kabel lewat slot bawah** Slot 5 × 4 mm di dinding bawah, lalu alirkan bundel di atas tumpukan papan.

### Uji satu kanal dulu, tanpa papan

Sebelum menyolder lima resistor dan soket, buktikan satu sensor terbaca oleh ESP32. Kalau satu kanal sudah benar, lima kanal hanya pengulangan; kalau lima kanal dibuat sekaligus, satu kesalahan kecil menjadi lima kali kerja bongkar.

| Dari | Ke |
| --- | --- |
| Kabel A sensor (pad 1) | `3V3` |
| Kabel B sensor (pad 2) | salah satu `GPIO 32`/`33`/`34`/`35`/`36` dan satu kaki resistor 10 kΩ |
| Kaki resistor lainnya | `GND` |

Kabel B dan resistor harus bertemu di satu titik — itulah titik sambung pembagi. Pakai daya dari USB, jangan baterai, supaya belum ada risiko salah polaritas saat masih menguji.

```cpp
const int PIN_FSR = 32;  // uji satu kanal; S1 hallux

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);   // rentang penuh ±3,3 V
}

void loop() {
  long sum = 0;
  for (int i = 0; i < 16; i++) sum += analogRead(PIN_FSR);
  Serial.println(sum / 16);         // rata-rata 16 sampel, 0–4095
  delay(100);
}
```

| Bacaan serial | Arti |
| --- | --- |
| 0–80 tanpa beban, naik ke ratusan–ribuan saat ditekan koin | Normal, sensor siap dipakai |
| 4095 terus | Resistor 10 kΩ terbuka, atau titik sambung menyentuh 3V3 |
| 0 terus, tidak berubah | Ujung resistor ke GND putus, atau kabel sinyal putus |
| Angka melompat liar | Sambungan longgar, atau GND tidak bertemu di satu titik |
| Naik lalu turun lambat walau tekanan tetap | Normal; film FSR memang *creep* |

Catat tiga angka per sensor: ADC tanpa beban, ADC saat ditekan koin, dan ADC saat ditekan sekuat mungkin. Ketiganya dipakai di lampiran B dan menjadi bukti pengujian di laporan.

### Versi A · dengan papan bolong

1. **Potong papan 26 × 36 mm** Dari papan 5 × 7 cm. Pakai masker saat memotong, lalu amplas tepinya di bawah air. Papan yang dipakai bukan 3 × 4 cm, karena kolom kiri hanya 30 mm lebar.
2. **Solder lima resistor dan satu soket pin** Lima resistor 10 kΩ sejajar: satu kaki ke jalur sinyal, satu kaki ke jalur GND. Soket pin 7 lubang untuk 3V3, GND, S1, S2, S3, S4, S5.
3. **Uji papan sebelum dipasang** Antara 3V3 dan GND tidak boleh ada hubungan singkat. Tiap titik sinyal ke GND ± 10 kΩ saat sensor tidak ditekan, dan turun saat ditekan.
4. **Sambung sepuluh kabel insole ke papan** Lima kabel 3V3 ke jalur bersama 3V3, lima kabel sinyal ke titik sambung masing-masing (S1–S5).
5. **Sambung tujuh kabel papan ke ESP32** 3V3, GND, GPIO 32, GPIO 33, GPIO 34, GPIO 35, GPIO 36. Kalau memakai soket pin di ujung kabel, ESP32 bisa dicabut saat servis.
6. **Letakkan papan di atas busa** Papan menumpang di atas baterai dengan ganjal busa 2 mm.

### Versi B · tanpa papan

1. **Buat lima bundel resistor** Untuk tiap sensor: kabel 3V3 ke satu kaki FSR, kaki lainnya ke titik sambung, titik sambung ke resistor 10 kΩ, ujung resistor ke GND. Kabel sinyal diambil dari titik sambung.
2. **Bungkus tiap sambungan** Heat shrink 3 mm. Beri jarak 2 cm antar bundel supaya tidak menumpuk di satu titik.
3. **Ikat lima bundel jadi satu berkas** Tape atau selongsong, lalu beri label S1–S5.
4. **Satukan jalur bersama 3V3 dan GND** Lima kabel 3V3 dari insole disatukan ke satu titik 3V3 ESP32. Lima ujung resistor disatukan ke satu titik GND.
5. **Letakkan bundel di ruang bebas** Di atas busa pada kolom kiri, diikat tape supaya tidak bergeser.

### Tabel sambungan (sama untuk kedua versi)

| Dari | Ke | Catatan |
| --- | --- | --- |
| FSR S1 hallux | `GPIO 32` | ADC1_CH4 |
| FSR S2 MT1 | `GPIO 33` | ADC1_CH5 |
| FSR S3 MT3 | `GPIO 34` | ADC1_CH6, input-only |
| FSR S4 MT5 | `GPIO 35` | ADC1_CH7, input-only |
| FSR S5 tumit | `GPIO 36` | ADC1_CH0 (VP), input-only |
| Lima kabel 3V3 insole | rel `3V3` | Bukan 5 V; ADC maksimum 3,3 V |
| Lima titik sambung | pin ADC masing-masing | Titik pertemuan FSR dan resistor |
| Lima ujung resistor 10 kΩ | rel `GND` | Satukan di satu titik, jangan berantai |
| Baterai merah / hitam | TP4056 `B+` / `B−` | Ukur polaritas sebelum mencolok |
| TP4056 `OUT+` / `OUT−` | ESP32 `5V` / `GND` | Bukan `B+`/`B−` |

### Batas ruang yang harus dipatuhi (hasil hitung model)

Di atas pin ESP32 hanya tersisa **3,0 mm** sampai tepi masuk tutup. Sambungan solder dan heat shrink harus rebah menyamping, bukan menumpuk ke atas. Di atas tumpukan baterai + busa + papan + resistor hanya tersisa **1,4 mm**, jadi tekuk kaki resistor rata dan jangan menyisakan timah menonjol.

Kalau tutup tidak bisa rata, jangan dipaksa. Buka, rapikan kabel, lalu coba lagi. Memaksa tutup akan menekan pin ESP32 dan bisa mematahkannya.

> **Wajib — Syarat lulus fase 5**
>
> Serial monitor menampilkan lima kanal dengan nilai masuk akal · menekan tiap sensor mengubah kanal yang benar · tidak ada pin yang panas · tutup bisa ditutup tanpa menekan kabel.

## 08. Fase 6: Tutup, band, dan tali pengaman

Tutup ditahan pas kencang dan tekanan band, bukan lem. Jangan mengelem tutup: kamu akan membukanya untuk mengganti baterai dan mem-flash ulang.

1. **Periksa tidak ada kabel terjepit** Lihat keliling rongga sebelum menutup. Kabel yang terjepit di tepi atas dinding akan terpotong saat tutup ditekan.
2. **Tekan tutup sampai rata** Tepi masuk tutup setebal 1,5 mm masuk ke rongga dengan pas kencang 0,15 mm. Tekan dua sudut dengan ibu jari, lalu keliling. Garis sambungan harus rata di semua sisi.
3. **Pasang band elastis** Band 20–40 mm masuk ke alur 44 mm di muka luar. Band ini yang menekan tutup ke arah kaki, dan itu sebabnya sekrup tidak wajib.
4. **Pasang tali pengaman** Simpul tali nilon dari kotak ke tali sepatu. Kalau velcro mengendor, kotak tidak jatuh.
5. **Uji kocok dan gantung** Kocok kotak 10 detik: tidak ada bunyi bergeser. Gantung dengan beban 500 g selama 10 menit: sambungan tidak membuka.

### Kalau tutup terasa longgar

Tambahkan dua sekrup M3 × 12 mm kepala bulat rendah (tinggi kepala maksimal 2 mm). Lubang pilot Ø 2,5 mm dan lekuk Ø 6 × 2 mm sudah ada. Jangan memakai kepala soket 3 mm, karena akan menonjol dari lekuk. Kalau tidak mau memakai sekrup, tambal sisi tepi masuk dengan satu lapis tape tipis.

> **Wajib — Syarat lulus fase 6**
>
> Tutup rata di keliling · kocok tidak bergeser · gantung 500 g selama 10 menit tidak membuka · band masuk alur dan tidak meluncur · tali pengaman terpasang.

## 09. Fase 7: Flash, pairing, kalibrasi

Tiga pekerjaan yang berurutan: memastikan firmware jalan, memasangkan perangkat ke akun, lalu mengisi konstanta kalibrasi. Tanpa kalibrasi, angka kPa belum bisa dipercaya.

1. **Buka proyek firmware** Buka folder `firmware/` di VSCode, bukan root repo, supaya PlatformIO menemukan `platformio.ini`.
2. **Atur DEVICE_ID** Satu board satu ID: `insole-01` untuk kaki kiri, `insole-02` untuk kaki kanan. Tanpa ini dua kaki menulis ke jalur yang sama dan saling menimpa.
3. **Upload dan pantau serial** Klik tombol upload, buka monitor 115200. Yang harus muncul: `WiFi connected`, `Firebase configured`, `RandomForest model loaded (20 trees)`, lalu baris sampel tiap detik.
4. **Pairing perangkat** Di dashboard, pasangkan ID perangkat ke akun. Tanpa pairing, data masuk tetapi tidak terlihat oleh akun.
5. **Kalibrasi** Ikuti lampiran B. Kerjakan setelah cover kering dan kotak terisi, karena keduanya menggeser titik nol.
6. **Uji alarm** Tekan hingga terbaca ≥ 45 kPa, level menjadi `warning` dan buzzer berbunyi bila dipasang. Lepas beban, kembali `safe`.

> **Perhatian — Jangan menggeser sensor setelah kalibrasi**
>
> Menggeser sensor 5 mm saja mengubah tekanan yang terbaca. Setelah kalibrasi, sensor tidak boleh dipindah; kalau terpaksa, kalibrasi ulang dan catat sebagai penyimpangan.

> **Wajib — Syarat lulus fase 7**
>
> Lima kanal terbaca di serial · tanpa beban ± 0 kPa · beban 1 kg dalam ± 15 % dari hitungan · dashboard menampilkan data baru tiap ± 1 detik.

## 10. Fase 8: Uji dan QC

Uji ini dilakukan setelah kotak tertutup dan alat dipakai seperti biasa. Tujuannya menemukan masalah sebelum dipakai pasien.

| Uji | Cara | Kriteria lulus |
| --- | --- | --- |
| Duduk diam | 5 menit, insole dipakai | Nilai stabil, tidak ada alarm palsu berulang |
| Berdiri | 2 menit | Tekanan naik di tiap titik yang dibebani, tidak saturasi |
| Jalan dalam ruang | 10 menit | Kotak tidak bergeser, kabel tidak tertarik, tidak nyeri |
| Naik tangga | 5 menit | Tidak ada kabel terjepit di lipatan sepatu |
| Colok USB | 20 kali | Lubang tidak melebar, port tetap sejajar |
| Keringat | Lap kain lembap 20 kali | Tidak ada air masuk, pin tidak berkarat |
| Daya tahan baterai | Sampai mati | Catat jam operasi; perkiraan 3–4 jam untuk 600 mAh |

> **Saran — Catat semuanya untuk Bab III**
>
> Tulis kedalaman tiap ceruk, panjang kabel, nilai dasar tiap kanal, dan setiap penyimpangan dari panduan. Angka-angka ini yang diminta penguji, dan lebih mudah dicatat sekarang daripada diingat nanti.

## 11. Kaki kedua

Kerjakan kaki kedua hanya setelah kaki pertama lulus fase 8, supaya kesalahan tidak terulang dua kali.

1. **Buat pola karton** Jiplak bentuk luar insole kiri yang sudah jadi, lubangi lima titik sensornya. Pola ini membuat kedua insole identik; perbedaan geometri antar kaki akan terbaca sebagai perbedaan tekanan.
2. **Ulangi fase 1–6** Dari alur kabel sampai tutup. Kotak kanan adalah cermin kotak kiri, jadi isinya memakai posisi relatif yang sama.
3. **Ganti DEVICE_ID** Menjadi `insole-02` sebelum flashing, lalu pairing perangkat kedua.
4. **Kalibrasi terpisah** Lima sensor di kaki kanan tidak identik dengan kaki kiri. Simpan konstanta per kaki; mencampur keduanya membuat perbandingan antar-kaki bias.

## 12. Troubleshooting

| Gejala | Sebab tersering | Tindakan |
| --- | --- | --- |
| ADC selalu 0 | Kabel sinyal putus, resistor tidak tersambung, sensor tanpa 3,3 V | Ukur tegangan di titik sambung; harus bergerak saat ditekan |
| ADC selalu 4095 | Short ke 3,3 V, atau kaki resistor ke GND tidak tersolder | Periksa short dan kaki resistor |
| Nilai liar naik-turun | Kabel tidak terisolasi, GND berantai, noise Wi-Fi | Perbaiki heat shrink, satukan GND di satu titik |
| Satu sensor diam | Polaritas atau pad retak | Tukar dua kabel sensor untuk uji; ganti bila tetap diam |
| Bacaan lemah walau ditekan kuat | Ceruk terlalu dalam, ada rongga di bawah cover | Beri ganjal 1 mm di bawah sensor, lalu kalibrasi ulang |
| Nilai turun perlahan saat ditahan | Sifat busa EVA yang memampat | Biarkan; pakai durasi tekan yang sama untuk semua subjek |
| Tutup tidak rata | Kabel terjepit di tepi atas dinding, atau sambungan solder menumpuk | Buka, rapikan kabel, tekan ulang |
| Tutup terangkat saat jalan | Band kurang kencang, alur tidak dipakai | Masukkan band ke alur, kencangkan, atau tambah dua sekrup M3 |
| Port USB tidak sejajar | Board bergeser dari dudukannya | Ganjal 1 mm di bawah board, jangan dikikis lubangnya |
| ESP32 restart saat baterai turun | Regulator butuh ± 4,4 V, baterai tinggal 3,7 V | Tambahkan boost 5 V di antara OUT+ dan VIN |
| Baterai panas saat mengisi | Arus 1 A untuk sel 600 mAh | Ganti resistor pengatur menjadi 2 kΩ (tanda 202) |
| Kabel putus setelah beberapa minggu | Tidak ada penahan tarikan di titik keluar | Ganti kabel, beri hot glue dan kelonggaran kabel 3–5 cm di dalam kotak |

## 13. Perawatan dan batas pakai

### Perawatan

- **Jangan mencuci insole.** Lap dengan kain lembap, keringkan di tempat teduh. Elektronik tidak kedap air.
- **Kotak juga tidak dicuci.** Lap bagian luar, lepaskan isinya bila perlu dibersihkan lebih jauh.
- Lepas baterai bila alat tidak dipakai lebih dari seminggu; simpan di 3,7–3,8 V.
- Periksa kabel di pintu masuk kotak setiap bulan: retak, keras, atau berubah warna berarti ganti.
- Ganti cover EVA bila sudah memadat dan tidak kembali setelah ditekan, karena distribusi tekanan berubah.
- Jangan menjemur di bawah matahari langsung; EVA melengkung.

### Batas pakai

- Alat ini **alat bantu pemantauan, bukan diagnosis**.
- Ditujukan untuk pasien diabetes, idealnya dengan neuropati atau riwayat ulkus; bukan untuk skrining orang sehat.
- Alarm berarti "geser beban", bukan "segera ke dokter".
- Tekanan hanya satu dari empat faktor risiko ulkus. Bacaan `safe` tidak menyingkirkan risiko.
- Tanpa buzzer, peringatan hanya muncul di dashboard; itu harus ditulis sebagai batasan.

## Lampiran A: Diagram kabel

Satu sensor, satu resistor 10 kΩ. Ulangi lima kali per kaki pada pin yang berbeda. Tegangan 3,3 V masuk ke FSR, titik tengah menuju pin ADC, lalu resistor ke GND.

![Gambar 1](schematics/fsr-divider.svg)

*Gambar 1. Satu sensor, satu resistor. Ulangi lima kali per kaki pada pin yang berbeda.*

| Fungsi | Pin ESP32 | Alasan |
| --- | --- | --- |
| FSR S1 hallux | `GPIO 32` | ADC1_CH4 |
| FSR S2 MT1 | `GPIO 33` | ADC1_CH5 |
| FSR S3 MT3 | `GPIO 34` | ADC1_CH6, input-only |
| FSR S4 MT5 | `GPIO 35` | ADC1_CH7, input-only |
| FSR S5 tumit | `GPIO 36` | ADC1_CH0 (VP), input-only |
| Sensor VCC | `3V3` | Bukan 5 V; ADC maksimum 3,3 V |
| Buzzer (opsional) | `GPIO 27` | Output; sistem tetap jalan tanpa buzzer |

> **Wajib — Jangan pindah ke ADC2**
>
> `GPIO 32`–`36` semuanya di ADC1. Pin ADC2 tidak bisa dipakai saat Wi-Fi aktif. Kalau pin dipindah, bacaan akan kacau setiap kali Wi-Fi memancar.

## Lampiran B: Prosedur kalibrasi

Firmware memakai hubungan linear: `kPa = (ADC − ADC_OFFSET) × ADC_TO_KPA`. Dua konstanta itu masih nilai contoh, jadi bacaan belum berarti. Kalibrasi dilakukan setelah cover dilem dan kotak terisi, karena keduanya menggeser titik nol.

1. **Ukur nilai dasar** Insole di permukaan datar tanpa beban. Tunggu 30 detik, catat rata-rata ADC tiap kanal. Ini `ADC_OFFSET`.
2. **Tekan dengan pelat, bukan jari** Pelat kaku 3 × 3 cm menyalurkan beban merata. Luas 9 cm², sehingga `P (kPa) = 98,1 × massa (kg) / 9`. Contoh: 1 kg = 10,9 kPa.
3. **Catat tiga titik per sensor** Nol, 1 kg, 5 kg. Ulangi tiga kali, ambil median.
4. **Hitung konstanta** Ambil dua titik yang berjauhan: `ADC_TO_KPA = (P2 − P1) / (ADC2 − ADC1)` dan `ADC_OFFSET = ADC1 − (P1 / ADC_TO_KPA)`.
5. **Tulis ke config.h** Ganti dua nilai di `firmware/include/config.h`, build, lalu flash ulang.
6. **Verifikasi** Tanpa beban harus ± 0 kPa. Dengan beban yang belum dipakai untuk fitting, hasil dalam ± 15 % dari hitungan.

> **Perhatian — Batas fisik FSR 402**
>
> Sensor ini mulai jenuh di ujung atas. Area aktifnya kecil, sehingga tekanan tinggi membuat kurva mendatar. Catat titik jenuh yang kamu amati dan sebutkan di laporan; jangan mengklaim akurasi linear di luar rentang itu.

> **Saran — Kalibrasi per kaki**
>
> Lima sensor dalam satu insole tidak identik. Kalau firmware hanya punya satu pasang konstanta per board, kalibrasi memakai rata-rata kelimanya dan catat simpangan tiap sensor. Jangan mencampur konstanta kiri dan kanan.

## Lampiran C: Daftar bahan lengkap

Jumlah untuk satu pasang (dua kaki). Kolom status menyebut yang sudah ada di meja dan yang masih perlu dibeli.

### Tabel bahan lengkap (19 baris)

| Bahan | Qty | Status | Catatan |
| --- | --- | --- | --- |
| FSR 402 | 6 | 3 terpakai (kaki kiri), 0 cadangan | Butuh 3 lagi untuk kaki kanan; beli 4 supaya ada satu cadangan |
| ESP32-WROOM-32 DevKit | 2 | ada 3 | Satu per kaki; satu cadangan |
| TP4056 Type-C berproteksi | 2 | ada | Empat pad B± / OUT± |
| LiPo 3,7 V 600 mAh | 2 | ada 1, belum terpasang | Kurang satu untuk kaki kedua |
| Resistor 10 kΩ 1/4 W | 10 | ada | Lima per kaki; pas, tidak ada cadangan |
| Papan bolong fiber 5 × 7 cm | 2 | ada | Potong 26 × 36 mm; hanya versi A |
| Kabel silikon 30 AWG | 5 m | ada | 10 × 35 cm per kaki (3,5 m) |
| Heat shrink 3 mm | 1 set | ada | Untuk sambungan dua kabel |
| Soket pin 2,54 mm | 2 | ada | Butuh 7 lubang (3V3, GND, S1–S5); sambung dari header 40 pin kalau yang ada hanya 5 lubang |
| JST-PH 2,0 mm | 4 | ada | Jalur baterai |
| EVA 5 mm dan 2 mm | - | ada | Alas, cover, dan ganjal |
| Kotak PETG tercetak | 2 set | ada | Dua badan + dua tutup |
| Lem Fox kuning | 1 | ada | Cover dan pouch lama |
| Double tape 0,1 mm | 1 | ada | Pengganti B-7000, dan kunci kabel |
| Lem B-7000 | 1 | belum | Tepi film sensor; bisa diganti double tape |
| Busa 3 mm | 1 | belum | Ganjal isi kotak; bisa pakai sisa EVA |
| Band elastis 20–40 mm + velcro | 2 | sebagian | Velcro 20 mm sudah ada |
| Sekrup M3 × 12 kepala bulat rendah | 4 | opsional | Hanya bila tutup longgar |
| Tali pengaman nilon | 1 m | belum | Dari kotak ke tali sepatu |

## Lampiran D: Keselamatan kerja

### Baterai, solder, lem, dan pemotongan

- Jangan menusuk, menekan, atau melipat sel. Sel yang rusak bisa terbakar tanpa api.
- Jangan menyolder langsung ke tab sel; pakai konektor JST.
- Hentikan pengisian bila sel panas, menggelembung, atau berbau manis.
- Isi daya di permukaan tidak mudah terbakar, jangan saat alat dipakai.

### Soldering

- Ujung besi 350 °C cukup untuk 30 AWG. Suhu lebih tinggi merusak film FSR.
- Jangan menahan panas lebih dari 2 detik pada pad sensor.
- Ruang berventilasi; uap timah dan flux tidak untuk dihirup.

### Lem dan pemotongan

- Lem kontak dan B-7000 mengeluarkan uap; pakai di ruang berventilasi dan tunggu 24 jam sebelum dipakai di kaki.
- Papan bolong fiberglass menghasilkan debu saat dipotong; pakai masker dan amplas di bawah air.
- Cutter tajam: potong menjauhi badan, dan ganti mata saat mulai menyerat.

## Lampiran E: Pouch kain (arsip)

Pouch neoprene yang dijahit atau dilem sudah digantikan kotak PETG yang tercetak. Alasannya bukan karena pouch kain tidak bisa dipakai, tetapi karena hasil rakitannya melengkung dan tidak kokoh saat dijahit tangan, sedangkan kotak cetak memberi bentuk yang sama setiap kali.

Yang masih berlaku dari pouch kain: posisi di sisi lateral pergelangan 2–3 cm di atas tepi atas dinding sepatu, tidak menempel di mata kaki, dan tidak ada komponen keras di area tumit. Panjang kabel dan susunan sensor tidak berubah. Bahan neoprene dan lem untuk pouch sekarang tidak dipakai lagi.

*Kalau kamu ingin menyimpan prosedur pengeleman neoprene, riwayatnya ada di git: `git log -p -- docs/hardware-build-guide.html` pada commit sebelum penulisan ulang ini.*

## Lampiran F: Model 3D dan gambar kerja

Angka di fase 1–6 juga dibuat sebagai model solid, render berlabel, dan gambar kerja berskala. Model ini bukan pengganti insole sepatu yang kamu punya, melainkan alat cek: apakah sensor muat, apakah kabel masuk alur, apakah isi pouch benar-benar masuk rongga 68 × 68 × 18. Semua ukuran berasal dari `docs/3d/params.md`, warna dan nama komponen dari `docs/3d/legend.json`; gambar 2D memakai CADCraft, model 3D memakai OpenSCAD.

> **Info — Asumsi ukuran**
>
> Model memakai insole EU 42 dengan panjang 270 mm, lebar bola kaki 95 mm, dan lebar tumit 62 mm. Untuk ukuran lain, ubah `L` di `insole.scad` lalu jalankan ulang skrip build; posisi sensor dan jalur channel ikut diskalakan.

### Cara membaca gambar

Setiap komponen punya satu nomor tetap. Badge hitam bernomor di dalam render menempel pada titik komponen itu, dan namanya ditulis di ujung garis penunjuk — jadi gambar bisa dibaca tanpa membuka tabel. Nomor, nama, warna, dan bahan semuanya diambil dari `legend.json`, dan tabel di bawah ditulis ulang oleh skrip build dari berkas yang sama, sehingga nomor di gambar dan nomor di tabel tidak bisa melenceng.

Dua hal yang perlu diketahui sebelum membaca: *permukaan tembus pandang* berarti lapisan itu dibuat transparan supaya isi di bawahnya terlihat, bukan bahan yang benar-benar bening; dan komponen bertanda *penanda render* (pergelangan, lantai rongga) hanya ada di model untuk menjelaskan posisi, bukan bagian yang dibuat.

### Legenda komponen

Di HTML, tabel ini ditulis ulang dari `legend.json` setiap kali skrip build jalan. Salinan Markdown ini tidak ikut diperbarui, jadi nomor dan nama di sini hanya berlaku untuk tanggal pembuatan berkas.

| No | Komponen | Ukuran | Bahan | Keterangan |
| --- | --- | --- | --- | --- |
| 1 | Alas EVA | 5 mm | EVA busa ati | Lapisan dasar; menampung pocket sensor dan channel kabel |
| 2 | Cover EVA | 2 mm | EVA busa ati | Penutup sensor; relief 1,5 mm di sisi bawah untuk bundel kabel |
| 3 | Kain atas | 0,5 mm | nylon / dry-fit | Lapisan sentuh, opsional |
| 4 | Sensor FSR 402 | Ø 12,7 mm | film polimer | Render masih tiga titik (F 22,5 %, M 52,5 %, H 82,5 %); rakitan sekarang lima titik sesuai tabel bagian 00 |
| 5 | Pocket sensor | 14 × 14 × 2 mm | cerukan pada EVA | FSR ditanam sehingga permukaannya rata dengan alas |
| 6 | Channel kabel | 3,5 × 1,5 + relief 1,5 | alur pada EVA | Kedalaman total 3,0 mm setelah cover terpasang |
| 7 | Bundel kabel | 6 × AWG 30, Ø ± 3,2 | kabel silikon | Dari ekor FSR menyusuri channel, keluar di tumit, naik ke pouch |
| 8 | Zona tumit | x < 30 mm | — | Bebas elektronik keras; hanya foam dan sensor |
| 9 | Cangkang pouch | 70 × 85 × 26 mm | neoprene 3 mm | Badan pouch di pergelangan; rongga dalam 65 × 80 × 20 |
| 10 | Rongga pouch | 65 × 80 × 20 mm | — | Batas dalam yang harus dipatuhi semua isi |
| 11 | Lubang port USB | 12 × 8 mm | lubang | Akses TP4056 saat mengisi daya tanpa membuka pouch |
| 12 | Lantai rongga | 1 mm | penanda render | Bukan bagian yang dicetak; hanya penanda batas bawah rongga |
| 13 | Velcro | 3 × Ø 20 mm | velcro | Menempel ke strap pergelangan, di dinding belakang |
| 14 | Strap pergelangan | tinggi 20 mm | — | Menahan pouch 2–3 cm di atas bibir sepatu |
| 15 | Pergelangan (penanda) | Ø 35 mm | penanda render | Bukan model anatomis; hanya penanda posisi pouch |
| 16 | Harness kabel | Ø ± 3,2 mm | kabel silikon | Jalur dari tumit insole ke dasar pouch |
| 17 | ESP32-WROOM-32 DevKit | 25,5 × 51,5 × 11 mm | modul | Baca ADC, inferensi Random Forest, kirim ke Firebase |
| 18 | Modul TP4056 | 25 × 19 × 2 mm | modul | Pengisi daya LiPo lewat port USB |
| 19 | LiPo 3,7 V 600 mAh | 30 × 40 × 5 mm | sel lithium | Catu daya; diisi lewat TP4056 |
| 20 | PCB bolong | 20 × 20 × 1,6 mm | PCB | Dudukan resistor pembagi tegangan FSR |
| 21 | Buzzer aktif | Ø 9,5 × 6 mm | buzzer | Alarm lokal; berbunyi tanpa menunggu jaringan |

*Baris 9, 10, dan 13–14 menggambarkan **pouch kain** (70 × 85 × 26 mm, rongga 65 × 80 × 20 mm) yang dipakai pada model 3D. Pouch yang dipakai sekarang adalah kotak PETG 73 × 73 × 20,5 mm dengan rongga 68 × 68 × 18 mm; isi kotak memakai komponen bernomor 17–20, dan ukuran kotaknya ada di tabel fitur pada subbagian “Kotak cetak 3D”. Tabel ini ditulis otomatis dari `legend.json`, jadi angka pouch kain tidak diubah di sini.*

*Baris 5 dan 6 mengikuti geometri contoh di model 3D (ceruk 14 mm, alur kabel 1,5 mm). Insole yang kamu rakit memakai ceruk hasil koin Rp1000 (Ø ± 24 mm, dalam 1–2 mm) dan alur kabel 3–3,5 × 2–2,5 mm, jadi yang dipakai saat merakit adalah angka di fase 1 dan fase 3, bukan angka di tabel ini. Nama di tabel juga memakai istilah teknis (pocket, channel, harness); artinya ada di [lampiran G](#lampiran-g-kamus-istilah).*

### Insole

![Gambar 5](3d/render/insole-hq.png)

*Gambar 5. Tampilan bahan. Alas dan cover EVA dengan bayangan lembut; cover dibuat tembus pandang supaya channel di sisi bawahnya tetap terbaca.*

![Gambar 6](3d/render/insole-assembled.png)

*Gambar 6. Insole terakit, cover terpasang. Render ini dibuat untuk susunan tiga ceruk di garis tengah dan belum diperbarui untuk lima titik; yang benar di meja mengikuti tabel pada bagian 00. Channel berjalan ke tumit lalu keluar di sisi medial, zona tumit bebas elektronik keras.*

![Gambar 7](3d/render/insole-exploded.png)

*Gambar 7. Tampak ledak. Urutan dari bawah: alas 5 mm, FSR 0,5 mm di ceruk 2 mm, alur kabel 3,5 × 1,5 + cekungan 1,5 mm, cover 2 mm, kain 0,5 mm. Lapisan digeser ke samping supaya tepi tiap lapisan terlihat.*

![Gambar 8](3d/render/insole-detail.png)

*Gambar 8. Detail midfoot: cover dan bundel dibuka, potongan pada irisan x = 95…165 mm. Terlihat sensor FSR duduk di cerukan 2 mm, ekornya masuk channel, dan tebal alas 5 mm.*

![Gambar 9](3d/render/insole-top.png)

*Gambar 9. Tampak atas berskala, cover dibuka. Garis putus-putus membagi panjang jadi zona depan, tengah, dan tumit; posisi sensor ditulis dalam persen panjang.*

### Pouch kain (versi lama)

*Gambar 10–12 di bawah memakai model cangkang kain 70 × 85 × 26 mm dengan rongga 65 × 80 × 20 mm. Pouch yang dipakai sekarang adalah kotak cetak 3D pada subbagian berikutnya; gambar kain dipertahankan karena jalur itu masih bisa dipakai kalau jasa cetak belum tersedia.*

![Gambar 10](3d/render/pouch.png)

![Gambar 11](3d/render/pouch-back.png)

*Gambar 10 dan 11. Pouch kain 70 × 85 × 26 mm. Kiri: tampak depan, lubang port USB 12 × 8 mm di tengah supaya TP4056 bisa diisi tanpa membuka pouch. Kanan: tampak belakang, tiga titik velcro Ø 20 mm yang menempel ke strap pergelangan. Bukaan atas selebar rongga berada di tepi atas dinding atas.*

![Gambar 12](3d/render/pouch-contents.png)

*Gambar 12. Tata letak isi pada pouch kain, rongga 65 × 80 mm, tampak atas. Satu lapisan tanpa tumpukan; susunan ini usulan, bukan aturan, dan kenyataannya ditentukan panjang kabel di dalam pouch.*

| Komponen | Dimensi (mm) | Posisi di gambar |
| --- | --- | --- |
| LiPo 3,7 V 600 mAh | 30 × 40 × 5 | Kiri bawah |
| TP4056 berproteksi | 25 × 19 × 2 | Kanan bawah |
| PCB bolong pembagi | 20 × 20 × 1,6 | Kiri atas |
| ESP32-WROOM-32 DevKit | 25,5 × 51,5 × 11 | Kanan, berdiri mengikuti tinggi rongga |
| Buzzer aktif | Ø 9,5 × 6 | Pojok kiri atas |

### Kotak cetak 3D

Ini pouch yang dipakai sekarang: kotak PETG 73 × 73 mm dengan rongga 68 × 68 × 18 mm. Berbeda dari pouch kain di atas, tutupnya memakai tepi masuk pas kencang, isinya punya dudukan masing-masing, dan band elastis masuk ke alur di muka luar. Angka lengkapnya ada di `docs/3d/params.md`; berkas cetak dan lembar spesifikasi di `docs/3d/cetak/`.

![Gambar 13](3d/render/case-iso.png)

*Gambar 13. Badan kotak tampak 3/4. Dua tiang sekrup di koridor tengah, empat pad dudukan ESP32 dan empat pad TP4056, tepi penahan di tepi pad, slot USB di dinding atas dan samping, serta tiga ventilasi di dinding samping.*

![Gambar 14](3d/render/case-atas.png)

![Gambar 15](3d/render/case-potong-x.png)

*Gambar 14 dan 15. Kiri: tampak atas, dua kolom yang dipisahkan koridor sekrup 7 mm. Kanan: potongan, memperlihatkan dinding 2,5 mm, tiang sekrup, dan tinggi pad yang berbeda antara ESP32 (2,5 mm) dan TP4056 (1,5 mm).*

![Gambar 16](3d/render/case-lid.png)

![Gambar 17](3d/render/case-congkel.png)

*Gambar 16 dan 17. Kiri: tutup, dengan tepi masuk 1,5 mm mengelilingi tepi dan dua lekuk kepala sekrup Ø 6 mm sedalam 2 mm. Kanan: lekuk congkel Ø 6 mm di tepi atas dinding bawah, tempat uang logam dimasukkan untuk membuka tutup.*

![Gambar 18](3d/render/case-uji.png)

*Gambar 18. Kupon uji (± 15 g) yang dicetak sebelum kotak penuh: satu tiang sekrup M3, satu rel dinding penahan baterai, dan satu dinding dengan slot USB. Kalau kupon gagal, empat bagian utama belum perlu dicetak.*

*Render lain untuk pemeriksaan ada di `docs/3d/render/case-*.png`: `case-serong` (tampak dari belakang), `case-kiri` (badan cermin), dan `case-potong-y` (potongan pada sumbu lainnya).*

| Fitur | Ukuran | Fungsi |
| --- | --- | --- |
| Rongga | 68 × 68 × 18 mm | Batas isi; dua kolom dipisah koridor sekrup 7 mm |
| Tiang sekrup | Ø 7 mm, pilot Ø 2,5 mm, dalam 12 mm | Cadangan pengikat tutup, dua per kotak |
| Rel baterai | dinding penahan 2 mm, lekuk jari 14 mm | Menahan baterai 29 × 40 tanpa lem |
| Pad ESP32 | 4 × 2,5 mm, tepi atas dinding 3,5 mm | Menentukan tinggi soket USB di slot 12 × 6 |
| Pad TP4056 | 4 × 1,5 mm, tepi atas dinding 2,5 mm | Menentukan tinggi soket USB-C di slot 10 × 6 |
| Alur band | 44 × 4 × 0,8 mm | Menerima band 20–40 mm dan mencegahnya meluncur |
| Celah congkel | Ø 6 mm, dalam 1,5 mm | Titik buka tutup tanpa merusak tepi |
| Tepi masuk tutup | 1,5 mm, main 0,15 mm per sisi | Menahan tutup dengan gesekan, tanpa pin |
| Ventilasi | 3 × Ø 2,5 mm | Sirkulasi udara di dalam rongga, di atas jangkauan band |

### Posisi pakai

![Gambar 19](3d/render/assembly.png)

*Gambar 19. Posisi pakai: insole, bundel kabel keluar di tumit, pouch di sisi lateral pergelangan dengan strap. Silinder abu-abu hanya penanda posisi pergelangan, bukan ukuran anatomis.*

![Gambar 20](3d/render/assembly-hq.png)

*Gambar 20. Posisi pakai, tampilan bahan. Render yang sama dengan bayangan lembut; dipakai sebagai gambar pembuka bagian hardware di laporan.*

> **Perhatian — Penyimpangan gambar 3D: alur kabel dibagi dua lapisan**
>
> Model 3D memakai alur kabel selebar 3,5 mm, kedalaman 1,5 mm di alas, ditambah cekungan 1,5 mm di bawah cover, sehingga total 3,0 mm untuk bundel Ø 3,2 mm. Bagian 07 sekarang meminta lebar 3–3,5 mm dan kedalaman 2–2,5 mm seluruhnya di alas, tanpa cekungan di cover, karena cover hanya 2 mm dan cekungan 1,5 mm menyisakan kulit 0,5 mm yang akan sobek. Ikuti fase 1 dan 3 saat merakit; gambar 3D dibiarkan sebagai ilustrasi sampai modelnya dibangun ulang.

### Membangun ulang

Semua aset berada di `docs/3d/`. Satu perintah membangun ulang gambar kerja 2D, kesepuluh render berlabel, kedua STL, dan tabel legenda di halaman ini:

```bash
./docs/3d/build-3d.sh
```

| Berkas | Isi |
| --- | --- |
| `docs/3d/params.md` | Sumber angka: dimensi, posisi sensor, asumsi |
| `docs/3d/legend.json` | Nomor, nama, warna, bahan tiap komponen; sumber tabel legenda |
| `docs/3d/annotations.json` | Kamera, judul, dan titik penunjuk tiap gambar |
| `docs/3d/contents.json` | Tata letak isi pouch; diperiksa agar tidak keluar rongga |
| `docs/3d/annotate.py` | Membuat aset turunan, memeriksa, lalu menggambar badge dan label |
| `docs/3d/insole.scad` | Model insole; `LIFT` untuk tampak ledak, `DETAIL` untuk potongan, `EXPORT` untuk STL |
| `docs/3d/pouch.scad` | Cangkang pouch kain (versi lama), velcro, isi rongga; `EXPORT` untuk STL |
| `docs/3d/assembly.scad` | Posisi pakai: insole + bundel kabel + pouch |
| `docs/3d/figure-kit.scad` | Palet material hasil generate dan bola penanda |
| `docs/3d/cadcraft/out/` | Gambar kerja 2D: denah, potongan, pola pouch (DXF/SVG/PDF/PNG) |
| `docs/3d/render/` | Render berlabel di lampiran ini, ditambah render pemeriksaan `case-*.png` |
| `docs/3d/stl/` | `insole.stl` dan `pouch-shell.stl` untuk cek cetak |
| `docs/3d/case.scad` | Kotak elektronik cetak 3D: badan kanan, badan kiri, tutup, kupon uji |
| `docs/3d/build-case.sh` | Syarat lulus dimensi, ekspor STL, periksa mesh, render tampak |
| `docs/3d/check-stl.py` | Pemeriksa STL: manifold, tertutup, jumlah cangkang, volume |
| `docs/3d/cetak/` | STL siap kirim, gambar kerja DXF, dan lembar spesifikasi jasa cetak |

*Bola warna kecil di render adalah penanda yang dipakai skrip untuk menempatkan badge; compose mencari bolanya lewat warna, jadi badge ikut bergerak kalau geometri berubah. STL hanya untuk cek volume dan tata letak. Bahan aslinya EVA dan neoprene yang lentur, jadi jangan mencetak insole kaku untuk dipakai; hanya kotak pouch yang memang dicetak PETG dan dipakai sebagai bagian jadi.*

## Lampiran G: Kamus istilah

Semua kata yang mungkin asing di panduan ini, dengan arti sehari-hari. Istilah teknisnya ditulis dalam kurung supaya tetap bisa dicari di dokumen lain.

| Istilah di panduan | Arti |
| --- | --- |
| Ceruk | Cekungan di alas tempat sensor duduk. Di model 3D disebut *pocket*. |
| Celah ekor | Alur kecil dari tepi ceruk ke alur kabel, tempat ekor film sensor keluar. |
| Alur kabel | Jalur panjang di dalam alas tempat kabel sensor lewat. Di model 3D disebut *channel*. |
| Ganjal | Potongan penebal (biasanya EVA) di bawah sensor supaya permukaannya rata dengan alas. |
| Tiang sekrup | Tabung berdiri di dalam kotak tempat sekrup masuk. Disebut juga *boss*. |
| Tepi masuk tutup | Pinggiran tipis di sekeliling tutup yang masuk ke rongga. Disebut juga *lidah* atau *tongue*. |
| Pas kencang | Tutup ditahan gesekan, bukan lem atau sekrup. Istilah teknisnya *press fit*. |
| Lekuk | Cekungan dangkal: lekuk baterai, lekuk busa, lekuk congkel, lekuk jari. |
| Titik sambung | Tempat dua kabel dan satu resistor bertemu. Di skema disebut *node*. |
| Jalur bersama | Satu titik tempat beberapa kabel disatukan, misalnya 3V3 atau GND. |
| Soket pin | Deretan lubang plastik tempat pin ESP32 ditancapkan. Disebut juga *header*. |
| Bundel kabel | Kabel sensor yang diikat jadi satu berkas dari insole ke kotak; rakitan lima titik memakai dua bundel (6 + 4). |
| ADC | Pembaca tegangan di ESP32. Hasilnya angka 0–4095, bukan tekanan. |
| GPIO | Nomor pin di ESP32. Contoh: GPIO 34. |
| FSR | Sensor tekanan berbentuk film tipis. Yang dipakai FSR 402. |
| Pembagi tegangan | Susunan FSR dan resistor 10 kΩ yang mengubah tekanan menjadi tegangan. |
| Heat shrink | Selongsong plastik yang menyusut saat dipanaskan, untuk membungkus sambungan solder. |
| JST | Konektor kecil untuk baterai, bisa dicabut-pasang. |
| TP4056 | Modul pengisi daya baterai. |
| Firmware | Program yang ditanam di ESP32. |
| Flash | Menanam firmware ke ESP32 lewat kabel USB. |
| Pairing | Memasangkan perangkat ke akun di dashboard. |
| Kalibrasi | Menyesuaikan angka supaya sesuai dengan beban nyata. |
| Nilai dasar | Bacaan saat tidak ada beban. Disebut juga *baseline*. |
| Syarat lulus | Tiga sampai lima butir yang harus benar sebelum lanjut ke fase berikutnya. |
| kPa | Satuan tekanan. 1 kPa kira-kira 10 gram per cm². |
