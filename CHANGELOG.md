# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- **Wi-Fi provisioning from the dashboard over BLE.**
  - `/device/provision` (`web-dashboard/src/pages/ProvisionPage.tsx`) is
    reached from the device page and is deliberately absent from the navigation:
    setting up a network is a bench action, not a destination. Chrome or Edge
    Web Bluetooth reads the list the board scanned itself and writes the SSID
    and password to one GATT characteristic.
  - `useBleProvision` chunks both directions at 20 bytes and reassembles
    newline-delimited JSON, so no MTU negotiation is assumed on Android or
    BlueZ. A frame split inside a character is safe by test
    (`useBleProvision.test.tsx`).
  - The page only states what it knows: firmware and saved network come from the
    device's info characteristic, the IP comes from its success frame, and each
    failure code (`auth`, `notfound`, `timeout`, `badreq`, `link`) maps to its
    own instruction. The password is held only for the write and is cleared
    from the field on submit.
  - `src/types/webBluetooth.ts` declares the eight API members the page uses.
    Adding `@types/web-bluetooth` would shadow a browser API for a surface this
    small.

- **Static hosting on the campus VM behind a Cloudflare Tunnel, with `/readings`
  closed to non-admins.**
  - `web-dashboard/deploy/nginx-smart-insole.conf` serves `dist/` from nginx on
    `127.0.0.1:8086`: SPA fallback for `BrowserRouter`, immutable fingerprinted
    assets, `index.html` no-cache, gzip, and `X-Robots-Tag: noindex`.
    `deploy/release.sh` gates, builds on the laptop, copies with pinned modes,
    then smoke-tests `/`, `/history`, and the web manifest. Nothing listens on a
    public interface; only a tunnel reaches the port.
  - `database.rules.json` restricts the flat `readings` node to
    `role == 'admin'`. Until now any signed-in account whose `active` was not
    `false` could read that stream, and every new sign-up writes `active: true`,
    so open registration granted access to real subject data.
  - `public/robots.txt` keeps crawlers out of the patient-facing shell.

- **Warning episodes as rows, battery telemetry, and a model drift gate.**
  - Firmware writes `/devices/<id>/incidents/<startedAtMs>`, one row per warning
    episode, instead of relying on the dashboard to guess transitions from a
    1 Hz stream: `status: open` at safe → warning, rewritten when peak or score
    rises, `status: closed` at warning → safe. The close time is frozen on the
    first attempt so a network retry cannot stretch the episode. Open rows are
    never pruned. `database.rules.json` gains the matching `incidents` node.
  - `firmware/include/battery.h` derives pack millivolts and percent from the
    ADC; `PIN_BATTERY 39` and a 10k/10k divider. `BATTERY_SENSE_ENABLED` stays
    `0` until the divider is soldered, so the packet omits `battery_percent` and
    the dashboard shows "tidak tersedia" instead of an invented value.
  - `scripts/check-model-sync.js` and `npm run check:model` compare every node,
    define, offset, and tree-local child index against `models/rf-model.json`,
    require the web copy to be byte-identical, and fail on stale parity vectors.
    `scripts/lib/rf-model.js` is the single model reader, flattener, and
    inference owner; `scripts/export-parity-vectors.js` emits 966 cases shared by
    `firmware/test/parity_vectors.h` and
    `web-dashboard/src/utils/parityVectors.json`.

### Changed

- **Firmware provisions Wi-Fi over BLE; the captive portal is gone.**
  - `firmware/src/bleProvision.{h,cpp}` owns a five-minute window that opens
    when the board boots without stored credentials, when the stored network
    does not answer in 15 s, or when BOOT is held five seconds and released.
    The release is part of the contract: resetting while GPIO0 is low drops the
    chip into ROM download mode. On `esp32dev`/`esp32_kanan` the window
    advertises as `insole-01`/`insole-02`, with a 128-bit service and one
    read characteristic (id, firmware, saved network) plus one write+notify
    characteristic carrying the JSON frames.
  - Credentials land in NVS through `WiFi.begin(ssid, pass)` and are used on
    the next boot. A failed connect returns to the window with a 120 s deadline
    instead of forcing the operator to start over. A one-shot `force` flag in
    the `insole` namespace carries the button's request across the reboot and
    is consumed on read, so an abandoned setup falls back to the saved network.
  - BLE is deinitialised (`BLEDevice::deinit(true)`) before `Firebase.begin()`
    and Firebase now starts lazily on the first connected tick with no window
    open, so the Bluetooth stack and the TLS session never share the heap.
    Sampling and inference run through the whole window.
  - `platformio.ini` drops `tzapu/WiFiManager` and `WIFI_AP_NAME_OVERRIDE`,
    `config.h.example` drops `WIFI_AP_NAME`/`WIFI_AP_PASSWORD`, and `FW_VERSION`
    (`1.1.0`) is compiled in so the page can name the build it is talking to.
    Flash goes from 1,203,677 B to 1,863,445 B (59.2 % of the 3 MB app
    partition) and static RAM from 48,748 B to 61,536 B; both envs build and
    the 17 native tests still pass.
  - The guidebook, TRD, hardware spec, Chapter III pin table, and ADR-033 carry
    the new flow, and the troubleshooting tables now start from the dashboard
    instead of a portal name.

- **Both boards now flash at 115200.** `platformio.ini` lowers `upload_speed`
  from 460800 to 115200 on `esp32dev` and drops the per-env override, because
  the left board (v3.0, MAC `40:22:d8:6d:10:08`) loses the bootloader stub right
  after the baud change at 460800 and 921600. One value for both envs means
  swapping the env can no longer force a baud the board rejects. The cost is a
  slow flash — roughly 95 s for the 1,2 MB image.

- **FSR pin map now follows the harness that is actually soldered.** `pins.h`
  moves hallux to GPIO 36 (VP), MT1 to 34, MT3 to 35, MT5 to 32, and the heel to
  33; all five stay on ADC1, and the payload keys `s1_hallux_kpa`…`s5_heel_kpa`
  keep their anatomical order, so Firebase, the rules, the model, and the
  dashboard need no change. The build guide, hardware spec, TRD, guidebook,
  Chapter III text, Table 3.9, and Figure 3.15 carry the same numbers. Pin order
  is no longer monotonic with the sensor index: the site order in the diagram is
  anatomical, and the pin number sits beside each row. Both `pio run` envs and
  the native tests still pass.

- **Ten Bab III figures redrawn by hand and dropped into the report.** Figures
  3.4, 3.7, 3.12, 3.15, and 3.17–3.22 leave Mermaid for hand-written SVG
  (`docs/diagram/*.svg`, generated by `kit.py` and `wirekit.py`) because Mermaid
  cannot express a use-case diagram, an even three-column class/ERD matrix, a
  wiring diagram, or a wireframe, and its text lands under 7 pt at 141 mm.
  Content follows the code: five FSR channels on ADC1 (GPIO 36/34/35/32/33), two
  risk levels,
  `devices/{deviceId}/incidents`, and the 1 ms loop / 5 ms sampling / 1000 ms
  report cycle. Frames are burned into the PNG at 0.75 pt because Word drops
  `pic:spPr/a:ln` on re-save. Table 3.7 swaps `ALERT` for `INCIDENT`, and every
  table column is now wide enough for its longest word. The DOCX is 98 pages.

