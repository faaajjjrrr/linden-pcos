import { CycleEvent, FlowIntensity } from '../types/models';
import { diffDays, getTodayIso } from './dates';

export interface BleedEpisode {
  id: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  isSpottingOnly: boolean;
  peakFlow: FlowIntensity;
  days: CycleEvent[];
}

export interface CycleSpan {
  index: number;
  startDate: string;
  endDate: string | null; // null if current ongoing cycle
  lengthDays: number;
  bleedDays: number;
  isOngoing: boolean;
}

export interface CycleSummary {
  episodes: BleedEpisode[];
  completedCycles: CycleSpan[];
  currentCycleDay: number | null;
  currentCycleStart: string | null;
  daysSinceLastBleed: number | null;
  minLength: number | null;
  medianLength: number | null;
  maxLength: number | null;
  variabilityDays: number | null; // max - min
  spottingOnlyCount: number;
  needsLongGapNote: boolean; // >= 90 days without a full bleed
  hasIrregularPattern: boolean; // range >= 8 days or any cycle > 35 or < 21
  statusTone: 'calm' | 'watch';
  headlineLabel: string;
  subLabel: string;
}

const FLOW_RANK: Record<FlowIntensity, number> = {
  none: 0,
  spotting: 1,
  light: 2,
  medium: 3,
  heavy: 4,
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return sorted[mid];
}

export function deriveBleedEpisodes(
  cycleEvents: Record<string, CycleEvent>,
): BleedEpisode[] {
  const activeEvents = Object.values(cycleEvents)
    .filter((ev) => ev.flow !== 'none')
    .sort((a, b) => a.date.localeCompare(b.date));

  if (activeEvents.length === 0) return [];

  const episodes: BleedEpisode[] = [];
  let bucket: CycleEvent[] = [activeEvents[0]];

  for (let i = 1; i < activeEvents.length; i += 1) {
    const prev = bucket[bucket.length - 1];
    const curr = activeEvents[i];
    // Group bleed days separated by <= 2 dry days into the same episode
    if (diffDays(prev.date, curr.date) <= 3) {
      bucket.push(curr);
    } else {
      episodes.push(finalizeEpisode(bucket));
      bucket = [curr];
    }
  }
  episodes.push(finalizeEpisode(bucket));
  return episodes;
}

function finalizeEpisode(days: CycleEvent[]): BleedEpisode {
  let peak: FlowIntensity = 'none';
  for (const d of days) {
    if (FLOW_RANK[d.flow] > FLOW_RANK[peak]) peak = d.flow;
  }
  const startDate = days[0].date;
  const endDate = days[days.length - 1].date;
  return {
    id: `${startDate}_${endDate}`,
    startDate,
    endDate,
    durationDays: diffDays(startDate, endDate) + 1,
    isSpottingOnly: peak === 'spotting',
    peakFlow: peak,
    days,
  };
}

export function computeCycleSummary(
  cycleEvents: Record<string, CycleEvent>,
  todayIso: string = getTodayIso(),
): CycleSummary {
  const episodes = deriveBleedEpisodes(cycleEvents);
  const fullBleeds = episodes.filter((ep) => !ep.isSpottingOnly);
  const spottingOnlyCount = episodes.filter((ep) => ep.isSpottingOnly).length;

  if (fullBleeds.length === 0) {
    return {
      episodes,
      completedCycles: [],
      currentCycleDay: null,
      currentCycleStart: null,
      daysSinceLastBleed: null,
      minLength: null,
      medianLength: null,
      maxLength: null,
      variabilityDays: null,
      spottingOnlyCount,
      needsLongGapNote: false,
      hasIrregularPattern: false,
      statusTone: 'calm',
      headlineLabel: 'No full bleed logged yet',
      subLabel: 'When you log a light, medium, or heavy bleed, cycle gaps appear here—never “late” warnings.',
    };
  }

  const completedCycles: CycleSpan[] = [];
  for (let i = 0; i < fullBleeds.length - 1; i += 1) {
    const start = fullBleeds[i];
    const next = fullBleeds[i + 1];
    const len = diffDays(start.startDate, next.startDate);
    if (len > 0) {
      completedCycles.push({
        index: i + 1,
        startDate: start.startDate,
        endDate: next.startDate,
        lengthDays: len,
        bleedDays: start.durationDays,
        isOngoing: false,
      });
    }
  }

  const latestBleed = fullBleeds[fullBleeds.length - 1];
  const currentCycleDay = Math.max(1, diffDays(latestBleed.startDate, todayIso) + 1);
  const daysSinceLastBleed = Math.max(0, diffDays(latestBleed.endDate, todayIso));

  const lengths = completedCycles.map((c) => c.lengthDays);
  const minLength = lengths.length ? Math.min(...lengths) : null;
  const maxLength = lengths.length ? Math.max(...lengths) : null;
  const medianLength = median(lengths);
  const variabilityDays =
    minLength !== null && maxLength !== null ? maxLength - minLength : null;

  const needsLongGapNote = currentCycleDay >= 90;
  const hasIrregularPattern =
    (variabilityDays !== null && variabilityDays >= 8) ||
    lengths.some((l) => l > 35 || l < 21) ||
    currentCycleDay > 35;

  let headlineLabel = `Day ${currentCycleDay}`;
  let subLabel =
    medianLength !== null
      ? `Observed range: ${minLength}–${maxLength} days (median ${medianLength}d).`
      : 'First recorded cycle in progress—tracking rhythm over time.';

  if (needsLongGapNote) {
    headlineLabel = `Day ${currentCycleDay} · Long gap`;
    subLabel =
      'It has been 90+ days since your last full bleed. Consider bringing this timeline to a clinician to discuss endometrial health.';
  } else if (currentCycleDay > 35) {
    subLabel =
      medianLength !== null
        ? `Extended cycle window. Your recorded median is ${medianLength} days—no rush, just steady tracking.`
        : 'Longer cycles are common with PCOS. Your log helps spot patterns over time.';
  }

  return {
    episodes,
    completedCycles,
    currentCycleDay,
    currentCycleStart: latestBleed.startDate,
    daysSinceLastBleed,
    minLength,
    medianLength,
    maxLength,
    variabilityDays,
    spottingOnlyCount,
    needsLongGapNote,
    hasIrregularPattern,
    statusTone: needsLongGapNote ? 'watch' : 'calm',
    headlineLabel,
    subLabel,
  };
}
