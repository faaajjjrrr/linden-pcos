# Contributing to Linden

Thank you for helping improve Linden! Because this is a health-tracking companion for people with PCOS, clarity, privacy, and honest framing matter as much as code quality.

## Development Workflow

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run the app:
   ```bash
   npx expo start
   ```
3. Before opening a pull request, run:
   ```bash
   npx tsc --noEmit
   node tools/eval_ocr.mjs
   npx expo export --platform web --output-dir dist-web
   ```

## Guidelines

- **Privacy first:** Never commit `.env`, API keys, keystores, real patient data, or `datasets/raw/`. Keep core logging and exports working 100% offline.
- **Medical honesty:** Frame cycle/ovulation/symptom forecasts as probabilistic self-tracking estimates—never as diagnoses, guaranteed dates, or contraception.
- **Tone:** Keep copy calm, warm, and body-neutral (weight and TTC stay opt-in/hidden by default).
- **Attribution:** When collaborating on commits, include:
  ```text
  Co-authored-by: Name <email@example.com>
  ```

## Pre-Launch Review

See [STORE_LAUNCH_CHECKLIST.md](./STORE_LAUNCH_CHECKLIST.md) before publishing publicly.
