import {
  FlowIntensity,
  GoalMode,
  LabCategory,
  LabMarkerKey,
  MealPatternTag,
  MovementTag,
  SymptomKey,
} from '../types/models';

export interface SymptomDef {
  key: SymptomKey;
  label: string;
  shortLabel: string;
  group: 'metabolic' | 'androgen' | 'cycle' | 'mental';
}

export const SYMPTOM_CATALOG: SymptomDef[] = [
  { key: 'fatigue', label: 'Low energy / fatigue', shortLabel: 'Fatigue', group: 'metabolic' },
  { key: 'cravings', label: 'Sugar / carb cravings', shortLabel: 'Cravings', group: 'metabolic' },
  { key: 'bloating', label: 'Bloating', shortLabel: 'Bloating', group: 'metabolic' },
  { key: 'brain_fog', label: 'Brain fog', shortLabel: 'Brain fog', group: 'metabolic' },
  { key: 'acne', label: 'Acne flare', shortLabel: 'Acne', group: 'androgen' },
  { key: 'hair_shed', label: 'Hair shedding', shortLabel: 'Hair shed', group: 'androgen' },
  { key: 'facial_hair', label: 'Facial/body hair growth', shortLabel: 'Hirsutism', group: 'androgen' },
  { key: 'pelvic_pain', label: 'Pelvic / cramp pain', shortLabel: 'Pelvic pain', group: 'cycle' },
  { key: 'breast_tenderness', label: 'Breast tenderness', shortLabel: 'Tenderness', group: 'cycle' },
  { key: 'headache', label: 'Headache', shortLabel: 'Headache', group: 'cycle' },
  { key: 'mood_low', label: 'Low mood', shortLabel: 'Low mood', group: 'mental' },
  { key: 'anxiety', label: 'Anxiety / wired', shortLabel: 'Anxiety', group: 'mental' },
];

export const SYMPTOM_MAP: Record<SymptomKey, SymptomDef> = SYMPTOM_CATALOG.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<SymptomKey, SymptomDef>,
);

export const FLOW_OPTIONS: { value: FlowIntensity; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'spotting', label: 'Spotting' },
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
];

export const MEAL_OPTIONS: { value: MealPatternTag; label: string }[] = [
  { value: 'protein_first', label: 'Protein first' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'carb_heavy', label: 'Carb-heavy' },
  { value: 'sugar_craving', label: 'Sweet snack' },
  { value: 'skipped', label: 'Skipped meal' },
];

export const MOVEMENT_OPTIONS: { value: MovementTag; label: string }[] = [
  { value: 'walk', label: 'Walk' },
  { value: 'strength', label: 'Strength' },
  { value: 'yoga', label: 'Yoga / stretch' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'rest', label: 'Rest day' },
];

export const GOAL_MODE_OPTIONS: {
  value: GoalMode;
  title: string;
  subtitle: string;
}[] = [
  {
    value: 'symptoms',
    title: 'Manage symptoms',
    subtitle: 'Track energy, acne, cravings, mood & what eases flares.',
  },
  {
    value: 'understand_cycle',
    title: 'Understand my cycle',
    subtitle: 'Map irregular bleed patterns without “late period” alerts.',
  },
  {
    value: 'newly_diagnosed',
    title: 'Newly diagnosed',
    subtitle: 'Organize labs, habits, and clear questions for your doctor.',
  },
  {
    value: 'ttc',
    title: 'Trying to conceive',
    subtitle: 'Includes optional BBT, LH strips (with PCOS notes) & mucus.',
  },
];

export interface LabMarkerDef {
  key: LabMarkerKey;
  label: string;
  shortLabel: string;
  category: LabCategory;
  defaultUnit: string;
  typicalMin?: number;
  typicalMax?: number;
  clinicalNote: string;
  higherDirectionHint?: string;
}

