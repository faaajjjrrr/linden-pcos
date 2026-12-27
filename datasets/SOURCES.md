# Linden — Open Dataset Sources & Licenses

Raw third-party datasets download into `datasets/raw/` (gitignored) via `python tools/fetch_datasets.py`. Always verify upstream repository licenses before commercial redistribution.

## 1. CDC NHANES (Public Domain — U.S. Government Work)
- **Portal:** https://wwwn.cdc.gov/nchs/nhanes/search/datapage.aspx
- **Downloaded 2017–2018 (`_J`) & 2015–2016 (`_I`) files:**
  - `DEMO_J.XPT`, `DEMO_I.XPT` — Demographics (`SEQN`, `RIDAGEYR`, `RIAGENDR`)
  - `FASTQX_J.XPT` — Strict fasting duration filter (`PHAFSTHR >= 8` hours)
  - `INS_J.XPT` — Fasting Insulin (`LBXIN`, µIU/mL)
  - `GLU_J.XPT` — Fasting Glucose (`LBXGLU`, mg/dL)
  - `GHB_J.XPT` — Glycohemoglobin / HbA1c (`LBXGH`, %)
  - `RHQ_J.XPT` — Reproductive Health Questionnaire (`RHQ031`)
  - `TST_I.XPT` — Total Testosterone (`LBXTST`, ng/dL) & SHBG (`LBXSHBG`, nmol/L)
- **Use in Linden:** Real reproductive-age female (18–45) population benchmarks (`P10–P90`) embedded in `src/constants/populationBenchmarks.ts` and displayed inside `LabsScreen`.

## 2. Continuous Body Temperature & Ovulation Dataset (Zenodo Record `20160611`, `CC-BY-4.0`)
- **Study:** *Monitoring female fertile ground: a pilot study of continuous body temperature measurement using a skin wearable device and machine learning integration*
- **Direct API:** https://zenodo.org/api/records/20160611/files/temperature_ovulation_dataset.csv/content
- **Downloaded:** `temperature_ovulation_dataset.csv` (`39,707` rows, `59` labeled subjects, `CC-BY-4.0`)
- **Empirical finding:** Skin/wearable median follicular→luteal shift = `+0.05 °C` (positive in `84.7%` of cycles; SD `0.069–0.085 °C`), stored separately from oral waking BBT (`~+0.3 °C`) in `src/constants/populationBenchmarks.ts`.

## 3. PCOS Clinical Dataset (Open Research Mirrors)
- **Mendeley Data (CC BY 4.0):** https://data.mendeley.com/datasets/tw34c7hv7z/1 (`DOI: 10.17632/tw34c7hv7z.1` — clinical, hormonal, metabolic parameters + controls)
- **GitHub Mirror (Kerala PCOS clinical table, 541 patients):** https://github.com/ranilakshmi/PCOS-Prediction (`PCOS_data_without_infertility.xlsx`)
- **Use in Linden:** Prototyping cycle-length `log-normal` priors (`μ_0`, `σ_0`) and testing PCOS vs. control hormonal ranges. *(Too small/regional for standalone clinical diagnosis claims—always validate on diverse multi-center cohorts before clinical deployment.)*

## 4. Clinical Terminology & Evidence Guidelines
- **International Evidence-based Guideline for the Assessment and Management of PCOS (2023):** https://www.monash.edu/medicine/mchri/pcos/guideline
- **LOINC (Free Standard Codes):** https://loinc.org
