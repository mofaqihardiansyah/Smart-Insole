# READY.md

Verified environment and repository state. Read this before exploring.
Snapshot: **15 December 2026**. Update only when a fact changes.

## Runtime

| Tool | Version / status |
| --- | --- |
| Node.js | v26.7.0 |
| npm | 12.0.2 |
| Python | 3.14.9 (`openpyxl` 3.1.5 present; `pandas` absent) |
| Python ML (comparison) | scikit-learn 1.10.0, NumPy 2.5.4, matplotlib via `uv run --with scikit-learn --with matplotlib` (temporary venv, not installed globally) |
| PlatformIO (`pio`) | Core 6.2.0, two copies: `~/.platformio/penv/bin/pio` (used for builds) and `~/.venvs/platformio/bin/pio`; neither is on `PATH` |
| PlatformIO envs | `esp32dev` (kaki kiri, `insole-01`), `esp32_kanan` (kaki kanan, `insole-02`), `native` (Unity unit tests) |
| OpenSCAD | `2021.01-22` (Arch Linux Archive; the repo build `-23` needs boost 1.92, this machine has 1.91) |
| CADCraft | `0.20.0` (`cadcraft`, `cadcraft-cli`); CLI runs headless with `cadcraft-cli run --metric --cmd '<id> {json}' --save out.dxf` |
| Git branch | `dev1` |
| Verification | `npm test` 55 files / 456 tests, `npm run typecheck`, `npm run build`; `pio run -e esp32dev` + `-e esp32_kanan`; `pio test -e native` 17/17; `npm run check:model` |

## Stack

- **Web**: React 18, Vite 5, Tailwind CSS 3, TypeScript (strict), React Router,
  lucide-react, Vitest. Fonts are self-hosted (`public/fonts/`).
- **Firmware**: ESP32-WROOM-32, Arduino framework, C++17, BLE (Bluedroid,
  bundled with the framework, no library entry), Firebase Arduino Client
  Library `^4.4.14`. Current image: flash 1,863,445 B of 3,145,728 B, static RAM
  61,536 B.
- **Cloud**: Firebase Realtime Database (project `sole-3b2e8`), Auth,
  Firestore, Storage.
- **Model**: Random Forest (20 trees, depth 8) for `safe` / `warning`, with a
  two-sided `peak >= 45 kPa` level contract; artifacts as JSON and as a C++
  header.

## Deployment

The dashboard is served from the campus VM, not from a free static host.

| Fact | Value |
| --- | --- |
| Host | `vm-faqih`: Ubuntu 26.04.1, 3,4 GB RAM, 42 G free; reached over Tailscale only (`mhs-ik3c-faqih.tailbbea8b.ts.net`, `100.86.187.73`) |
| Access | `ssh vm-faqih` logs in without a password; `sudo` needs the user's password |
| Serves | nginx host, `listen 127.0.0.1:8086`, root `/var/www/smart-insole` (owner `mhs-ik3c-faqih:www-data`, mode 2755, so releases need no sudo) |
| Config | `/etc/nginx/sites-available/smart-insole`, identical to `web-dashboard/deploy/nginx-smart-insole.conf`; `nginx -t` clean, service enabled |
| Release | `web-dashboard/deploy/release.sh`: test → typecheck → build → `rsync --chmod=D2755,F644` → smoke test |
| Occupied ports | 4000, 8080, 8081, 8082, 9000 belong to containers; the host nginx was installed but `disabled` before this work |
| Absent | no Node/npm on the VM (the build stays on the laptop), no `cloudflared` yet (no domain), no TLS certificate |
| Public URL | none yet: `CertDomains` is empty and the Funnel capability is not granted, so the plan is a Cloudflare Tunnel to `127.0.0.1:8086` |

## Where things live

