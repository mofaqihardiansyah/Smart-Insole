# Decisions

Lightweight architecture decision records. One entry per decision that would
cost real rework to reverse. Append only; supersede with a new entry instead of
rewriting an old one.

## ADR-001: Hybrid Random Forest with clinical rules for danger

- **Date:** 2026-11-01
- **Status:** Accepted

**Context.** The DFN-DS dataset has 135 patients and 81k samples, but only 31
`danger` samples (0.05%) from 3 patients. A Random Forest cannot learn a
generalizable `danger` boundary from that.

**Decision.** Random Forest classifies `safe` vs `warning` (99.95% of data).
A clinical rule classifies `danger`: peak ≥ 70 kPa with sustained duration
≥ 0.1 s.

**Consequences.** The danger threshold is clinically defensible and testable
through the clinical contract. It is not learned from data, so the rule must be
documented in the thesis and reviewed against literature. See
`docs/rf-model-report.md`.

## ADR-002: TypeScript for the web dashboard

- **Date:** 2026-11-01
- **Status:** Accepted

**Context.** The web app grew across 12 pages plus shared services and a
firmware-dashboard data contract. Plain JavaScript let shape drift between the
firmware payload, the realtime service, and the UI.

**Decision.** Migrate source files to TypeScript with strict checking. Tests
may remain `.jsx` where they add no type value.

**Consequences.** `npm run typecheck` is part of the verification gate.
Shared contracts live in `src/types/`. New code is `.ts`/`.tsx`.

## ADR-003: Ship Indonesian only

- **Date:** 2026-11-01
- **Status:** Accepted

**Context.** An earlier design brief required an ID/EN language toggle. The
actual product serves Indonesian-speaking patients and caregivers, and
maintaining two surfaces doubled copy review for no clinical benefit.

**Decision.** The shipped surface is Indonesian only (`LANG-01`). The i18n
dictionary keeps both languages, but English is not exposed.

**Consequences.** Copy tests assert Indonesian strings. Do not re-introduce a
language toggle without a new decision.

## ADR-004: Light-only clinical console, one design authority

- **Date:** 2026-11-01
- **Status:** Accepted

**Context.** The original dashboard was dark glassmorphism, while the reference
direction moved to a warm light clinical console. Keeping both themes would
double the token and contrast surface.

**Decision.** Build one light theme, with colour reserved for pressure and risk
states. `DESIGN.md` is the design authority; `docs/DESIGN-BRIEF.md` is
historical.

**Consequences.** No dark mode. New UI work reads `DESIGN.md` first and verifies
contrast and layout at 360px, 768px, and 1280px.

## ADR-005: Agent documentation in one root location

- **Date:** 2026-11-01
- **Status:** Accepted

**Context.** Fresh agent sessions re-explored the repository, re-derived known
facts, and produced oversized plans. Instructions were scattered between
`AGENTS.md`, `README.md`, and `docs/`.

**Decision.** Keep the five agent files at the repository root: `AGENTS.md`
(rules), `READY.md` (verified state), `TASK.md` (ledger), `CHANGELOG.md`
(release history), `DECISIONS.md` (this file). Root is the only location where
`AGENTS.md` is auto-loaded.

**Consequences.** The agent reads these before exploring. `TASK.md` is updated
after every completed task; `READY.md` only when a fact changes.

## ADR-006: One page width inside the shell

- **Date:** 2026-11-03
- **Status:** Accepted

**Context.** `AppLayout` already caps the router outlet at 1400px, the same
width as the header. Five pages (Device, Settings, Profile, Notifications,
Admin) added their own `max-w-3xl` / `max-w-5xl` plus `mx-auto` on the page
`<section>`, so their cards rendered 768px wide under a 1400px nav pill, with
empty canvas on both sides. Two pages (Monitoring, History) had no cap, so the
app shipped two content widths at once.

**Decision.** The shell owns the content width. Page sections carry spacing
only (`space-y-5 lg:space-y-6`); they never re-cap or re-centre themselves.
Density inside the column is handled by the page: responsive grids for forms
and stat strips, `max-w-prose` for running prose.

**Consequences.** A narrower page needs a new decision, not a local `max-w-*`.
Wide cards expose stretched internals, so a page that gains width must lay its
content out in columns rather than let a single field or line span the card.

## ADR-008: Danger starts at 200 kPa, not 70

- **Date:** 2026-11-05
- **Status:** Superseded by ADR-021 (the danger level is removed)

**Context.** The danger rule shipped at 70 kPa with a 0.1 s window. A review of
the project's own library (Castro-Martins et al., Heliyon 2024, e26161) found
seven plantar-pressure thresholds and no 70 kPa among them; the most consensual
in-shoe figure is 200 kPa. The same review states that evidence for prolonged
low pressure is still missing, so no duration threshold can be cited.

**Decision.** Danger is `peak >= 200 kPa` on one sample. The `sustained`
feature still feeds the forest's safe/warning boundary, but it is not part of
the danger rule. The number is exported from `models/rf-model.json`, so web and
firmware cannot drift.

**Consequences.** The device alarms later than before, closer to published
practice. Figshare DFU cannot validate the new threshold (its peak is
123.8 kPa), so the validation report says so instead of claiming coverage. A
future duration-based rule needs new evidence and a new decision.

## ADR-007: Random Forest is the only risk algorithm

- **Date:** 2026-11-04
- **Status:** Accepted

**Context.** The first version shipped a fuzzy inference engine beside the
Random Forest: hand-tuned membership functions and a 3x3 rule base. The runtime
verdict already came from the forest, so the fuzzy engine survived only as a
reference and a labelling comparator, which made the thesis method ambiguous.

**Decision.** Remove fuzzy logic entirely. Random Forest is the only risk
algorithm: 20 trees classify `safe` vs `warning`, and a clinical rule classifies
`danger` (ADR-001). `RISK_THRESHOLDS`, `SCORE_BANDS`, and `alignScoreToLevel`
live in `randomForestRisk.ts`. The wire field is `risk_score`, not
`fuzzy_risk_score`.

**Consequences.** No fuzzy code, test, or agreement metric remains. Reintroducing
a second classifier needs a new decision. `docs/thesis-methodology.md` and
`docs/thesis-defense.md` describe the method as Random Forest only.

## ADR-008: The History register is rebuilt from stored rows, kept apart from live alerts

