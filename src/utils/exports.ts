import { BRAND } from '../constants/brand';
import {
  computeHomaIR,
  LAB_MARKER_MAP,
  SYMPTOM_CATALOG,
} from '../constants/clinical';
import { LOINC_MAP } from '../constants/loinc';
import { AppState, LabMarkerKey, LabResult } from '../types/models';
import { computeCycleSummary } from './cycleEngine';
import { computeBayesianCycleForecast } from './cycleForecast';
import { formatDateRange } from './predictionEngine';
import { addDays, formatMonthDayYear, getTodayIso } from './dates';
import {
  computeProtocolAdherence,
  computeSymptomStats,
  getLogsInWindow,
} from './insightsEngine';
import { normalizeLabResult, normalizeLabValue } from './labUnits';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(value: unknown): string {
  const s = String(value ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function buildJsonExport(state: AppState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: BRAND.name,
      schemaVersion: state.schemaVersion,
      data: {
        ...state,
        // Never export PIN hash/salt unnecessarily
        preferences: {
          ...state.preferences,
          pinHash: null,
          pinSalt: null,
        },
      },
    },
    null,
    2,
  );
}

export function buildDailyLogsCsv(state: AppState): string {
  const symptomKeys = SYMPTOM_CATALOG.map((s) => s.key);
  const headers = [
    'date',
    'flow',
    'energy_1_5',
    'mood_1_5',
    'sleep_hours',
    'sleep_quality_1_5',
    'stress_1_5',
    'movement',
    'meal_patterns',
    'protocols_taken',
    ...(state.preferences.hideWeight ? [] : ['weight', 'weight_unit']),
    ...symptomKeys.map((k) => `symptom_${k}_0_3`),
    'note',
  ];

  const dates = Array.from(
    new Set([...Object.keys(state.dailyLogs), ...Object.keys(state.cycleEvents)]),
  ).sort();

  const rows = [headers.map(csvCell).join(',')];

  for (const date of dates) {
    const log = state.dailyLogs[date];
    const ev = state.cycleEvents[date];
    const protoNames = (log?.protocolsTaken ?? [])
      .map((id) => state.protocols.find((p) => p.id === id)?.name ?? id)
      .join('; ');

    const row: (string | number)[] = [
      date,
      ev?.flow ?? 'none',
      log?.energy ?? '',
      log?.mood ?? '',
      log?.sleepHours ?? '',
      log?.sleepQuality ?? '',
      log?.stress ?? '',
      (log?.movement ?? []).join('; '),
      (log?.mealPatterns ?? []).join('; '),
      protoNames,
      ...(state.preferences.hideWeight
        ? []
        : [log?.weight ?? '', log?.weightUnit ?? '']),
      ...symptomKeys.map((k) => log?.symptoms[k] ?? ''),
      log?.note ?? '',
    ];
    rows.push(row.map(csvCell).join(','));
  }

  return rows.join('\n');
}

function getLatestAndPreviousLabs(
  labResults: LabResult[],
): {
  marker: LabMarkerKey;
  latest: LabResult;
  previous: LabResult | null;
}[] {
  const grouped = new Map<LabMarkerKey, LabResult[]>();
  for (const r of labResults) {
    const list = grouped.get(r.marker) ?? [];
    list.push(r);
    grouped.set(r.marker, list);
  }
  const rows: {
    marker: LabMarkerKey;
    latest: LabResult;
    previous: LabResult | null;
  }[] = [];

  for (const [marker, list] of grouped.entries()) {
    const sorted = [...list]
      .map((r) => normalizeLabResult(r))
      .sort((a, b) => b.panelDate.localeCompare(a.panelDate));
    rows.push({
      marker,
      latest: sorted[0],
      previous: sorted[1] ?? null,
    });
  }
  return rows.sort((a, b) => a.marker.localeCompare(b.marker));
}

