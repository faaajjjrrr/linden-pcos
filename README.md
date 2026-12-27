# Linden — PCOS Companion

A calm, local-first, cycle-agnostic PCOS companion built with **Expo SDK 58 + React Native + TypeScript (strict)**. Designed for irregular cycles, forward probabilistic forecasts, metabolic & hormonal lab trends, transparent symptom patterns, and 1-page doctor-visit PDF reports.

> **Medical Disclaimer:** Linden is a wellness, self-tracking, and clinical-communication tool — **not** a medical device. It does not diagnose PCOS, replace medical care, guarantee exact period or ovulation dates, or function as contraception.

---

## Key Features

- **Cycle-agnostic daily check-in (`Today`)** — 30-second auto-saving log with past-day backfill switcher, bleeding/spotting chips, energy/mood/stress scales, `0.5 hr` sleep stepper, tap-to-cycle symptom severity, protocol checklist, movement & non-restrictive meal patterns, plus optional hideable weight & TTC fields.
- **Live forward predictions (`Today` & `Cycle`)** — Updates immediately as you tap today’s inputs (before saving):
  - **Next period window:** Right-censored conjugate Normal-Inverse-Gamma Log-Normal Bayesian survival model outputting calendar dates (`50%` core window, `80%` window, median date) plus a 4-bucket 30-day probability hazard chart (`Next 7d`, `8–14d`, `15–21d`, `22–30d`).
  - **Tomorrow’s energy (`+1d`):** Standardized multivariable Ridge regression with uncertainty range (`± MAE`) and state-aware drivers (e.g., `short sleep`, `lower stress`, `no protocol`).
  - **24–48h flare risks:** Logit-shifted probabilities around your personal base rate for **Acne flare (`+48h`)**, **Fatigue dip (`+24h`)**, and **Cravings (`+24h`)** with concise `↑`/`↓` driver cues.
  - **Honest cold-start gating:** Withholds personal symptom/energy models until `26` prior logged days (`24` paired days), and pauses cleanly if logs show near-zero day-to-day variation.
- **PCOS-aware cycle timeline (`Cycle`)** — Observed `min / median / max` cycle gaps, spotting-only episodes, variability chart, 12-week tap-to-log calendar, 90+ day amenorrhea nudge, and an optional TTC mode combining oral waking BBT (`3-over-6`) with a 2-state log-space Forward-Backward **Ovulation HMM** (down-weights elevated PCOS LH alone).
- **Lab vault & import (`Labs`)** — Tracks 13 PCOS markers with **LOINC codes**, automatic unit conversions (US/India/UK/EU, incl. IFCC `HbA1c`), automatic **HOMA-IR** (`mg/dL` & `mmol/L`) and **LH:FSH** ratios, real CDC NHANES population context boxes, add/edit/delete CRUD, and **Lab Report Import** (offline text parser + optional server-proxied / BYOK Vision OCR with mandatory human review).
- **Transparent pattern engine (`Patterns`)** — Benjamini-Hochberg FDR-controlled correlations (`q < 0.10`), confounder notes, multivariable Ridge drivers, non-diagnostic 3-dimension educational clue profile, customizable 4-week N=1 experiments, and a **rolling holdout backtest** scoring unseen days out-of-sample (unlocks at `35+` paired days).
- **Doctor-visit PDF & exports (`Report`)** — Editable appointment questions and diagnosis/ultrasound notes, XSS-escaped printable 1-page PDF (`expo-print` + `expo-sharing`) with LOINC codes & Bayesian window, CSV (omits weight when hidden), JSON backup, and PII-stripped de-identified research export.
- **Privacy & optional zero-knowledge sync (`Settings`)** — Local-only by default, 4-digit PIN + Face ID / Touch ID lock, **AES-256-GCM + PBKDF2-SHA256** (`c = 120,000`) encrypted backup/restore (`merge` or `replace`), local reminders (`expo-notifications`), and optional Supabase Email OTP zero-knowledge sync.

---

## Project Structure

