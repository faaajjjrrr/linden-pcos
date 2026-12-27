import { AppState } from '../types/models';
import { computeCycleSummary } from './cycleEngine';
import { getComputedLabPairs } from './exports';
import { computeSymptomStats } from './insightsEngine';
import { normalizeLabResult } from './labUnits';

export interface ClueDimension {
  key: 'metabolic' | 'androgen' | 'cycle';
  label: string;
  score: number | null; // 0..100 observational clue density (null if insufficient inputs)
  evidence: string[];
  promptQuestion: string;
}

export interface EducationalPatternProfile {
  dimensions: ClueDimension[];
  summary: string;
  disclaimer: string;
}

/**
 * Transparent, non-diagnostic educational clue scorer.
 * Summarizes which dimensions show more logged cues so patients can ask sharper doctor questions.
 * Explicitly NOT a medical diagnosis or Rotterdam phenotype determination.
 */
export function buildEducationalPatternProfile(state: AppState): EducationalPatternProfile {
  const cycle = computeCycleSummary(state.cycleEvents);
  const symStats = new Map(
    computeSymptomStats(state.dailyLogs, 90).map((s) => [s.key, s]),
  );
  const derived = getComputedLabPairs(state.labResults);
  const latestLabs = new Map<string, ReturnType<typeof normalizeLabResult>>();
  for (const r of [...state.labResults].sort((a, b) => a.panelDate.localeCompare(b.panelDate))) {
    latestLabs.set(r.marker, normalizeLabResult(r));
  }

  // 1. Metabolic / insulin-sensitivity clues
  const metaEvidence: string[] = [];
  let metaPts = 0;
  let metaPossible = 0;

  if (derived.homaIR) {
    metaPossible += 45;
    if (derived.homaIR.value >= 2.5) {
      metaPts += 45;
      metaEvidence.push(`Est. HOMA-IR ${derived.homaIR.value} (above ~2.5)`);
    } else if (derived.homaIR.value >= 1.9) {
      metaPts += 26;
      metaEvidence.push(`Est. HOMA-IR ${derived.homaIR.value} (borderline)`);
    } else {
      metaEvidence.push(`Est. HOMA-IR ${derived.homaIR.value} (lower range)`);
    }
  }
  const hba1c = latestLabs.get('hba1c');
  if (hba1c) {
    metaPossible += 25;
    if (hba1c.value >= 5.7) {
      metaPts += 25;
      metaEvidence.push(`HbA1c ${hba1c.value}%`);
    } else if (hba1c.value >= 5.4) {
      metaPts += 12;
      metaEvidence.push(`HbA1c ${hba1c.value}% (upper normal)`);
    }
  }
  const crave = symStats.get('cravings');
  const fat = symStats.get('fatigue');
  if (Object.keys(state.dailyLogs).length >= 14) {
    metaPossible += 30;
    if (crave && crave.pctOfLogs >= 35) {
      metaPts += 15;
      metaEvidence.push(`Cravings logged ${crave.pctOfLogs}% of days`);
    }
    if (fat && fat.pctOfLogs >= 40) {
      metaPts += 15;
      metaEvidence.push(`Fatigue logged ${fat.pctOfLogs}% of days`);
    }
  }

  // 2. Androgen-related clues
  const andEvidence: string[] = [];
  let andPts = 0;
  let andPossible = 0;

  const totT = latestLabs.get('total_testosterone');
  if (totT) {
    andPossible += 35;
    if (totT.value >= 55) {
      andPts += 35;
      andEvidence.push(`Total T ${totT.value} ${totT.unit}`);
    } else if (totT.value >= 45) {
      andPts += 20;
      andEvidence.push(`Total T ${totT.value} ${totT.unit} (upper half)`);
    }
  }
  const shbg = latestLabs.get('shbg');
  if (shbg) {
    andPossible += 25;
    if (shbg.value <= 30) {
      andPts += 25;
      andEvidence.push(`SHBG ${shbg.value} ${shbg.unit} (lower range)`);
    } else if (shbg.value <= 40) {
      andPts += 12;
      andEvidence.push(`SHBG ${shbg.value} ${shbg.unit}`);
    }
  }
  if (Object.keys(state.dailyLogs).length >= 14) {
    andPossible += 40;
    const acne = symStats.get('acne');
    const hair = symStats.get('hair_shed');
    const hirs = symStats.get('facial_hair');
    if (acne && acne.pctOfLogs >= 35) {
      andPts += 20;
      andEvidence.push(`Acne logged ${acne.pctOfLogs}% of days`);
    }
    if (hair && hair.pctOfLogs >= 20) {
      andPts += 10;
      andEvidence.push(`Hair shedding logged ${hair.pctOfLogs}% of days`);
    }
    if (hirs && hirs.pctOfLogs >= 15) {
      andPts += 10;
      andEvidence.push(`Hirsutism logged ${hirs.pctOfLogs}% of days`);
    }
  }

  // 3. Cycle-rhythm clues
  const cycEvidence: string[] = [];
  let cycPts = 0;
  let cycPossible = 0;
  if (cycle.currentCycleDay !== null) {
    cycPossible = 100;
    if (cycle.needsLongGapNote) {
      cycPts += 55;
      cycEvidence.push(`Current cycle day ${cycle.currentCycleDay} (90+ day gap)`);
    } else if (cycle.hasIrregularPattern) {
      cycPts += 40;
      cycEvidence.push(`Cycle variability (${cycle.minLength ?? '—'}–${cycle.maxLength ?? '—'}d)`);
    }
    if (cycle.medianLength !== null && cycle.medianLength > 35) {
      cycPts += 30;
      cycEvidence.push(`Median gap ${cycle.medianLength} days`);
    }
    if (cycle.spottingOnlyCount > 0) {
      cycPts += 15;
      cycEvidence.push(`${cycle.spottingOnlyCount} spotting-only episode(s)`);
    }
  }

  const scoreOf = (pts: number, possible: number) =>
    possible === 0 ? null : Math.min(100, Math.round((pts / possible) * 100));

  const dimensions: ClueDimension[] = [
    {
      key: 'metabolic',
      label: 'Metabolic / insulin cues',
      score: scoreOf(metaPts, metaPossible),
      evidence: metaEvidence,
      promptQuestion: 'Should we review fasting insulin, HOMA-IR, or meal timing at my next visit?',
    },
    {
      key: 'androgen',
      label: 'Androgen-related cues',
      score: scoreOf(andPts, andPossible),
      evidence: andEvidence,
      promptQuestion: 'Would checking Free Testosterone, DHEA-S, or SHBG clarify my acne/hair trends?',
    },
    {
      key: 'cycle',
      label: 'Cycle-rhythm cues',
      score: scoreOf(cycPts, cycPossible),
      evidence: cycEvidence,
      promptQuestion: 'Given my observed cycle range, what signs show healthy endometrial turnover?',
    },
  ];

  const ranked = [...dimensions]
    .filter((d) => d.score !== null)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const summary =
    ranked.length === 0
      ? 'Log 14+ check-ins, lab panels, or full bleeds to see which areas carry the strongest educational discussion cues.'
      : `Strongest concentration of logged cues: ${ranked[0].label.toLowerCase()}${ranked[0].score !== null ? ` (${ranked[0].score}/100)` : ''}. Use this strictly as a structured starting point with your clinician.`;

  return {
    dimensions,
    summary,
    disclaimer:
      'Educational discussion profile only—NOT a medical diagnosis or Rotterdam phenotype classification.',
  };
}
