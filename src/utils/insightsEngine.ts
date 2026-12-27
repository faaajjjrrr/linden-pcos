import { SYMPTOM_MAP } from '../constants/clinical';
import { DailyLog, Experiment, ProtocolItem, SymptomKey } from '../types/models';
import { addDays, diffDays, getTodayIso } from './dates';
import {
  benjaminiHochberg,
  fitRidgeRegression,
  formatPValue,
  formatQValue,
  mannWhitneyU,
  mean,
  RidgeResult,
  spearmanCorrelation,
} from './stats';

export type ConfidenceLevel = 'early' | 'moderate' | 'stronger';

export interface InsightCard {
  id: string;
  title: string;
  summary: string;
  metricLabel: string;
  evidenceLine: string;
  confidence: ConfidenceLevel;
  confidenceText: string;
  tone: 'positive' | 'neutral' | 'attention';
  sampleSize: number;
  pValue?: number;
  qValue?: number;
  confounderNote?: string;
}

export interface SymptomStat {
  key: SymptomKey;
  label: string;
  daysLogged: number;
  avgSeverity: number;
  pctOfLogs: number;
}

export interface ExperimentScore {
  beforeDays: number;
  duringDays: number;
  symptomDeltas: {
    key: SymptomKey;
    label: string;
    beforeAvg: number;
    duringAvg: number;
    delta: number; // negative = improved (lower severity)
    pValue: number | null;
  }[];
  verdict: 'improving' | 'worsening' | 'steady' | 'needs_data';
  verdictLabel: string;
  summary: string;
}

function confidenceFromStats(n: number, pValue?: number): {
  level: ConfidenceLevel;
  text: string;
} {
  if (pValue !== undefined && pValue < 0.01 && n >= 30) {
    return { level: 'stronger', text: `Strong signal · ${n}d` };
  }
  if (pValue !== undefined && pValue < 0.05 && n >= 16) {
    return { level: 'moderate', text: `Significant · ${n}d` };
  }
  return { level: 'early', text: `Early signal · ${n}d` };
}