export function getComputedLabPairs(labResults: LabResult[]) {
  const byDate = new Map<string, Partial<Record<LabMarkerKey, LabResult>>>();
  for (const r of labResults) {
    const bucket = byDate.get(r.panelDate) ?? {};
    bucket[r.marker] = r;
    byDate.set(r.panelDate, bucket);
  }
  const dates = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));

  let homaIR: { value: number; date: string } | null = null;
  let lhFsh: { value: number; date: string; lh: number; fsh: number } | null = null;

  for (const d of dates) {
    const b = byDate.get(d)!;
    if (!homaIR && b.fasting_insulin && b.fasting_glucose) {
      const ins = normalizeLabValue(
        'fasting_insulin',
        b.fasting_insulin.value,
        b.fasting_insulin.unit,
      );
      const glu = normalizeLabValue(
        'fasting_glucose',
        b.fasting_glucose.value,
        b.fasting_glucose.unit,
      );
      const h = computeHomaIR(ins.value, glu.value, glu.unit);
      if (h !== null) homaIR = { value: h, date: d };
    }
    if (!lhFsh && b.lh && b.fsh && b.fsh.value > 0) {
      lhFsh = {
        value: Number((b.lh.value / b.fsh.value).toFixed(2)),
        date: d,
        lh: b.lh.value,
        fsh: b.fsh.value,
      };
    }
  }

  return { homaIR, lhFsh };
}

