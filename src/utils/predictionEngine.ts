import { DailyLog, SymptomKey } from '../types/models';
import { addDays, formatShortDate, getTodayIso } from './dates';
import { computeCycleSummary } from './cycleEngine';
import { computeBayesianCycleForecast } from './cycleForecast';
import { fitRidgeRegression, mean } from './stats';

export interface HazardBucket {
  label: string;
  startDay: number;
  endDay: number;
  probPct: number;
}

export interface NextBleedPrediction {
  hasCurrentCycle: boolean;
  medianDay: number;
  medianDate: string | null;
  window50Days: [number, number];
  window50Dates: [string, string] | null;
  window80Days: [number, number];
  window80Dates: [string, string] | null;
  probNext7Pct: number;
  probNext14Pct: number;
  hazardBuckets: HazardBucket[];
  sourceLabel: string;
  disclaimer: string;
}

export interface FlareForecast {
  key: SymptomKey;
  label: string;
  horizonLabel: string; // "+24h" or "+48h"
  probabilityPct: number;
  level: 'low' | 'moderate' | 'elevated';
  reason: string;
  baselinePct: number;
}

export interface EnergyForecast {
  predicted: number; // 1.0..5.0
  low: number;
  high: number;
  mae: number; // rolling out-of-sample MAE
  drivers: string[];
  r2: number;
  sampleSize: number;
}

export interface BacktestMetrics {
  ready: boolean;
  testDays: number;
  energyMae: number | null;
  baselineEnergyMae: number | null;
  acneBalancedAccPct: number | null;
  cravingsBalancedAccPct: number | null;
  summary: string;
}

export interface ForwardPredictions {
  nextBleed: NextBleedPrediction;
  tomorrowEnergy: EnergyForecast | null;
  flareRisks: FlareForecast[];
  backtest: BacktestMetrics;
  hasPersonalModel: boolean;
  loggedDaysCount: number;
  minDaysNeeded: number;
}

// Error function (Abramowitz & Stegun 7.1.26) for conditional log-normal CDF slices
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * z);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-z * z);
  return sign * y;
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function featureVector(log: DailyLog): number[] {
  return [
    log.sleepHours,
    log.stress,
    log.movement.some((m) => m !== 'rest') ? 1 : 0,
    log.mealPatterns.includes('carb_heavy') || log.mealPatterns.includes('sugar_craving') ? 1 : 0,
    log.mealPatterns.includes('protein_first') ? 1 : 0,
    log.protocolsTaken.length > 0 ? 1 : 0,
  ];
}

const FEATURE_LABELS = [
  'sleep',
  'stress',
  'movement',
  'carb/sweet',
  'protein-first',
  'protocol',
];

function stateAwareLabel(index: number, val: number, colMean: number): string {
  switch (index) {
    case 0:
      return val < colMean ? 'short sleep' : 'longer sleep';
    case 1:
      return val > colMean ? 'higher stress' : 'lower stress';
    case 2:
      return val > 0 ? 'movement' : 'no movement';
    case 3:
      return val > 0 ? 'carb/sweet' : 'no carb/sweet';
    case 4:
      return val > 0 ? 'protein-first' : 'no protein-first';
    case 5:
      return val > 0 ? 'protocol taken' : 'no protocol';
    default:
      return FEATURE_LABELS[index] ?? 'factor';
  }
}

function fitLinearPrediction(
  X: number[][],
  y: number[],
  lambda: number = 4.0,
): {
  predict: (x: number[]) => number;
  contribs: (x: number[]) => { label: string; stateLabel: string; impact: number }[];
  r2: number;
  mae: number;
} | null {
  const n = X.length;
  const k = FEATURE_LABELS.length;
  if (n < 14) return null;

  const yMean = mean(y);
  const ySd = Math.sqrt(mean(y.map((v) => (v - yMean) ** 2)));
  if (ySd < 1e-6) return null;

  const means = new Array<number>(k).fill(0);
  const sds = new Array<number>(k).fill(1);
  for (let j = 0; j < k; j += 1) {
    const col = X.map((row) => row[j]);
    means[j] = mean(col);
    const sd = Math.sqrt(mean(col.map((v) => (v - means[j]) ** 2)));
    sds[j] = sd < 1e-6 ? 1 : sd;
  }

  const res = fitRidgeRegression(FEATURE_LABELS, X, y, lambda);
  if (!res) return null;

  const betaMap = new Map(res.weights.map((w) => [w.feature, w.beta]));

  const predict = (x: number[]) => {
    let z = 0;
    for (let j = 0; j < k; j += 1) {
      const b = betaMap.get(FEATURE_LABELS[j]) ?? 0;
      z += b * ((x[j] - means[j]) / sds[j]);
    }
    return yMean + ySd * z;
  };

  const contribs = (x: number[]) =>
    FEATURE_LABELS.map((label, j) => {
      const b = betaMap.get(label) ?? 0;
      const impact = ySd * b * ((x[j] - means[j]) / sds[j]);
      return { label, stateLabel: stateAwareLabel(j, x[j], means[j]), impact };
    }).sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const preds = X.map((row) => predict(row));
  const mae = mean(preds.map((p, i) => Math.abs(p - y[i])));

  return { predict, contribs, r2: res.r2, mae };
}