- **Date:** 2026-11-05
- **Status:** Accepted

**Context.** The History page only knew `InsoleContext.incidentLogs`, appended
in memory as the risk level changed. A reload erased the register even though
the firmware pushes every sample to `readings/history`. `subscribeToHistory`
existed in the transport but had no caller.

**Decision.** Derive the register from `readings/history` in
`src/utils/incidents.ts` and expose it as `storedIncidents`, separate from the
live `incidentLogs`. An incident is a transition into `warning`/`danger`, not
every sample; the device verdict wins over client inference. `HistoryPage`
merges stored and live rows, deduping per timestamp.

**Consequences.** The register survives a refresh. Because `incidentLogs` stays
the only input to `alertOpen` and `unreadIncidentCount`, a backfill cannot
resurface an old alert. The stored read is capped at 200 rows and the RTDB node
still grows unbounded — retention is a separate decision.


## ADR-009: The admin console is a separate shell

- **Date:** 2026-11-05
- **Status:** Accepted

**Context.** Admin used to be one extra link in the patient nav, rendering
inside the patient shell. The console then inherited a bell, a search box, a
patient nav pill, and the early-warning dialog, none of which belong to a tool
whose job is accounts and the fleet.

**Decision.** `/admin/*` gets `AdminLayout` and `RequireAdmin`. The patient
navigation no longer mentions admin, and `buildNavLinks` no longer takes a role.

**Consequences.** The console can grow its own tabs without touching the
patient shell. A shared header widget must now be added twice if both surfaces
genuinely need it, which is the point: the two surfaces serve different jobs.

## ADR-010: Deactivation is enforced, and admin actions are audited

- **Date:** 2026-11-05
- **Status:** Accepted

**Context.** The "deactivate" button wrote a Firestore field that nothing read.
An account marked inactive could sign in, open the dashboard, and read every
device. Meanwhile deletion and role changes left no record at all.

**Decision.** `active` is mirrored to `users/<uid>/active` in RTDB, and the
rules refuse reads when it is `false`. The app shows a deactivated screen before
mounting any route. Every successful admin action appends one entry to
`/audit`; failed audit writes surface as a warning, never as a failed action.

**Consequences.** Deactivation now works even against a signed-in session on
another device. Rules deployment is required for the new denial to take effect.
Audit adds one write per admin action, not per reading.

## ADR-011: Design artifacts live in `design/` as FigCraft, with substitute fonts

- **Date:** 2026-11-06
- **Status:** Accepted

**Context.** UI work needs a visual source that can be reviewed and revised
without touching shipped code, and `DESIGN.md` is prose, not a canvas. The
authoring machine (and FigCraft) does not have `DM Sans` or `Plus Jakarta Sans`
installed, and FigCraft font download is disabled, so the exact brand faces
cannot be drawn.

**Decision.** Keep design artifacts as `.figcraft` files under `design/`, with
the `DESIGN.md` palette stored as named colour variables so layers reference
tokens instead of hex. Draw headings and body in `Inter` and kPa figures in
`Fira Code` as visual stand-ins; the shipped app keeps the real families in
`src/index.css`.

**Consequences.** The design file is a layout and token reference, not a type
proof. Any pixel-exact type comparison needs the real fonts installed first.
`design/` is a durable location; new screens belong there rather than in an
untitled FigCraft document. If the fonts are installed later, re-run the
artboards instead of editing the substitutes.

## ADR-012: The session-level DFN/DM model is not shipped; the contribution stays rule-based

- **Date:** 2026-11-08
- **Status:** Accepted

**Context.** The thesis goal is real-time plantar pressure monitoring to
prevent ulcers. The sample-level Random Forest reproduces its own label rule
(`peak >= 35 kPa`), so its 100% accuracy is circular and carries no
generalisation claim. A session-level model (DFN vs DM from 17 pressure
aggregates, one row per patient, 135 rows) was built to give the thesis a real
ML contribution.

**Decision.** The gate was fixed before training: out-of-fold AUC >= 0.65 on
5-fold stratified CV, **and** at least 0.03 above the best single pressure
feature. The model scored AUC 0.503 (accuracy 60.7% against a 69.6% majority
baseline; best single feature 0.531). The demographic control scored 0.525,
which rules out a broken pipeline. `models/session-model.json` is therefore
**not** exported, and the dashboard and firmware are untouched. Bentuk 1 is
the shipped shape: the alarm stays a clinical rule, and the Random Forest is
documented as an artifact with an explicit limitation.

**Consequences.** The thesis claims a monitoring system, not a learned
diagnosis, and reports the negative result as evidence rather than hiding it.
The scripts stay in the repo so the result is reproducible
(`node scripts/train-session-model.js --sweep`). The full sweep lands the
pressure model between 0.503 and 0.511 across six regularisations, and the best
cell in the whole grid is 0.548 (demographics, depth 2) — no configuration
reaches the floor. Reversing this needs a different input, not a different
hyperparameter: clinical outcome labels (DFN-DS has none, Figshare DFU has no
non-ulcer controls) or a temporal model over raw sensor signals, with its gate
fixed the same way beforehand.

## ADR-013: Risk thresholds are clinical constants, not settings

- **Date:** 2026-11-10
- **Status:** Accepted

**Context.** The dashboard stored the peak thresholds in localStorage, seeded
them from an admin-editable `/config/global`, and let an admin edit them in
Settings and a dedicated console page. The firmware compiled the same numbers.
`warningKpa` is not a free parameter either: the model's only split is
`sustained > 0`, and `sustained` counts samples at or above the safe limit, so
moving that limit changes what the model measures. The device's local alarm is
authoritative offline, so a dashboard that could move the boundary without
reflashing would disagree with the device beside the patient.

**Decision.** Keep one constant set: `RISK_THRESHOLDS` (35/200 kPa) and
`DURATION_WINDOWS` (20 s) in `randomForestRisk.ts`, identical to the firmware.
Settings shows the values read-only; the editor, the local override, the
`config/global` node and subscription, the admin config page, and their i18n
strings and tests are removed. Rules no longer carry a `config` block.

**Consequences.** Changing a threshold is now a clinical decision with a
release: edit both code paths, re-export the model if the label boundary moves,
reflash the device. There is no runtime knob to drift, and no browser that can
enforce 70 kPa while the device enforces 200. The tradeoff is that per-patient
tuning is not possible from the UI; it was not possible safely before, because
it never reached the alarm.

