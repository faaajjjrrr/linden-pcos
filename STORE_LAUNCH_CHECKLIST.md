# Linden — Public Launch Checklist (iOS, Android & Web)

Publishing a health app for women carries higher trust, privacy, and medical-accuracy responsibilities than a typical consumer app. Complete each step below before submitting publicly.

## 1. Clinical & Safety Sign-Off
- [ ] Have **1–2 OB-GYNs, endocrinologists, or registered PCOS dietitians** review:
  - Symptom wording and non-shaming tone (`src/constants/clinical.ts`)
  - Generic lab reference ranges and unit conversions (`src/utils/labUnits.ts`)
  - The 90+ day amenorrhea prompt (`src/utils/cycleEngine.ts`)
  - The observational BBT `3-over-6` disclaimer (`src/utils/bbtEngine.ts`)
  - The 1-page Doctor-Visit PDF layout (`src/utils/exports.ts`)
- [ ] Keep positioning strictly in **wellness / self-tracking / clinical communication**—never claim to diagnose PCOS, recommend medication doses, or prevent pregnancy (avoids FDA / CE SaMD classification).

## 2. Security & Zero-Exposed-Secrets Backend
- [ ] Create a production **Supabase** project and run `supabase/schema.sql` (verifies RLS is enabled on all tables).
- [ ] Deploy the server-side Vision OCR proxy so **no AI API key ever ships inside the mobile app**:
  ```bash
  supabase secrets set GEMINI_API_KEY=<your-server-key>
  supabase functions deploy lab-ocr
  ```
- [ ] Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in EAS Secrets / `.env` (leave client Vision OCR keys blank in production builds).
- [ ] Optional upgrade before v1.1: migrate local `AsyncStorage` to hardware-key-backed encrypted SQLite (`SQLCipher` + `expo-secure-store`) if you want full disk-level encryption on top of OS device encryption.

## 3. Privacy & Legal Compliance
- [ ] Host public URLs for **Privacy Policy**, **Terms of Use**, and **Support / Account Deletion** (mirror the in-app Legal modal in `src/components/LegalModal.tsx`).
- [ ] Cover regional health-data expectations:
  - **India (DPDP Act):** clear purpose notice, explicit consent, one-tap export & erasure.
  - **EU/UK (GDPR):** Art. 9 sensitive health data explicit consent, data portability (JSON/CSV), right to erasure.
  - **US (FTC Health Breach Notification Rule & state privacy laws e.g. Washington My Health My Data Act):** zero ad-SDK transmission of reproductive health data.
- [ ] Verify zero third-party ad/analytics SDKs are bundled before release.

## 4. App Store & Google Play Review Readiness
- [ ] **Apple App Store:**
  - Complete App Privacy "Nutrition Label" (Health & Fitness / Sensitive Info — *not* used for tracking).
  - Review **Guideline 1.4.1 (Medical Apps)** — include medical disclaimer and link to clinical sources (e.g., International Evidence-based Guideline for PCOS).
  - Replace starter icons/splash images in `assets/` with final Linden brand artwork.
  - Run `npx eas build --platform ios --profile production` and submit to **TestFlight** first.
- [ ] **Google Play Store:**
  - Complete **Health Apps Declaration** and **Data Safety Form** (declare local-first storage, encrypted transit, in-app deletion).
  - Provide a clear in-app + web deletion flow (already built into Settings).
  - Run `npx eas build --platform android --profile preview` for beta APK, then `--profile production` (AAB) for Play Console.

## 5. Closed Beta Before Public Launch
- [ ] Recruit **30–50 people with PCOS** (different presentations: irregular cycles, insulin resistance, post-pill, TTC, lean PCOS) for at least **4 weeks**.
- [ ] Measure 4 core signals (without logging raw symptom content externally):
  1. Median daily check-in time (`< 30s`)
  2. Day-7 & Day-30 active check-in retention
  3. % exporting a Doctor-Visit PDF ahead of an appointment
  4. Qualitative feedback on tone, missed-day guilt, and lab import accuracy