function balancedAccuracy(truth: boolean[], preds: boolean[]): number | null {
  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;
  for (let i = 0; i < truth.length; i += 1) {
    if (truth[i] && preds[i]) tp += 1;
    else if (!truth[i] && !preds[i]) tn += 1;
    else if (!truth[i] && preds[i]) fp += 1;
    else fn += 1;
  }
  const posTotal = tp + fn;
  const negTotal = tn + fp;
  if (posTotal === 0 || negTotal === 0) return null;
  const tpr = tp / posTotal;
  const tnr = tn / negTotal;
  return Math.round(((tpr + tnr) / 2) * 100);
}

/**
 * Computes real, forward-looking, within-person predictions from the user's own logs
 * plus the right-censored Bayesian cycle-window survival forecast.
 *
 * Updates LIVE as the user edits today's sleep, stress, movement, or meal chips!
 */
export function computeForwardPredictions(
  dailyLogs: Record<string, DailyLog>,
  cycleEvents: Parameters<typeof computeCycleSummary>[0],
  todayLog: DailyLog,
  todayIso: string = getTodayIso(),
): ForwardPredictions {
  const cycle = computeCycleSummary(cycleEvents, todayIso);
  const bayesian = computeBayesianCycleForecast(cycle.completedCycles, cycle.currentCycleDay);

  const curDay = cycle.currentCycleDay ?? 1;
  const cdf = (d: number) =>
    d <= 0 ? 0 : normalCdf((Math.log(d) - bayesian.posteriorMeanLog) / bayesian.posteriorSdLog);
  const baseCdf = cycle.currentCycleDay && cycle.currentCycleDay > 1 ? Math.min(0.96, cdf(curDay)) : 0;
  const surv = Math.max(1e-6, 1 - baseCdf);
  const slicePct = (offsetStart: number, offsetEnd: number) => {
    const p = (cdf(curDay + offsetEnd) - cdf(curDay + offsetStart)) / surv;
    return Math.round(clamp(p, 0, 1) * 100);
  };

  // Approximate median remaining cycle day (conditional Q50)
  const medianDay = Math.round((bayesian.window50[0] + bayesian.window50[1]) / 2);

  const toDateStr = (cycleDay: number): string =>
    addDays(todayIso, Math.max(0, cycleDay - curDay));

  const hasCurrentCycle = cycle.currentCycleDay !== null;

  const nextBleed: NextBleedPrediction = {
    hasCurrentCycle,
    medianDay,
    medianDate: hasCurrentCycle ? toDateStr(medianDay) : null,
    window50Days: bayesian.window50,
    window50Dates: hasCurrentCycle
      ? [toDateStr(bayesian.window50[0]), toDateStr(bayesian.window50[1])]
      : null,
    window80Days: bayesian.window80,
    window80Dates: hasCurrentCycle
      ? [toDateStr(bayesian.window80[0]), toDateStr(bayesian.window80[1])]
      : null,
    probNext7Pct: hasCurrentCycle ? slicePct(0, 7) : 0,
    probNext14Pct: bayesian.probNext14DaysPct,
    hazardBuckets: [
      { label: 'Next 7d', startDay: curDay, endDay: curDay + 7, probPct: slicePct(0, 7) },
      { label: '8–14d', startDay: curDay + 8, endDay: curDay + 14, probPct: slicePct(7, 14) },
      { label: '15–21d', startDay: curDay + 15, endDay: curDay + 21, probPct: slicePct(14, 21) },
      { label: '22–30d', startDay: curDay + 22, endDay: curDay + 30, probPct: slicePct(21, 30) },
    ],
    sourceLabel: bayesian.sourceLabel,
    disclaimer:
      'Probabilistic window conditioned on your current cycle day—not a guaranteed date or contraception.',
  };

  // Build historical lagged training pairs strictly from days BEFORE todayIso
  const allDates = Object.keys(dailyLogs)
    .filter((d) => d < todayIso)
    .sort();
  const byDate = new Map(Object.entries(dailyLogs));

  const minDaysNeeded = 26;
  if (allDates.length < minDaysNeeded) {
    const remaining = minDaysNeeded - allDates.length;
    return {
      nextBleed,
      tomorrowEnergy: null,
      flareRisks: [],
      backtest: {
        ready: false,
        testDays: 0,
        energyMae: null,
        baselineEnergyMae: null,
        acneBalancedAccPct: null,
        cravingsBalancedAccPct: null,
        summary: `Log ${remaining} more day${remaining === 1 ? '' : 's'} to unlock personal tomorrow energy & 48h flare predictions.`,
      },
      hasPersonalModel: false,
      loggedDaysCount: allDates.length,
      minDaysNeeded,
    };
  }

  // Lag-1 pairs: day t -> day t+1 energy & cravings
  const lag1X: number[][] = [];
  const lag1Energy: number[] = [];
  const lag1Crave: number[] = [];
  const lag1Fatigue: number[] = [];
  const lag1Dates: string[] = [];

  for (const d of allDates) {
    const nextD = addDays(d, 1);
    if (nextD >= todayIso) continue;
    const cur = byDate.get(d);
    const nxt = byDate.get(nextD);
    if (!cur || !nxt) continue;
    lag1X.push(featureVector(cur));
    lag1Energy.push(nxt.energy);
    lag1Crave.push(nxt.symptoms.cravings ?? 0);
    lag1Fatigue.push(nxt.symptoms.fatigue ?? 0);
    lag1Dates.push(d);
  }

  // Lag-2 pairs: day t -> day t+2 acne
  const lag2X: number[][] = [];
  const lag2Acne: number[] = [];
  for (const d of allDates) {
    const targetD = addDays(d, 2);
    if (targetD >= todayIso) continue;
    const cur = byDate.get(d);
    const tgt = byDate.get(targetD);
    if (!cur || !tgt) continue;
    lag2X.push(featureVector(cur));
    lag2Acne.push(tgt.symptoms.acne ?? 0);
  }

  const todayX = featureVector(todayLog);
  const energyModel = fitLinearPrediction(lag1X, lag1Energy, 5.0);

  // Rolling holdout backtest (last 21 pairs vs prior training pairs)
  let energyMae: number | null = null;
  let baselineEnergyMae: number | null = null;
  let acneBalAcc: number | null = null;
  let craveBalAcc: number | null = null;
  let testDays = 0;

  if (lag1X.length >= 35) {
    const split = lag1X.length - 21;
    const trX = lag1X.slice(0, split);
    const teX = lag1X.slice(split);
    const trE = lag1Energy.slice(0, split);
    const teE = lag1Energy.slice(split);
    const meanTrainE = mean(trE);

    const btE = fitLinearPrediction(trX, trE, 5.0);
    if (btE) {
      energyMae = Number(
        mean(teX.map((row, i) => Math.abs(clamp(btE.predict(row), 1, 5) - teE[i]))).toFixed(2),
      );
      baselineEnergyMae = Number(mean(teE.map((v) => Math.abs(meanTrainE - v))).toFixed(2));
      testDays = teX.length;
    }

    const trC = lag1Crave.slice(0, split);
    const teC = lag1Crave.slice(split);
    const btC = fitLinearPrediction(trX, trC, 6.0);
    if (btC) {
      const truth = teC.map((v) => v >= 1);
      const thr = mean(trC) > 0.35 ? 0.55 : 0.35;
      const preds = teX.map((row) => btC.predict(row) >= thr);
      craveBalAcc = balancedAccuracy(truth, preds);
    }
  }

  if (lag2X.length >= 35) {
    const split2 = lag2X.length - 21;
    const trX2 = lag2X.slice(0, split2);
    const teX2 = lag2X.slice(split2);
    const trA = lag2Acne.slice(0, split2);
    const teA = lag2Acne.slice(split2);
    const btA = fitLinearPrediction(trX2, trA, 5.0);
    if (btA) {
      const truth = teA.map((v) => v >= 2);
      const preds = teX2.map((row) => btA.predict(row) >= 1.15);
      acneBalAcc = balancedAccuracy(truth, preds);
    }
  }

  const tomorrowEnergy: EnergyForecast | null = energyModel
    ? (() => {
        const raw = clamp(energyModel.predict(todayX), 1, 5);
        const err = energyMae ?? Math.max(0.45, energyModel.mae);
        const topDrivers = energyModel
          .contribs(todayX)
          .filter((c) => Math.abs(c.impact) >= 0.08)
          .slice(0, 2)
          .map((c) => `${c.impact > 0 ? '+' : ''}${c.impact.toFixed(1)} ${c.stateLabel}`);
        return {
          predicted: Number(raw.toFixed(1)),
          low: Number(clamp(raw - err, 1, 5).toFixed(1)),
          high: Number(clamp(raw + err, 1, 5).toFixed(1)),
          mae: Number(err.toFixed(2)),
          drivers: topDrivers,
          r2: energyModel.r2,
          sampleSize: lag1X.length,
        };
      })()
    : null;

  // Compute flare probabilities calibrated around empirical baseline rate
  const buildFlare = (
    key: SymptomKey,
    label: string,
    horizonLabel: string,
    X: number[][],
    y: number[],
    flareThreshold: number,
  ): FlareForecast | null => {
    const model = fitLinearPrediction(X, y, 5.0);
    if (!model) return null;
    const baseRate = mean(y.map((v) => (v >= flareThreshold ? 1 : 0)));
    const rawPred = model.predict(todayX);
    const yMean = mean(y);
    // Map severity shift relative to personal mean onto calibrated probability via logit shift
    const baseLogit = Math.log(clamp(baseRate, 0.05, 0.95) / (1 - clamp(baseRate, 0.05, 0.95)));
    const prob = clamp(sigmoid(baseLogit + (rawPred - yMean) * 1.45), 0.04, 0.96);
    const pct = Math.round(prob * 100);
    const top = model
      .contribs(todayX)
      .filter((c) => Math.abs(c.impact) >= 0.1)
      .slice(0, 2);
    const reason =
      top.length > 0
        ? top
            .map((t) => `${t.stateLabel} ${t.impact > 0 ? '↑' : '↓'}`)
            .join(' · ')
        : 'Near your personal baseline';

    return {
      key,
      label,
      horizonLabel,
      probabilityPct: pct,
      level: pct >= 55 ? 'elevated' : pct >= 30 ? 'moderate' : 'low',
      reason,
      baselinePct: Math.round(baseRate * 100),
    };
  };

  const flareRisks = [
    buildFlare('acne', 'Acne flare', '+48h', lag2X, lag2Acne, 2),
    buildFlare('fatigue', 'Fatigue dip', '+24h', lag1X, lag1Fatigue, 2),
    buildFlare('cravings', 'Cravings', '+24h', lag1X, lag1Crave, 1),
  ].filter((x): x is FlareForecast => x !== null);

  const btParts: string[] = [];
  if (energyMae !== null && baselineEnergyMae !== null) {
    btParts.push(
      `Energy MAE ${energyMae} pts (vs ${baselineEnergyMae} naive average)`,
    );
  }
  if (acneBalAcc !== null) {
    btParts.push(`48h acne flare balanced accuracy ${acneBalAcc}%`);
  }
  if (craveBalAcc !== null) {
    btParts.push(`24h cravings balanced accuracy ${craveBalAcc}%`);
  }

  const hasPersonalModel = tomorrowEnergy !== null || flareRisks.length > 0;
  let backtestSummary: string;
  if (btParts.length > 0) {
    backtestSummary = `Rolling holdout check (last ${testDays} unseen days): ${btParts.join(' · ')}.`;
  } else if (hasPersonalModel) {
    backtestSummary = `Model active on ${lag1X.length} paired days. Holdout backtest unlocks at 35+ paired days.`;
  } else if (lag1X.length < 24) {
    const needPairs = 24 - lag1X.length;
    backtestSummary = `Log ${needPairs} more consecutive day${needPairs === 1 ? '' : 's'} to unlock personal predictions (24 paired days needed).`;
  } else {
    backtestSummary =
      'Personal predictions are paused because recent energy and symptom logs show almost no day-to-day variation yet.';
  }

  return {
    nextBleed,
    tomorrowEnergy,
    flareRisks,
    backtest: {
      ready: testDays > 0,
      testDays,
      energyMae,
      baselineEnergyMae,
      acneBalancedAccPct: acneBalAcc,
      cravingsBalancedAccPct: craveBalAcc,
      summary: backtestSummary,
    },
    hasPersonalModel,
    loggedDaysCount: allDates.length,
    minDaysNeeded,
  };
}

export function formatDateRange(dates: [string, string] | null): string {
  if (!dates) return '—';
  return `${formatShortDate(dates[0])} – ${formatShortDate(dates[1])}`;
}
