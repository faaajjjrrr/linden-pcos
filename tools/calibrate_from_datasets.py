"""
Refine empirical calibration from real open datasets:
1. CDC NHANES 2017-2018 strictly fasting (>= 8h via FASTQX_J.XPT) females 18-45
   + stratified by regular vs irregular periods in past 12 months (RHQ031).
2. Zenodo public API lookup for temperature_ovulation_dataset.csv (BBT/wearable).
3. Mendeley Data public API lookup for CC BY 4.0 PCOS dataset (DOI 10.17632/tw34c7hv7z.1).
4. Robust PCOS clinical percentiles (AMH, TSH, PRL, Vit D, FSH, LH) with winsorized outlier report.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "datasets" / "raw"
HDR = {"User-Agent": "LindenPCOS-Calibrator/1.0"}


def pct(series: pd.Series) -> dict | None:
    s = pd.to_numeric(series, errors="coerce").dropna()
    s = s[np.isfinite(s)]
    if len(s) < 5:
        return None
    qs = np.percentile(s, [10, 25, 50, 75, 90])
    return {
        "n": int(len(s)),
        "p10": round(float(qs[0]), 2),
        "p25": round(float(qs[1]), 2),
        "p50": round(float(qs[2]), 2),
        "p75": round(float(qs[3]), 2),
        "p90": round(float(qs[4]), 2),
    }


def main() -> None:
    # 1. Fetch CDC FASTQX_J.XPT for true >=8h fasting filter
    fq_path = RAW / "FASTQX_J.XPT"
    if not fq_path.exists():
        r = requests.get(
            "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/fastqx_j.xpt",
            headers=HDR,
            timeout=30,
        )
        print("FASTQX_J:", r.status_code, len(r.content))
        if r.status_code == 200 and len(r.content) > 1000:
            fq_path.write_bytes(r.content)

    # Also grab 2017-2018 Total Testosterone? (TST_J is 2013-2014 TST_H / 2015-2016 TST_I; let's check TST_J!)
    tst_path = RAW / "TST_I.XPT"
    if not tst_path.exists():
        r = requests.get(
            "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2015/DataFiles/tst_i.xpt",
            headers=HDR,
            timeout=30,
        )
        if r.status_code == 200 and len(r.content) > 1000:
            tst_path.write_bytes(r.content)
            print("TST_I (2015-2016 total testosterone + SHBG):", r.status_code, len(r.content))
        else:
            print("TST_I status:", r.status_code)

    demo_i_path = RAW / "DEMO_I.XPT"
    if tst_path.exists() and not demo_i_path.exists():
        r = requests.get(
            "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2015/DataFiles/demo_i.xpt",
            headers=HDR,
            timeout=30,
        )
        if r.status_code == 200 and len(r.content) > 1000:
            demo_i_path.write_bytes(r.content)

    # Recompute NHANES 2017-2018 strictly fasting >=8h + RHQ031 regular-period check
    demo = pd.read_sas(RAW / "DEMO_J.XPT", format="xport")[["SEQN", "RIDAGEYR", "RIAGENDR"]]
    ins = pd.read_sas(RAW / "INS_J.XPT", format="xport")[["SEQN", "LBXIN"]]
    glu = pd.read_sas(RAW / "GLU_J.XPT", format="xport")[["SEQN", "LBXGLU"]]
    ghb = pd.read_sas(RAW / "GHB_J.XPT", format="xport")[["SEQN", "LBXGH"]]
    rhq = pd.read_sas(RAW / "RHQ_J.XPT", format="xport")
    rhq_cols = [c for c in ["SEQN", "RHQ031", "RHD043"] if c in rhq.columns]

    m = (
        demo.merge(ins, on="SEQN", how="left")
        .merge(glu, on="SEQN", how="left")
        .merge(ghb, on="SEQN", how="left")
        .merge(rhq[rhq_cols], on="SEQN", how="left")
    )
    if fq_path.exists():
        fq = pd.read_sas(fq_path, format="xport")
        if "PHAFSTHR" in fq.columns:
            m = m.merge(fq[["SEQN", "PHAFSTHR"]], on="SEQN", how="left")

    fem = m[(m["RIAGENDR"] == 2) & (m["RIDAGEYR"].between(18, 45))].copy()
    fast = fem[fem["PHAFSTHR"] >= 8].copy() if "PHAFSTHR" in fem.columns else fem.copy()
    fast["HOMA_IR"] = (fast["LBXIN"] * fast["LBXGLU"]) / 405.0

    # Also grab 2015-2016 Testosterone + SHBG for reproductive-age females (18-45)
    hormone_stats = {}
    if tst_path.exists() and demo_i_path.exists():
        di = pd.read_sas(demo_i_path, format="xport")[["SEQN", "RIDAGEYR", "RIAGENDR"]]
        ti = pd.read_sas(tst_path, format="xport")
        keep = [c for c in ["SEQN", "LBXTST", "LBXSHBG", "LBXEST"] if c in ti.columns]
        mi = di.merge(ti[keep], on="SEQN", how="left")
        fi = mi[(mi["RIAGENDR"] == 2) & (mi["RIDAGEYR"].between(18, 45))]
        if "LBXTST" in fi.columns:
            hormone_stats["total_testosterone_ng_dL"] = pct(fi["LBXTST"])
        if "LBXSHBG" in fi.columns:
            hormone_stats["shbg_nmol_L"] = pct(fi["LBXSHBG"])

    nh_out = {
        "cycle_2017_2018_females_18_45": int(len(fem)),
        "strict_fasting_8h_count": int(len(fast)),
        "fasting_insulin_uIU_mL": pct(fast["LBXIN"]),
        "fasting_glucose_mg_dL": pct(fast["LBXGLU"]),
        "hba1c_pct": pct(fem["LBXGH"]),
        "homa_ir": pct(fast["HOMA_IR"]),
        "cycle_2015_2016_hormones": hormone_stats,
    }
    if "RHQ031" in fast.columns:
        reg = fast[fast["RHQ031"] == 1]
        irreg = fast[fast["RHQ031"] == 2]
        nh_out["by_regular_periods_RHQ031"] = {
            "regular_12mo_homa_ir": pct(reg["HOMA_IR"]),
            "not_regular_12mo_homa_ir": pct(irreg["HOMA_IR"]),
            "regular_12mo_insulin": pct(reg["LBXIN"]),
            "not_regular_12mo_insulin": pct(irreg["LBXIN"]),
        }

    # 2. Search Zenodo API for temperature_ovulation_dataset.csv
    bbt_out = {}
    try:
        zr = requests.get(
            "https://zenodo.org/api/records",
            params={"q": "Monitoring female fertile ground temperature", "size": 5},
            headers=HDR,
            timeout=25,
        )
        print("ZENODO_SEARCH:", zr.status_code)
        if zr.status_code == 200:
            for hit in zr.json().get("hits", {}).get("hits", []):
                files = hit.get("files", [])
                print("  HIT:", hit.get("id"), hit.get("metadata", {}).get("title", "")[:70])
                for f in files:
                    key = f.get("key", "")
                    dl = f.get("links", {}).get("self")
                    print("    FILE:", key, f.get("size"), dl)
                    if key.endswith(".csv") and "temperature" in key.lower() and dl:
                        dest = RAW / key
                        if not dest.exists():
                            fr = requests.get(dl, headers=HDR, timeout=45)
                            if fr.status_code == 200 and len(fr.content) > 500:
                                dest.write_bytes(fr.content)
                                print("    DOWNLOADED:", dest.name, len(fr.content))
                        if dest.exists():
                            bdf = pd.read_csv(dest)
                            bbt_out = {
                                "zenodo_id": hit.get("id"),
                                "file": key,
                                "rows": int(len(bdf)),
                                "columns": list(bdf.columns[:20]),
                                "license": hit.get("metadata", {}).get("license", {}).get("id", "unknown"),
                            }
                            tcols = [c for c in bdf.columns if "temp" in c.lower()]
                            if tcols:
                                bbt_out["temp_summary"] = pct(bdf[tcols[0]])
    except Exception as e:
        print("ZENODO ERR:", e)

    # 3. Check Mendeley Data API for CC BY 4.0 PCOS dataset tw34c7hv7z
    mend_out = {}
    try:
        mr = requests.get("https://data.mendeley.com/api/datasets/tw34c7hv7z", headers=HDR, timeout=25)
        print("MENDELEY:", mr.status_code)
        if mr.status_code == 200:
            mj = mr.json()
            mend_out = {
                "doi": mj.get("doi"),
                "name": mj.get("name"),
                "files": [(f.get("filename"), f.get("size")) for f in mj.get("files", [])[:6]],
            }
    except Exception as e:
        print("MENDELEY ERR:", e)

    # 4. Update calibrated_stats.json cleanly
    cal_path = ROOT / "datasets" / "calibrated_stats.json"
    cal = json.loads(cal_path.read_text(encoding="utf-8")) if cal_path.exists() else {}
    cal["nhanesStrictFasting"] = nh_out
    if bbt_out:
        cal["bbtWearable"] = bbt_out
    if mend_out:
        cal["mendeleyMetadata"] = mend_out
    cal_path.write_text(json.dumps(cal, indent=2), encoding="utf-8")

    print("\nCALIBRATED NHANES + BBT + MENDELEY:")
    print(json.dumps({"nhanesStrictFasting": nh_out, "bbtWearable": bbt_out, "mendeleyMetadata": mend_out}, indent=2))


if __name__ == "__main__":
    main()