## ADR-014: Account deletion is self-service; the admin console has no delete

- **Date:** 2026-11-10
- **Status:** Accepted

**Context.** The admin console had a "Hapus" action that deleted only the
Firestore document, leaving the Firebase Auth user able to sign in while
vanishing from the user list. On the Spark plan there is no server and no
Admin SDK in the browser, so the only Auth account an app can delete is the
signed-in one (`deleteUser`, which requires a recent login). Faking wider
erasure was the mismatch.

**Decision.** Delete the console button and keep "Nonaktifkan". Implement real
erasure in Profile for the signed-in owner: re-authenticate, remove the RTDB
mirror (`users/<uid>`, including device pairings), remove the Firestore profile,
then `deleteUser`. If the last step fails, recreate the profile. Firestore and
RTDB rules allow a delete only by an admin or the owner; RTDB allows the owner
to delete only their own node. Admin accounts cannot self-delete.

**Consequences.** "Hapus akun" now means the account is gone: it cannot sign in
again, and no pairing is left under a dead uid. The order is load-bearing — a
mirror removed after a failed Auth delete is recoverable, a pairing left behind
is not. Operating an Admin SDK script to delete other users remains future
work, not a quiet half-feature.

## ADR-015: The profile name is written to Firestore before Firebase Auth

- **Date:** 2026-11-10
- **Status:** Accepted

**Context.** "Simpan profil" only raised a success banner; the name was never
persisted, so a reload discarded it. Two copies of the name exist: the Firestore
document (`users/<uid>.displayName`, which the admin console reads) and the
Firebase Auth profile (`displayName`, which the header shows). The auth listener
resolves the name as `profile.displayName || currentUser.displayName`.

**Decision.** Write the document first (`createUserDoc` merges, so role and
`active` are untouched and the existing owner-update rule already permits a name
change), then `updateProfile`, then local state. A document write failure returns
an error and the page keeps it on screen; an Auth failure is logged but does not
discard a durable write that succeeded.

**Consequences.** The source of truth is the document, and the UI can never show
a name the document does not have. Reversing the order would let a failed
document write leave the header claiming a name the console cannot see. If the
Auth write fails, other devices keep the old Auth name until the next document
read, which the listener already prefers.

## ADR-016: Landing motion is a CSS budget, not a motion library

- **Date:** 2026-11-10
- **Status:** Accepted

**Context.** The landing page wanted more motion than `MOTION 1` allows on the
app pages: staggered section openings, cards settling into place, a chip
cross-fade, a score count-up. `framer-motion` was still a dependency but imported
nowhere, and `shell.test.tsx` fails any import of it — the app shell has no
entrance animation by design, and the gate exists to keep it that way.

**Decision.** Keep the landing's motion in CSS: transitions on `[data-reveal]`,
one IntersectionObserver that adds a class, two keyframes (`chip-in`,
`sheet-in`), and two JavaScript moves that must read values rather than
interpolate with CSS — the score count-up and the drifting tiles. The engine
choice follows the gate rather than fighting it: adding `framer-motion` back
would mean relaxing a test that protects the app pages, and every move in the
new budget is a transition or a simple keyframe. The full budget, with timings,
now lives in `DESIGN.md` next to the colour and radius rules.

**Consequences.** The whole budget is disabled by the existing
`prefers-reduced-motion` block, plus the two JavaScript moves read the same query
before starting, so the preference is honoured in one place instead of per
effect. Motion cannot express anything CSS cannot (no spring physics, no
orchestration beyond transition delays), which is the trade accepted here. The
dependency itself is left in `package.json` until removing it is decided
separately; no shipped source imports it.

## ADR-017: Citation style is APA 7, verified against Crossref

- **Date:** 2026-11-11
- **Status:** Accepted

**Context.** The thesis needs a bibliography before the defense. Citations were
collected in Mendeley Desktop 1.19 (legacy) under the "TA" group, whose local
database is encrypted, so the only machine-readable path is an export. That
export carried publisher errors: one entry named the wrong journal, three had
missing or malformed DOIs, one had a broken URI field, and one article number
disagreed with both the publisher record and the project's own note. Meanwhile
`docs/HARDWARE-SPEC.md` already lists its references in APA.

**Decision.** Bibliographies live in `docs/daftar-pustaka.md` in APA 7, the
style the repository already uses. Every entry that has a DOI is checked against
the Crossref record, and the publisher record wins over the export. The export
itself (`docs/refs/ta.ris`) is committed so the path from Mendeley to the list
stays reproducible. A slot with no verifiable source stays marked
`[sitasi: …]` rather than being filled with a plausible-looking reference.

**Consequences.** Switching to another style (IEEE, Vancouver) is mechanical
from the same entries, so a campus requirement changes one file, not the
evidence. Every future export must be re-verified: the audit table in
`daftar-pustaka.md` records which field was corrected and why, so the same error
is not silently re-imported. A new citation now has to be added in both Mendeley
and the list, or the two drift apart.

## ADR-018: Hardware geometry lives in `docs/3d/`, 2D in CADCraft and 3D in OpenSCAD

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** The hardware build guide carries the insole and pouch dimensions in
prose. Checking them (does a 3-core bundle sink into the channel, does the ESP32
fit the 65 × 80 × 20 mm pouch cavity, does the pouch clear the shoe) needed
something a reader can measure. Two tools were available: CADCraft 0.20.0, a 2D
drafter with an AutoCAD-style command line and a CLI that writes DXF/SVG/PDF/PNG,
and OpenSCAD, which does real solids and STL. CADCraft 0.20.0 has no 3D mode.

**Decision.** `docs/3d/` is the single home for hardware geometry, and
`docs/3d/params.md` is the single source of the numbers. CADCraft owns the 2D
working drawings (`build-cad.py` drives the CLI and writes `cadcraft/out/`).
OpenSCAD owns the solids, the renders, and the STLs. Both read the same numbers:
`build-cad.py` also emits `gen/insole-data.scad`, so the 3D outline and channel
paths cannot drift from the 2D drawing. `build-3d.sh` rebuilds everything in one
command.