- **Deployment documented where it happens.** `docs/guidebook.html` §9.4 now puts
  the VM + tunnel path next to the static hosts and names the two requirements
  that bite: SPA fallback for `BrowserRouter` and a secure context for Web
  Notifications. §10.4 shows the admin-only `readings` rule instead of the
  minimum `auth != null` example.

- **Eight Bab III diagrams re-rendered, every figure framed.** Figures 3.2,
  3.3, 3.5, 3.8, 3.9, 3.10, 3.11, and 3.13 were regenerated from the cleaned
  `.mmd` files with `@mermaid-js/mermaid-cli` 12.2.0 (`--size 2700`; v12 has no
  `-w`). 3.3, 3.9, and 3.13 became two-row layouts — a `direction LR` chain
  inside a `subgraph`, with the arrows placed between subgraphs — because a
  single row rendered as a 5:1 strip (3.9 now 1.61, 3.13 1.47). In the DOCX all
  31 figures carry a 3% white margin and a 0.75 pt black picture border
  (`pic:spPr/a:ln`); the title-page logo is exempt. `docs/diagram/README.md`
  records the measured aspect ratios and the current render command.

- **The pressure map reads both feet; everything else stays on one channel.**
  `InsoleContext` now takes `deviceIds`, subscribes to the partner foot behind a
  second listener scoped to the map, and exposes `readingsBySide`; risk,
  history, incidents, the alarm and the connection state still follow the board
  selected in the header, and a failed second subscription only leaves that sole
  waiting. Sides come from `utils/deviceSide` (`insole-01` left, `insole-02`
  right) instead of being guessed, so an id outside the convention draws one
  unlabelled sole. The drawing is one unioned sole silhouette with the pressure
  field masked into it; kPa values moved out of the blobs into a chip row per
  foot, ≥ 45 kPa earns a thicker ring plus a pulse that stops under
  `prefers-reduced-motion`, and the map card is capped at 520 px with its height
  following a caption band that only exists when a foot has not measured.
- **Admin console trust fixes.** Incidents are filtered by episode status over
  every stored episode instead of the last 100 readings. Archive and prune scan
  page by page with a row cap, confirm with row counts, lock the buttons while
  running, and report partial failure; `open` incidents are excluded. "Online"
  re-evaluates on a 30 s tick, errors belong to their own device card, and
  actions carry per-row pending state so a double click cannot write twice. The
  device cap is stated on screen, the Users tab gets the same actions on mobile
  as on desktop, and Overview, Incidents, and Users reflow below `md`. Audit
  verbs move into i18n, the sort marker becomes a direction arrow with an
  `sr-only` label, the pairing field is labelled "ID perangkat" with a format
  hint and a field-level error, and `%` uses `metrics.unit.percent`.
