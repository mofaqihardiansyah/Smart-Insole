# Self-hosted fonts

Three Latin-subset variable fonts, copied from Google Fonts on 11 December
2026. The app loads them from `/fonts/` instead of requesting the Google Fonts
stylesheet, so no third-party request blocks the first paint and the dashboard
still renders its own typefaces offline.

| File | Family | Weights covered |
| --- | --- | --- |
| `dm-sans-latin.woff2` | DM Sans | 400 700 (variable) |
| `plus-jakarta-sans-latin.woff2` | Plus Jakarta Sans | 500 800 (variable) |
| `fira-code-latin.woff2` | Fira Code | 400 500 (variable) |

Source: `https://fonts.googleapis.com/css2?family=DM+Sans:wght@400..700&family=Plus+Jakarta+Sans:wght@500..800&family=Fira+Code:wght@400..500`,
requested with a Chrome user agent so the CSS returns WOFF2. `@font-face`
declarations live in `src/index.css`.

All three families are licensed under the SIL Open Font License 1.1:

- DM Sans, Copyright 2023 The DM Sans Project Authors
- Plus Jakarta Sans, Copyright 2020 The Plus Jakarta Sans Project Authors
- Fira Code, Copyright 2014 The Fira Code Project Authors

License text: https://openfontlicense.org/open-font-license-official-text/