**Consequences.** Changing a dimension is a `params.md` edit plus one script run,
not a re-trace. The 2D drawings and the 3D model agree by construction because
they share generated geometry. The STLs are shape checks only: real insole is
flexible EVA and real pouch is neoprene, so nothing here is a print-ready part.
A CADCraft or OpenSCAD upgrade can alter the generated files, so they are
rebuilt, never hand-edited. The channel is 3,5 × 1,5 mm instead of the guide's
3 × 1–2 mm, because a 6-core AWG 30 bundle is Ø ± 3,2 mm; total depth stays
3,0 mm with the 1,5 mm relief under the cover. That deviation is stated in the
guide's 3D appendix so the model and the prose do not disagree.

## ADR-019: The danger threshold stays 200 kPa in production; the evidence pack reports 70 kPa as a proposal

- **Date:** 2026-11-12
- **Status:** Superseded by ADR-021

**Context.** ADR-008 set the danger rule to `peak >= 200 kPa` from the
literature. The evidence pack then measured the consequence: no sample in the
dataset reaches 200 kPa (peak 87,06 kPa of 81.000 samples), and the FSR 402
rated force of 0,1-10 N over the 126,7 mm2 active area saturates near 79 kPa, so
200 kPa needs about 25,4 N. The danger class can therefore neither be trained
nor demonstrated, while `docs/thesis-methodology.md` (Bab II) still writes
70 kPa. Changing a clinical threshold is a supervisor decision, not a technical
one.

**Decision.** Production keeps 200 kPa. `models/rf-model.json`,
`firmware/include/rf-model-data.h`, the web inference, and the clinical
contract are unchanged. The evidence pack runs both scenarios side by side
(200 kPa and 70 kPa) and states that the choice is clinical.

**Consequences.** The system will not raise a danger alarm on data that exists
today, and that is reported as a limitation instead of hidden. If the supervisor
chooses 70 kPa, the change is one number in the model artifact plus its export,
followed by a regeneration of the evidence pack; the forest is not retrained.
ADR-008 stays as the record of why 200 kPa was chosen first.

## ADR-020: The evidence pack is generated by one script, and production is never touched

- **Date:** 2026-11-12
- **Status:** Accepted

**Context.** `docs/rf-model-report.md` claimed 100% accuracy with no way to
reproduce it, and the thesis needs numbers a examiner can re-run. Hand-copied
numbers drift the moment the dataset, the split, or the model changes.

**Decision.** `docs/evidence/` is written only by `scripts/evidence.js`. The
script computes every number in memory from `models/training-data.json` and
`models/session-dataset.json`, then writes the HTML pages, `metrics.json`, and
the charts. Charts are hand-written SVG in `scripts/lib/charts.js`, converted to
PNG with the installed `rsvg-convert`; no plotting dependency is added. The
script never writes to `models/` or `firmware/`.

**Consequences.** Editing `docs/evidence/*` by hand is forbidden: change the
script and re-run (about 4-5 minutes, dominated by the 300-tree session
cross-validation). Any data or model change must regenerate the pack, which is
the point. A chart change is a `charts.js` edit, not a new library.

## ADR-021: Two classes at 45 kPa, and the level is a contract rather than a forest vote

- **Date:** 2026-11-13
- **Status:** Accepted
- **Supersedes:** ADR-008 (200 kPa danger), ADR-019 (danger stays 200 kPa)

**Context.** The supervisor set the scope: two classes only, the public dataset
(DFN-DS) is training data only, and the test data must be a new diabetic subject
recorded for this thesis. ADR-019 had already shown the danger class could
neither be trained (0 of 81.000 samples reach 200 kPa; peak 87,06 kPa) nor be
measured (FSR 402 saturates near 79 kPa, so 200 kPa needs ~25,4 N against a
0,1-10 N rating). Clinically the third level also adds nothing: past the warning
limit a neuropathic patient has already lost protective sensation, so there is
no more urgent action than "shift the load now".

**Decision.**

- Levels are `safe` and `warning` only, in the model artifact, the web, and the
  firmware. Legacy stored `danger` values are read as `warning`.
- The label rule everywhere is `warning <=> peak >= 45 kPa`, taken from the
  DFN-DS p95 (45,4 kPa ≈ 5,7 N on FSR 402); it flags 93 of 135 patients and
  5,4% of samples (4.347 / 81.000, ratio 17,6:1). The 35 kPa calibration anchor
  stays a separate constant; the label threshold is not the calibration anchor.
- Duration is not part of the label. The longest run above 45 kPa in DFN-DS is
  13 samples (1,3 s), so any sustained-duration branch would never fire.
- All 135 patients are training data with 5-fold grouped CV (manual
  StratifiedGroupKFold). SMOTE (k=5, seed 42) runs inside the training folds
  only; the reported metrics are cross-validated, never resubstituted.
- Because the label *is* the rule, trees split on `sustained > 0` (a proxy for
  "above the threshold"), so the level is applied two-sided from the contract in
  both `randomForestRisk.ts` and `RandomForest.cpp`; forest votes only set the
  score inside the band. Reachable device inputs are identical either way, but
  Risk Explorer can be typed with 40 kPa / 12 s, which on-device cannot occur.
- The exported model is the RF + SMOTE scheme. All three schemes (rule, RF
  class-weight, RF + SMOTE) score identically, because the rule is the label; the
  comparison is reported rather than used to claim superiority.

**Consequences.** Reported 100% macro-F1 means "agrees with the rule", not
clinical accuracy, and the thesis says so. The gain-error sweep is the honest
performance signal: macro-F1 falls to 78,4% at ×0,9, 82,4% at ×1,1, 69,7% at
×1,2 and 60,9% at ×1,3, so FSR calibration is a precondition for the 45 kPa
contract to mean anything. The external check is a single self-recorded diabetic
subject (a case study, not a generalisation estimate). Evidence data in
`docs/evidence/` must be regenerated from the new protocol before it is cited.

## ADR-022: One active insole at a time, chosen in the shell

- **Date:** 2026-11-15
- **Status:** Accepted

**Context.** A patient wears two boards, `insole-01` (left) and `insole-02`
(right), and both are paired to the same account because the rules allow it and
the admin console writes one entry per device. The dashboard's shell was built
around one device: `usePairedDevice` returned `ids[0]`, and every page reads a
single `deviceId` from `InsoleContext`. Showing both feet at once would change
the layout of the dashboard, monitoring, history, and the incident register at
the same time, and the clinical contract is per reading, not per pair.

