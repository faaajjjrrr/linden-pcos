import { CycleSpan } from './cycleEngine';

export interface CycleForecast {
  hasCurrentCycle: boolean;
  recordedCycles: number;
  posteriorMedianDays: number;
  posteriorMeanLog: number;
  posteriorSdLog: number;
  /** Conditional on T >= currentCycleDay (right-censored Bayesian survival forecast) */
  window50: [number, number]; // [Q25, Q75]
  window80: [number, number]; // [Q10, Q90]
  probNext14DaysPct: number;
  priorWeightPct: number;
  sourceLabel: string;
  disclaimer: string;
}

// Weakly informative log-normal PCOS literature prior on cycle length (days).
// Centered ~38d (median) with broad spread (~24–60d) to reflect irregular PCOS variability.
// Replaced smoothly as a user records her own completed cycles (hierarchical shrinkage).
const PRIOR_MU = Math.log(38);
const PRIOR_KAPPA = 2.0; // Equivalent pseudo-cycles before data dominates
const PRIOR_ALPHA = 2.5;
const PRIOR_BETA = 0.25; // Prior E[sigma^2] ≈ 0.25 / 1.5 ≈ 0.167 (SD ≈ 0.41 log-days)

// Error function approximation (Abramowitz & Stegun 7.1.26)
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

// Acklam's rational approximation for inverse standard normal CDF
function normalInvCdf(p: number): number {
  const clamped = Math.min(1 - 1e-9, Math.max(1e-9, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const plow = 0.02425;
  const phigh = 1 - plow;

  if (clamped < plow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= phigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/**
 * Conjugate Normal-Inverse-Gamma Bayesian Log-Normal model for irregular PCOS cycles.
 * Incorporates right-censoring (T >= currentCycleDay) so windows never predict a date in the past.
 */
export function computeBayesianCycleForecast(
  completedCycles: CycleSpan[],
  currentCycleDay: number | null,
): CycleForecast {
  const validLogs = completedCycles
    .map((c) => c.lengthDays)
    .filter((len) => len >= 15 && len <= 220)
    .map((len) => Math.log(len));

  const n = validLogs.length;
  const kappaN = PRIOR_KAPPA + n;
  const alphaN = PRIOR_ALPHA + n / 2;

  let muN = PRIOR_MU;
  let betaN = PRIOR_BETA;

  if (n > 0) {
    const yBar = validLogs.reduce((a, b) => a + b, 0) / n;
    const sse = validLogs.reduce((s, y) => s + (y - yBar) ** 2, 0);
    muN = (PRIOR_KAPPA * PRIOR_MU + n * yBar) / kappaN;
    betaN =
      PRIOR_BETA +
      0.5 * sse +
      (PRIOR_KAPPA * n * (yBar - PRIOR_MU) ** 2) / (2 * kappaN);
  }

  // Posterior predictive variance in log-space (with small-sample Student-t tail factor)
  const sigma2Est = betaN / Math.max(0.5, alphaN - 1);
  const tailInflation = Math.sqrt((2 * alphaN) / Math.max(1.5, 2 * alphaN - 2));
  const predSdLog = Math.max(
    0.12,
    Math.min(0.65, Math.sqrt(sigma2Est * (1 + 1 / kappaN)) * tailInflation),
  );

  // Right-censoring conditioning on T >= max(1, currentCycleDay)
  const curDay = currentCycleDay && currentCycleDay > 0 ? currentCycleDay : 1;
  const cdfAt = (day: number) =>
    day <= 0 ? 0 : normalCdf((Math.log(day) - muN) / predSdLog);
  const quantAt = (q: number) =>
    Math.round(Math.exp(muN + predSdLog * normalInvCdf(q)));

  const baseCdf = currentCycleDay && currentCycleDay > 1 ? Math.min(0.96, cdfAt(curDay)) : 0;
  const condQuantile = (targetQ: number) => {
    const uncondQ = baseCdf + targetQ * (1 - baseCdf);
    return Math.max(curDay, Math.min(220, quantAt(uncondQ)));
  };

  const w50: [number, number] = [condQuantile(0.25), condQuantile(0.75)];
  const w80: [number, number] = [condQuantile(0.10), condQuantile(0.90)];

  const cdfPlus14 = cdfAt(curDay + 14);
  const probNext14 =
    currentCycleDay !== null
      ? Math.round(Math.max(0, Math.min(1, (cdfPlus14 - baseCdf) / Math.max(1e-6, 1 - baseCdf))) * 100)
      : Math.round(cdfAt(52) * 100);

  const priorWeightPct = Math.round((PRIOR_KAPPA / kappaN) * 100);
  const sourceLabel =
    n === 0
      ? 'PCOS literature prior only (0 cycles)'
      : n === 1
        ? '67% prior · 33% your 1 cycle'
        : `${priorWeightPct}% prior · ${100 - priorWeightPct}% your ${n} cycles`;

  return {
    hasCurrentCycle: currentCycleDay !== null,
    recordedCycles: n,
    posteriorMedianDays: Math.round(Math.exp(muN)),
    posteriorMeanLog: muN,
    posteriorSdLog: Number(predSdLog.toFixed(3)),
    window50: w50,
    window80: w80,
    probNext14DaysPct: probNext14,
    priorWeightPct,
    sourceLabel,
    disclaimer:
      'Probabilistic estimate conditioned on your current cycle day—never a guaranteed date or contraception tool.',
  };
}