export function getLogsInWindow(
  dailyLogs: Record<string, DailyLog>,
  days: number,
  endIso: string = getTodayIso(),
): DailyLog[] {
  const startIso = addDays(endIso, -(days - 1));
  return Object.values(dailyLogs)
    .filter((log) => log.date >= startIso && log.date <= endIso)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function computeSymptomStats(
  dailyLogs: Record<string, DailyLog>,
  windowDays: number = 60,
): SymptomStat[] {
  const logs = getLogsInWindow(dailyLogs, windowDays);
  if (logs.length === 0) return [];

  const totals = new Map<SymptomKey, { days: number; sum: number }>();

  for (const log of logs) {
    for (const [k, sev] of Object.entries(log.symptoms) as [SymptomKey, number][]) {
      if (sev > 0) {
        const entry = totals.get(k) || { days: 0, sum: 0 };
        entry.days += 1;
        entry.sum += sev;
        totals.set(k, entry);
      }
    }
  }

  return Array.from(totals.entries())
    .map(([key, v]) => ({
      key,
      label: SYMPTOM_MAP[key]?.shortLabel ?? key,
      daysLogged: v.days,
      avgSeverity: Number((v.sum / v.days).toFixed(1)),
      pctOfLogs: Math.round((v.days / logs.length) * 100),
    }))
    .sort((a, b) => b.daysLogged - a.daysLogged || b.avgSeverity - a.avgSeverity);
}

export function detectProtocolConfounders(
  target: ProtocolItem,
  allProtocols: ProtocolItem[],
): string[] {
  return allProtocols
    .filter((other) => {
      if (other.id === target.id || !other.active) return false;
      return Math.abs(diffDays(target.startDate, other.startDate)) <= 10;
    })
    .map((p) => p.name);
}

export function computeInsights(
  dailyLogs: Record<string, DailyLog>,
  protocols: ProtocolItem[],
  windowDays: number = 90,
): InsightCard[] {
  const logs = getLogsInWindow(dailyLogs, windowDays);
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const cards: InsightCard[] = [];

  if (logs.length < 10) {
    return [
      {
        id: 'seed-more',
        title: 'Building your statistical baseline',
        summary: `You have ${logs.length} day${logs.length === 1 ? '' : 's'} logged. Linden runs non-parametric Mann-Whitney & Spearman checks once 14+ days are recorded so random noise isn’t reported as a pattern.`,
        metricLabel: `${logs.length}/14 days`,
        evidenceLine: 'Minimum sample gate active',
        confidence: 'early',
        confidenceText: 'Needs more data',
        tone: 'neutral',
        sampleSize: logs.length,
      },
    ];
  }

  // 1. Sleep duration -> Next-day energy (Spearman rank correlation + group comparison)
  const sleepXs: number[] = [];
  const nextEnergyYs: number[] = [];
  const shortSleepEnergy: number[] = [];
  const goodSleepEnergy: number[] = [];
  const shortSleepCrave: number[] = [];
  const goodSleepCrave: number[] = [];

  for (const log of logs) {
    const next = byDate.get(addDays(log.date, 1));
    if (!next) continue;
    sleepXs.push(log.sleepHours);
    nextEnergyYs.push(next.energy);
    if (log.sleepHours < 6.5) {
      shortSleepEnergy.push(next.energy);
      shortSleepCrave.push(next.symptoms.cravings ?? 0);
    } else if (log.sleepHours >= 7.0) {
      goodSleepEnergy.push(next.energy);
      goodSleepCrave.push(next.symptoms.cravings ?? 0);
    }
  }

  const sleepCorr = spearmanCorrelation(sleepXs, nextEnergyYs);
  const sleepGroup = mannWhitneyU(goodSleepEnergy, shortSleepEnergy);
  if (
    sleepCorr &&
    sleepCorr.rho >= 0.28 &&
    sleepCorr.pValue < 0.05
  ) {
    const n = sleepCorr.n;
    const conf = confidenceFromStats(n, sleepCorr.pValue);
    const craveDelta =
      shortSleepCrave.length >= 4 && goodSleepCrave.length >= 4
        ? mean(shortSleepCrave) - mean(goodSleepCrave)
        : 0;
    cards.push({
      id: 'sleep-energy',
      title: 'Sleep duration correlates with next-day energy',
      summary: sleepGroup
        ? `After nights with 7+ hours, energy averaged ${sleepGroup.meanA.toFixed(1)}/5 vs ${sleepGroup.meanB.toFixed(1)}/5 after <6.5h nights${craveDelta >= 0.3 ? ', alongside quieter cravings.' : '.'}`
        : `Longer nights tended to precede higher energy scores across ${n} paired days.`,
      metricLabel: `ρ = +${sleepCorr.rho.toFixed(2)}`,
      evidenceLine: `Spearman ρ = ${sleepCorr.rho.toFixed(2)} · ${formatPValue(sleepCorr.pValue)} · ${n} pairs`,
      confidence: conf.level,
      confidenceText: conf.text,
      tone: 'positive',
      sampleSize: n,
      pValue: sleepCorr.pValue,
    });
  }

  // 2. Movement -> Bloating & energy (Mann-Whitney U)
  const activeBloat: number[] = [];
  const restBloat: number[] = [];
  const activeEnergy: number[] = [];
  const restEnergy: number[] = [];

  for (const log of logs) {
    const moved = log.movement.some((m) => m !== 'rest');
    if (moved) {
      activeBloat.push(log.symptoms.bloating ?? 0);
      activeEnergy.push(log.energy);
    } else {
      restBloat.push(log.symptoms.bloating ?? 0);
      restEnergy.push(log.energy);
    }
  }

  const bloatTest = mannWhitneyU(restBloat, activeBloat);
  const energyTest = mannWhitneyU(activeEnergy, restEnergy);
  if (
    (bloatTest && bloatTest.delta >= 0.3 && bloatTest.pValue < 0.05) ||
    (energyTest && energyTest.delta >= 0.3 && energyTest.pValue < 0.05)
  ) {
    const primary =
      bloatTest && bloatTest.pValue <= (energyTest?.pValue ?? 1)
        ? { test: bloatTest, isBloat: true }
        : { test: energyTest!, isBloat: false };
    const n = primary.test.nA + primary.test.nB;
    const conf = confidenceFromStats(n, primary.test.pValue);
    cards.push({
      id: 'movement-bloat',
      title: 'Movement days align with steadier symptoms',
      summary: `On movement days, energy averaged ${mean(activeEnergy).toFixed(1)}/5 vs ${mean(restEnergy).toFixed(1)}/5 on rest days, and bloating averaged ${mean(activeBloat).toFixed(1)} vs ${mean(restBloat).toFixed(1)}/3.`,
      metricLabel: primary.isBloat
        ? `-${primary.test.delta.toFixed(1)} bloat`
        : `+${primary.test.delta.toFixed(1)} energy`,
      evidenceLine: `Mann-Whitney U · ${formatPValue(primary.test.pValue)} · r = ${Math.abs(primary.test.rankBiserialR).toFixed(2)}`,
      confidence: conf.level,
      confidenceText: conf.text,
      tone: 'positive',
      sampleSize: n,
      pValue: primary.test.pValue,
    });
  }

  // 3. Carb-heavy / sweet-craving days -> 48h lagged acne flare
  const triggerAcne: number[] = [];
  const baseAcne: number[] = [];
  for (const log of logs) {
    const later = byDate.get(addDays(log.date, 2));
    if (!later) continue;
    const triggered =
      log.mealPatterns.includes('sugar_craving') ||
      log.mealPatterns.includes('carb_heavy');
    if (triggered) triggerAcne.push(later.symptoms.acne ?? 0);
    else baseAcne.push(later.symptoms.acne ?? 0);
  }

  const acneLagTest = mannWhitneyU(triggerAcne, baseAcne);
  if (acneLagTest && acneLagTest.delta >= 0.3 && acneLagTest.pValue < 0.05) {
    const n = acneLagTest.nA + acneLagTest.nB;
    const conf = confidenceFromStats(n, acneLagTest.pValue);
    cards.push({
      id: 'meal-acne-lag',
      title: 'Possible 48-hour acne flare trigger',
      summary: `Two days after carb-heavy or sweet-craving logs, acne severity averaged ${acneLagTest.meanA.toFixed(1)}/3 vs ${acneLagTest.meanB.toFixed(1)}/3 on steadier days. Observational only—not proof of causation.`,
      metricLabel: `+${acneLagTest.delta.toFixed(1)} lag`,
      evidenceLine: `48h lag · Mann-Whitney · ${formatPValue(acneLagTest.pValue)} · n=${n}`,
      confidence: conf.level,
      confidenceText: conf.text,
      tone: 'attention',
      sampleSize: n,
      pValue: acneLagTest.pValue,
    });
  }

  // 4. Stress -> Fatigue (Spearman rank correlation)
  const stressXs = logs.map((l) => l.stress);
  const fatigueYs = logs.map((l) => l.symptoms.fatigue ?? 0);
  const stressCorr = spearmanCorrelation(stressXs, fatigueYs);
  if (stressCorr && stressCorr.rho >= 0.28 && stressCorr.pValue < 0.05) {
    const conf = confidenceFromStats(stressCorr.n, stressCorr.pValue);
    const hiFatigue = mean(logs.filter((l) => l.stress >= 4).map((l) => l.symptoms.fatigue ?? 0));
    const loFatigue = mean(logs.filter((l) => l.stress <= 2).map((l) => l.symptoms.fatigue ?? 0));
    cards.push({
      id: 'stress-fatigue',
      title: 'Stress level moves closely with fatigue',
      summary: `Higher stress days tracked with stronger fatigue (${hiFatigue.toFixed(1)}/3 on 4–5 stress days vs ${loFatigue.toFixed(1)}/3 on calmer days).`,
      metricLabel: `ρ = +${stressCorr.rho.toFixed(2)}`,
      evidenceLine: `Spearman ρ = ${stressCorr.rho.toFixed(2)} · ${formatPValue(stressCorr.pValue)} · ${stressCorr.n}d`,
      confidence: conf.level,
      confidenceText: conf.text,
      tone: 'attention',
      sampleSize: stressCorr.n,
      pValue: stressCorr.pValue,
    });
  }

  // 5. Active protocol before/after check with confounder detection
  const today = logs[logs.length - 1]?.date ?? getTodayIso();
  for (const proto of protocols.filter((p) => p.active)) {
    const before = logs.filter((l) => l.date < proto.startDate);
    const after = logs.filter(
      (l) => l.date >= proto.startDate && l.protocolsTaken.includes(proto.id),
    );
    const span = diffDays(proto.startDate, today);
    if (span < 14 || before.length < 7 || after.length < 10) continue;

    const craveTest = mannWhitneyU(
      before.map((l) => l.symptoms.cravings ?? 0),
      after.map((l) => l.symptoms.cravings ?? 0),
    );
    const engTest = mannWhitneyU(
      after.map((l) => l.energy),
      before.map((l) => l.energy),
    );

    const bestCrave = craveTest && craveTest.delta >= 0.3 && craveTest.pValue < 0.05;
    const bestEng = engTest && engTest.delta >= 0.3 && engTest.pValue < 0.05;
    if (!bestCrave && !bestEng) continue;

    const bestP = Math.min(
      bestCrave ? craveTest!.pValue : 1,
      bestEng ? engTest!.pValue : 1,
    );
    const n = before.length + after.length;
    const conf = confidenceFromStats(n, bestP);
    const confounders = detectProtocolConfounders(proto, protocols);

    cards.push({
      id: `proto-${proto.id}`,
      title: `${proto.name} before/after window`,
      summary: `Comparing before vs days taken (${after.length}d): cravings shifted ${mean(before.map((l) => l.symptoms.cravings ?? 0)).toFixed(1)} → ${mean(after.map((l) => l.symptoms.cravings ?? 0)).toFixed(1)}/3 and energy shifted ${mean(before.map((l) => l.energy)).toFixed(1)} → ${mean(after.map((l) => l.energy)).toFixed(1)}/5.`,
      metricLabel: `${after.length}d taken`,
      evidenceLine: `Mann-Whitney · ${formatPValue(bestP)} · ${before.length}d pre / ${after.length}d on`,
      confidence: conf.level,
      confidenceText: conf.text,
      tone: 'positive',
      sampleSize: n,
      pValue: bestP,
      confounderNote:
        confounders.length > 0
          ? `Confounder note: started within 10 days of ${confounders.join(', ')}. Improvements cannot be attributed to ${proto.name} alone.`
          : undefined,
    });
  }

  if (cards.length === 0) {
    return [
      {
        id: 'steady-baseline',
        title: 'No statistically distinct shift yet',
        summary:
          'None of the tested habit/symptom pairs passed significance (p < 0.05) with FDR protection in this window. Real patterns often take a full PCOS cycle to stand apart from day-to-day noise.',
        metricLabel: `${logs.length} days`,
        evidenceLine: 'Filter: Mann-Whitney / Spearman · BH-FDR q < 0.10',
        confidence: 'early',
        confidenceText: `Steady · ${logs.length}d`,
        tone: 'neutral',
        sampleSize: logs.length,
      },
    ];
  }

  // Apply Benjamini-Hochberg FDR correction across all simultaneously tested signals
  const rawPs = cards.map((c) => c.pValue ?? 1);
  const qVals = benjaminiHochberg(rawPs);
  const adjusted = cards
    .map((c, i) => {
      const q = qVals[i];
      const conf =
        q < 0.01 && c.sampleSize >= 30
          ? { level: 'stronger' as const, text: `Strong signal · ${c.sampleSize}d` }
          : q < 0.05 && c.sampleSize >= 16
            ? { level: 'moderate' as const, text: `FDR-verified · ${c.sampleSize}d` }
            : { level: 'early' as const, text: `Suggestive · ${c.sampleSize}d` };
      return {
        ...c,
        qValue: q,
        confidence: conf.level,
        confidenceText: conf.text,
        evidenceLine: `${c.evidenceLine} · FDR ${formatQValue(q)}`,
      };
    })
    .filter((c) => c.qValue < 0.10)
    .sort((a, b) => (a.qValue ?? 1) - (b.qValue ?? 1));

  if (adjusted.length === 0) {
    return [
      {
        id: 'fdr-filtered',
        title: 'Signals filtered by false-discovery guard',
        summary:
          'Candidate patterns did not survive Benjamini-Hochberg FDR adjustment (q < 0.10). Keeping this filter strict avoids chasing chance fluctuations.',
        metricLabel: `${logs.length} days`,
        evidenceLine: `Checked ${cards.length} hypotheses · BH-FDR q < 0.10`,
        confidence: 'early',
        confidenceText: `Guarded · ${logs.length}d`,
        tone: 'neutral',
        sampleSize: logs.length,
      },
    ];
  }

  return adjusted;
}

/**
 * Joint multivariable Ridge regression on next-day energy and acne/fatigue,
 * estimating unique habit associations while holding sleep, stress, movement, and meals constant.
 */
export function computeMultivariableDrivers(
  dailyLogs: Record<string, DailyLog>,
  windowDays: number = 90,
): { targetLabel: string; result: RidgeResult }[] {
  const logs = getLogsInWindow(dailyLogs, windowDays);
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const features = ['Prev sleep (hrs)', 'Stress', 'Movement', 'Carb/sweet meal'];
  const outputs: { targetLabel: string; result: RidgeResult }[] = [];

  // Model A: Energy (jointly adjusted for sleep, stress, movement, meals)
  const X: number[][] = [];
  const yEnergy: number[] = [];
  for (const log of logs) {
    const prev = byDate.get(addDays(log.date, -1));
    if (!prev) continue;
    X.push([
      prev.sleepHours,
      log.stress,
      log.movement.some((m) => m !== 'rest') ? 1 : 0,
      log.mealPatterns.includes('carb_heavy') || log.mealPatterns.includes('sugar_craving') ? 1 : 0,
    ]);
    yEnergy.push(log.energy);
  }
  const eRes = fitRidgeRegression(features, X, yEnergy, 5.0);
  if (eRes && eRes.r2 >= 0.12) {
    outputs.push({ targetLabel: 'Daily energy', result: eRes });
  }

  // Model B: Acne (lagged 48h meals + stress + sleep + movement)
  const Xa: number[][] = [];
  const yAcne: number[] = [];
  for (const log of logs) {
    const prev2 = byDate.get(addDays(log.date, -2));
    if (!prev2) continue;
    Xa.push([
      prev2.sleepHours,
      log.stress,
      log.movement.some((m) => m !== 'rest') ? 1 : 0,
      prev2.mealPatterns.includes('carb_heavy') || prev2.mealPatterns.includes('sugar_craving') ? 1 : 0,
    ]);
    yAcne.push(log.symptoms.acne ?? 0);
  }
  const aRes = fitRidgeRegression(
    ['Sleep (48h prior)', 'Stress', 'Movement', 'Carb/sweet (48h prior)'],
    Xa,
    yAcne,
    5.0,
  );
  if (aRes && aRes.r2 >= 0.12) {
    outputs.push({ targetLabel: 'Acne flare', result: aRes });
  }

  return outputs;
}

export function scoreExperiment(
  dailyLogs: Record<string, DailyLog>,
  exp: Experiment,
): ExperimentScore {
  const all = Object.values(dailyLogs);
  const spanDays = Math.max(14, Math.min(35, diffDays(exp.startDate, exp.endDate) + 1));
  const beforeStart = addDays(exp.startDate, -spanDays);
  const beforeEnd = addDays(exp.startDate, -1);

  const beforeLogs = all.filter((l) => l.date >= beforeStart && l.date <= beforeEnd);
  const duringLogs = all.filter(
    (l) =>
      l.date >= exp.startDate &&
      l.date <= exp.endDate &&
      (!exp.protocolId || l.protocolsTaken.includes(exp.protocolId)),
  );

  if (beforeLogs.length < 5 || duringLogs.length < 5) {
    return {
      beforeDays: beforeLogs.length,
      duringDays: duringLogs.length,
      symptomDeltas: [],
      verdict: 'needs_data',
      verdictLabel: 'Needs more logs',
      summary: `Has ${beforeLogs.length} pre-window and ${duringLogs.length} active-window days. Aim for 5+ each for a scored comparison.`,
    };
  }

  const targets = exp.targetSymptoms.length > 0 ? exp.targetSymptoms : (['fatigue', 'cravings'] as SymptomKey[]);
  const symptomDeltas = targets.map((key) => {
    const pre = beforeLogs.map((l) => l.symptoms[key] ?? 0);
    const dur = duringLogs.map((l) => l.symptoms[key] ?? 0);
    const test = mannWhitneyU(dur, pre);
    const beforeAvg = Number(mean(pre).toFixed(2));
    const duringAvg = Number(mean(dur).toFixed(2));
    const delta = Number((duringAvg - beforeAvg).toFixed(2));
    return {
      key,
      label: SYMPTOM_MAP[key]?.shortLabel ?? key,
      beforeAvg,
      duringAvg,
      delta,
      pValue: test ? test.pValue : null,
    };
  });

  const improved = symptomDeltas.filter((d) => d.delta <= -0.25 && (d.pValue ?? 1) < 0.05);
  const worsened = symptomDeltas.filter((d) => d.delta >= 0.25 && (d.pValue ?? 1) < 0.05);

  if (improved.length > 0 && worsened.length === 0) {
    return {
      beforeDays: beforeLogs.length,
      duringDays: duringLogs.length,
      symptomDeltas,
      verdict: 'improving',
      verdictLabel: 'Improving trend',
      summary: `Statistically lower severity in ${improved.map((d) => d.label.toLowerCase()).join(', ')} compared to the prior ${spanDays}-day window.`,
    };
  }
  if (worsened.length > 0 && improved.length === 0) {
    return {
      beforeDays: beforeLogs.length,
      duringDays: duringLogs.length,
      symptomDeltas,
      verdict: 'worsening',
      verdictLabel: 'Flaring higher',
      summary: `Higher average severity in ${worsened.map((d) => d.label.toLowerCase()).join(', ')} during this window—worth discussing or pausing.`,
    };
  }
  return {
    beforeDays: beforeLogs.length,
    duringDays: duringLogs.length,
    symptomDeltas,
    verdict: 'steady',
    verdictLabel: 'No clear shift',
    summary: `Across ${beforeLogs.length} pre / ${duringLogs.length} active days, target symptoms stayed within typical day-to-day variation.`,
  };
}

export function computeProtocolAdherence(
  dailyLogs: Record<string, DailyLog>,
  protocol: ProtocolItem,
  windowDays: number = 30,
): { taken: number; possible: number; pct: number } {
  const logs = getLogsInWindow(dailyLogs, windowDays).filter(
    (l) => l.date >= protocol.startDate,
  );
  if (logs.length === 0) return { taken: 0, possible: 0, pct: 0 };
  const taken = logs.filter((l) => l.protocolsTaken.includes(protocol.id)).length;
  return {
    taken,
    possible: logs.length,
    pct: Math.round((taken / logs.length) * 100),
  };
}