**Decision.**

- The patient shell reads **one device at a time**. The header offers a device
  switcher only when two or more devices are paired; with one device the UI is
  unchanged.
- The choice is persisted per account (`pairedDeviceId:<uid>`) and dropped when
  that device is no longer paired, so a stale id can never point the dashboard
  at a path the rules deny.
- Switching clears the live sample, the in-memory history, and the incident
  register before the new subscription opens. A retry (`reconnect`) does not
  clear anything: it reopens the same device.
- The wire contract, the RTDB paths, and the rules are untouched; only the id
  segment differs between the two boards.

**Consequences.** The web has no side-by-side comparison and no combined risk
level; that is a separate feature with its own PRD. `insole-01`/`insole-02` are
rendered as "Kaki kiri"/"Kaki kanan", so the naming convention becomes a UI
contract: renaming a device id changes the label to the raw id. Any future page
that needs both feet must fan out per device rather than extend this switcher.

## ADR-023: Five external algorithms from five journals, no tuning, no CNN

- **Date:** 2026-11-16
- **Status:** Accepted

**Context.** The supervisor asked for a comparison of five algorithms other
than Random Forest, taken from the journals used in the thesis. Inspecting the
23 PDFs in the Mendeley folder showed only three actually train a classifier on
plantar data: Agrawal dkk. (2024, nine models on smart-insole pressure),
Ramirez-Bautista dkk. (2022, fuzzy cognitive map) and Veran dkk. (2026,
ResNet-18 on pressure heatmaps). The other twenty are clinical, device-design,
review, cost or patent papers. Five journals therefore required three new
references.

**Decision.**

- The five methods are **Decision Tree** (Sheikh dkk. 2025), **ANN/MLP**
  (Darwich dkk. 2023), **SVM** (Agrawal dkk. 2023), **AdaBoost** (Agrawal dkk.
  2024) and **Fuzzy Cognitive Map** (Ramirez-Bautista dkk. 2022), each from a
  different journal.
- **CNN/ResNet-18 is excluded.** Veran dkk. convert segments into 28×28×3
  images; our contract has two tabular features, so a CNN comparison would be
  unequal and would not survive a defence question.
- **No hyperparameter tuning and no feature engineering.** Tuning per model
  makes the comparison unfair and the numbers optimistic.
- **scikit-learn and matplotlib run through `uv run`** with pinned versions in
  `scripts/requirements-ml.txt`; nothing is installed into the base
  environment.
- **Folds come from `train-model.js`**, exported by `scripts/export-folds.js`,
  so Random Forest and the five models are tested on the same patients.
- **Decision thresholds are chosen on the training fold**, not on the test
  fold. With a 5,4 % positive class, a well-calibrated model (FCM with BCE)
  never crosses 0,5 and would otherwise miss every warning despite a perfect
  ranking.
- **The FCM is a documented simplification**: gradient descent on BCE instead
  of the journal's Bacterial Foraging Optimization, and one output concept
  because the level here is binary.
- **Gain-sweep numbers are pooled**, the same aggregation `metrics.json` uses,
  and the rule baseline must reproduce 78,41 % (×0,9) and 82,36 % (×1,1) or the
  script stops.

**Consequences.** Clean-data scores are not evidence of algorithmic merit: the
labels come from a threshold rule, and `sustained >= 1` is equivalent to
`peak >= 45 kPa` on all 81.000 samples, so the task is effectively
one-dimensional. The defensible comparison is the gain sweep, where every model
falls together and Random Forest's advantage is deployment cost, not accuracy.
Any future claim that one algorithm beats another on this dataset has to
explain this label leak first.

## ADR-024: Five pressure points per foot, and the model stays two-input

- **Date:** 2026-12-02
- **Status:** Accepted

**Context.** The insole that is already printed carries five pockets and the
supervisor asked for at least five points per foot. The shipped contract,
however, reports three regions (forefoot, midfoot, heel), and the model
artifact takes exactly two numbers: `predict(peakPressure, sustainedDuration)`.
Adding channels could either feed the existing model or force a retrain with a
new feature vector.

**Decision.**

- The device reports five anatomical sites: `s1_hallux_kpa`, `s2_mt1_kpa`,
  `s3_mt3_kpa`, `s4_mt5_kpa`, `s5_heel_kpa`, plus derived `forefoot_kpa`
  (= max S1–S4), `heel_kpa` (= S5), and `peak_kpa` (= max of all five).
- The model is **not retrained and the 45 kPa contract is not edited**:
  `peak_kpa` is the `peakPressure` input, `sustained_duration_sec` is the
  second. Midfoot stops being a measured site because the arch is not a
  pressure-ulcer site in the five-point layout.
- The packet keeps the three-region field names as a fallback so an unflashed
  device still lands in the dashboard: `forefoot_kpa` → MT3, `heel_kpa` → S5,
  `midfoot_kpa` discarded. Legacy values are never copied into four sites.
- The chart draws one site at a time in one series colour. Five simultaneous
  coloured lines would break the palette and CVD rule; the site selector is the
  interface instead.

**Consequences.** `max` of five sites is always ≥ `max` of three, so the device
peak distribution shifts upward and the 45 kPa threshold **must be re-measured
on real subjects** before the level is claimed to mean what ADR-021 says. This
is recorded in `TASK.md`, the guidebook, the TRD, and Bab III as a validity
threat, not fixed by moving the threshold. Mitigation: S1–S4 are computed as
`max`, not summed, so a foot loading two metatarsals does not inflate the peak.

## ADR-025: 200 Hz sampling on-device, 1 Hz aggregate on the wire

- **Date:** 2026-12-02
- **Status:** Accepted

**Context.** Walking peaks last tens of milliseconds. The previous loop sampled
each channel once per 1 s uplink cycle (`SAMPLE_INTERVAL_MS 1000`), so the
peak that the 45 kPa rule was applied to was mostly an alias of the gait cycle.
Five channels make each pass more expensive, and the Firebase path is 1 Hz by
contract.

**Decision.**

- The firmware samples all five channels every 5 ms (200 Hz) with a median-of-3
  filter per channel per tick.
- Each channel keeps the **peak** of the 200 samples in the preceding second.
  The mean is never transmitted.
- Inference, `sustained_duration_sec`, and the Firebase push stay at 1 Hz on the
  five peaks. The 200 Hz stream never leaves the device.
