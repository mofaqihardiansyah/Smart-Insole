# Referensi Model untuk §3.4.5 Bab III

Berkas ini mencatat jurnal mana yang benar-benar memuat model klasifikasi,
model apa yang dimuat, dan model mana yang dipakai sebagai pembanding di
Bab III. Tujuannya satu: setiap baris tabel perbandingan punya sumber yang
bisa diperiksa, bukan jurnal yang hanya mirip judulnya.

Dua berkas siap impor:

- `referensi-model-bab3.bib` — 8 entri baru, untuk **File → Import → BibTeX**.
- `referensi-model-bab3.ris` — 8 entri yang sama, kalau submenu BibTeX tidak
  muncul di Mendeley Desktop 1.19.8.

Tiga jurnal bermodel sudah ada di pustaka Mendeley dan **tidak** diulang:
`Agrawal2024`, `Ramirez-Bautista2022`, dan `Veran2026`.

## Cara verifikasi

1. Metadata (penulis, jurnal, volume, nomor, halaman, tahun, DOI) diambil dari
   `api.crossref.org/works/<doi>`, bukan diketik ulang.
2. Klaim "jurnal memuat model X" diperiksa pada **teks lengkap** lewat
   Europe PMC, bukan dari kata kunci abstrak. Nomor PMC dicantumkan di tabel.

## Jurnal yang memuat model

| Kunci | Jurnal | Tahun | PMC | Model yang dimuat teks lengkap |
|---|---|---|---|---|
| `Agrawal2024` | Technologies 12(11):231 | 2024 | — (MDPI) | SVM, RF, LR, NB, DT, KNN, XGBoost, LightGBM, AdaBoost |
| `Anderson2022` | Sensors 22(7):2743 | 2022 | PMC9003281 | kNN (model terpilih), SVM, DT, CNN disebut sebagai pembanding pustaka |
| `DArco2022` | Methods and Protocols 5(3):45 | 2022 | PMC9230734 | SVM, MLD (logistic discrimination), MLP; percobaan kedua ANN, KNN, RF |
| `Wu2025` | Biomimetics 10(2):79 | 2025 | PMC11853110 | kNN, LR, DT, RF, SVM, NB, lalu CNN-autoencoder |
| `Han2024` | Sensors 24(16):5189 | 2024 | PMC11360066 | DT, LR, NB, SVM, KNN |
| `Truong2021` | Sensors 21(11):3842 | 2021 | PMC8199628 | SVM multilapis multikelas |
| `Li2026` | Micromachines 17(3):371 | 2026 | PMC13029487 | GBDT (gradient boosting decision tree), RF, plus cabang CNN |
| `Popa2023` | J Clin Med 12(18):5816 | 2023 | PMC10531505 | dua pengklasifikasi MLP |
| `Chen2021` | Sensors 21(19):6513 | 2021 | PMC8512589 | ANN untuk klasifikasi intensitas berjalan |
| `Ramirez-Bautista2022` | IEEE Latin Am. Trans. 20(7) | 2022 | — | Fuzzy Cognitive Map |
| `Veran2026` | JETAP 8(2) | 2026 | — | ResNet-18 (CNN) pada heatmap RGB |

## Model pembanding dan sumbernya

| Model yang dijalankan | Sumber utama | Sumber pendukung |
|---|---|---|
| Decision Tree | Han dkk. (2024) | Wu dkk. (2025), Anderson dkk. (2022) |
| Naive Bayes | Han dkk. (2024) | Wu dkk. (2025) |
| K-Nearest Neighbor | Anderson dkk. (2022) | D'Arco dkk. (2022), Han dkk. (2024) |
| Logistic Regression | D'Arco dkk. (2022) | Han dkk. (2024), Wu dkk. (2025) |
| Support Vector Machine | Truong dkk. (2021) | Han dkk. (2024), D'Arco dkk. (2022) |
| Random Forest | Agrawal dkk. (2024) | Li dkk. (2026), D'Arco dkk. (2022) |
| Gradient Boosting (GBDT) | Li dkk. (2026) | — |
| AdaBoost | Agrawal dkk. (2024) | — |
| ANN (MLP) | Popa dkk. (2023) | Chen dkk. (2021), D'Arco dkk. (2022) |
| Fuzzy Cognitive Map | Ramirez-Bautista dkk. (2022) | — |

Deep learning (CNN/ResNet-18) dicatat dari Wu dkk. (2025) dan Veran dkk.
(2026), lalu tidak dilatih: Agrawal dkk. (2024) sendiri menolak deep learning
karena tidak transparan dan berat komputasi, dan masukan Veran dkk. (2026)
berupa citra 28×28×3 sedangkan data penelitian ini hanya dua fitur tabular.

## Catatan kejujuran untuk Bab III

- Model-model ini diambil dari jurnal dengan data tekanan plantar, tetapi
  tugasnya tidak identik: ada yang mengenali aktivitas, fase gait, atau
  intensitas berjalan. Bab III harus menyebut itu, lalu menyatakan bahwa
  perbandingan menguji ulang model yang sama pada aturan label penelitian ini.
- Kernel SVM pada sumbernya multiclass; implementasi pembanding memakai kernel
  linear agar bisa diekspor ke perangkat. Perbedaan ini harus ditulis.

## Impor ke Mendeley Desktop 1.19.8

1. Cadangkan `~/Downloads/My Collection.bib` dan folder
   `~/.local/share/data/Mendeley Ltd./Mendeley Desktop/`.
2. **File → Import → BibTeX (.bib)**, pilih `referensi-model-bab3.bib`.
   Kalau submenu tidak ada, pakai **File → Import → RIS** dengan berkas `.ris`.
3. Entri masuk ke *Recently Added*; buat koleksi "Referensi Model Bab 3" lalu
   pindahkan ke sana.
4. Periksa 8 entri: nama penulis (importer legacy kadang membalik nama),
   volume, nomor, halaman, dan DOI.
5. **File → Export → My Collection.bib** untuk menimpa ekspor lama, setelah
   **Tools → Options → BibTeX → Escape special characters** aktif.
6. `grep -c "^@" "My Collection.bib"` harus naik dari 37 menjadi 45.
