"""
Download real, open-access public datasets for Linden PCOS Companion
into datasets/raw/ (gitignored) and compute empirical calibration stats
into datasets/calibrated_stats.json.
"""

from __future__ import annotations

import json
import math
import zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

import numpy as np
import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "datasets" / "raw"
RAW.mkdir(parents=True, exist_ok=True)
OUT_JSON = ROOT / "datasets" / "calibrated_stats.json"

HEADERS = {"User-Agent": "LindenPCOS-DatasetFetcher/1.0 (+research-calibration)"}


def download_first(urls: list[str], dest: Path, min_bytes: int = 500) -> bool:
    for url in urls:
        try:
            r = requests.get(url, headers=HEADERS, timeout=45, allow_redirects=True)
            if r.status_code == 200 and len(r.content) >= min_bytes:
                ctype = (r.headers.get("Content-Type") or "").lower()
                if "text/html" in ctype and not dest.name.endswith(".html"):
                    continue
                dest.write_bytes(r.content)
                print(f"OK   {dest.name:40s} {len(r.content):>10,} bytes  <- {url}")
                return True
            print(f"SKIP {dest.name:40s} status={r.status_code} len={len(r.content)} <- {url}")
        except Exception as e:
            print(f"ERR  {dest.name:40s} {e} <- {url}")
    return False


def percentiles(series: pd.Series) -> dict | None:
    s = pd.to_numeric(series, errors="coerce").dropna()
    s = s[np.isfinite(s)]
    if len(s) < 5:
        return None
    qs = np.percentile(s, [10, 25, 50, 75, 90])
    return {
        "n": int(len(s)),
        "mean": round(float(s.mean()), 3),
        "sd": round(float(s.std(ddof=1)), 3),
        "p10": round(float(qs[0]), 3),
        "p25": round(float(qs[1]), 3),
        "p50": round(float(qs[2]), 3),
        "p75": round(float(qs[3]), 3),
        "p90": round(float(qs[4]), 3),
    }