- `ADC_TO_KPA` and `WARNING_PEAK_KPA` are unchanged by this decision.

**Consequences.** Peak-per-second is a deliberate upward bias: it captures the
heel strike and toe-off maximum instead of a random phase of the step, which is
what the clinical rule intends, but it makes the device value systematically
higher than a mean-based one. Because the FSR 402 saturates near 10 N
(≈ 79 kPa) while `ADC_TO_KPA 0.085` implies 348 kPa of range, values above
~79 kPa are extrapolation regardless of the sampling rate. 200 Hz × 5 channels
also has to be proven on the real board, together with Wi-Fi TX current; that
measurement is an open item in `TASK.md`.

## ADR-026: Wi-Fi credentials come from a portal, not from `config.h`

- **Date:** 2026-12-02
- **Status:** Accepted

**Context.** Credentials in `config.h` mean the device only works on the
network of whoever flashed it, and any change requires a laptop, a cable, and a
rebuild. The patient should not configure anything, the thesis device should not
need re-flashing after hand-over, and the PDF design context already names a
captive portal as the intended path.

**Decision.**

- `tzapu/WiFiManager ^2.0.17` owns provisioning. Normal boots use stored
  credentials and wait 15 s.
- The portal opens only when BOOT (GPIO0) is held at power-on or when no
  credentials exist. It times out after 180 s and then continues without Wi-Fi.
- The AP name is per board (`Insole-Kiri`), overridable at build time
  (`-DWIFI_AP_NAME_OVERRIDE="Insole-Kanan"`), so two boards on a bench do not
  collide.
- `config.h` keeps the Firebase URL and calibration constants; it no longer
  carries `WIFI_SSID`/`WIFI_PASSWORD`. Missing macros fall back inside the
  firmware so an old `config.h` still builds.
- Without Wi-Fi the device still samples, classifies, and alarms locally. The
  dashboard is a convenience, not a dependency for the alarm.

**Consequences.** The portal is blocking (up to 180 s), so the buzzer is silent
while it is open; this is documented as bench activity, not a worn state. The
device remembers one network at a time, so moving it to another network needs
the BOOT gesture again. Storing credentials in NVS also means a factory reset
(erase flash) is the way to clear them, and it must be part of the hand-over
checklist.

## ADR-027: A warning episode is one row, keyed by its start time

- **Date:** 2026-12-06
- **Status:** Accepted

**Context.** The admin incident page used to read the last 100 history rows and
derive transitions in the browser. At 1 Hz that is about 100 seconds per device,
so a warning from earlier in the day never reached the tab, and the page
filtered on the *current* risk level rather than on an event. Retention had the
same problem: pruning history could erase the only evidence of a warning.

**Decision.**

- The firmware owns the episode boundary because only it sees every second:
  `/devices/<deviceId>/incidents/<startedAtMs>`.
  - safe → warning writes `status: "open"` with `started_at`, `peak_kpa`,
    `sustained_duration_sec`, and `max_risk_score`.
  - While open, the row is rewritten only when peak or score rises by at least
    one unit, so the row describes the worst of the episode without a write
    every second.
  - warning → safe writes the same key with `ended_at` and `status: "closed"`.
    The end time is frozen on the first attempt; a retry after a network drop
    does not extend the episode.
- The key is the start time in milliseconds, written with `setJSON` rather than
  `pushJSON`, so opening and closing address one row without keeping a push id
  across a reboot.
- The dashboard subscribes with `limitToLast(200)` per device and filters on
  `status`, not on the live reading. Triage stays in `/triage/<deviceId>/<key>`
  so acknowledging an event never rewrites a measurement.
- Retention archives and prunes `incidents` together with `readings`, and never
  deletes an `open` row.

**Consequences.** Warnings now survive the 100-second window and the prune, and
the page answers "what happened" rather than "what is happening". The cost is a
second node per device and a rule block that mirrors `readings`. An episode that
is still open when the device reboots stays `open`; there is no boot-time
closer, and the console shows it as ongoing until someone closes it by hand.
Warnings recorded before this change exist only in `history` and do not appear
as incidents; the empty state says so. The firmware writes with the legacy
database secret, so the `incidents` write rule matters for every other client
but not for the device.

## ADR-028: The comparison retrains Random Forest in Python

- **Date:** 2026-12-13
- **Status:** Accepted
- **Supersedes:** the "no retraining" part of ADR-023

**Context.** ADR-023 compared five external algorithms and took Random Forest
from the JavaScript pipeline as a reference row. That row had no training time, so
the table compared the fit cost of nine models with a blank cell. The thesis text
also claimed eleven journals while only eight of them appeared in DAFTAR PUSTAKA.

**Decision.**

- `scripts/compare-models.py` trains Random Forest with the same hyperparameters
  as `scripts/train-model.js` (20 trees, depth 8, 4 samples per leaf, balanced
  class weights), on the same patient-grouped folds, so all ten rows carry a fit
  time.
- The production model still comes from the JavaScript pipeline. The parity
  figures (60 nodes, 3.651 B JSON, 7.888 B header, 1.35 µs on host) describe
  that artifact, not the scikit-learn fit.
- The comparison cites the eight journals that actually appear in DAFTAR PUSTAKA;
  journals listed only as background in Bab II are not counted.
- Tabel 3.14 in the thesis adds a `Skala` column (9 pt, 8,150 twips) and
  reports `Random Forest` as 60 nodes / 0.56 s; Gambar 3.23 stays nine panels
  because the decision map is only drawn for the models trained inside the
  comparison.

**Consequences.** A change to the forest hyperparameters must be mirrored in both
`scripts/train-model.js` and `scripts/compare-models.py`, or the tenth row stops
describing the same forest. The table no longer shows a "production" label, so the
parity argument lives in the prose and must name the artifact every time.

## ADR-029: One external diabetic subject is a case study, not a validation set

- **Date:** 2026-12-14
- **Status:** Accepted

**Context.** Two designs circulated for Bab IV. The DOCX described only a
five-fold patient-grouped CV over the 135 DFN-DS patients, while
`docs/bab-iii-kegiatan-pelaksanaan.md` promised "satu subjek diabetes baru
sebagai studi kasus eksternal". A reader proposal then suggested that UAT
respondents alone were enough. Those three positions cannot all be true: the
markdown promise needs its own evidence, and a satisfaction questionnaire is not
evidence about decision correctness.