- **Random Forest inference now agrees with the dashboard.** Child indices in
  the exported header are rebased to absolute indices (they were tree-local, so
  19 of 20 trees read tree 0's leaves), and the C++ score rounds with `lround`
  instead of truncating, matching `Math.round`.
- **The model comparison now retrains Random Forest in Python.**
  `scripts/compare-models.py` fits `RandomForestClassifier(n_estimators=20,
  max_depth=8, min_samples_leaf=4, class_weight="balanced")` on the same
  patient-grouped folds, so the tenth row carries a fit time (0.56 s, 60 nodes,
  macro-F1 1.000) instead of an empty cell; the decision-map chart keeps nine
  panels, and the evidence report cites the eight journals that actually appear
  in DAFTAR PUSTAKA. Production `models/rf-model.json` is untouched: the parity
  figures (60 nodes, 3,651 B JSON, 7,888 B header, 1.35 µs on host) describe
  that artifact, not the scikit-learn fit.

- `firmware/include/pins.h`: the authoritative pin map for the five channels
  (S1 hallux 32, S2 MT1 33, S3 MT3 34, S4 MT5 35, S5 heel 36), buzzer 27, and
  the BOOT button 0. All five sensor pins are ADC1, which Wi-Fi leaves alone.

- **Build guide rewritten around the current state of the hardware**, with two
  electronics variants. `docs/hardware-build-guide.html` drops from 2,391 to
  1,522 lines and from 68 to 16 `h3` headings: one screen per phase, deep
  explanations folded into `<details>` (10 blocks).
  - §00 records the real state (three EVA pockets per sole cut with a Rp1000
    coin, Ø ≈ 24 mm, 1–2 mm deep; cable channels not cut; nothing soldered yet)
    and maps eight phases with one gate each.
  - §03–§05 carry the new steps for this state: channel 3–3.5 × 2–2.5 mm, tail
    notch 6 mm, and two rules for the 24 mm pockets — a shim rule (depth ≤ 1.2 mm
    needs none; 1.2–2 mm needs a Ø 20 disc sanded to depth − 0.5) and a centring
    rule, because the 24 mm pocket leaves ± 2.5 mm of play around the sensor.
  - §07 documents both variants end to end, sharing one wiring table:
    **A** with a 26 × 36 mm perfboard (3 × 10 kΩ + 5-pin header, ~11 joints) and
    **B** without a board (three inline resistor bundles, ~9 joints), plus the
    model-derived headroom limits (3.0 mm above the ESP32 pins, 1.4 mm above the
    battery/pcb stack).
  - Appendices A–F keep the wiring diagram, calibration, full BOM, safety, the
    fabric-pouch archive, and the 3D appendix with its generated legend.
  - **Plain-language pass**: 18 technical terms are replaced in sections 00–13
    (`parit` → alur kabel, `pocket` → ceruk, `takik` → celah, `shim` → ganjal,
    `header` → soket pin, `bos` → tiang sekrup, `lidah` → tepi masuk, and more),
    the gate label becomes "Syarat lulus fase", and a new **Lampiran G · Kamus
    istilah** (26 entries) plus a six-term callout in §00 explain the rest. The
    generated legend table keeps its technical names because `annotate.py` also
    draws those names into the ten renders.

- **Printed case for the ankle electronics** (`docs/3d/case.scad`,
  `docs/3d/build-case.sh`, `docs/3d/check-stl.py`). Parametric OpenSCAD model
  driven by measured part sizes (ESP32 50 × 27 × 11, battery 40 × 29 × 5.5,
  TP4056 20 × 13 × 5, perfboard 36 × 26), with FDM and SLA profiles, a
  press-fit lid (0.15 mm tongue clearance, no pins, two screw bosses kept as a
  fallback), a 44 mm elastic-band groove, two external USB slots at different
  heights for the two boards, three vents above the band, and per-foot mirrored
  bodies.
- A **pry notch** (Ø 6 mm scallop, 1.5 mm deep) in the bottom wall's top edge, so
  the lid can be lifted with a fingernail or a coin instead of prizing at the
  flush seam with a screwdriver. Rendered as `render/case-congkel.png`.
- `docs/3d/cetak/`: binary STLs ready to send to a print service (two bodies,
  lid, fit-test coupon), two DXF projections, and `README.md` with print
  settings, the print-service questions, the assembly order, a cavity layout
  plan with per-component coordinates, and the dimensions to verify.
- `docs/3d/check-stl.py`: STL checker reporting triangle count, bbox, volume,
  surface area, boundary edges, non-manifold edges, degenerate triangles,
  inconsistent normals, and separate shells, with a pass/fail verdict and an
  optional expected bbox.
- Seven layout asserts in `case.scad` plus a `check_gate` helper in
  `build-case.sh`, which runs each one with a deliberately bad value and fails
  the build if the model accepts it.
- §08 of `docs/hardware-build-guide.html` gained "Alternatif: kotak cetak 3D":
  when to use it, the four STL files, fit-test-first, PETG over resin, the
  pry notch, and the extra materials (elastic band, 3 mm and 2 mm foam, tether).
- Five classifiers from five different journals (decision tree, ANN/MLP, SVM,
  AdaBoost, fuzzy cognitive map) are compared against Random Forest on the same
  patient-grouped folds. `scripts/export-folds.js` exports the fold assignment
  from `train-model.js`, and `scripts/compare-models.py` trains the models with
  scikit-learn via `uv`, selects each decision threshold on the training fold,
  and writes a twelve-section report with eleven charts to
  `docs/evidence/perbandingan/`. On clean data every model reaches macro-F1
  0.995-1.000; under a calibration gain sweep they fall together, and the rule
  baseline reproduces the previous evidence pack exactly.
- `docs/hardware-build-guide.html` §00 **"Posisi pekerjaan & sisa langkah"**:
  two cards separating what is already built (cut EVA, marked sensor points,
  glued pouch shell) from what is not, plus an eight-step order that links to
  the existing sections.
- §07 now explains how to carve: measure the sensor body instead of copying
  `14 × 14 mm`, stop the blade at 1 mm with masking-tape depth stops, score the
  outline before scooping, cut a 6 mm tail notch, and run a 3–3.5 mm wide by
  2–2.5 mm deep channel entirely in the 5 mm base. It also documents the
  no-pocket alternative, the 12-hour cover clamp, and the before/after-glue
  tests. A deviation callout marks the 3D appendix and `docs/3d/params.md` as
  illustrative.
- §08 gains cleaning before bonding, the Fox contact-cement procedure (thin
  coats on both faces, 5–10 minutes to tack, 30–60 minute clamp, 24 hours to
  full strength, no turning inside out), a hand-sewing procedure, a table of
  the three holes, a GPIO wiring table, pouch contents in two versions
  (**A** with a 3 × 4 cm perfboard, **B** with inline resistors), JST polarity,
  and velcro closure with a safety tether.
- §02 adds B-7000 as its own line, 3 mm foam, 25 mm webbing, nylon thread, and
  a tether; §04 adds the `B±`/`OUT±` wiring table and the charge-current table;
  §15 adds nine glossary terms.
- Sections 05 to 11 each open with a **"Bahan & alat bagian ini"** block, so a
  reader can gather only what a given stage needs instead of buying the whole
  BOM first. §05 also warns that heat shrink must be on hand before soldering,
  because the sleeve goes onto the wire before the joint is made.

- **`docs/referensi-eksternal.md` — external references for the build**, because
  the build guide explains what to do but not always why. Thirteen sources
  (Adafruit FSR and soldering, SparkFun wire/divider/ADC/LiPo charger, Interlink
  datasheet and integration guide, Random Nerd ESP32 ADC/pinout/deep sleep,
  Espressif core install, Simplify3D PETG, Adafruit LiPo safety, Wikipedia FSR)
  are each summarised with what the guide takes from it, its limits, and the
  phase it belongs to; a quick-map table sends a stuck reader to one source
  instead of five. Also includes YouTube search scopes instead of unverifiable
  video IDs, a "deliberately not used" table, and an APA web-citation template.
  All 16 links return HTTP 200 on 2026-11-19.

- **`docs/hardware-build-guide.md` — readable Markdown copy of the build guide.**
  Same eight phases, seven appendices, 13 tables, 17 figures and 19 gate
  callouts as the HTML, as GFM: callouts become blockquotes labelled Wajib /
  Perhatian / Saran / Info, the ten `<details>` folds are flattened into
  subheadings, the inline divider SVG moves to
  `docs/schematics/fsr-divider.svg`, and the 16 renders keep their relative
  paths. The header records the snapshot date because the HTML stays
  authoritative. Converting surfaced three defects from an earlier
  term-replacement pass, fixed in the HTML: two `align-items: nilai dasar`
  declarations (invalid CSS, meant `center`), a hero wrapper named
  `soket pin` instead of `div`, and the duplicated "Syarat lulus lulus" header;
  the material table summary also claimed 15 rows where the table has 13.

### Removed

- **The buzzer, end to end.** The device no longer has a local actuator: no
  `PIN_ALARM`, no `updateBuzzer()`, no `buzzerOn` toggle, no `GPIO27` in the pin
  map or in `docs/HARDWARE-SPEC.md`, and no buzzer in the 3D pouch
  (`contents.json`, `legend.json` → 20 entries, `annotations.json`,
  `params.md`, `build-cad.py`). The thesis says so too: Tabel 3.2 becomes
  *Kebutuhan Bahan dan Alat Perangkat Keras* (21 rows: 17 materials + 3 tools,
  buzzer/nylon strap/fox glue/nylon cloth dropped, printed PETG case and a
  single 10-resistor line added), Tabel 3.9 loses the `Buzzer | GPIO27` row,
  and FR-05 now reads "mencatat insiden Waspada (waktu mulai, puncak, durasi,
  skor maksimum) dan menutupnya saat status kembali Aman".
  `firmware/include/config.h` keeps `PIN_BUZZER 27` because that file is never
  edited by the agent; the macro is unused.

### Fixed

- **Six design defects in the printed case**, each found by checking numbers
  rather than by eye:
  (1) the TP4056 USB slot was centred 2.5 mm above its socket because that board
  had no pads — it now sits on four 1.5 mm pads and the socket height is its own
  parameter (`TP_USB_Z`, 7.1 mm, versus 8.1 mm for the ESP32);
  (2) the Ø2.8 mm alignment-pin holes broke through the lid's outer edge by
  0.15 mm — **the pins are removed** (`USE_PINS = false`), since the
  full-perimeter tongue already locates the lid, and an assert keeps the numbers
  honest if they are ever reinstated;
  (3) the retention lips were 1 mm tall while the board underside sat at 5.0 mm,
  so they retained nothing — now 3.5 mm (ESP32) and 2.5 mm (TP4056);
  (4) the elastic-band groove left 1.5 mm of floor, below `MIN_WALL` — now
  0.8 mm deep, leaving 1.7 mm;
  (5) the vents sat where a 40 mm band covers them — moved to y 22–30;
  (6) the screw counterbore left 0.4 mm of lid under the head — now 2 mm deep,
  with an M3 × 12 mm low-profile head specified instead of a 3 mm socket head.
- The TP4056 moved 2 mm toward the side wall, so its connector sits 0.5 mm from
  the slot instead of 2.5 mm and the plug no longer cantilevers.
- The band spec is loosened from 30–40 mm to **20–40 mm** in
  `docs/3d/cetak/README.md`, §08 of the hardware guide, and `docs/3d/params.md`:
  the 44 mm groove accepts either width, so no geometry changes, and a 20 mm
  velcro strip is enough as the band's closure though too narrow as the strap
  itself.