```text
linden-pcos/
├── App.tsx                       # Entry point & font/lock/onboarding bootstrap
├── app.json                      # Expo config (iOS/Android/Web PWA)
├── eas.json                      # EAS Build profiles (preview APK, production AAB/IPA)
├── .env.example                  # Optional env vars (no secrets committed)
├── datasets/
│   ├── SOURCES.md                # Open dataset citations & licenses
│   └── calibrated_stats.json     # Pre-computed summary statistics (raw files gitignored)
├── supabase/
│   ├── schema.sql                # Optional RLS-enabled backup tables
│   └── functions/lab-ocr/        # Optional server-side Gemini Vision OCR proxy
├── tools/
│   ├── fetch_datasets.py         # Downloads NHANES, Zenodo, Kerala PCOS datasets into datasets/raw/
│   ├── calibrate_from_datasets.py
│   ├── eval_ocr.mjs              # Offline lab parser evaluation harness
│   └── serve_web.py              # No-cache local HTTP server for dist-web/
├── src/
│   ├── components/               # Charts, PhoneFrame (iPhone 18 Pro Max web preview), modals, sheets
│   ├── constants/                # Brand, clinical ranges, LOINC codes, NHANES/Zenodo benchmarks
│   ├── context/                  # AppStateContext (CRUD, PIN lock, import/export)
│   ├── screens/                  # Today, Cycle, Labs, Insights (Patterns), Report, Onboarding, Lock
│   ├── storage/                  # AsyncStorage repository & deterministic 90-day demo seed
│   ├── sync/                     # Optional Supabase client & zero-knowledge encrypted sync
│   ├── theme/                    # Warm calm clinical tokens (Fraunces + DM Sans)
│   ├── types/                    # Strict TypeScript models
│   └── utils/                    # Cycle/Bayesian/HMM/Ridge/prediction/lab/crypto/export engines
├── CONTRIBUTING.md               # Contribution guidelines & verification steps
├── GITHUB_HANDOFF.md             # Guide to uploading with preserved commit authorship
└── STORE_LAUNCH_CHECKLIST.md     # Clinical, privacy, security & store review checklist
```

---

## Quick Start

```bash
npm install
npx expo start
```

- Press `w` for the web preview (on desktop screens `width >= 540px`, it renders inside an interactive **iPhone 18 Pro Max** frame with a **Full width** toggle).
- Scan the QR code with **Expo Go** on iOS or Android to preview natively.

### Serve the exported web build locally (no-cache)

```bash
npx expo export --platform web --output-dir dist-web
python tools/serve_web.py
# Open http://127.0.0.1:8088/
```

---

## Verification & Benchmarks

```bash
npx tsc --noEmit
node tools/eval_ocr.mjs
npx expo export --platform web --output-dir dist-web
npx expo export --platform android --output-dir dist-android
```

**Real open-dataset checks documented in [datasets/SOURCES.md](./datasets/SOURCES.md):**
- **Lab OCR parser (`tools/eval_ocr.mjs`):** `16/16` TP, F1 `1.0`, numeric & date accuracy `1.0` across synthetic US/India/UK panels.
- **CDC NHANES 2017–2018 (`N = 520` women, ages 18–45, `≥8h` fasted):** Exact `HOMA-IR` match across `P10` (`0.94`) to `P95` (`9.91`), `P50 = 2.29`.
- **Clinical PCOS cohort (`N = 536` rows: `174` PCOS+, `362` controls, without insulin/testosterone):** Non-diagnostic educational clue profile rank-separation **AUC `0.812`**.
- **Known limitation — Zenodo `20160611` wearable skin temp (`N = 59`):** Median nightly shift is `+0.043 °C` (much smaller than oral waking BBT `~+0.30 °C`), so oral-calibrated BBT thresholds detect only `8–9/59 (14–15%)`. Wearable wrist/ring sensors need a separate calibrated mode before relying on them.

---

## Optional Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

- **Supabase Sync (optional):** Run `supabase/schema.sql` in a Supabase project and set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Leave blank for pure local-only mode.
- **Vision OCR (optional):** Deploy `supabase/functions/lab-ocr` (`GEMINI_API_KEY` stored as a server secret) rather than shipping client API keys in public store builds.

---

## Native Builds (Expo EAS)

> **Note if cloning/uploading to a new account:** `app.json` contains the original `owner` and `extra.eas.projectId`. If you build under a different Expo account, remove `owner` and `extra.eas.projectId` and run `npx eas-cli init` first.

```bash
npx eas-cli login
npx eas-cli build --platform android --profile preview   # Direct-install APK
npx eas-cli build --platform ios --profile production    # TestFlight / App Store
```

`eas.json` sets `"EAS_BUILD_DISABLE_MAVEN_CACHE": "1"` on `preview` and `production` to avoid Expo internal Maven proxy timeouts on `org.jfrog.buildinfo:build-info-extractor-gradle:5.2.5`.

---

## Before Public Launch

See [STORE_LAUNCH_CHECKLIST.md](./STORE_LAUNCH_CHECKLIST.md) for clinical review, privacy/GDPR/DPDP/FTC requirements, final brand icons, and closed-beta testing guidance.

## License

MIT — see [LICENSE](./LICENSE).

## Contributors

- **Initial author:** Fajr Jan ([@faaajjjrrr](https://github.com/faaajjjrrr))
- **Contributor:** Kamran Bashir (`kamranbashirb@gmail.com`)
- **Handoff & GitHub upload instructions:** [GITHUB_HANDOFF.md](./GITHUB_HANDOFF.md)
