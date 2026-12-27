import { CycleEvent } from '../types/models';
import { diffDays } from './dates';

export interface BbTShiftResult {
  detected: boolean;
  shiftDate: string | null;
  coverlineC: number | null;
  preShiftAvgC: number | null;
  postShiftAvgC: number | null;
  sampleCount: number;
  note: string;
}

function toCelsius(temp: number, unit: 'C' | 'F' = 'C'): number {
  return unit === 'F' ? ((temp - 32) * 5) / 9 : temp;
}

/**
 * Observational "3-over-6" thermal shift check (Sensiplan-inspired).
 * Checks for 3 consecutive readings >= 0.2°C above the highest of the previous 6 readings.
 * Strictly observational: NOT contraception guidance and may be noisy in anovulatory PCOS cycles.
 */
export function detectBbtThermalShift(
  cycleEvents: Record<string, CycleEvent>,
): BbTShiftResult {
  const points = Object.values(cycleEvents)
    .filter((ev) => ev.bbt !== undefined && Number.isFinite(ev.bbt))
    .map((ev) => ({
      date: ev.date,
      tempC: toCelsius(ev.bbt!, ev.bbtUnit ?? 'C'),
    }))
    .filter((pt) => pt.tempC >= 35.0 && pt.tempC <= 39.5)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (points.length < 9) {
    return {
      detected: false,
      shiftDate: null,
      coverlineC: null,
      preShiftAvgC: null,
      postShiftAvgC: null,
      sampleCount: points.length,
      note:
        points.length === 0
          ? 'Optional: log morning waking temps (BBT) to check for sustained thermal shifts.'
          : `${points.length}/9 waking temps logged. At least 9 readings (6 baseline + 3 elevated) are needed to evaluate a thermal shift.`,
    };
  }

  // Scan latest valid 3-over-6 pattern where days are reasonably contiguous (<= 3d gaps)
  for (let i = points.length - 3; i >= 6; i -= 1) {
    const pre6 = points.slice(i - 6, i);
    const post3 = points.slice(i, i + 3);

    // Ensure points span a realistic cycle window (no month-long missing stretches)
    if (diffDays(pre6[0].date, post3[2].date) > 18) continue;

    const coverline = Math.max(...pre6.map((p) => p.tempC));
    const allAbove = post3.every((p) => p.tempC > coverline + 0.01);
    const thirdHighEnough = post3[2].tempC >= coverline + 0.2;
    const avgAbove =
      post3.reduce((s, p) => s + p.tempC, 0) / 3 >= coverline + 0.15;

    if (allAbove && (thirdHighEnough || avgAbove)) {
      const preAvg = pre6.reduce((s, p) => s + p.tempC, 0) / 6;
      const postAvg = post3.reduce((s, p) => s + p.tempC, 0) / 3;
      return {
        detected: true,
        shiftDate: post3[0].date,
        coverlineC: Number(coverline.toFixed(2)),
        preShiftAvgC: Number(preAvg.toFixed(2)),
        postShiftAvgC: Number(postAvg.toFixed(2)),
        sampleCount: points.length,
        note:
          'Observational thermal shift detected (3 readings above prior 6 baseline temps). Do NOT rely on this for contraception; discuss with your clinician alongside other signs.',
      };
    }
  }

  return {
    detected: false,
    shiftDate: null,
    coverlineC: null,
    preShiftAvgC: null,
    postShiftAvgC: null,
    sampleCount: points.length,
    note:
      'No sustained 3-over-6 thermal shift detected in logged temperatures. Biphasic shifts can be delayed or absent in irregular/PCOS cycles.',
  };
}
