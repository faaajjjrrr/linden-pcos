import { LOINC_MAP } from '../constants/loinc';
import { AppState } from '../types/models';
import { diffDays } from './dates';
import { normalizeLabResult } from './labUnits';

/**
 * Generates a strictly de-identified longitudinal snapshot for opt-in
 * IRB/consent-backed clinical pilot research.
 * Strips: displayName, free-text notes, lab clinic names, exact calendar dates, PIN fields.
 */
export function buildDeidentifiedResearchExport(state: AppState): string {
  const allDates = [
    ...Object.keys(state.dailyLogs),
    ...Object.keys(state.cycleEvents),
    ...state.labResults.map((l) => l.panelDate),
  ].sort();

  const anchorDate = allDates[0] ?? '2026-01-01';
  const relDay = (iso: string) => diffDays(anchorDate, iso);

  const dailyRecords = Object.values(state.dailyLogs)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => ({
      dayOffset: relDay(l.date),
      energy: l.energy,
      mood: l.mood,
      sleepHours: l.sleepHours,
      stress: l.stress,
      symptoms: l.symptoms,
      movement: l.movement,
      mealPatterns: l.mealPatterns,
      activeProtocolCount: l.protocolsTaken.length,
    }));

  const cycleEvents = Object.values(state.cycleEvents)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((ev) => ({
      dayOffset: relDay(ev.date),
      flow: ev.flow,
      lhResult: ev.lhResult ?? 'none',
      hasBbt: ev.bbt !== undefined,
    }));

  const labs = state.labResults.map((r) => {
    const n = normalizeLabResult(r);
    return {
      dayOffset: relDay(r.panelDate),
      marker: r.marker,
      loinc: LOINC_MAP[r.marker]?.code ?? null,
      valueCanonical: n.value,
      unitCanonical: n.unit,
    };
  });

  return JSON.stringify(
    {
      format: 'linden-deidentified-research-v1',
      consentRequired: true,
      piiRemoved: true,
      goalMode: state.preferences.goalMode,
      dailyRecords,
      cycleEvents,
      labs,
    },
    null,
    2,
  );
}
