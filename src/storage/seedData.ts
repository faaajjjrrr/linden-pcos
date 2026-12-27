import { BRAND } from '../constants/brand';
import {
  AppState,
  CycleEvent,
  DailyLog,
  Experiment,
  LabResult,
  MealPatternTag,
  MovementTag,
  ProtocolItem,
  Severity,
  SymptomKey,
  UserPreferences,
} from '../types/models';
import { addDays, getTodayIso } from '../utils/dates';

// Deterministic PRNG so demo data stays realistic and reproducible
function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildDemoState(
  overrides?: Partial<UserPreferences>,
): AppState {
  const today = getTodayIso();
  const rand = seededRand(20261226);

  const protocols: ProtocolItem[] = [
    {
      id: 'proto-inositol',
      name: 'Myo-Inositol',
      category: 'supplement',
      dosageNote: '2000 mg AM',
      schedule: 'morning',
      active: true,
      startDate: addDays(today, -62),
    },
    {
      id: 'proto-walk',
      name: 'Post-meal walk',
      category: 'habit',
      dosageNote: '10–15 min after dinner',
      schedule: 'with_meals',
      active: true,
      startDate: addDays(today, -58),
    },
    {
      id: 'proto-spearmint',
      name: 'Spearmint tea',
      category: 'habit',
      dosageNote: '1–2 cups',
      schedule: 'evening',
      active: true,
      startDate: addDays(today, -45),
    },
    {
      id: 'proto-vitd',
      name: 'Vitamin D3',
      category: 'supplement',
      dosageNote: '2000 IU w/ lunch',
      schedule: 'with_meals',
      active: true,
      startDate: addDays(today, -80),
    },
  ];

  // Realistic irregular PCOS cycles over ~180 days: 58d -> 49d -> 41d -> ongoing day ~33
  const cycleEvents: Record<string, CycleEvent> = {};
  const bleedStarts = [
    { start: addDays(today, -172), flows: ['light', 'medium', 'medium', 'light', 'spotting'] as const },
    { start: addDays(today, -114), flows: ['light', 'heavy', 'medium', 'light', 'spotting'] as const },
    { start: addDays(today, -65), flows: ['light', 'medium', 'medium', 'light'] as const },
    { start: addDays(today, -24), flows: ['spotting', 'light', 'medium', 'light', 'spotting'] as const },
  ];
  for (const ep of bleedStarts) {
    ep.flows.forEach((flow, idx) => {
      const d = addDays(ep.start, idx);
      if (d <= today) {
        cycleEvents[d] = { date: d, flow };
      }
    });
  }
  // Occasional mid-cycle spotting episode (common with PCOS)
  cycleEvents[addDays(today, -42)] = {
    date: addDays(today, -42),
    flow: 'spotting',
  };

  // Generate 90 days of daily logs with realistic patterns
  const dailyLogs: Record<string, DailyLog> = {};
  let prevCarbOrSugar = false;
  let prev2CarbOrSugar = false;

  for (let offset = -89; offset <= 0; offset += 1) {
    const date = addDays(today, offset);
    const inProtoWindow = offset >= -60;
    const rawSleep = Math.max(5.0, Math.min(8.5, 6.2 + (rand() * 2.4) + (inProtoWindow ? 0.25 : 0)));
    const sleepHours = Math.round(rawSleep * 2) / 2;
    const shortSleep = sleepHours < 6.5;

    const stress = Math.min(5, Math.max(1, Math.round(2.4 + rand() * 2.2 - (inProtoWindow ? 0.2 : 0))));
    const didWalk = rand() < (inProtoWindow ? 0.68 : 0.34);
    const didStrength = rand() < 0.24;
    const movement: MovementTag[] = [];
    if (didWalk) movement.push('walk');
    if (didStrength) movement.push('strength');
    if (!didWalk && !didStrength && rand() < 0.16) movement.push('yoga');
    if (movement.length === 0) movement.push('rest');

    const hadSugarOrCarb = rand() < (inProtoWindow ? 0.28 : 0.5);
    const mealPatterns: MealPatternTag[] = hadSugarOrCarb
      ? ['carb_heavy', rand() < 0.65 ? 'sugar_craving' : 'balanced']
      : ['protein_first', 'balanced'];

    const protocolsTaken: string[] = [];
    if (offset >= -80 && rand() < 0.88) protocolsTaken.push('proto-vitd');
    if (offset >= -62 && rand() < 0.84) protocolsTaken.push('proto-inositol');
    if (offset >= -58 && didWalk) protocolsTaken.push('proto-walk');
    if (offset >= -45 && rand() < 0.72) protocolsTaken.push('proto-spearmint');

    const isBleedDay = Boolean(cycleEvents[date] && cycleEvents[date].flow !== 'none');

    const rawEnergy =
      3.1 +
      (sleepHours >= 7 ? 0.8 : -0.75) +
      (didWalk || didStrength ? 0.45 : -0.15) +
      (inProtoWindow ? 0.35 : 0) +
      (isBleedDay ? -0.4 : 0) +
      (rand() - 0.5) * 0.6;
    const energy = Math.min(5, Math.max(1, Math.round(rawEnergy)));

    const rawMood =
      3.2 + (stress <= 2 ? 0.7 : stress >= 4 ? -0.55 : 0) + (rand() - 0.5) * 0.9;
    const mood = Math.min(5, Math.max(1, Math.round(rawMood)));

    const symptoms: Partial<Record<SymptomKey, Severity>> = {};

    const cravingScore =
      (inProtoWindow ? 0.4 : 1.4) + (shortSleep ? 0.7 : 0) + (rand() * 0.9 - 0.3);
    if (cravingScore >= 0.9) symptoms.cravings = Math.min(3, Math.round(cravingScore)) as Severity;

    const bloatScore = (didWalk ? 0.3 : 1.15) + (isBleedDay ? 0.9 : 0) + (rand() * 0.7);
    if (bloatScore >= 0.95) symptoms.bloating = Math.min(3, Math.round(bloatScore)) as Severity;

    const acneScore = (prev2CarbOrSugar ? 1.55 : 0.45) + (rand() * 0.8);
    if (acneScore >= 1.0) symptoms.acne = Math.min(3, Math.round(acneScore)) as Severity;

    const fatigueScore =
      (stress >= 4 ? 1.45 : 0.55) + (shortSleep ? 0.8 : 0) + (rand() * 0.6);
    if (fatigueScore >= 1.1) symptoms.fatigue = Math.min(3, Math.round(fatigueScore)) as Severity;

    if (isBleedDay) {
      symptoms.pelvic_pain = (cycleEvents[date].flow === 'heavy' ? 2 : 1) as Severity;
    }
    if (stress >= 4 && rand() < 0.55) {
      symptoms.anxiety = (rand() < 0.4 ? 2 : 1) as Severity;
    }
    if (rand() < 0.22) {
      symptoms.hair_shed = 1;
    }
    if (rand() < 0.18) {
      symptoms.brain_fog = 1;
    }

    dailyLogs[date] = {
      date,
      energy,
      mood,
      sleepHours,
      sleepQuality: shortSleep ? 2 : sleepHours >= 7.5 ? 4 : 3,
      stress,
      symptoms,
      movement,
      mealPatterns,
      protocolsTaken,
      note:
        offset === -23
          ? 'Spotting turned into full flow overnight. Lower cramping than last cycle.'
          : offset === -6
            ? 'Slept deeply after evening walk—morning cravings felt much quieter.'
            : offset === 0
              ? 'Demo sample entry — tap any chip to customize or start fresh in Settings.'
              : undefined,
      updatedAt: `${date}T20:15:00.000Z`,
    };

    prev2CarbOrSugar = prevCarbOrSugar;
    prevCarbOrSugar = hadSugarOrCarb;
  }

  const labResults: LabResult[] = [
    // Older panel ~6 months ago
    { id: 'lab-1', panelDate: addDays(today, -170), marker: 'fasting_insulin', value: 18.4, unit: 'µIU/mL', refMin: 2, refMax: 15, source: 'Clinic Panel' },
    { id: 'lab-2', panelDate: addDays(today, -170), marker: 'fasting_glucose', value: 96, unit: 'mg/dL', refMin: 70, refMax: 99, source: 'Clinic Panel' },
    { id: 'lab-3', panelDate: addDays(today, -170), marker: 'hba1c', value: 5.5, unit: '%', refMin: 4.0, refMax: 5.6, source: 'Clinic Panel' },
    { id: 'lab-4', panelDate: addDays(today, -170), marker: 'total_testosterone', value: 64, unit: 'ng/dL', refMin: 15, refMax: 70, source: 'Clinic Panel' },
    { id: 'lab-5', panelDate: addDays(today, -170), marker: 'shbg', value: 26, unit: 'nmol/L', refMin: 24, refMax: 122, source: 'Clinic Panel' },
    { id: 'lab-6', panelDate: addDays(today, -170), marker: 'lh', value: 11.4, unit: 'mIU/mL', refMin: 2, refMax: 15, source: 'Clinic Panel' },
    { id: 'lab-7', panelDate: addDays(today, -170), marker: 'fsh', value: 4.6, unit: 'mIU/mL', refMin: 3, refMax: 10, source: 'Clinic Panel' },
    { id: 'lab-8', panelDate: addDays(today, -170), marker: 'tsh', value: 2.1, unit: 'mIU/L', refMin: 0.4, refMax: 4.0, source: 'Clinic Panel' },
    { id: 'lab-9', panelDate: addDays(today, -170), marker: 'vitamin_d', value: 21, unit: 'ng/mL', refMin: 30, refMax: 80, source: 'Clinic Panel' },
    // Recent panel ~18 days ago
    { id: 'lab-10', panelDate: addDays(today, -18), marker: 'fasting_insulin', value: 12.1, unit: 'µIU/mL', refMin: 2, refMax: 15, source: 'Follow-up Panel' },
    { id: 'lab-11', panelDate: addDays(today, -18), marker: 'fasting_glucose', value: 90, unit: 'mg/dL', refMin: 70, refMax: 99, source: 'Follow-up Panel' },
    { id: 'lab-12', panelDate: addDays(today, -18), marker: 'hba1c', value: 5.3, unit: '%', refMin: 4.0, refMax: 5.6, source: 'Follow-up Panel' },
    { id: 'lab-13', panelDate: addDays(today, -18), marker: 'total_testosterone', value: 51, unit: 'ng/dL', refMin: 15, refMax: 70, source: 'Follow-up Panel' },
    { id: 'lab-14', panelDate: addDays(today, -18), marker: 'shbg', value: 38, unit: 'nmol/L', refMin: 24, refMax: 122, source: 'Follow-up Panel' },
    { id: 'lab-15', panelDate: addDays(today, -18), marker: 'lh', value: 8.9, unit: 'mIU/mL', refMin: 2, refMax: 15, source: 'Follow-up Panel' },
    { id: 'lab-16', panelDate: addDays(today, -18), marker: 'fsh', value: 4.9, unit: 'mIU/mL', refMin: 3, refMax: 10, source: 'Follow-up Panel' },
    { id: 'lab-17', panelDate: addDays(today, -18), marker: 'vitamin_d', value: 36, unit: 'ng/mL', refMin: 30, refMax: 80, source: 'Follow-up Panel' },
    { id: 'lab-18', panelDate: addDays(today, -18), marker: 'prolactin', value: 14.2, unit: 'ng/mL', refMin: 4, refMax: 23, source: 'Follow-up Panel' },
  ];

  const experiments: Experiment[] = [
    {
      id: 'exp-1',
      title: '12-min walk after dinner',
      protocolId: 'proto-walk',
      startDate: addDays(today, -28),
      endDate: today,
      targetSymptoms: ['cravings', 'bloating', 'fatigue'],
      status: 'active',
      reflection: 'Less afternoon slump and quieter evening sweet cravings on walk days.',
    },
    {
      id: 'exp-2',
      title: 'Spearmint tea before bed',
      protocolId: 'proto-spearmint',
      startDate: addDays(today, -45),
      endDate: addDays(today, -15),
      targetSymptoms: ['acne', 'anxiety'],
      status: 'completed',
      reflection: 'Calm evening ritual; chin breakouts eased slightly after week 3.',
    },
  ];

  return {
    schemaVersion: BRAND.schemaVersion,
    preferences: {
      displayName: 'Maya',
      goalMode: 'symptoms',
      hideWeight: true,
      hideTtcFields: true,
      weightUnit: 'kg',
      tempUnit: 'C',
      reminderEnabled: false,
      reminderTime: '20:30',
      pinEnabled: false,
      biometricsEnabled: false,
      pinHash: null,
      pinSalt: null,
      onboardingCompleted: true,
      isDemoData: true,
      doctorQuestions: [
        'My fasting insulin moved from 18.4 to 12.1 — should we keep my current plan and retest in 6 months?',
        'My cycles moved from 58 → 49 → 41 days. What signals confirm steady progress?',
        'Would checking Free Testosterone and DHEA-S add anything useful next visit?',
      ],
      ...overrides,
    },
    dailyLogs,
    cycleEvents,
    protocols,
    labResults,
    experiments,
    ultrasoundNote: 'Sample note: bilateral polycystic ovarian morphology noted on prior pelvic ultrasound.',
    diagnosisNote: 'Sample note: PCOS discussed based on irregular cycles + borderline elevated androgens.',
    lastBackupAt: null,
  };
}
