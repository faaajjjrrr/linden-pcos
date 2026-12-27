export type GoalMode =
  | 'symptoms'
  | 'understand_cycle'
  | 'ttc'
  | 'newly_diagnosed';

export type FlowIntensity = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';

export type CervicalMucus = 'none' | 'dry' | 'sticky' | 'creamy' | 'eggwhite';

export type LhStripResult = 'none' | 'negative' | 'positive';

export type MealPatternTag =
  | 'protein_first'
  | 'balanced'
  | 'carb_heavy'
  | 'sugar_craving'
  | 'skipped';

export type MovementTag = 'walk' | 'strength' | 'yoga' | 'cardio' | 'rest';

export type Severity = 0 | 1 | 2 | 3;

export type SymptomKey =
  | 'fatigue'
  | 'bloating'
  | 'acne'
  | 'cravings'
  | 'mood_low'
  | 'anxiety'
  | 'hair_shed'
  | 'facial_hair'
  | 'pelvic_pain'
  | 'brain_fog'
  | 'breast_tenderness'
  | 'headache';

export interface UserPreferences {
  displayName: string;
  goalMode: GoalMode;
  hideWeight: boolean;
  hideTtcFields: boolean;
  weightUnit: 'kg' | 'lb';
  tempUnit: 'C' | 'F';
  reminderEnabled: boolean;
  reminderTime: string; // HH:MM
  pinEnabled: boolean;
  biometricsEnabled: boolean;
  pinHash: string | null;
  pinSalt: string | null;
  onboardingCompleted: boolean;
  isDemoData: boolean;
  doctorQuestions: string[];
}

export interface CycleEvent {
  date: string; // YYYY-MM-DD local date
  flow: FlowIntensity;
  lhResult?: LhStripResult;
  bbt?: number; // stored in Celsius or user unit per unit field
  bbtUnit?: 'C' | 'F';
  cervicalMucus?: CervicalMucus;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD local date
  energy: number; // 1..5
  mood: number; // 1..5
  sleepHours: number; // 0..14
  sleepQuality: number; // 1..5
  stress: number; // 1..5
  symptoms: Partial<Record<SymptomKey, Severity>>;
  movement: MovementTag[];
  mealPatterns: MealPatternTag[];
  protocolsTaken: string[]; // protocol IDs
  weight?: number;
  weightUnit?: 'kg' | 'lb';
  note?: string;
  updatedAt: string;
}

export interface ProtocolItem {
  id: string;
  name: string;
  category: 'medication' | 'supplement' | 'habit';
  dosageNote: string;
  schedule: 'morning' | 'evening' | 'daily' | 'with_meals';
  active: boolean;
  startDate: string; // YYYY-MM-DD
}

export type LabCategory = 'metabolic' | 'androgens' | 'reproductive' | 'thyroid';

export type LabMarkerKey =
  | 'fasting_insulin'
  | 'fasting_glucose'
  | 'hba1c'
  | 'total_testosterone'
  | 'free_testosterone'
  | 'dheas'
  | 'shbg'
  | 'lh'
  | 'fsh'
  | 'amh'
  | 'tsh'
  | 'prolactin'
  | 'vitamin_d';

export interface LabResult {
  id: string;
  panelDate: string; // YYYY-MM-DD
  marker: LabMarkerKey;
  value: number;
  unit: string;
  refMin?: number;
  refMax?: number;
  source?: string;
  note?: string;
}

export interface Experiment {
  id: string;
  title: string;
  protocolId?: string;
  startDate: string;
  endDate: string;
  targetSymptoms: SymptomKey[];
  status: 'active' | 'completed';
  reflection?: string;
}

export interface AppState {
  schemaVersion: number;
  preferences: UserPreferences;
  dailyLogs: Record<string, DailyLog>;
  cycleEvents: Record<string, CycleEvent>;
  protocols: ProtocolItem[];
  labResults: LabResult[];
  experiments: Experiment[];
  ultrasoundNote: string;
  diagnosisNote: string;
  lastBackupAt: string | null;
}

export type TabKey = 'today' | 'cycle' | 'labs' | 'insights' | 'report';