| Path | Contents |
| --- | --- |
| `web-dashboard/src/pages/` | 14 route pages, including `/device/provision` (`NotificationsPage` only redirects) + `admin/` (5 konsol) |
| `web-dashboard/src/components/` | `layout/`, `dashboard/`, `monitoring/`, `ui/`, `auth/`, `landing/`, `PlantarHeatmap.tsx` |
| `web-dashboard/src/context/` | `InsoleContext.tsx` (readings + risk + source), `UserContext.tsx` |
| `web-dashboard/src/services/` | `firebaseConfig.ts`, `firebaseRealtime.ts` |
| `web-dashboard/src/utils/` | `randomForestRisk.ts`, `incidents.ts`, `rf-model.json`, `i18n.ts`, `audioAlert.ts`, `exportCsv.ts`, `authErrors.ts`, `adminErrors.ts` |
| `web-dashboard/src/hooks/` | `useAuth.ts`, `usePairedDevice.ts`, `useBleProvision.ts`, `useLandingMotion.ts` |
| `web-dashboard/src/types/` | Shared TypeScript contracts |
| `web-dashboard/deploy/` | `nginx-smart-insole.conf` (site config), `release.sh` (gate → build → copy → smoke test) |
| `firmware/src/` | `main.cpp`, `RandomForest.cpp`, `bleProvision.cpp` |
| `firmware/include/` | `config.h.example`, `RandomForest.h`, `rf-model-data.h`, `pins.h`, `battery.h` |
| `firmware/test/` | `test_firmware.cpp` (contract + parity + battery), `parity_vectors.h` (generated) |
| `models/` | `rf-model.json`, `training-data.json` |
| `scripts/` | `prepare-dataset.py`, `train-model.js`, `export-model-cpp.js`, `export-parity-vectors.js`, `check-model-sync.js`, `lib/rf-model.js`, `lib/forest.js`, `validate-datasets.py`, `prepare-session-dataset.py`, `train-session-model.js`, `export-folds.js`, `compare-models.py`, `requirements-ml.txt` |
| `datasets/` | `dfn-ds/` (273 MB), `optitrack/` (84 MB), `figshare-dfu/` (32 KB) |
| `design/` | `smart-insole-dashboard.figcraft` (FigCraft: dashboard 1440 + 375) |
| `docs/evidence/perbandingan/` | `index.html`, `metrics.json`, `config.json`, `README.md`, `ringkasan-konsultasi.html`, `charts/` (11 gambar) |
| `docs/3d/` | `params.md`, `insole.scad`, `pouch.scad`, `pouch-contents.scad`, `assembly.scad`, `build-cad.py`, `build-3d.sh`; outputs in `gen/`, `cadcraft/out/`, `render/`, `stl/` |

## Current state (as of 16 Nov 2026)

- The admin console lives at `/admin/*` (`pages/admin/`) with its own
  `AdminLayout` and `RequireAdmin`; `/admin` is no longer part of the patient
  navigation or the patient shell.
- TypeScript migration of the web app is complete for source files. There are
  53 test files: 35 `.test.tsx`, 2 `.test.ts`, and 16 `.test.js` (the plain-JS
  ones are kept on purpose, see `375267a6`).
- The firmware contract is one packet per second at 1 Hz (200 Hz local peak
  sampling). `battery_percent` is optional: `BATTERY_SENSE_ENABLED 0` in
  `pins.h` omits it until the 10k/10k divider on GPIO 39 is soldered. Warning
  episodes are separate rows under `devices/<id>/incidents/<startedAtMs>`, not
  derived from history in the browser.
- `npm run check:model` (repo root, after `node scripts/export-parity-vectors.js`)
  is the drift gate: it checks the C++ header, the web copy, and 966 parity
  vectors against `models/rf-model.json`.
- An account can be paired with more than one insole, one per foot. The header
  shows a device switcher only when two or more are paired; the choice is
  stored per account (`pairedDeviceId:<uid>`) and switching clears the previous
  foot's sample, history, and incident register before the new subscription
  opens.
- The landing's motion is CSS only, documented as a timing table in `DESIGN.md`
  (ADR-016): `landing/` owns its content and sections, `useLandingMotion.ts`
  owns the reveal observer, the drift loop and the nav state. `framer-motion`
  is still in `package.json` but imported nowhere, and `shell.test.tsx` fails
  any import of it, so app pages cannot regain entrance animation.
- Console failures render as cause + next step from `utils/adminErrors.ts`, never
  the SDK message; a write that landed but whose mirror or audit entry did not
  is reported as a warning, not a failure.
- `web-dashboard/dist/` is tracked in git. It was rebuilt on 6 Dec 2026 for the
  admin and parity changes; rebuild it again only when the user asks.
- Firebase project `sole-3b2e8`; rules live in `database.rules.json`,
  `firestore.rules`, `storage.rules`, wired through `firebase.json`.
- `web-dashboard/public/` contains `icon.svg`, `manifest.webmanifest`, and
  `fonts/` (three self-hosted Latin-subset WOFF2 files plus their OFL notice).
- UI ships Indonesian only (`LANG-01`); the i18n dictionary keeps ID + EN.
- Wi-Fi setup is BLE only (ADR-033). The board opens a five-minute window when
  it boots without a network, when the saved network does not answer in 15 s, or
  when BOOT is held 5 s and released; `/device/provision` writes the credentials
  over Web Bluetooth (Chrome/Edge, https or localhost only). BLE is released
  before Firebase opens TLS, so the two never share the heap.