export const LAB_MARKERS: LabMarkerDef[] = [
  {
    key: 'fasting_insulin',
    label: 'Fasting Insulin',
    shortLabel: 'Fasting Insulin',
    category: 'metabolic',
    defaultUnit: 'µIU/mL',
    typicalMin: 2,
    typicalMax: 15,
    clinicalNote:
      'Checks how hard your pancreas is working to keep blood sugar steady. Many labs use wide upper ranges; discuss context with your doctor.',
  },
  {
    key: 'fasting_glucose',
    label: 'Fasting Glucose',
    shortLabel: 'Fasting Glucose',
    category: 'metabolic',
    defaultUnit: 'mg/dL',
    typicalMin: 70,
    typicalMax: 99,
    clinicalNote:
      'Paired with fasting insulin to estimate insulin resistance (HOMA-IR). Requires an overnight 8–12 hour fast.',
  },
  {
    key: 'hba1c',
    label: 'HbA1c',
    shortLabel: 'HbA1c',
    category: 'metabolic',
    defaultUnit: '%',
    typicalMin: 4.0,
    typicalMax: 5.6,
    clinicalNote:
      'Reflects average blood sugar over the past 2–3 months. Useful for tracking long-term metabolic shifts.',
  },
  {
    key: 'total_testosterone',
    label: 'Total Testosterone',
    shortLabel: 'Total T',
    category: 'androgens',
    defaultUnit: 'ng/dL',
    typicalMin: 15,
    typicalMax: 70,
    clinicalNote:
      'Common androgen evaluated in PCOS. Ranges vary substantially by lab assay and cycle phase.',
  },
  {
    key: 'free_testosterone',
    label: 'Free Testosterone',
    shortLabel: 'Free T',
    category: 'androgens',
    defaultUnit: 'pg/mL',
    typicalMin: 0.5,
    typicalMax: 4.2,
    clinicalNote:
      'Measures unbound, biologically active testosterone. Often helpful alongside SHBG when total levels look borderline.',
  },
  {
    key: 'dheas',
    label: 'DHEA-S',
    shortLabel: 'DHEA-S',
    category: 'androgens',
    defaultUnit: 'µg/dL',
    typicalMin: 35,
    typicalMax: 340,
    clinicalNote:
      'An androgen produced mainly by the adrenal glands. Age-specific lab ranges apply.',
  },
  {
    key: 'shbg',
    label: 'SHBG',
    shortLabel: 'SHBG',
    category: 'androgens',
    defaultUnit: 'nmol/L',
    typicalMin: 24,
    typicalMax: 122,
    clinicalNote:
      'Sex hormone-binding globulin binds testosterone. Lower SHBG is frequently seen alongside insulin resistance.',
  },
  {
    key: 'lh',
    label: 'LH (Luteinizing Hormone)',
    shortLabel: 'LH',
    category: 'reproductive',
    defaultUnit: 'mIU/mL',
    typicalMin: 2,
    typicalMax: 15,
    clinicalNote:
      'Usually drawn on cycle days 2–5 when cycles are regular. Elevated baseline LH can affect ovulation strip accuracy.',
  },
  {
    key: 'fsh',
    label: 'FSH',
    shortLabel: 'FSH',
    category: 'reproductive',
    defaultUnit: 'mIU/mL',
    typicalMin: 3,
    typicalMax: 10,
    clinicalNote:
      'Viewed together with LH (LH:FSH ratio) and clinical context. Ratio alone is not diagnostic of PCOS.',
  },
  {
    key: 'amh',
    label: 'AMH',
    shortLabel: 'AMH',
    category: 'reproductive',
    defaultUnit: 'ng/mL',
    typicalMin: 1.0,
    typicalMax: 4.0,
    clinicalNote:
      'Reflects ovarian reserve / follicle count. Often higher in PCOS and should be interpreted by age.',
  },
  {
    key: 'tsh',
    label: 'TSH',
    shortLabel: 'TSH',
    category: 'thyroid',
    defaultUnit: 'mIU/L',
    typicalMin: 0.4,
    typicalMax: 4.0,
    clinicalNote:
      'Thyroid-stimulating hormone. Checked to rule out thyroid conditions that mimic irregular cycles and fatigue.',
  },
  {
    key: 'prolactin',
    label: 'Prolactin',
    shortLabel: 'Prolactin',
    category: 'thyroid',
    defaultUnit: 'ng/mL',
    typicalMin: 4,
    typicalMax: 23,
    clinicalNote:
      'Checked to rule out other causes of irregular or missed periods. Stress or recent exercise can transiently raise it.',
  },
  {
    key: 'vitamin_d',
    label: 'Vitamin D (25-OH)',
    shortLabel: 'Vitamin D',
    category: 'metabolic',
    defaultUnit: 'ng/mL',
    typicalMin: 30,
    typicalMax: 80,
    clinicalNote:
      'Low Vitamin D is common in PCOS and often reviewed alongside fatigue, mood, and metabolic health.',
  },
];

export const LAB_MARKER_MAP: Record<LabMarkerKey, LabMarkerDef> = LAB_MARKERS.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<LabMarkerKey, LabMarkerDef>,
);

export const LAB_CATEGORY_OPTIONS: { value: 'all' | LabCategory; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'metabolic', label: 'Metabolic' },
  { value: 'androgens', label: 'Androgens' },
  { value: 'reproductive', label: 'Reproductive' },
  { value: 'thyroid', label: 'Rule-out' },
];

export function computeHomaIR(
  fastingInsulinUiuMl: number,
  fastingGlucoseVal: number,
  glucoseUnit: string,
): number | null {
  if (fastingInsulinUiuMl <= 0 || fastingGlucoseVal <= 0) return null;
  const glucoseMgDl =
    glucoseUnit.toLowerCase().includes('mmol')
      ? fastingGlucoseVal * 18.0182
      : fastingGlucoseVal;
  return Number(((fastingInsulinUiuMl * glucoseMgDl) / 405).toFixed(2));
}

export const STARTER_PROTOCOLS = [
  { name: 'Myo-Inositol', category: 'supplement' as const, dosageNote: 'e.g. 2000 mg', schedule: 'morning' as const },
  { name: 'Spearmint tea', category: 'habit' as const, dosageNote: '1–2 cups', schedule: 'evening' as const },
  { name: 'Post-meal walk', category: 'habit' as const, dosageNote: '10–15 min', schedule: 'with_meals' as const },
  { name: 'Vitamin D3', category: 'supplement' as const, dosageNote: 'As prescribed', schedule: 'morning' as const },
  { name: 'Metformin', category: 'medication' as const, dosageNote: 'As prescribed', schedule: 'with_meals' as const },
];