- `docs/3d/build-case.sh` reported the two-case weight as 76 g: it counted the
  lid once although that STL is printed twice. Each part now carries its print
  count and the summary reads **92 g for two cases** (2 bodies + 2 lids) and
  **107 g** with the fit-test coupon.
- The fit-test coupon had a 41 mm rail on a 40 mm plate, so its bbox was
  60 × 41 × 17 mm. The rail is now 38 mm (bbox 60 × 40 × 17) and two asserts
  stop a coupon feature from leaving the plate again.

### Changed

- **Five pressure points per foot replace the three-region packet.** The
  device now reports `s1_hallux_kpa`, `s2_mt1_kpa`, `s3_mt3_kpa`, `s4_mt5_kpa`,
  and `s5_heel_kpa`, plus derived `forefoot_kpa` (= max S1–S4), `heel_kpa`
  (= S5), and `peak_kpa` (= max of all five). The model contract is unchanged:
  `RandomForest.predict(peakPressure, sustainedDuration)` still takes two
  numbers, so no retrain and no threshold edit. Old three-region packets are
  still accepted as a fallback (`forefoot` → MT3, `heel` → S5, `midfoot`
  dropped) so an unflashed device keeps working.
  - Dashboard: `PlantarHeatmap` draws five nodes; `TelemetryChart` draws **one
    site at a time** behind a site selector in a single series colour, because
    five simultaneous coloured lines break the palette and CVD rules; history
    and CSV exports carry five columns; Monitoring gains site and window
    selectors with five per-site statistics; `i18n` (id + en), `incidents`,
    `series`, and the landing/search copy follow the new contract.
  - Firmware: 200 Hz (5 ms) sampling of five channels with a median-of-3 filter
    and a per-second peak window; inference and Firebase push stay at 1 Hz. The
    raw 200 Hz stream never leaves the device.
  - Docs: `TRD.md`, `AFD.md`, `DBD.md`, `guidebook.html` (§2.4–§2.5, §5, §10–13),
    Bab III (Tabel 3.2/3.4/3.8/3.9/3.12 and four `docs/diagram/*.mmd` sources),
    `HARDWARE-SPEC.md` (pin map, placement, sample code, BOM, history v1.3), and
    `hardware-build-guide.html`/`.md` (2 Desember change box, five-point wire
    table, wiring table, appendix A, five-channel gates, BOM, ± 7.5 h estimate).
  - **Risk recorded, not papered over:** the peak of five sites is always ≥ the
    peak of three, so the 45 kPa device threshold must be re-measured on real
    subjects; FSR 402 saturates near 10 N (≈ 79 kPa) while `ADC_TO_KPA 0.085`
    implies 348 kPa of range, so anything above ~79 kPa is extrapolation.

- **WiFiManager replaces the SSID and password in `config.h`.** Normal boots use
  stored credentials and wait 15 s; the captive portal opens only when BOOT
  (GPIO0) is held at power-on or no credentials exist, times out after 180 s,
  and the AP name can be overridden per board (`Insole-Kanan` for the right
  foot). A device with no Wi-Fi still runs and alarms locally, so the patient
  never has to touch a phone app.

- `firmware/platformio.ini` moves to `huge_app.csv` and adds
  `tzapu/WiFiManager ^2.0.17`; flash use drops from 83 % (which would overflow)
  to 38.2 % of 3 MB.

- `TASK.md` ledger: Done entry for this change set, In-progress rewritten for
  the five-point build, and Next gains the threshold re-measurement and the
  battery/regulator measurements.

- `docs/hardware-build-guide.html` records the soldering that is now done. The
  sidebar note and the §00 status cards move the three left-foot FSR 402 tails
  (two silicone AWG 30 wires each, six joints, continuity and no short checked)
  into "sudah selesai", and the shopping line now names the missing spares
  (3 FSR for the right foot, a second LiPo, a nylon safety tether). Phase 1
  gains three rules for cutting the cable channel with the wires already
  attached, because soldering ran ahead of channel cutting. Phase 2 gains a
  status banner, the plain statement that the 3 mm strip is the **wire
  insulation, not the sensor**, a table of the three sensor parts (only the two
  metal pads at the tail end are soldered), a multimeter-reading table
  (`0 Ω` means a short, not a dead sensor), and a per-point wire-length table
  (F/M/H ≈ 35 cm). Phase 5 gains a "test one channel first" block with the
  divider wiring, a 12-line sketch, and a serial-output table. BOM rows now read
  `3 terpakai (kaki kiri), 0 cadangan` and `ada 1, belum terpasang`.
  `docs/hardware-build-guide.md` is regenerated to match and dated 24 November
  2026.

- Battery runtime in §11 corrected from 8–10 hours to **3–4 hours** for the
  600 mAh cell (ESP32 with Wi-Fi ≈ 130 mA, 80 % usable capacity).
- Buzzer is now optional everywhere: BOM row, bench gate G3, assembly checklist,
  QC list, and the alarm test are conditional.
- BOM corrections: measure the FSR body (12.7 mm on old datasheets, 14.7 mm on
  the current product page), TP4056 must show four pads `B+`/`B−`/`OUT+`/`OUT−`,
  perfboard is fiber single 5 × 7 cm × 2 cut to 3 × 4 cm, heat shrink is 3 mm for
  joints, and the 5-pin header must be 2.54 mm pitch.
- Pocket depth unified to **1 mm** (was 1–2 mm in text, 2–3 mm in a figure
  caption, 2 mm in the 3D model); channel depth unified to 2–2.5 mm in the base
  instead of splitting 1.5 mm into the 2 mm cover.
- §07 now also carries the chosen build variant: **no sensor pocket, cable
  channel kept** ("jalur pendek"). The callout lists the seven steps that
  replace pocket carving, keeps the 3–3.5 mm × 2–2.5 mm channel, mounts the
  sensor with 0.1 mm double-sided tape or B-7000 on the film edge, and records
  the 0.5 mm height deviation for Bab III.
- `docs/hardware-build-guide.html` now treats the perfboard as optional: the
  BOM gains a `PCB bolong 5 × 7 cm (opsional)` row, soldering step 1 is a
  choice with a "Tanpa PCB pun bisa" callout, and §08 lists the resistor board
  among the pouch contents. The buzzer callout states the firmware runs without
  it (sensors, inference, Firebase unaffected) and that only an **active**
  3.3 V part works with the HIGH/LOW drive on GPIO 27. A new power-path callout
  in §04 (`#daya`) explains that the AMS1117 needs ≈4.4 V input, so the direct
  LiPo → `VIN` link should be verified by measuring `3V3`–`GND` during a WiFi
  transmit, with an MT3608 boost added only on brownout (below 3.1 V or a
  spontaneous reboot); §05 step 5 links to it. `docs/guidebook.html` power line
  now reads `TP4056 → VIN (boost 5V only on brownout)` instead of always
  claiming a step-up module.