- Model is a two-class Random Forest (`models/rf-model.json`, v2.0): `safe`
  vs `warning` at `peak >= 45 kPa`, no danger level. The label rule, the
  firmware header constant (`WARNING_PEAK_KPA`), and the web inference all read
  the same number; duration is a model feature only, not a level condition.
  Trained on all 135 DFN-DS patients with 5-fold grouped CV and SMOTE inside
  the training folds. The external test is a new self-recorded diabetic subject.
- Five classifiers from five journals are compared against Random Forest on the
  same grouped folds (`docs/evidence/perbandingan/`). scikit-learn and
  matplotlib run through `uv run` only; the base Python has numpy but no
  scikit-learn, pandas or matplotlib.
- Firmware is flashed and boots clean: WiFi joins, Firebase is configured,
  `RandomForest model loaded (20 trees)`, and live samples print with
  `warning`/`safe` transitions. Sensor calibration is still the template
  default (`ADC_OFFSET 0.0f`, `ADC_TO_KPA 0.085f`), so unloaded readings jump
  between 0 and ~125 kPa.
- `firmware/platformio.ini` pins `[platformio] default_envs = esp32dev`;
  without it `pio run` also builds `native`, which has no `main()` and fails to
  link. Native tests still run through `pio test -e native`.
- `DISCUSSION-GUIDE.md` is git-ignored (personal working note, not in history).

## Known gaps

- PlatformIO is not on `PATH`; call `~/.platformio/penv/bin/pio` by full path.
  Build, native tests, and USB flash were verified 8 Nov 2026 on an
  ESP32-D0WD-V3 (CP2102, `/dev/ttyUSB0`, `10C4:EA60`). `qihh` is in `uucp`,
  so the port is writable after a fresh login; a session started before the
  group change still needs `sudo chmod a+rw /dev/ttyUSB0`. `upload_speed` is
  **115200** for both envs: the left board (v3.0, MAC `40:22:d8:6d:10:08`)
  drops the connection after the baud change at 460800 and 921600 with
  `Unable to verify flash chip connection`. Flash usage is 38.2% of 3 MB on
  `huge_app.csv`.
- Vitest is the main executable proof for web. Layout can be measured headless
  without adding a package: `google-chrome-stable --headless=new` plus a small
  CDP client (`--remote-debugging-port`, Node's built-in `WebSocket`) gives
  viewport overrides, real clicks, Tab order, console errors, and screenshots.
  Signed-in screens still need a test account.
- The app fonts are self-hosted (`public/fonts/`, OFL 1.1) and declared in
  `src/index.css` with `font-display: swap`; `index.html` no longer requests a
  Google Fonts stylesheet. The design artifact in `design/` still uses `Inter`
  and `Fira Code` because FigCraft font download is disabled and the real
  families are not installed locally.
- `docs/DESIGN-BRIEF.md` is historical. `DESIGN.md` is the design authority.
- `docs/HARDWARE-SPEC.md` is still marked Draft.
- Battery percentage is unverified: the divider is not soldered, so
  `BATTERY_SENSE_ENABLED` stays `0`. One multimeter comparison is required
  before the number is claimed; ADC nonlinearity near 2.1 V and the Wi-Fi TX
  voltage drop are unmeasured.
- `docs/3d/` builds with OpenSCAD and the CADCraft CLI only; no browser check.
  `docs/3d/cadcraft/out/*.png` and the DXF/SVG/PDF are generated by
  `cadcraft-cli`, so a CADCraft version bump can change them. The `cadcraft`
  MCP server in `~/.config/opencode/opencode.json` bridges to the GUI and only
  works while the app runs with `--control 7979` (`CADCRAFT_CONTROL_PORT=7979`);
  without it every MCP call returns
  `CADCraft is not answering at 127.0.0.1:7979`. The headless CLI path is what
  `build-cad.py` uses, so the build does not need the GUI.
- Profile-photo upload needs a provisioned Storage bucket; it was deferred
  pending the Blaze plan (reported, not verifiable from this machine). The
  Storage rules are versioned, but nothing proves the bucket exists.

## Secrets policy

Names only, never values: `VITE_FIREBASE_*`, `WIFI_SSID`, `WIFI_PASSWORD`,
`FIREBASE_HOST`, `FIREBASE_AUTH`. Real files are `web-dashboard/.env.local`
and `firmware/include/config.h`, both git-ignored.

## Fast start

```bash
cd web-dashboard
npm install        # only if node_modules is missing
npm run dev        # http://localhost:5173
```

Do not re-verify the facts above. If one is wrong, fix this file in the same
change that proves it wrong.
