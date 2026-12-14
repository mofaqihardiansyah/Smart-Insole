# Perbandingan algoritma — ringkasan

Dataset DFN-DS: 135 pasien, 81000 sampel, 4347 waspada (5.4%). Validasi silang berkelompok 5 lipatan, seed 42.

| Model | Macro-F1 | Recall waspada | AUC | Jurnal |
| --- | --- | --- | --- | --- |
| Decision Tree | 1,000 ± 0,000 | 1,000 ± 0,000 | 1,000 | Han dkk. 2024, Sensors 24(16):5189 |
| Naive Bayes | 1,000 ± 0,000 | 1,000 ± 0,000 | 1,000 | Han dkk. 2024, Sensors 24(16):5189 |
| K-Nearest Neighbor | 1,000 ± 0,000 | 1,000 ± 0,000 | 1,000 | Anderson dkk. 2022, Sensors 22(7):2743 |
| SVM | 0,995 ± 0,005 | 1,000 ± 0,001 | 1,000 | Truong dkk. 2021, Sensors 21(11):3842 |
| Logistic Regression | 0,995 ± 0,005 | 1,000 ± 0,001 | 1,000 | Wu dkk. 2025, Biomimetics 10(2):79 |
| AdaBoost | 1,000 ± 0,000 | 1,000 ± 0,000 | 1,000 | Agrawal dkk. 2024, Technologies 12(11):231 |
| Gradient Boosting | 1,000 ± 0,000 | 1,000 ± 0,000 | 1,000 | Li dkk. 2026, Micromachines 17(3):371 |
| ANN | 0,995 ± 0,005 | 1,000 ± 0,001 | 1,000 | Popa dkk. 2023, Journal of Clinical Medicine 12(18):5816 |
| Fuzzy Cognitive Map | 0,995 ± 0,005 | 1,000 ± 0,001 | 1,000 | Ramirez-Bautista dkk. 2022, IEEE Latin America Transactions 20(7) |
| Random Forest | 1,000 ± 0,000 | 1,000 ± 0,000 | 1,000 | Agrawal dkk. 2024, Technologies 12(11):231 |

Macro-F1 tertinggi (1,000): **Decision Tree, Naive Bayes, K-Nearest Neighbor, AdaBoost, Gradient Boosting, Random Forest**.

## Berkas

- `index.html` — laporan lengkap (12 bagian, 11 gambar)
- `metrics.json` — metrik per lipatan, confusion matrix, kurva, sapuan gain
- `config.json` — seed, versi pustaka, hiperparameter, hash dataset dan folds
- `charts/` — sebelas gambar, SVG dan PNG
- `ringkasan-konsultasi.html` — satu halaman untuk bimbingan

## Reproduksi

```bash
node scripts/export-folds.js
uv run --with scikit-learn --with matplotlib python scripts/compare-models.py
```