- Model rebuilt as **two classes (`safe`/`warning`) at `peak >= 45 kPa`**, no
  danger level anywhere (model, firmware, web, copy, docs). The label rule is
  applied two-sided from the contract in `randomForestRisk.ts` and
  `RandomForest.cpp`; forest votes only place the score inside the level's band.
  Legacy stored `danger` rows and legacy scores are folded into `warning`
  (`normaliseRiskLevel`, `alignScoreToLevel`). `models/rf-model.json` is v2.0,
  trained on all 135 DFN-DS patients with 5-fold grouped CV and SMOTE inside the
  training folds; the web copy and `firmware/include/rf-model-data.h` are
  regenerated from it. See `DECISIONS.md` ADR-021.
- `scripts/prepare-dataset.py` writes the v2.0 dataset (one `patients` array,
  `labelRule.warningKpa: 45`, no 107/28 split); `scripts/train-model.js`
  compares rule / class-weight / SMOTE on identical grouped folds and reports a
  gain-error sweep; `scripts/prepare-session-dataset.py` reads the new shape and
  uses 45 kPa for its `*_hi45` session features; `scripts/validate-datasets.py`
  reports the Figshare share at 45 kPa.
- `scripts/export-model-cpp.js` emits `WARNING_PEAK_KPA` instead of the danger
  defines, and leaf vote counts are `uint32_t` because SMOTE raises a leaf
  population past `uint16_t`.
- `docs/guidebook.html` rewritten for the two-class, 45 kPa system: dataset
  facts, cross-validation protocol, contract table, score bands, firmware
  buzzer/test counts, client inference snippet, Figshare thresholds, and the
  limitations list.
- `DESIGN.md` diselaraskan ke kontrak dua kelas: bagian inferensi ditulis ulang
  (ambang 45 kPa, tanpa level ketiga, kalibrasi 35 kPa sebagai jangkar skala,
  validasi silang berkelompok, SMOTE, pita skor 0–47/48–74), dan token `danger`
  kini dinyatakan sebagai galat/aksi destruktif, bukan level risiko. Nilai warna
  dan kontras tidak berubah.
- Dokumen kontrak lain diselaraskan ke dua kelas/45 kPa: `README.md`,
  `docs/PRD.md`, `docs/TRD.md`, `docs/AFD.md`, `docs/BSD.md`, `docs/DBD.md`,
  `docs/IPD.md`, `docs/ROADMAP-RF.md`, `docs/README.md`, `models/README.md`,
  `datasets/README.md`, `docs/thesis-defense.md`,
  `docs/hardware-build-guide.html` (uji alarm, kontrak acuan, batas FSR 402),
  `docs/rf-model-report.md` dan `docs/validation-report.md` (ditulis ulang untuk
  kontrak baru), `docs/diagram/README.md`, serta Mermaid
  `gambar-3-7/3-8/3-14`.
- `docs/hardware-build-guide.html` lampiran `#model3d` ditulis ulang: kesepuluh
  gambar berlabel (Gambar 5–14) menggantikan enam render sebelumnya, ditambah
  tabel legenda 21 komponen, bagian "cara membaca gambar", dan tabel berkas.
  Tabel legenda dihasilkan ulang dari `docs/3d/legend.json` oleh `annotate.py`,
  jadi nomor badge dan nomor tabel selalu sama.
- `docs/3d/insole.scad`: cover diberi jarak 0,02 mm di atas alas dan film FSR
  dinaikkan 0,05 mm dari dasar cerukan supaya tidak ada bidang berimpit (garis
  z-fighting pada cover tembus pandang); `ribbon()` memakai satu `offset()`
  polygon, bukan rantai `hull()`; potongan DETAIL menghormati `NOCABLE` dan
  mewarnai dinding potongan dengan warna alas.
- `docs/3d/annotate.py`: alpha bertahap di tepi siluet (tidak lagi ada garis
  pucat mengikuti tepi objek pada latar gradien), penata letak label berbasis
  biaya yang menghindari label lain, badge, dan siluet, kanvas/margin per gambar,
  serta pemotongan bingkai untuk gambar posisi pakai.
- `docs/3d/params.md` bertambah bagian nilai khusus render 3D, sumber legenda,
  dan nomor gambar lampiran; dimensi isi pouch disamakan urutannya
  (lebar × tinggi × tebal) dengan `legend.json`.
- `docs/hardware-build-guide.html` diperbarui dengan bahasa tutorial praktis yang
  ramah perakit pemula: memperjelas jenis kabel silikon lentur 30 AWG, fungsi
  heat shrink, teknik solder FSR cepat (< 2 detik), tahapan cerukan (pocket) & parit
  (channel) insole EVA, serta pembuatan dan pemasangan pouch neoprene/rubber sheet.
- `scripts/train-session-model.js` mengekspor helper validasi silangnya
  (`auc`, `binaryMetrics`, `stratifiedFolds`, `crossValidate`) dan hanya
  menjalankan `main()` saat dipanggil langsung, supaya `scripts/evidence.js`
  memakai jalur DFN/DM yang sama alih-alih salinannya. Hasilnya tidak berubah.
- `AGENTS.md` diperbarui dengan aturan frekuensi commit: hindari commit berlebihan
  untuk perubahan-perubahan kecil; kumpulkan ke dalam satu commit besar saat diminta.
- **`docs/hardware-build-guide.html` §08 ditulis ulang untuk kotak pouch PETG yang
  sudah dicetak**, bukan pouch kain. Bagian ini sekarang memuat rongga 68 × 68 ×
  18 mm, badan 73 × 73 × 20,5 mm, tutup 3 mm (terpasang 23,5 mm), tabel dimensi
  slot USB 12 × 6 / 10 × 6, slot kabel 5 × 4, alur band 44 mm, takik congkel, lidah
  pas-cerat, urutan cetak (kupon dulu, lalu empat bagian), denah rongga dengan
  rentang koordinat tiap komponen, dan tiga jebakan pemasangan. Jalur pouch kain
  dipadatkan menjadi subbagian "Versi kain (kalau belum bisa cetak)".
- Angka pouch kain yang tertinggal di hero, §00, §02, §09, §11, §12, §13, dan §14
  diselaraskan: status "sudah selesai" menyebut kotak tercetak, BOM memakai
  filamen PETG ± 110 g dan band elastis 20–40 mm (baris webbing 25 mm dihapus),
  uji pouch menguji tutup/band/congkel alih-alih beban sambungan kain,
  troubleshooting menambah tutup terangkat, bos sekrup retak, soket USB tidak
  sejajar, dan band meluncur, perawatan menambah batas suhu PETG, dan jadwal
  memakai "cetak kotak + kupon". Biaya cetak ditandai belum masuk tabel.
- Lampiran 3D mendapat subbagian **"Kotak cetak 3D"** dengan enam render yang
  sudah ada (`case-iso`, `case-atas`, `case-potong-x`, `case-lid`,
  `case-congkel`, `case-uji`), tabel fitur, dan catatan bahwa baris legenda 9,
  10, 13–14 tetap menggambarkan pouch kain karena tabel itu ditulis otomatis dari
  `legend.json`. Gambar 13–18 baru; posisi pakai bergeser menjadi 19–20.
- Glosarium menambah istilah pouch, pas-cerat, takik congkel, dan kupon uji.

### Added

- Web: an account with two paired insoles can choose which foot the dashboard
  reads. `usePairedDevice` returns every paired id plus the selected one
  (persisted per account, stale ids dropped), `DeviceSwitcher` appears in both
  header rows only when there is a choice, and `InsoleContext` clears the
  sample, history, and incident register on a switch so the previous foot's
  numbers never sit under the new label. UI copy is Indonesian; the wire
  contract, RTDB paths, and rules are unchanged.

