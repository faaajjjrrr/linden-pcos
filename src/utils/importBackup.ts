import { BRAND } from '../constants/brand';
import { createEmptyState } from '../storage/repository';
import { AppState } from '../types/models';

export interface ParsedBackupPreview {
  state: AppState;
  exportedAt: string | null;
  counts: {
    dailyLogs: number;
    cycleEvents: number;
    protocols: number;
    labResults: number;
    experiments: number;
  };
}

export function parseAndValidateBackup(rawJson: string): ParsedBackupPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('This file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup format is invalid.');
  }

  const obj = parsed as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === 'object'
    ? obj.data
    : obj) as Partial<AppState>;

  if (
    !data.preferences &&
    !data.dailyLogs &&
    !data.cycleEvents &&
    !data.labResults
  ) {
    throw new Error('No Linden health journal data found in this file.');
  }

  const empty = createEmptyState();
  const dailyLogs =
    data.dailyLogs && typeof data.dailyLogs === 'object' ? data.dailyLogs : {};
  const cycleEvents =
    data.cycleEvents && typeof data.cycleEvents === 'object'
      ? data.cycleEvents
      : {};
  const protocols = Array.isArray(data.protocols) ? data.protocols : [];
  const labResults = Array.isArray(data.labResults) ? data.labResults : [];
  const experiments = Array.isArray(data.experiments) ? data.experiments : [];

  const sanitized: AppState = {
    schemaVersion: BRAND.schemaVersion,
    preferences: {
      ...empty.preferences,
      ...(data.preferences ?? {}),
      // Never restore stale PIN locks from an import file
      pinHash: null,
      pinSalt: null,
      pinEnabled: false,
      biometricsEnabled: false,
      onboardingCompleted: true,
    },
    dailyLogs,
    cycleEvents,
    protocols,
    labResults,
    experiments,
    ultrasoundNote: typeof data.ultrasoundNote === 'string' ? data.ultrasoundNote : '',
    diagnosisNote: typeof data.diagnosisNote === 'string' ? data.diagnosisNote : '',
    lastBackupAt: new Date().toISOString(),
  };

  return {
    state: sanitized,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
    counts: {
      dailyLogs: Object.keys(dailyLogs).length,
      cycleEvents: Object.keys(cycleEvents).length,
      protocols: protocols.length,
      labResults: labResults.length,
      experiments: experiments.length,
    },
  };
}

export function mergeAppStates(base: AppState, incoming: AppState): AppState {
  const seenLabIds = new Set(base.labResults.map((l) => l.id));
  const mergedLabs = [
    ...base.labResults,
    ...incoming.labResults.filter((l) => !seenLabIds.has(l.id)),
  ];

  const seenProtoIds = new Set(base.protocols.map((p) => p.id));
  const mergedProtos = [
    ...base.protocols,
    ...incoming.protocols.filter((p) => !seenProtoIds.has(p.id)),
  ];

  const seenExpIds = new Set(base.experiments.map((e) => e.id));
  const mergedExps = [
    ...base.experiments,
    ...incoming.experiments.filter((e) => !seenExpIds.has(e.id)),
  ];

  return {
    ...base,
    dailyLogs: {
      ...base.dailyLogs,
      ...incoming.dailyLogs,
    },
    cycleEvents: {
      ...base.cycleEvents,
      ...incoming.cycleEvents,
    },
    protocols: mergedProtos,
    labResults: mergedLabs,
    experiments: mergedExps,
    ultrasoundNote: incoming.ultrasoundNote || base.ultrasoundNote,
    diagnosisNote: incoming.diagnosisNote || base.diagnosisNote,
    lastBackupAt: new Date().toISOString(),
  };
}