**Decision.**

- One diabetic subject, recorded by this project on the calibrated device, is
  reported as an external case study in §4.2.3 / Tabel 4.5. Participation uses
  informed consent after explanation.
- The case is reported per case, without a generalisation claim. It is not an
  external validation set and does not change the CV numbers.
- UAT respondents stay separate in §4.2.5 / Tabel 4.7. The subject's data are
  not merged into the Likert or UEQ results.
- §3.5.3 and Tabel 3.17 in the thesis state the case study, so the promise and
  the report match.

**Consequences.** The subject recording must actually happen, or Tabel 4.5 stays
empty and §3.5.3 must be revised before submission. Reviewers may still ask for
a second subject; answering that means a new decision, not a silent table row.
Nothing here justifies retraining the production forest: labels come from the
deterministic `peak ≥ 45 kPa` rule, so the case supplies no independent label to
learn from, and the frozen 60-node artifact would lose its parity evidence.


## ADR-030: The pressure map reads both feet; everything else stays one channel

- **Date:** 2026-12-14
- **Status:** Accepted
- **Relates to:** ADR-022 (one active insole at a time)

**Context.** ADR-022 made the whole dashboard follow one paired board, chosen in
the header, because a risk level, an alarm and an incident row are statements
about one foot: mixing two boards into them would make "Waspada" ambiguous. The
pressure map then drew both soles anyway, which raised the question of what it
should show on the foot nobody selected. Options were: mirror the selected board
onto both feet (a lie), draw only the selected foot (loses the pair the diagram
exists for), or read both boards on that one surface.

**Decision.**

- `InsoleContext` accepts `deviceIds` and opens a second subscription for the
  board on the opposite foot. It exposes `readingsBySide`, and only
  `PlantarHeatmap` consumes it.
- Risk level, score, history, incidents, the alarm and `connectionState` keep
  reading the board selected in the header. The second listener never feeds
  them, and its errors are swallowed: a quiet or denied partner leaves one sole
  "Menunggu data", never a red dashboard.
- The side of a board is derived from its id in one place, `utils/deviceSide`
  (`insole-01` left, `insole-02` right), which the device switcher and the
  flashing convention already assume. An id outside the convention draws a
  single unlabelled sole; guessing a foot would put numbers under the wrong
  limb.
- A paired but silent board is `readings: null` and renders "Menunggu data"; a
  missing board renders "Belum terpasang". Neither is 0 kPa.
- Values are not printed on the drawing. Each measured foot gets a chip row
  (`J · MT1 · MT3 · MT5 · T`) under the pair, because ten stamped numbers at
  phone width turned the soles into coins.

**Consequences.** The map is now the only surface that can disagree with the
header, so any future two-foot panel must adopt this contract rather than reuse
the single-channel readings. If a third board is paired there is still no way to
choose which partner the map reads; that needs a decision, not a heuristic. And
because the side mapping is a convention on ids, renaming a board in the field
turns both the switcher label and the map's foot into "unknown" — deliberately
visible, not silently wrong.

## ADR-030: The device has no local actuator; warnings live in the data

- **Date:** 2026-12-14
- **Status:** Accepted

**Context.** The first draft carried an active buzzer on GPIO27 that beeped
100 ms every 3 s while the verdict was Waspada, and both the thesis and the
guidebook sold that as the advantage of on-device inference: the warning still
fires with Wi-Fi down. Keeping it costs a part in the BOM, two lines of wiring,
a GPIO, a `subgraph` worth of Buzzer nodes in four diagrams, one use case, one
FR, one scenario row, and a paragraph in Bab IV that would have to describe a
sound nobody had measured. The owner decided the cost outweighed the benefit.

**Decision.**

- The buzzer, `PIN_ALARM`, `updateBuzzer()`, and every pin-map, BOM, CAD, and
  diagram entry that mentioned it are removed. `PIN_BUZZER 27` stays in
  `firmware/include/config.h` only because that file is never edited by the
  agent; nothing reads it.
- FR-05 is rewritten around what the firmware already does: a Waspada episode is
  opened as one row in `devices/<id>/incidents/<startedAtMs>` with start time,
  peak, duration, and maximum score, and closed when the status returns to Aman.
  Tabel 3.17 scenario 8 and Tabel 4.2 row 8 test that contract instead of a beep.
- Tabel 3.2 becomes a combined materials-and-tools table (21 rows), so the BOM
  and the soldering kit are documented in one place.

**Consequences.** The device is silent. A user who is not looking at the
dashboard receives no warning while offline, and that limitation belongs in
Bab V, not buried in a feature list. The "works without internet" argument now
covers sampling, inference, and episode rows only — telemetry still waits for
the link. Reinstating an alert means a new actuator decision (a buzzer, a LED,
or a phone notification via a service worker) plus a new FR, not an edit to
this one.

## ADR-031: The dashboard is served from the campus VM through a tunnel, and the flat readings node is admin-only

**Context.** The thesis needs a URL that a supervisor can open, with real subject
data behind a login. The dashboard is a static SPA: `dist/` is HTML, CSS, JS and
fonts, and the ESP32 writes to Firebase directly. There is no backend to run.
Public free hosts (Vercel, Netlify, Firebase Hosting) would publish it, but the
free tiers and the campus network are outside our control on the day of the
defence, and Firebase Hosting ties the origin to `*.web.app`.

At the same time the deployment question exposed an access bug: `readings` was
readable by any signed-in account whose `active` was not `false`, and
`hooks/useAuth.ts` writes `active: true` for every new sign-up. Registration is
open, so a stranger could create an account, verify the email, and read the live
stream of a real subject.

**Decision.**

- Serve `dist/` from nginx on the campus VM (`127.0.0.1:8086`,
  `/var/www/smart-insole`) and publish that loopback port with a Cloudflare
  Tunnel on a domain of our own. Nothing listens on a public interface; TLS ends
  at Cloudflare, so the VM holds no certificate. The site directory belongs to
  the deploy user (2755, group `www-data`), so releases need no sudo.
- Build on the laptop and copy the verified `dist/`; the VM has no Node. The
  repository carries the site config and `deploy/release.sh` so a release is one
  command and the modes are pinned (`D2755,F644`) rather than inherited from
  wherever the tree was written.