- `firmware/platformio.ini` + `firmware/src/main.cpp`: a second board can
  publish under its own id. `main.cpp` honours `-DDEVICE_ID_OVERRIDE`, and the
  new `esp32_kanan` environment inherits `esp32dev` and sets it to
  `insole-02`, so flashing either foot is `pio run -e esp32dev -t upload` or
  `pio run -e esp32_kanan -t upload`, with no edits to the git-ignored
  `include/config.h` and no uncommenting between boards.
- `docs/bab-iii-kegiatan-pelaksanaan.md`: draf Bab III lengkap (3.1–3.5) dengan
  16 tabel, placeholder gambar, dan Lampiran A–E. Angka diambil dari kode, bukan
  hasil pengukuran; ambang memakai kontrak dua kelas (Waspada ≥ 45 kPa, Aman di
  bawahnya).
- `docs/diagram/`: tiga berkas Mermaid baru, yaitu diagram blok arsitektur tiga
  lapis, flowchart sistem, dan flowchart inferensi Random Forest. Totalnya kini 13
  berkas `.mmd`. Nomor gambar diurutkan ulang mengikuti urutan kemunculan pada
  laporan: 3.9 diagram blok, 3.10 component, 3.11 deployment, 3.12 ERD,
  3.13 flowchart sistem, 3.14 flowchart inferensi.
- `docs/evidence/`: paket bukti model dua kelas, dihasilkan oleh
  `scripts/evidence.js` yang menghitung ulang semua angka dari
  `models/training-data.json` dan `models/session-dataset.json` (tidak ada angka
  yang diketik manual) dan memanggil protokol validasi silang dari
  `scripts/train-model.js`. Isinya satu laporan A4
  (`hasil-pengujian-model.html`), satu halaman bimbingan
  (`konsultasi-1-halaman.html`), `metrics.json`, dan 11 grafik SVG + PNG.
  Temuannya: label berasal dari aturan 45 kPa sehingga ketiga skema (aturan
  murni, RF berbobot kelas, RF + SMOTE) identik 100%; 20 pohon berhenti di
  kedalaman 1 (60 simpul, 18 split pada `sustained`, 2 pada `peak` 44,97 kPa);
  sapuan gain ×0,9–×1,3 memberi macro-F1 78,4% / 100% / 82,4% / 69,7% / 60,9%;
  8 kasus kontrak lolos; uji DFN vs DM memberi AUC out-of-fold 0,536 sehingga
  tidak lulus gerbang 0,650 dan dilaporkan sebagai hasil negatif. Model
  produksi, header firmware, dan web tidak berubah.
- `scripts/lib/charts.js`: grafik SVG tanpa dependensi (histogram, batang, dot
  plot, matriks konfusi, garis, heatmap, rentang sensor, ROC, dan strip), lalu
  dikonversi ke PNG dengan `rsvg-convert`.

- `docs/3d/`: model 3D insole dan pouch. `params.md` menyimpan satu sumber
  angka; `build-cad.py` menghasilkan empat gambar kerja 2D lewat `cadcraft-cli`
  (denah insole, potongan, pola pouch, perakitan pouch) dalam DXF/SVG/PDF/PNG;
  `insole.scad`, `pouch.scad`, `pouch-contents.scad`, dan `assembly.scad`
  menghasilkan enam render dan dua STL cek cetak; `build-3d.sh` membangun ulang
  semuanya dalam satu perintah. Penyimpangan yang dicatat: channel 3,5 × 1,5 mm
  (panduan 3 × 1–2 mm) karena bundel 6 inti AWG 30 Ø ± 3,2 mm, dengan total
  kedalaman tetap 3,0 mm lewat relief 1,5 mm di bawah cover.
- `docs/daftar-pustaka.md`: 23 entri APA 7, setiap entri ber-DOI diverifikasi
  ulang ke Crossref (kecuali satu DOI yang tidak terdaftar, diperiksa lewat
  laman penerbitnya), plus tabel audit metadata dan kutipan penopang ambang
  200 kPa. Sumber awalnya ekspor grup "TA" Mendeley Desktop
  (`docs/refs/ta.ris`, 19 entri), yang kini ikut di-commit sebagai provenance.
- `docs/thesis-methodology.md` mengisi kelima tanda `[sitasi]`: dataset DFN-DS
  (Zhong dkk., 2025), dataset OptiTrack v2 (Chinarro dkk., 2026), dasar metode
  Random Forest (Breiman, 2001), ambang 200 kPa (Castro-Martins dkk., 2024), dan
  dataset DFU Figshare (Ngui dkk., 2025).
- `web-dashboard/src/utils/adminErrors.ts` maps a Firestore or Realtime Database
  error code to a cause and a next step, the same shape the auth pages use. The
  console no longer renders the SDK's English message, which named the failing
  path and sometimes the project id. Its test pins that a rules rejection keeps
  advice distinct from a connection failure and that every returned key exists
  in both dictionaries.
- The landing is split into `components/landing/landingData.ts` (content),
  `SectionIntro` (the repeated section opening), `HowItWorks` (three steps and
  their vignettes) and `hooks/useLandingMotion.ts` (the three effects);
  `LandingPage.tsx` is composition only. `pagesContract.test.js` follows the
  extracted files, so the warm-register gate still covers every landing source.
- Landing motion: cards settle with `scale(0.985)`, each section's hairline
  draws itself (`scaleX`, 400ms) before the eyebrow, heading and lead arrive at
  80/160/240ms offsets, grid items stagger 80ms apart, the risk chip cross-fades
  on a level change (180ms), the explorer's score counts up (300ms) on a preset
  click only, the mobile menu sheet opens at 160ms, and a feature card's icon
  answers its lift. All CSS, all inside the reduced-motion guard;
  `DESIGN.md`'s landing motion budget now lists each move with its timing.
- Real account deletion in Profile: password confirmation, then re-auth, RTDB
  mirror removal, Firestore profile removal, and Firebase Authentication
  `deleteUser`; the profile is recreated if the last step fails. Admin accounts
  cannot self-delete.
- `web-dashboard/src/hooks/useAuth.test.tsx` pins the deletion order, the admin
  refusal, the wrong-password abort, and the profile restore.
- History page draws 20 rows per page with a "load more" control, a "showing X
  of Y" line, and a note when the device snapshot itself is cut short. Summary
  counts and CSV export still cover the whole register.
- History page reads `readings/history` through `subscribeToHistory`, so the
  incident register survives a page reload instead of living only in memory.
  New `src/utils/incidents.ts` rebuilds the register (transition-based, device
  verdict first) and merges it with the live log; the stored copy is kept apart
  from `incidentLogs` so replaying it cannot re-open the alert modal.
- The header bell now opens an alert card (latest incidents, connection state,
  mark-as-read, link to Settings) instead of navigating to a page.
- History page: risk-level filter (All / Danger / Warning), a sortable Time
  column, and a sticky header with a frozen time column while the register
  scrolls. `GlassTable` gained an optional `maxHeight` for that.
