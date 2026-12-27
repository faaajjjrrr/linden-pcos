import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  createEmptyState,
  localRepository,
} from '../storage/repository';
import { buildDemoState } from '../storage/seedData';
import {
  AppState,
  CycleEvent,
  DailyLog,
  Experiment,
  GoalMode,
  LabResult,
  ProtocolItem,
  UserPreferences,
} from '../types/models';
import { mergeAppStates } from '../utils/importBackup';
import { generateSalt, hashPin } from '../utils/pinHash';

interface AppContextValue {
  state: AppState;
  ready: boolean;
  locked: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  unlockApp: () => void;
  lockApp: () => void;
  completeOnboarding: (opts: {
    displayName: string;
    goalMode: GoalMode;
    hideWeight: boolean;
    hideTtcFields: boolean;
    useDemoData: boolean;
  }) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateDoctorQuestions: (questions: string[]) => void;
  upsertDailyLog: (log: DailyLog) => void;
  upsertCycleEvent: (event: CycleEvent) => void;
  addProtocol: (item: ProtocolItem) => void;
  toggleProtocolActive: (id: string) => void;
  deleteProtocol: (id: string) => void;
  addLabResult: (entry: LabResult) => void;
  addLabResultsBatch: (entries: LabResult[]) => void;
  updateLabResult: (entry: LabResult) => void;
  deleteLabResult: (id: string) => void;
  addExperiment: (exp: Experiment) => void;
  toggleExperimentStatus: (id: string) => void;
  updateExperimentReflection: (id: string, reflection: string) => void;
  deleteExperiment: (id: string) => void;
  updateClinicalNotes: (patch: { diagnosisNote?: string; ultrasoundNote?: string }) => void;
  importAppState: (incoming: AppState, mode: 'replace' | 'merge') => void;
  markBackupDone: () => void;
  setPinCode: (pin: string) => void;
  disablePin: () => void;
  loadDemoData: () => void;
  clearAllData: () => Promise<void>;
}

