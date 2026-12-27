import AsyncStorage from '@react-native-async-storage/async-storage';
import { BRAND } from '../constants/brand';
import { AppState } from '../types/models';

export interface StateRepository {
  load(): Promise<AppState | null>;
  save(state: AppState): Promise<void>;
  clear(): Promise<void>;
}

export function createEmptyState(): AppState {
  return {
    schemaVersion: BRAND.schemaVersion,
    preferences: {
      displayName: '',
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
      onboardingCompleted: false,
      isDemoData: false,
      doctorQuestions: [
        'Are my fasting insulin and HOMA-IR worth rechecking in 3–6 months?',
        'What options should we consider given my current cycle gap?',
        'Could any of my supplements interact with current prescriptions?',
      ],
    },
    dailyLogs: {},
    cycleEvents: {},
    protocols: [],
    labResults: [],
    experiments: [],
    ultrasoundNote: '',
    diagnosisNote: '',
    lastBackupAt: null,
  };
}

// Local-first AsyncStorage adapter (cross-platform: iOS, Android, Web).
// Structured behind StateRepository so encrypted SQLite / SQLCipher can swap in seamlessly later.
export const localRepository: StateRepository = {
  async load(): Promise<AppState | null> {
    try {
      const raw = await AsyncStorage.getItem(BRAND.storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AppState;
      if (!parsed || typeof parsed !== 'object' || !parsed.preferences) {
        return null;
      }
      const empty = createEmptyState();
      return {
        ...empty,
        ...parsed,
        preferences: {
          ...empty.preferences,
          ...parsed.preferences,
        },
        dailyLogs: parsed.dailyLogs ?? {},
        cycleEvents: parsed.cycleEvents ?? {},
        protocols: parsed.protocols ?? [],
        labResults: parsed.labResults ?? [],
        experiments: parsed.experiments ?? [],
      };
    } catch {
      return null;
    }
  },

  async save(state: AppState): Promise<void> {
    await AsyncStorage.setItem(BRAND.storageKey, JSON.stringify(state));
  },

  async clear(): Promise<void> {
    await AsyncStorage.removeItem(BRAND.storageKey);
  },
};