def read_xlsx_sheet_stdlib(path: Path, sheet_index: int = 1) -> pd.DataFrame:
    """Parse an .xlsx sheet without requiring openpyxl."""
    ns = {"a": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(path, "r") as z:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            sroot = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in sroot.findall("a:si", ns):
                txt = "".join(t.text or "" for t in si.findall(".//a:t", ns))
                shared.append(txt)

        sheet_name = f"xl/worksheets/sheet{sheet_index}.xml"
        if sheet_name not in z.namelist():
            sheets = sorted(n for n in z.namelist() if n.startswith("xl/worksheets/sheet"))
            sheet_name = sheets[-1]
        root = ET.fromstring(z.read(sheet_name))

        def col_idx(cell_ref: str) -> int:
            letters = "".join(ch for ch in cell_ref if ch.isalpha())
            idx = 0
            for ch in letters:
                idx = idx * 26 + (ord(ch.upper()) - ord("A") + 1)
            return idx - 1

        rows: list[list[str]] = []
        max_col = 0
        for row_el in root.findall(".//a:sheetData/a:row", ns):
            row_map: dict[int, str] = {}
            for c_el in row_el.findall("a:c", ns):
                ref = c_el.attrib.get("r", "A1")
                ci = col_idx(ref)
                max_col = max(max_col, ci + 1)
                t = c_el.attrib.get("t", "")
                v_el = c_el.find("a:v", ns)
                if v_el is None or v_el.text is None:
                    row_map[ci] = ""
                elif t == "s":
                    row_map[ci] = shared[int(v_el.text)]
                else:
                    row_map[ci] = v_el.text
            if row_map:
                rows.append([row_map.get(i, "") for i in range(max_col)])

        if not rows:
            return pd.DataFrame()
        padded = [r + [""] * (max_col - len(r)) for r in rows]
        header = [str(h).strip() for h in padded[0]]
        return pd.DataFrame(padded[1:], columns=header)


def fetch_github_repo_files(owner_repo: str) -> list[dict]:
    try:
        r = requests.get(
            f"https://api.github.com/repos/{owner_repo}/git/trees/HEAD?recursive=1",
            headers=HEADERS,
            timeout=25,
        )
        if r.status_code == 200:
            return r.json().get("tree", [])
    except Exception as e:
        print(f"WARN github tree {owner_repo}: {e}")
    return []


def main() -> None:
    report: dict = {"sources": {}, "nhanes": {}, "pcosClinical": {}, "bbtWearable": {}}

    # 1. CDC NHANES 2017-2018 (_J) — Public Domain
    nhanes_files = ["DEMO_J.XPT", "INS_J.XPT", "GLU_J.XPT", "GHB_J.XPT", "RHQ_J.XPT"]
    nhanes_ok: dict[str, Path] = {}
    for fname in nhanes_files:
        lower = fname.lower()
        dest = RAW / fname
        if dest.exists() and dest.stat().st_size > 1000:
            nhanes_ok[fname] = dest
            continue
        ok = download_first(
            [
                f"https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/{lower}",
                f"https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/{fname}",
                f"https://wwwn.cdc.gov/Nchs/Nhanes/2017-2018/{fname}",
            ],
            dest,
        )
        if ok:
            nhanes_ok[fname] = dest

    if "DEMO_J.XPT" in nhanes_ok:
        demo = pd.read_sas(nhanes_ok["DEMO_J.XPT"], format="xport")
        merged = demo[["SEQN", "RIDAGEYR", "RIAGENDR"]].copy()
        for key, col in [("INS_J.XPT", "LBXIN"), ("GLU_J.XPT", "LBXGLU"), ("GHB_J.XPT", "LBXGH")]:
            if key in nhanes_ok:
                df = pd.read_sas(nhanes_ok[key], format="xport")
                if col in df.columns:
                    merged = merged.merge(df[["SEQN", col]], on="SEQN", how="left")
        if "RHQ_J.XPT" in nhanes_ok:
            rhq = pd.read_sas(nhanes_ok["RHQ_J.XPT"], format="xport")
            keep = [c for c in ["SEQN", "RHQ031", "RHQ010", "RHQ060", "RHQ131"] if c in rhq.columns]
            merged = merged.merge(rhq[keep], on="SEQN", how="left")

        # Reproductive-age females (RIAGENDR == 2, age 18-45)
        fem = merged[(merged["RIAGENDR"] == 2) & (merged["RIDAGEYR"].between(18, 45))].copy()
        if "LBXIN" in fem.columns and "LBXGLU" in fem.columns:
            fem["HOMA_IR"] = (fem["LBXIN"] * fem["LBXGLU"]) / 405.0
        nh_stats: dict = {"female_18_45_count": int(len(fem))}
        for col, label in [
            ("LBXIN", "fasting_insulin_uIU_mL"),
            ("LBXGLU", "fasting_glucose_mg_dL"),
            ("LBXGH", "hba1c_pct"),
            ("HOMA_IR", "homa_ir"),
        ]:
            if col in fem.columns:
                nh_stats[label] = percentiles(fem[col])
        report["nhanes"] = nh_stats
        report["sources"]["nhanes_2017_2018"] = {
            "license": "Public Domain (U.S. CDC)",
            "files": sorted(nhanes_ok.keys()),
        }

    # 2. PCOS Clinical Dataset (open GitHub mirror + Mendeley API metadata check)
    pcos_dest = RAW / "PCOS_data_without_infertility.xlsx"
    if not pcos_dest.exists():
        tree = fetch_github_repo_files("ranilakshmi/PCOS-Prediction")
        target = [t["path"] for t in tree if t["path"].lower().endswith((".xlsx", ".csv")) and "pcos" in t["path"].lower()]
        urls = [
            f"https://raw.githubusercontent.com/ranilakshmi/PCOS-Prediction/HEAD/{p}"
            for p in target
        ] + [
            "https://raw.githubusercontent.com/ranilakshmi/PCOS-Prediction/main/PCOS_data_without_infertility.xlsx",
            "https://raw.githubusercontent.com/ranilakshmi/PCOS-Prediction/master/PCOS_data_without_infertility.xlsx",
        ]
        download_first(urls, pcos_dest, min_bytes=5000)

    if pcos_dest.exists():
        try:
            df = read_xlsx_sheet_stdlib(pcos_dest, sheet_index=2)
            if df.empty or len(df.columns) < 5:
                df = read_xlsx_sheet_stdlib(pcos_dest, sheet_index=1)
            df.columns = [c.strip() for c in df.columns]
            pcos_col = next((c for c in df.columns if "PCOS" in c and "Y/N" in c), None)
            if pcos_col:
                df[pcos_col] = pd.to_numeric(df[pcos_col], errors="coerce")
                pos = df[df[pcos_col] == 1]
                neg = df[df[pcos_col] == 0]
                pcos_stats: dict = {
                    "total_rows": int(len(df)),
                    "pcos_positive_rows": int(len(pos)),
                    "control_rows": int(len(neg)),
                    "columns_sample": list(df.columns[:20]),
                }
                for key_sub, out_name in [
                    ("Cycle length", "cycle_length_days"),
                    ("FSH(mIU/mL)", "fsh_mIU_mL"),
                    ("LH(mIU/mL)", "lh_mIU_mL"),
                    ("AMH(ng/mL)", "amh_ng_mL"),
                    ("TSH (mIU/L)", "tsh_mIU_L"),
                    ("PRL(ng/mL)", "prolactin_ng_mL"),
                    ("Vit D3", "vitamin_d_ng_mL"),
                ]:
                    col = next((c for c in df.columns if key_sub.lower() in c.lower()), None)
                    if col:
                        pcos_stats[f"pcos_{out_name}"] = percentiles(pos[col])
                        pcos_stats[f"control_{out_name}"] = percentiles(neg[col])

                # Also compute log-normal parameters for cycle_length in PCOS positive rows
                cyc_col = next((c for c in df.columns if "cycle length" in c.lower()), None)
                if cyc_col:
                    # Note: Kerala dataset encodes cycle length in days (some rows are 2-12 months? Check max!)
                    raw_cyc = pd.to_numeric(pos[cyc_col], errors="coerce").dropna()
                    pcos_stats["cycle_length_raw_note"] = (
                        "Verify units before using directly as Bayesian prior—some public Kerala mirrors store integer days while others hold truncated/month-encoded values."
                    )
                    if len(raw_cyc) > 10 and raw_cyc.median() >= 15:
                        logs = np.log(raw_cyc[raw_cyc > 0])
                        pcos_stats["pcos_cycle_log_mu"] = round(float(logs.mean()), 4)
                        pcos_stats["pcos_cycle_log_sd"] = round(float(logs.std(ddof=1)), 4)

                report["pcosClinical"] = pcos_stats
                report["sources"]["pcos_clinical_kerala_mirror"] = {
                    "url": "https://github.com/ranilakshmi/PCOS-Prediction",
                    "rows": int(len(df)),
                }
        except Exception as e:
            print(f"WARN parsing PCOS xlsx: {e}")

    # 3. Continuous Body Temperature & Ovulation CSV (open GitHub/Zenodo study)
    bbt_dest = RAW / "temperature_ovulation_dataset.csv"
    if not bbt_dest.exists():
        repo = "nach00gar/Monitoring-female-fertile-ground-temperature-measurement-using-a-skin-wearable-and-ML-integration"
        tree = fetch_github_repo_files(repo)
        csv_paths = [t["path"] for t in tree if t["path"].lower().endswith(".csv")]
        print("BBT repo CSVs:", csv_paths[:10])
        urls = [
            f"https://raw.githubusercontent.com/{repo}/HEAD/{p}"
            for p in csv_paths
            if "temp" in p.lower() or "ovul" in p.lower()
        ]
        download_first(urls, bbt_dest, min_bytes=500)

    if bbt_dest.exists():
        try:
            bdf = pd.read_csv(bbt_dest)
            bstats: dict = {
                "rows": int(len(bdf)),
                "columns": list(bdf.columns[:25]),
            }
            temp_cols = [c for c in bdf.columns if "temp" in c.lower() or "bbt" in c.lower()]
            if temp_cols:
                bstats["temp_summary"] = percentiles(bdf[temp_cols[0]])
            report["bbtWearable"] = bstats
            report["sources"]["bbt_ovulation_github"] = {
                "repo": "nach00gar/Monitoring-female-fertile-ground-temperature-measurement-using-a-skin-wearable-and-ML-integration",
                "rows": int(len(bdf)),
            }
        except Exception as e:
            print(f"WARN parsing BBT csv: {e}")

    OUT_JSON.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\nSaved calibrated summary -> {OUT_JSON}")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