export function buildDoctorReportHtml(
  state: AppState,
  windowDays: 90 | 180 | 365 = 90,
): string {
  const today = getTodayIso();
  const cycle = computeCycleSummary(state.cycleEvents, today);
  const forecast = computeBayesianCycleForecast(cycle.completedCycles, cycle.currentCycleDay);
  const curDay = cycle.currentCycleDay ?? 1;
  const dateOfDay = (d: number) => addDays(today, Math.max(0, d - curDay));
  const predWindow50Dates: [string, string] | null = cycle.currentCycleDay
    ? [dateOfDay(forecast.window50[0]), dateOfDay(forecast.window50[1])]
    : null;
  const logs = getLogsInWindow(state.dailyLogs, windowDays, today);
  const symptomStats = computeSymptomStats(state.dailyLogs, windowDays).slice(0, 6);
  const labRows = getLatestAndPreviousLabs(state.labResults);
  const derived = getComputedLabPairs(state.labResults);
  const activeProtos = state.protocols.filter((p) => p.active);
  const questions = state.preferences.doctorQuestions
    .map((q) => q.trim())
    .filter(Boolean);

  const cycleRowsHtml = cycle.completedCycles
    .slice(-6)
    .reverse()
    .map(
      (c) => `
        <tr>
          <td>${esc(formatMonthDayYear(c.startDate))}</td>
          <td>${esc(c.endDate ? formatMonthDayYear(c.endDate) : 'Ongoing')}</td>
          <td><strong>${esc(c.lengthDays)} days</strong></td>
          <td>${esc(c.bleedDays)} days</td>
        </tr>`,
    )
    .join('');

  const symptomRowsHtml = symptomStats.length
    ? symptomStats
        .map(
          (s) => `
        <div class="bar-row">
          <div class="bar-label">${esc(s.label)}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.max(6, s.pctOfLogs)}%"></div></div>
          <div class="bar-val">${esc(s.daysLogged)}d (${esc(s.pctOfLogs)}%) · avg ${esc(s.avgSeverity)}/3</div>
        </div>`,
        )
        .join('')
    : '<p class="muted">No symptoms logged in this window.</p>';

  const protoRowsHtml = activeProtos.length
    ? activeProtos
        .map((p) => {
          const adh = computeProtocolAdherence(state.dailyLogs, p, Math.min(windowDays, 90));
          return `
        <tr>
          <td><strong>${esc(p.name)}</strong><div class="tiny">${esc(p.category)}</div></td>
          <td>${esc(p.dosageNote || '—')}</td>
          <td>${esc(formatMonthDayYear(p.startDate))}</td>
          <td>${adh.possible > 0 ? `${esc(adh.pct)}% (${esc(adh.taken)}/${esc(adh.possible)}d)` : '—'}</td>
        </tr>`;
        })
        .join('')
    : '<tr><td colspan="4" class="muted">No active medications, supplements, or habits listed.</td></tr>';

  const labRowsHtml = labRows.length
    ? labRows
        .map(({ marker, latest, previous }) => {
          const def = LAB_MARKER_MAP[marker];
          const delta = previous ? Number((latest.value - previous.value).toFixed(2)) : null;
          const deltaStr =
            delta === null
              ? '—'
              : `${delta > 0 ? '+' : ''}${delta} ${esc(latest.unit)}`;
          const refText =
            latest.refMin !== undefined && latest.refMax !== undefined
              ? `${latest.refMin}–${latest.refMax}`
              : def.typicalMin !== undefined && def.typicalMax !== undefined
                ? `${def.typicalMin}–${def.typicalMax}*`
                : '—';
          return `
        <tr>
          <td><strong>${esc(def.label)}</strong><div class="tiny">LOINC ${esc(LOINC_MAP[marker].code)}</div></td>
          <td>${esc(latest.value)} ${esc(latest.unit)}<div class="tiny">${esc(formatMonthDayYear(latest.panelDate))}</div></td>
          <td>${previous ? `${esc(previous.value)} ${esc(previous.unit)}<div class="tiny">${esc(formatMonthDayYear(previous.panelDate))}</div>` : '—'}</td>
          <td>${deltaStr}</td>
          <td class="muted">${esc(refText)}</td>
        </tr>`;
        })
        .join('')
    : '<tr><td colspan="5" class="muted">No laboratory values entered yet.</td></tr>';

  const questionsHtml = questions.length
    ? `<ol class="questions">${questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>`
    : '<p class="muted">Add up to 3 appointment questions in Linden before exporting.</p>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(BRAND.name)} · Clinical Visit Summary</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #222823;
    background: #ffffff;
    margin: 0;
    padding: 28px 34px;
    font-size: 12px;
    line-height: 1.45;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: 2px solid #4F6F5B;
    padding-bottom: 12px;
    margin-bottom: 18px;
  }
  .brand { font-size: 22px; font-weight: 600; color: #3A5444; letter-spacing: -0.02em; }
  .subtitle { font-size: 11px; color: #727C73; margin-top: 2px; }
  .meta { text-align: right; font-size: 11px; color: #4A544C; }
  .kpis {
    display: flex;
    gap: 10px;
    margin-bottom: 18px;
  }
  .kpi {
    flex: 1;
    border: 1px solid #E6E0D6;
    background: #FBF8F3;
    border-radius: 10px;
    padding: 10px 12px;
  }
  .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #727C73; }
  .kpi-val { font-size: 17px; font-weight: 700; color: #222823; margin-top: 2px; }
  h2 {
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: #4F6F5B;
    margin: 18px 0 8px;
    border-bottom: 1px solid #E6E0D6;
    padding-bottom: 4px;
  }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  th {
    text-align: left;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #727C73;
    padding: 5px 6px;
    border-bottom: 1px solid #D5CEC2;
  }
  td {
    padding: 6px;
    border-bottom: 1px solid #EFEAE0;
    vertical-align: top;
  }
  .tiny { font-size: 10px; color: #727C73; }
  .muted { color: #727C73; }
  .bar-row { display: flex; align-items: center; gap: 10px; margin: 5px 0; }
  .bar-label { width: 118px; font-weight: 500; }
  .bar-track { flex: 1; height: 8px; background: #EFEAE0; border-radius: 99px; overflow: hidden; }
  .bar-fill { height: 100%; background: #4F6F5B; border-radius: 99px; }
  .bar-val { width: 140px; text-align: right; font-size: 11px; color: #4A544C; }
  .note-box {
    background: #F6E6E0;
    border: 1px solid #E4C1B6;
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 11px;
    color: #5E3428;
    margin: 10px 0;
  }
  .derived-row { display: flex; gap: 14px; margin-bottom: 8px; font-size: 11px; }
  .questions { margin: 6px 0 0 18px; padding: 0; }
  .questions li { margin-bottom: 4px; font-weight: 500; }
  .footer {
    margin-top: 22px;
    padding-top: 10px;
    border-top: 1px solid #E6E0D6;
    font-size: 10px;
    color: #727C73;
  }
  @media print {
    body { padding: 14px 18px; }
  }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${esc(BRAND.name)} · Appointment Summary</div>
      <div class="subtitle">Patient-prepared PCOS log (${esc(windowDays)}-day review window)</div>
    </div>
    <div class="meta">
      <div><strong>${esc(state.preferences.displayName || 'Patient')}</strong></div>
      <div>Generated ${esc(formatMonthDayYear(today))}</div>
      <div>${esc(logs.length)} daily check-ins recorded</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Current Cycle Day</div>
      <div class="kpi-val">${cycle.currentCycleDay ? `Day ${esc(cycle.currentCycleDay)}` : '—'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Observed Range</div>
      <div class="kpi-val">${cycle.minLength !== null && cycle.maxLength !== null ? `${esc(cycle.minLength)}–${esc(cycle.maxLength)}d` : '—'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Median Cycle</div>
      <div class="kpi-val">${cycle.medianLength !== null ? `${esc(cycle.medianLength)} days` : '—'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">HOMA-IR (Est.)</div>
      <div class="kpi-val">${derived.homaIR ? esc(derived.homaIR.value) : '—'}</div>
    </div>
  </div>

  ${cycle.needsLongGapNote ? '<div class="note-box"><strong>Note for discussion:</strong> 90+ days since the last recorded full bleed. Please review endometrial protection options.</div>' : ''}

  <h2>Cycle Timeline (Completed Full Bleeds)</h2>
  <p class="tiny muted" style="margin:0 0 6px;">Estimated next-bleed window (Bayesian, non-exact): 50% range <strong>Day ${esc(forecast.window50[0])}–${esc(forecast.window50[1])}${predWindow50Dates ? ` (${esc(formatDateRange(predWindow50Dates))})` : ''}</strong> · 80% range Day ${esc(forecast.window80[0])}–${esc(forecast.window80[1])} (${esc(forecast.sourceLabel)}).</p>
  <table>
    <thead>
      <tr><th>Start</th><th>Next Start</th><th>Cycle Gap</th><th>Bleed Days</th></tr>
    </thead>
    <tbody>
      ${cycleRowsHtml || '<tr><td colspan="4" class="muted">Fewer than 2 full bleeds logged to date.</td></tr>'}
    </tbody>
  </table>

  <h2>Top Logged Symptoms (${esc(windowDays)} Days)</h2>
  ${symptomRowsHtml}

  <h2>Current Medications, Supplements & Habits</h2>
  <table>
    <thead>
      <tr><th>Item</th><th>Note / Dose</th><th>Started</th><th>Logged Adherence</th></tr>
    </thead>
    <tbody>${protoRowsHtml}</tbody>
  </table>

  <h2>Laboratory Trends</h2>
  <div class="derived-row">
    ${derived.homaIR ? `<div><strong>Derived HOMA-IR:</strong> ${esc(derived.homaIR.value)} <span class="muted">(${esc(formatMonthDayYear(derived.homaIR.date))})</span></div>` : ''}
    ${derived.lhFsh ? `<div><strong>LH:FSH Ratio:</strong> ${esc(derived.lhFsh.value)} : 1 <span class="muted">(${esc(derived.lhFsh.lh)} / ${esc(derived.lhFsh.fsh)}, ${esc(formatMonthDayYear(derived.lhFsh.date))})</span></div>` : ''}
  </div>
  <table>
    <thead>
      <tr><th>Marker</th><th>Latest</th><th>Previous</th><th>Delta</th><th>Ref Range</th></tr>
    </thead>
    <tbody>${labRowsHtml}</tbody>
  </table>
  <div class="tiny muted">*Generic reference range shown when lab-specific range was not entered. Always interpret against your lab report.</div>

  ${state.diagnosisNote || state.ultrasoundNote ? `<h2>History & Ultrasound Notes</h2><p>${esc([state.diagnosisNote, state.ultrasoundNote].filter(Boolean).join(' — '))}</p>` : ''}

  <h2>Questions for Today’s Visit</h2>
  ${questionsHtml}

  <div class="footer">
    ${esc(BRAND.medicalDisclaimer)} Generated locally on-device with no third-party transmission.
  </div>
</body>
</html>`;
}