- Keep the static-host option documented for anyone without the VM, but the
  requirement is the same either way: SPA fallback for `BrowserRouter`, and HTTPS
  because Web Notifications need a secure context.
- Restrict the flat `readings` node to `role == 'admin'`. Accounts with a paired
  device keep using `devices/<id>/readings`, which is already scoped to the owner
  (`users/<uid>/devices/<id> === true`).

**Consequences.** The dashboard no longer depends on a third-party free tier: the
cost of an outage moves to the campus VM, the tailnet, and the Cloudflare account.
A new hostname must be added to Firebase *Authentication → Authorized domains*
before anyone can sign in, and that step is easy to forget because it fails as a
generic auth error. Until the domain exists the only way in is an SSH port-forward,
which is fine for development and useless for a supervisor.

The admin-only rule closes the leak for strangers without touching a single line of
UI: a non-admin account with no paired device now gets `permission denied` on the
legacy path, the same shape as an empty database (`onError` already handles it) and
not a blank screen. What it does *not* do is give non-admin users their own data
on that legacy path — a paired device is the only way, and that is the intended
model. The denial for a signed-in non-admin account was verified by reading the
rule, not by a token: no test account exists in the project, so the first thing to
do after creating one is to re-run the REST check with its ID token.

## ADR-032: The FSR pin map follows the built harness, not the pin order on the board

- **Date:** 2026-12-15
- **Status:** Accepted
- **Relates to:** ADR-024 (five pressure points per foot)

**Context.** The hardware spec assumed the tidy mapping hallux→GPIO 32, MT1→33,
MT3→34, MT5→35, heel→36. When the harness was actually soldered, the cable runs
inside the insole decided otherwise: hallux ends on GPIO 36 (VP), MT1 on 34, MT3
on 35, MT5 on 32, and the heel on 33. Every channel still sits on ADC1, which is
the hard constraint because ADC2 is unusable while Wi-Fi transmits, and GPIO
34–36 are input-only, which is fine for a voltage divider that needs no pull-up.
The mismatch mattered because `pins.h` is what the firmware reads, while seven
documents and the report repeated the old numbers.

**Decision.**

- `firmware/include/pins.h` is the only place a pin number lives. No other file
  defines or overrides an FSR pin, so the correction is five `#define`s plus the
  comment block that records the allocation.
- `PIN_FSR[]`, `SENSOR_LABEL[]`, the payload keys (`s1_hallux_kpa` … `s5_heel_kpa`),
  the Random Forest input order, the Firebase rules, and the dashboard keep the
  anatomical order hallux → MT1 → MT3 → MT5 → heel. A pin swap must never become
  a column swap, or a model trained on one layout would quietly read another.
- Figures and tables list the sites in anatomical order and print the pin beside
  each row. The pin column is deliberately not monotonic, with a sentence saying
  so, instead of reordering rows by GPIO number and breaking the S1–S5 index the
  reader follows everywhere else.

**Consequences.** Rewiring a channel is now a one-file change plus the documents
that quote it; the firmware, the data contract, and the model stay untouched. The
cost is that pin order no longer doubles as a memory aid, so the figure and Table
3.9 must be read together. Each channel's divider also has its own resistor and
its own FSR, so a swapped channel changes the kPa scale slightly; the 45 kPa
threshold still needs a per-channel check against a reference load before the
readings are trusted.

## ADR-033: Wi-Fi is provisioned over BLE, not through a captive portal

- **Date:** 2026-12-15
- **Status:** Accepted
- **Relates to:** ADR-032 (pin map), ADR-024 (five pressure points per foot)

**Context.** WiFiManager served the first prototype because it needed no client:
hold BOOT, join `Insole-Kiri` from a phone, pick a network in the popup. It also
cost 660 kB of flash, blocked the loop for as long as the portal was open, and
failed in a way the operator could not see: when the portal timed out after
180 s the board simply continued offline, with no on-screen hint about why no
data arrived. The dashboard already exists and the board has Bluetooth, so the
question became whether the portal earned its place now that a page can ask the
board what it sees.

**Decision.**

- Provisioning is BLE only. `BLE` is part of the ESP32 Arduino framework, so it
  adds no dependency line; the portal library, `WIFI_AP_NAME`,
  `WIFI_AP_PASSWORD`, and `WIFI_AP_NAME_OVERRIDE` are removed rather than kept
  as a fallback. Two provisioning paths would mean two sets of instructions and
  two failure modes to document.
- The window opens for five minutes and has three triggers: boot with no stored
  credentials, a stored network that does not answer in 15 s (which also
  migrates boards still holding WiFiManager-era credentials), and BOOT held
  five seconds then released while running. Release is required: a reset with
  GPIO0 low enters ROM download mode.
- There is no persistent "provisioning mode" flag. The button writes a one-shot
  `force` key to `Preferences` and reboots; `begin()` consumes it on read, so if
  the operator walks away the next boot returns to the saved network instead of
  trapping the device in a window nobody is watching.
- One 128-bit service with two characteristics: a read-only info value (device
  id, firmware, saved network) and a write+notify value carrying newline-
  delimited JSON. Frames are chunked at 20 bytes in both directions because Web
  Bluetooth gives the page no MTU control and the platform default is 23.
- BLE never coexists with Firebase. The window is closed with
  `BLEDevice::deinit(true)` before `Firebase.begin()`, and Firebase starts lazily
  on the first connected loop tick with no window open. The two stacks together
  would not fit the heap safely, and provisioning is a bench activity anyway.
- No PIN or pairing secret. The window is five minutes, only reachable by a
  nearby BLE central, and does not expose stored credentials: the info
  characteristic reports the SSID the device is on, never the password. Adding
  a code would need a display or a printed label, neither of which the insole
  has.
- The password is never logged, never written to Firebase, and never persisted
  in the browser; it lives in the hook for the length of the write.

**Consequences.** Setup now needs a Chromium browser on an https origin or
localhost, because Web Bluetooth is unavailable in Safari and Firefox and on
plain-HTTP LAN addresses. That is a real constraint on a clinic laptop, and the
page states it instead of failing silently. In exchange the flow reports what
happened: the network list comes from the board's own scan, the IP comes from
the board, and each failure code has an instruction. A provisioned device is
reachable for re-provisioning without a cable, and the firmware image no longer
carries a second network stack.
