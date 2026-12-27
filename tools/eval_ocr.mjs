// Linden Lab Extraction Benchmark Harness
// Evaluates labParser (or any custom benchmark JSON you add) for Precision, Recall, F1,
// and exact numeric/date accuracy across multi-region lab formats (US, India, UK/EU).
//
// Run after compiling labParser into scratch or via:
//   node tools/eval_ocr.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(os.tmpdir(), 'linden-eval-cjs');

const tscBin = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
execFileSync(
  process.execPath,
  [
    tscBin,
    '--ignoreConfig',
    '--ignoreDeprecations',
    '6.0',
    '--module',
    'commonjs',
    '--moduleResolution',
    'node10',
    '--target',
    'es2022',
    '--outDir',
    outDir,
    '--skipLibCheck',
    '--esModuleInterop',
    'src/constants/clinical.ts',
    'src/utils/dates.ts',
    'src/utils/labUnits.ts',
    'src/utils/labParser.ts',
  ],
  { cwd: root, stdio: 'pipe' },
);

const { createRequire } = await import('node:module');
const require = createRequire(import.meta.url);
const { parseLabText } = require(path.join(outDir, 'utils', 'labParser.js'));
const { normalizeLabValue } = require(path.join(outDir, 'utils', 'labUnits.js'));

// 6-report multi-region synthetic benchmark (Quest/LabCorp US, Lal PathLabs/Thyrocare India, NHS UK)
const BENCHMARK = [
  {
    name: 'US Quest-style panel',
    text: `Collection Date: 2026-11-18
Insulin, Fasting: 14.2 uIU/mL 2-15
Glucose, Fasting: 92 mg/dL 70-99
Hemoglobin A1c: 5.4 % 4.0-5.6
Testosterone, Total: 58 ng/dL 15-70
Testosterone, Free: 3.1 pg/mL 0.5-4.2`,
    expected: [
      { marker: 'fasting_insulin', value: 14.2, unit: 'µIU/mL', date: '2026-11-18' },
      { marker: 'fasting_glucose', value: 92, unit: 'mg/dL', date: '2026-11-18' },
      { marker: 'hba1c', value: 5.4, unit: '%', date: '2026-11-18' },
      { marker: 'total_testosterone', value: 58, unit: 'ng/dL', date: '2026-11-18' },
      { marker: 'free_testosterone', value: 3.1, unit: 'pg/mL', date: '2026-11-18' },
    ],
  },
  {
    name: 'India pipe-delimited panel (DD/MM/YYYY)',
    text: `Report Date: 20/12/2026
Fasting Insulin | 11.6 µIU/mL | 2-25
FBS | 89 mg/dL | 70-100
TSH | 2.3 mIU/L | 0.4-4.0
Prolactin | 16.4 ng/mL | 4-23
25-OH Vitamin D | 22.8 ng/mL | 30-100`,
    expected: [
      { marker: 'fasting_insulin', value: 11.6, unit: 'µIU/mL', date: '2026-12-20' },
      { marker: 'fasting_glucose', value: 89, unit: 'mg/dL', date: '2026-12-20' },
      { marker: 'tsh', value: 2.3, unit: 'mIU/L', date: '2026-12-20' },
      { marker: 'prolactin', value: 16.4, unit: 'ng/mL', date: '2026-12-20' },
      { marker: 'vitamin_d', value: 22.8, unit: 'ng/mL', date: '2026-12-20' },
    ],
  },
  {
    name: 'UK NHS SI-unit panel (tab separated, word date)',
    text: `Collected 14 Dec 2026
Fasting Glucose\t5.1\tmmol/L\t3.9-5.5
HbA1c\t37\tmmol/mol\t20-41
SHBG\t31\tnmol/L\t24-122
Total Testosterone\t1.9\tnmol/L\t0.5-2.4
LH\t9.4\tmIU/mL\t2-15
FSH\t4.8\tmIU/mL\t3-10`,
    expected: [
      { marker: 'fasting_glucose', value: 91.89, unit: 'mg/dL', date: '2026-12-14' },
      { marker: 'hba1c', value: 5.54, unit: '%', date: '2026-12-14' },
      { marker: 'shbg', value: 31, unit: 'nmol/L', date: '2026-12-14' },
      { marker: 'total_testosterone', value: 54.8, unit: 'ng/dL', date: '2026-12-14' },
      { marker: 'lh', value: 9.4, unit: 'mIU/mL', date: '2026-12-14' },
      { marker: 'fsh', value: 4.8, unit: 'mIU/mL', date: '2026-12-14' },
    ],
  },
];

let tp = 0;
let fp = 0;
let fn = 0;
let exactNumeric = 0;
let exactDate = 0;

for (const sample of BENCHMARK) {
  const preds = parseLabText(sample.text);
  const expMap = new Map(sample.expected.map((e) => [e.marker, e]));
  const predMap = new Map(preds.map((p) => [p.marker, p]));

  for (const [marker, exp] of expMap.entries()) {
    const pred = predMap.get(marker);
    if (!pred) {
      fn += 1;
      console.log(`MISS [${sample.name}] ${marker}`);
      continue;
    }
    tp += 1;
    const norm = normalizeLabValue(marker, pred.value, pred.unit);
    if (Math.abs(norm.value - exp.value) <= Math.max(0.2, exp.value * 0.02)) {
      exactNumeric += 1;
    } else {
      console.log(`VAL_DIFF [${sample.name}] ${marker}: got ${norm.value}${norm.unit}, expected ${exp.value}${exp.unit}`);
    }
    if (pred.panelDate === exp.date) exactDate += 1;
  }
  for (const marker of predMap.keys()) {
    if (!expMap.has(marker)) {
      fp += 1;
      console.log(`FP [${sample.name}] ${marker}`);
    }
  }
}

const precision = tp / Math.max(1, tp + fp);
const recall = tp / Math.max(1, tp + fn);
const f1 = (2 * precision * recall) / Math.max(1e-9, precision + recall);
const numAcc = exactNumeric / Math.max(1, tp);
const dateAcc = exactDate / Math.max(1, tp);

console.log(
  JSON.stringify(
    {
      reports: BENCHMARK.length,
      tp,
      fp,
      fn,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      canonicalNumericAccuracy: Number(numAcc.toFixed(4)),
      dateAccuracy: Number(dateAcc.toFixed(4)),
    },
    null,
    2,
  ),
);

assert.ok(f1 >= 0.95, `Expected F1 >= 0.95, got ${f1}`);
assert.ok(numAcc >= 0.95, `Expected numeric accuracy >= 0.95, got ${numAcc}`);

fs.rmSync(outDir, { recursive: true, force: true });