- Agent documentation: `AGENTS.md`, `READY.md`, `TASK.md`, `CHANGELOG.md`,
  `DECISIONS.md`.
- `docs/validation-report.md` (Fase 3): OptiTrack gait cross-check, Figshare DFU
  thresholds, and edge cases.
- `scripts/validate-datasets.py` to reproduce the 3.1 and 3.2 numbers directly
  from the committed archives.
- `docs/thesis-methodology.md` (Bab III draft) and `docs/thesis-defense.md`
  (RF method slides and the end-to-end demo script).
- `datasets/README.md`: source, licence, contents, and limits of the three raw
  datasets, plus the reproduction commands.
- `models/README.md`: artifact map, field-level schema, provenance chain, and
  fresh-regeneration steps.
- `src/utils/rf-modelSync.test.js`: fails if the web copy of `rf-model.json`
  stops matching `models/rf-model.json`.
- Design artifact `design/smart-insole-dashboard.figcraft` (FigCraft): the
  dashboard at 1440 and 375, with `DESIGN.md` colours as named variables rather
  than literals. Text is set in Inter and Fira Code because DM Sans and Plus
  Jakarta Sans are not installed on the authoring machine (see
  `DECISIONS.md` ADR-011).
- Guidebook HTML lengkap `docs/guidebook.html` (satu berkas mandiri, tanpa CDN):
  teori, metode Random Forest, cara kerja firmware dan web, tech stack, struktur
  folder, mulai cepat, kontrak data Firebase, validasi, troubleshooting, dan
  batasan. Gaya mengikuti token `DESIGN.md`.
- Set dokumen spesifikasi di `docs/`: `PRD.md`, `TRD.md`, `AFD.md`, `DBD.md`,
  `BSD.md`, `IPD.md` (product, technical, app flow, design brief, backend
  schema, dan implementation plan).

### Changed

- The admin console's failures read as a cause and a next step instead of the
  SDK message, and a warning is no longer called a failure: when the Firestore
  write landed but the Realtime mirror or the audit entry did not, the tab says
  so in one warning slot. The users tab also explains the domain rejections
  (a malformed device id, a device already paired elsewhere) in that slot.
  Confirmation dialogs name the account they touch, roles render as
  "Admin"/"Pengguna", and each device section is titled "Perangkat {id}".
- The app shell no longer animates page changes: the router's 250ms fade/slide
  and the dashboard's 80ms-per-card stagger are gone. `DESIGN.md` forbids
  entrance animations at `MOTION 1`, because the numbers already move every
  second. Route remount on pathname change is kept.
- Saving the profile name now writes it: Firestore `users/<uid>.displayName`
  first (the auth listener and the admin console both read that copy), then the
  Firebase Auth profile, then the local state. The button reports a real
  failure instead of raising a success banner over a write that never happened.
- Risk thresholds are now clinical constants (35/200 kPa, 20 s), identical in
  the web engine and the firmware. Settings shows them read-only, with no
  editor, no local override, and no fleet configuration path.
- The admin console got its own visual register: one divided status strip
  instead of three equal stat cards, underline navigation instead of the patient
  pill, human-readable audit verbs, filter names that describe the filter, and
  stacked user rows below `md` instead of a sideways-scrolling table.
- The admin console is a separate surface at `/admin/*` with its own shell,
  guard, and four tabs (the Configuration tab is gone); the patient navigation
  no longer links to it.
- Deactivated accounts are actually blocked: the app shows a deactivated screen,
  and the database rules refuse reads when `users/<uid>/active` is false.
- Admins can pair a device to an account, see the whole fleet, change a role,
  export the user list as CSV, prune old history with a JSON archive, and triage
  danger incidents. Every successful action is written to `/audit`.
- A threshold editor is no longer advertised or reachable by any role: the three
  live values render as plain figures, so no account is shown a control that
  cannot reach the device.
- Telemetry is per device: firmware writes `devices/<id>/readings/...`, the web
  reads the device paired in `users/<uid>/devices`, and accounts without a
  pairing keep the legacy `/readings` feed until the new firmware is flashed.
- History summary reads "total in the device window" when the stored snapshot
  is capped, instead of implying an all-time count.
- Browser notification permission card removed until delivery ships: nothing in
  the app sends a browser notification, so the control promised a behaviour
  that did not exist.
- Mark-as-read persists in localStorage, so a reload no longer resurrects
  acknowledged alerts.
- Danger threshold raised from 70 kPa to 200 kPa, the most consensual in-shoe
  figure (Castro-Martins et al., Heliyon 2024, e26161). The number comes from
  one place: `scripts/train-model.js` → `models/rf-model.json`, then the C++
  header and the web copy. Duration is not a danger criterion; the schema keeps
  the field as `sustainedUnit: "samples_10hz"`.
- Agent workflow now ends with a Markdown upkeep question: which root `.md`
  files (`TASK.md`, `CHANGELOG.md`, `READY.md`, `DECISIONS.md`) need updating.
  Frozen documents (`AGENTS.md`, `DESIGN.md`, `README.md`, `docs/**`,
  `tasks/**`) are only offered when the task touches their subject.
- Every component test is now `.test.tsx` (28 files), so `tsc --noEmit` checks
  them instead of skipping them under `allowJs`. `a11y.test.tsx` sweeps `.jsx`
  and `.tsx` alike so the outline gate still covers every screen.
- `scripts/train-model.js` now writes a deterministic `provenance` block
  (dataset version, split sizes, sample counts, script names, seed) so
  regenerating does not lose the audit trail. Model trees are byte-identical.
- `scripts/prepare-dataset.py` comments now state the real label rule
  (peak >= 35 kPa or sustained >= 200 samples) and that DFN-DS contains zero
  `danger` samples; behaviour is unchanged.
- Documentation restructured to match the real repository: root `README.md`,
  `docs/README.md`, `firmware/README.md`, `web-dashboard/README.md`,
  `docs/ROADMAP-RF.md`, `docs/HARDWARE-SPEC.md`, and
  `docs/rf-model-report.md`.
- `DESIGN.md` now states the real training set (DFN-DS, 81.000 samples) and the
  forest that ships (20 trees, depth 8), replacing the synthetic-grid
  description.
- Hardware spec gained a table of contents and history entry v1.2.

### Fixed

- `datasets/README.md` mencatat sumber yang bisa dilacak untuk ketiga dataset:
  MSSDA (AAAI 2025, `10.1609/aaai.v39i21.34451`), DFU *offloading* (Ngui dkk.
  2025, Figshare University of Adelaide, `10.25954/e6yc-n159`), dan OptiTrack v2
  (Zenodo, `10.5281/zenodo.22936249`), masing-masing dengan lisensi CC BY 4.0.
  Sebelumnya dua dataset hanya menyebut "rujuk halaman Figshare dataset" tanpa
  tautan, dan OptiTrack disebut berasal dari Figshare padahal terbit di Zenodo.
