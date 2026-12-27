import { CycleEvent } from '../types/models';

export interface HmmOvulationResult {
  shiftDetected: boolean;
  estimatedShiftDate: string | null;
  peakLutealProbPct: number;
  latestLutealProbPct: number;
  observationCount: number;
  baselineTempC: number | null;
  summary: string;
  disclaimer: string;
}

function toC(temp: number, unit: 'C' | 'F' = 'C'): number {
  return unit === 'F' ? ((temp - 32) * 5) / 9 : temp;
}

function logGaussianPdf(x: number, mu: number, sd: number): number {
  const z = (x - mu) / sd;
  return -0.5 * z * z - Math.log(sd * Math.sqrt(2 * Math.PI));
}

function logSumExp(a: number, b: number): number {
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
}

/**
 * 2-state Hidden Markov Model (Forward-Backward in log-space) estimating
 * posterior probability of transitioning from Follicular (0) -> Luteal (1).
 *
 * PCOS-aware design:
 * - Down-weights LH+ strips because baseline LH can stay elevated in PCOS
 *   (false-positive emission P(LH+ | Follicular) = 0.25 vs 0.08 in regular cycles).
 * - Resets naturally on full bleed events.
 */
export function runOvulationHmm(
  cycleEvents: Record<string, CycleEvent>,
): HmmOvulationResult {
  const events = Object.values(cycleEvents).sort((a, b) => a.date.localeCompare(b.date));

  // Take observations since the latest full bleed start (so prior cycle shifts don't leak)
  let lastBleedIdx = -1;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (events[i].flow === 'light' || events[i].flow === 'medium' || events[i].flow === 'heavy') {
      // Walk back to start of this bleed cluster
      let j = i;
      while (j > 0 && events[j - 1].flow !== 'none') j -= 1;
      lastBleedIdx = j;
      break;
    }
  }

  const windowEvents = (lastBleedIdx >= 0 ? events.slice(lastBleedIdx) : events).filter(
    (ev) =>
      ev.bbt !== undefined ||
      (ev.lhResult && ev.lhResult !== 'none') ||
      (ev.cervicalMucus && ev.cervicalMucus !== 'none'),
  );

  if (windowEvents.length < 7) {
    return {
      shiftDetected: false,
      estimatedShiftDate: null,
      peakLutealProbPct: 0,
      latestLutealProbPct: 0,
      observationCount: windowEvents.length,
      baselineTempC: null,
      summary:
        windowEvents.length === 0
          ? 'Optional: log morning BBT, cervical mucus, or LH strips to run the multi-signal HMM.'
          : `${windowEvents.length}/7 multi-signal entries in the current cycle. Keep logging for a reliable posterior.`,
      disclaimer:
        'PCOS-aware HMM is observational only—LH+ alone never confirms ovulation, and it cannot be used for contraception.',
    };
  }

  // Adaptive follicular baseline from lower 50% of logged temps in current window
  const temps = windowEvents
    .filter((ev) => ev.bbt !== undefined)
    .map((ev) => toC(ev.bbt!, ev.bbtUnit ?? 'C'))
    .filter((t) => t >= 35.0 && t <= 39.5)
    .sort((a, b) => a - b);

  const baselineTempC =
    temps.length >= 4
      ? temps[Math.floor(temps.length * 0.35)]
      : temps.length > 0
        ? temps[0]
        : null;

  // Transition matrix (sticky follicular -> occasional shift -> sticky luteal)
  const logTrans = [
    [Math.log(0.92), Math.log(0.08)],
    [Math.log(0.03), Math.log(0.97)],
  ];
  const logInit = [Math.log(0.96), Math.log(0.04)];

  const emitLog = (ev: CycleEvent, state: 0 | 1): number => {
    let lp = 0;
    // BBT emission (strongest confirmation signal when present)
    if (ev.bbt !== undefined && baselineTempC !== null) {
      const tC = toC(ev.bbt, ev.bbtUnit ?? 'C');
      if (tC >= 35.0 && tC <= 39.5) {
        lp += logGaussianPdf(tC, state === 0 ? baselineTempC : baselineTempC + 0.32, 0.14);
      }
    }
    // LH strip emission (PCOS-attenuated so elevated LH doesn't falsely confirm ovulation)
    if (ev.lhResult === 'positive') {
      lp += Math.log(state === 0 ? 0.25 : 0.45);
    } else if (ev.lhResult === 'negative') {
      lp += Math.log(state === 0 ? 0.75 : 0.55);
    }
    // Cervical mucus emission
    if (ev.cervicalMucus === 'eggwhite') {
      lp += Math.log(state === 0 ? 0.22 : 0.08);
    } else if (ev.cervicalMucus === 'dry' || ev.cervicalMucus === 'sticky') {
      lp += Math.log(state === 0 ? 0.38 : 0.62);
    } else if (ev.cervicalMucus === 'creamy') {
      lp += Math.log(state === 0 ? 0.4 : 0.3);
    }
    return lp;
  };

  const T = windowEvents.length;
  const alpha: [number, number][] = new Array(T);
  const beta: [number, number][] = new Array(T);

  // Forward pass
  alpha[0] = [
    logInit[0] + emitLog(windowEvents[0], 0),
    logInit[1] + emitLog(windowEvents[0], 1),
  ];
  for (let t = 1; t < T; t += 1) {
    const a0 =
      logSumExp(alpha[t - 1][0] + logTrans[0][0], alpha[t - 1][1] + logTrans[1][0]) +
      emitLog(windowEvents[t], 0);
    const a1 =
      logSumExp(alpha[t - 1][0] + logTrans[0][1], alpha[t - 1][1] + logTrans[1][1]) +
      emitLog(windowEvents[t], 1);
    alpha[t] = [a0, a1];
  }

  // Backward pass
  beta[T - 1] = [0, 0];
  for (let t = T - 2; t >= 0; t -= 1) {
    const e0 = emitLog(windowEvents[t + 1], 0);
    const e1 = emitLog(windowEvents[t + 1], 1);
    const b0 = logSumExp(logTrans[0][0] + e0 + beta[t + 1][0], logTrans[0][1] + e1 + beta[t + 1][1]);
    const b1 = logSumExp(logTrans[1][0] + e0 + beta[t + 1][0], logTrans[1][1] + e1 + beta[t + 1][1]);
    beta[t] = [b0, b1];
  }

  // Smoothed posterior P(Luteal | all observations)
  const probs = windowEvents.map((_, t) => {
    const g0 = alpha[t][0] + beta[t][0];
    const g1 = alpha[t][1] + beta[t][1];
    return Math.exp(g1 - logSumExp(g0, g1));
  });

  // Require 2+ consecutive readings with P(Luteal) >= 0.72 to mark a shift
  let shiftDate: string | null = null;
  for (let t = 1; t < T - 1; t += 1) {
    if (probs[t] >= 0.72 && probs[t + 1] >= 0.72) {
      shiftDate = windowEvents[t].date;
      break;
    }
  }

  const peakPct = Math.round(Math.max(...probs) * 100);
  const latestPct = Math.round(probs[probs.length - 1] * 100);
  const shiftDetected = Boolean(shiftDate && temps.length >= 4);

  return {
    shiftDetected,
    estimatedShiftDate: shiftDetected ? shiftDate : null,
    peakLutealProbPct: peakPct,
    latestLutealProbPct: latestPct,
    observationCount: T,
    baselineTempC: baselineTempC !== null ? Number(baselineTempC.toFixed(2)) : null,
    summary: shiftDetected
      ? `Multi-signal HMM indicates a possible shift around ${shiftDate} (peak luteal posterior ${peakPct}%). Confirm with mid-luteal progesterone if needed clinically.`
      : temps.length < 4
        ? `Only ${temps.length} waking temps logged—add BBT alongside LH strips so elevated PCOS baseline LH cannot trigger false positives.`
        : `No sustained luteal transition detected yet (latest posterior ${latestPct}%). Delayed or anovulatory shifts are common in PCOS.`,
    disclaimer:
      'PCOS-aware HMM is observational only—LH+ alone never confirms ovulation, and it cannot be used for contraception.',
  };
}