const AppStateContext = createContext<AppContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => createEmptyState());
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = await localRepository.load();
      if (!alive) return;
      if (saved) {
        setState(saved);
        if (saved.preferences.pinEnabled || saved.preferences.biometricsEnabled) {
          setLocked(true);
        }
      }
      setReady(true);
    })();
    return () => {
      alive = false;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    void localRepository.save(state);
  }, [state, ready]);

  const unlockApp = useCallback(() => setLocked(false), []);
  const lockApp = useCallback(() => setLocked(true), []);

  const completeOnboarding = useCallback(
    (opts: {
      displayName: string;
      goalMode: GoalMode;
      hideWeight: boolean;
      hideTtcFields: boolean;
      useDemoData: boolean;
    }) => {
      if (opts.useDemoData) {
        setState(
          buildDemoState({
            displayName: opts.displayName,
            goalMode: opts.goalMode,
            hideWeight: opts.hideWeight,
            hideTtcFields: opts.hideTtcFields,
            onboardingCompleted: true,
            isDemoData: true,
          }),
        );
        showToast('Sample 90-day journal loaded');
      } else {
        const fresh = createEmptyState();
        fresh.preferences = {
          ...fresh.preferences,
          displayName: opts.displayName,
          goalMode: opts.goalMode,
          hideWeight: opts.hideWeight,
          hideTtcFields: opts.hideTtcFields,
          onboardingCompleted: true,
          isDemoData: false,
        };
        setState(fresh);
        showToast('Welcome to Linden');
      }
    },
    [showToast],
  );

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  const updateDoctorQuestions = useCallback((questions: string[]) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, doctorQuestions: questions },
    }));
  }, []);

  const upsertDailyLog = useCallback((log: DailyLog) => {
    setState((prev) => ({
      ...prev,
      dailyLogs: { ...prev.dailyLogs, [log.date]: log },
    }));
  }, []);

  const upsertCycleEvent = useCallback(
    (event: CycleEvent) => {
      setState((prev) => {
        const nextEvents = { ...prev.cycleEvents };
        const isEmpty =
          event.flow === 'none' &&
          (!event.lhResult || event.lhResult === 'none') &&
          (!event.cervicalMucus || event.cervicalMucus === 'none') &&
          event.bbt === undefined;
        if (isEmpty) {
          delete nextEvents[event.date];
        } else {
          nextEvents[event.date] = event;
        }
        return { ...prev, cycleEvents: nextEvents };
      });
      showToast(event.flow === 'none' ? 'Cycle day updated' : 'Flow logged');
    },
    [showToast],
  );

  const addProtocol = useCallback(
    (item: ProtocolItem) => {
      setState((prev) => ({
        ...prev,
        protocols: [...prev.protocols, item],
      }));
      showToast(`${item.name} added`);
    },
    [showToast],
  );

  const toggleProtocolActive = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      protocols: prev.protocols.map((p) =>
        p.id === id ? { ...p, active: !p.active } : p,
      ),
    }));
  }, []);

  const deleteProtocol = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      protocols: prev.protocols.filter((p) => p.id !== id),
    }));
  }, []);

  const addLabResult = useCallback(
    (entry: LabResult) => {
      setState((prev) => ({
        ...prev,
        labResults: [...prev.labResults, entry],
      }));
      showToast('Lab result saved');
    },
    [showToast],
  );

  const addLabResultsBatch = useCallback(
    (entries: LabResult[]) => {
      if (entries.length === 0) return;
      setState((prev) => ({
        ...prev,
        labResults: [...prev.labResults, ...entries],
      }));
      showToast(`Imported ${entries.length} lab result${entries.length === 1 ? '' : 's'}`);
    },
    [showToast],
  );

  const updateLabResult = useCallback(
    (entry: LabResult) => {
      setState((prev) => ({
        ...prev,
        labResults: prev.labResults.map((r) => (r.id === entry.id ? entry : r)),
      }));
      showToast('Lab result updated');
    },
    [showToast],
  );

  const deleteLabResult = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        labResults: prev.labResults.filter((r) => r.id !== id),
      }));
      showToast('Lab entry removed');
    },
    [showToast],
  );

  const addExperiment = useCallback(
    (exp: Experiment) => {
      setState((prev) => ({
        ...prev,
        experiments: [exp, ...prev.experiments],
      }));
      showToast('4-week experiment started');
    },
    [showToast],
  );

  const toggleExperimentStatus = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      experiments: prev.experiments.map((e) =>
        e.id === id
          ? { ...e, status: e.status === 'active' ? 'completed' : 'active' }
          : e,
      ),
    }));
  }, []);

  const updateExperimentReflection = useCallback((id: string, reflection: string) => {
    setState((prev) => ({
      ...prev,
      experiments: prev.experiments.map((e) =>
        e.id === id ? { ...e, reflection } : e,
      ),
    }));
  }, []);

  const deleteExperiment = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        experiments: prev.experiments.filter((e) => e.id !== id),
      }));
      showToast('Experiment removed');
    },
    [showToast],
  );

  const updateClinicalNotes = useCallback(
    (patch: { diagnosisNote?: string; ultrasoundNote?: string }) => {
      setState((prev) => ({
        ...prev,
        ...(patch.diagnosisNote !== undefined ? { diagnosisNote: patch.diagnosisNote } : {}),
        ...(patch.ultrasoundNote !== undefined ? { ultrasoundNote: patch.ultrasoundNote } : {}),
      }));
    },
    [],
  );

  const importAppState = useCallback(
    (incoming: AppState, mode: 'replace' | 'merge') => {
      setState((prev) =>
        mode === 'merge' ? mergeAppStates(prev, incoming) : incoming,
      );
      showToast(mode === 'merge' ? 'Backup merged safely' : 'Backup restored');
    },
    [showToast],
  );

  const markBackupDone = useCallback(() => {
    setState((prev) => ({
      ...prev,
      lastBackupAt: new Date().toISOString(),
    }));
  }, []);

  const setPinCode = useCallback(
    (pin: string) => {
      const salt = generateSalt();
      const hashed = hashPin(pin, salt);
      setState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          pinEnabled: true,
          pinSalt: salt,
          pinHash: hashed,
        },
      }));
      showToast('Privacy PIN enabled');
    },
    [showToast],
  );

  const disablePin = useCallback(() => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        pinEnabled: false,
        biometricsEnabled: false,
        pinSalt: null,
        pinHash: null,
      },
    }));
    showToast('App lock turned off');
  }, [showToast]);

  const loadDemoData = useCallback(() => {
    setState((prev) =>
      buildDemoState({
        ...prev.preferences,
        displayName: prev.preferences.displayName || 'Maya',
        onboardingCompleted: true,
        isDemoData: true,
      }),
    );
    showToast('Sample data loaded');
  }, [showToast]);

  const clearAllData = useCallback(async () => {
    await localRepository.clear();
    setState(createEmptyState());
    setLocked(false);
    showToast('All local data erased');
  }, [showToast]);

  return (
    <AppStateContext.Provider
      value={{
        state,
        ready,
        locked,
        toastMessage,
        showToast,
        unlockApp,
        lockApp,
        completeOnboarding,
        updatePreferences,
        updateDoctorQuestions,
        upsertDailyLog,
        upsertCycleEvent,
        addProtocol,
        toggleProtocolActive,
        deleteProtocol,
        addLabResult,
        addLabResultsBatch,
        updateLabResult,
        deleteLabResult,
        addExperiment,
        toggleExperimentStatus,
        updateExperimentReflection,
        deleteExperiment,
        updateClinicalNotes,
        importAppState,
        markBackupDone,
        setPinCode,
        disablePin,
        loadDemoData,
        clearAllData,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