- Metadata sitasi hasil ekspor Mendeley dikoreksi terhadap rekaman penerbit:
  Najafi 2018 terbit di *Wound Care Management* 1(1), bukan *Journal of Diabetes
  Science and Technology*; DOI Ramirez-Bautista (2022), Alali (2024), dan Veran
  (2026) dilengkapi atau dibetulkan; field URI Ahsan (2021) yang rusak diganti
  DOI-nya; nomor artikel Castro-Martins (2024) yang tercatat `e26161` di
  `RENCANA-PERBAIKAN.md` dikoreksi menjadi `e29672`. Empat entri yang masih
  menggantung dilengkapi: Ahmadinia (2026) menjadi tesis S2 Metropolia
  University of Applied Sciences; Lapono dkk. (2024) masuk *Jurnal Fisika*
  9(2), 6–9; Maharani dkk. (2026) masuk *Jurnal Ilmiah Kesehatan Rustida* 13(2),
  168–185; dan Supriyatin dkk. (2023) memakai judul serta halaman yang benar
  (SNPPKM 3(1), 20–26). DOI Supriyatin tidak terdaftar di doi.org (404), jadi
  entri itu bertaut ke laman artikelnya dan koreksinya dicatat.
- The admin overview no longer states a count before it knows one. The status
  strip started at `0` for every source, which is a claim, and a dash would have
  been a second invented value; each cell now holds a skeleton and announces the
  wait. The empty audit band also carries a next-step line, and the Incidents
  action column stopped borrowing the users table's header.
- The admin shell's tab, "Buka aplikasi" and sign-out links were 40px tall; they
  are now 44px, the same target the app's own controls use.
- The landing page no longer claims ten readings per second. The firmware samples
  at 1 Hz (`SAMPLE_INTERVAL_MS 1000`), and the dashboard already said so, so the
  hero, the spec tile, the "how it works" step and the technical pipeline were
  contradicting the product. All four now say once a second.
- The landing page no longer quotes a 70 kPa danger limit or a 0.1 s danger
  duration. The engine uses 200 kPa on a single reading; the risk explorer and
  the "Judge" step now say that.
- The landing page no longer advertises features that were removed: adjustable
  thresholds, vibration, and browser notifications. The feature card now states
  that the dashboard and device share one threshold set, and the FAQ names the
  alarm sound that actually exists.
- Settings' three threshold values now sit on one line. The third label wrapped
  to two lines at `sm`, so its number sat lower than the other two; the labels
  are shorter and the figures bottom-align in equal-height cells.
- Admin audit and incident tables no longer nest two horizontal scrollports.
  `GlassTable` already scrolls, so the extra wrapper is gone.
- The dashboard activity table's action cell matched the rest of the row
  (`px-4` against `px-6`).
- The landing feature cards lift at the 150ms hover step again. They were inside
  a `[data-reveal]` wrapper whose 700ms transition also governed the hover, so
  the lift was slow and the shadow snapped; the reveal moved to the wrapper.
- The risk explorer's duration slider announces the same value it shows
  (`12,5 detik`, not `13 detik`) to a screen reader.
- The profile statistics panel no longer reuses "Belum tersedia" for an empty
  incident list; it says no incidents are recorded.
- Removed dead `PageHeader` imports from the four admin pages.
- Every signed-in page now fills the shell's 1400px content column. Device,
  Settings, Profile, Notifications and Admin each capped and centred their own
  `<section>` (`max-w-3xl` / `max-w-5xl`), so their cards sat narrower than the
  nav pill with empty canvas on both sides. The caps are gone and the internals
  spread out instead: the threshold form is four columns from `xl`, the Profile
  name and email sit side by side from `sm`, the device fact rows put the label
  and the value on one line from `sm`, and prose keeps `max-w-prose`. See
  `DESIGN.md` ("One content width for every page") and `DECISIONS.md` ADR-006.
- Removed the unused `subscribeToBattery` helper from the realtime service.
- Corrected the wire-contract comment in `firmware/src/main.cpp`, which still
  pointed at a `.js` service file that no longer exists.

### Removed

- The danger level and everything that only existed for it: `DURATION_WINDOWS`,
  the 20 s duration meter and badge, the danger threshold row/cell, the second
  buzzer pattern, `history.dangerCount`, `settings.dangerKpa`,
  `settings.warningSeconds`, `alert.dangerTitle/Body`, `risk.danger`,
  `risk.advice.danger`, `dashboard.caption.durationLimit`,
  `dashboard.withinLimit/overLimit`, `landing.tech.sim.whyDanger`, `levelFromVotes`,
  and `AlertModal`'s `level` prop (both levels styled identically).
- The threshold editor and its local override (`riskThresholds.v2`), the
  `config/global` RTDB node and subscription, `setGlobalConfig`, the admin
  Configuration page and tab, and their i18n keys and tests.
- The admin console's "Hapus" action and its confirmation copy. The button
  deleted only the Firestore document, leaving the account able to sign in;
  "Nonaktifkan" is the admin's real lever and the owner erases their own account
  from Profile.
- Fuzzy logic inference (`src/utils/fuzzyRisk.ts` and its test) and the
  RF-vs-fuzzy agreement test. Random Forest is now the only risk algorithm.
- Renamed the wire field `fuzzy_risk_score` to `risk_score` in the firmware,
  the TypeScript contract, and the realtime mapper.

- **UI quality pass from the antislop review.**
  - Fonts are self-hosted: `index.html` no longer requests a Google Fonts
    stylesheet, and the three Latin-subset variable WOFF2 files (DM Sans
    400-700, Plus Jakarta Sans 500-800, Fira Code 400-500) sit in
    `public/fonts/` with provenance and the OFL 1.1 notice in
    `public/fonts/README.md`. `src/index.css` declares them with
    `font-display: swap`, the two text faces are preloaded, and the built
    bundle contains no `googleapis` or `gstatic` reference, so no third-party
    request blocks the first paint and the dashboard keeps its typefaces
    offline.
  - Every `<img>` now carries `width` and `height` equal to the size its class
    already forced, so each icon mark reserves its space before the SVG
    decodes instead of shifting the text beside it.
  - `landing.faq.eyebrow` no longer repeats the heading it sits above:
    "Pertanyaan umum" / "Common questions" (a paraphrase of "Hal yang sering
    ditanyakan" / "Questions people ask") becomes "Keamanan dan batasan" /
    "Safety and limits", the theme the four answers actually share.

### Removed

- **Firebase Analytics.** `src/services/firebaseConfig.ts` no longer imports the
  Analytics SDK, no longer calls `getAnalytics`, and drops `measurementId` from
  the config. Nothing read the `analytics` handle, and the dashboard has no
  consent surface, so the SDK was only sending page views from a health app to
  Google. The public routes now make zero cross-origin requests on load, and the
  Firebase chunk falls from 670.09 kB to 637.00 kB (gzip 152.62 kB to
  146.57 kB).

## [0.1.0] - 2026-11-01

### Added

- Firmware: local alarm and Firebase telemetry upload.
- Firmware: native unit tests (Unity) that build and run without hardware.
- Firebase: versioned Realtime Database, Firestore, and Storage rules.
- Auth: email verification flow and password reset.
- Landing and dashboard motion with framer motion.

### Changed

- Web codebase migrated to TypeScript: utils, services, i18n, contexts, hooks,
  UI primitives, components, pages, and the test environment shim.
- Risk engine: configurable peak thresholds, paired verdicts, and true
  sustained durations.

### Fixed

- AdminPage no longer crashes on a hard refresh at `/admin`.
- Firmware pushes telemetry at the sampling cadence.
