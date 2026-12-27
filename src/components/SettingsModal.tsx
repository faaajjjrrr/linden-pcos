import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppModal } from './AppModal';
import { BRAND } from '../constants/brand';
import { GOAL_MODE_OPTIONS, STARTER_PROTOCOLS } from '../constants/clinical';
import { useAppState } from '../context/AppStateContext';
import {
  getCurrentSyncSession,
  pullEncryptedBackup,
  pushEncryptedBackup,
  sendEmailOtp,
  signOutSync,
  SyncSessionInfo,
  verifyEmailOtp,
} from '../sync/cloudSync';
import { getSupabaseConfig } from '../sync/supabaseClient';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { ProtocolItem } from '../types/models';
import { formatMonthDayYear, getTodayIso } from '../utils/dates';
import {
  decryptPayload,
  EncryptedEnvelope,
  encryptPayload,
  isEncryptedEnvelope,
} from '../utils/encryption';
import { buildDailyLogsCsv, buildJsonExport } from '../utils/exports';
import { buildDeidentifiedResearchExport } from '../utils/researchExport';
import { tapHaptic } from '../utils/haptics';
import {
  parseAndValidateBackup,
  ParsedBackupPreview,
} from '../utils/importBackup';
import { pickTextBackupFile, shareTextFile } from '../utils/platform';
import {
  REMINDER_TIME_PRESETS,
  syncDailyReminder,
} from '../utils/reminders';
import { Badge, Card, PillButton, SectionLabel } from './Card';
import { LegalModal } from './LegalModal';

export function SettingsModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const {
    state,
    updatePreferences,
    addProtocol,
    toggleProtocolActive,
    deleteProtocol,
    setPinCode,
    disablePin,
    lockApp,
    importAppState,
    markBackupDone,
    loadDemoData,
    clearAllData,
    showToast,
  } = useAppState();

  const supabaseCfg = getSupabaseConfig();

  const [newProtoName, setNewProtoName] = useState('');
  const [newProtoDose, setNewProtoDose] = useState('');
  const [pinDraft, setPinDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);

  // Encrypted backup & restore state
  const [passphrase, setPassphrase] = useState('');
  const [pendingEnvelope, setPendingEnvelope] = useState<EncryptedEnvelope | null>(null);
  const [importPreview, setImportPreview] = useState<ParsedBackupPreview | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState('');

  // Optional Supabase Auth + Sync state
  const [session, setSession] = useState<SyncSessionInfo | null>(null);
  const [syncEmail, setSyncEmail] = useState('');
  const [syncOtp, setSyncOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncNote, setSyncNote] = useState('');

  useEffect(() => {
    if (visible && supabaseCfg.configured) {
      void getCurrentSyncSession().then(setSession).catch(() => undefined);
    }
  }, [visible, supabaseCfg.configured]);

  const handleAddProtocol = (
    name: string,
    category: ProtocolItem['category'] = 'supplement',
    dosageNote = '',
    schedule: ProtocolItem['schedule'] = 'daily',
  ) => {
    const clean = name.trim();
    if (!clean) return;
    addProtocol({
      id: `proto-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      name: clean,
      category,
      dosageNote: dosageNote.trim(),
      schedule,
      active: true,
      startDate: getTodayIso(),
    });
    setNewProtoName('');
    setNewProtoDose('');
  };

  const handleToggleReminder = async (enabled: boolean) => {
    updatePreferences({ reminderEnabled: enabled });
    const res = await syncDailyReminder(enabled, state.preferences.reminderTime);
    if (res.reason) {
      showToast(res.reason);
    } else if (enabled && res.scheduled) {
      showToast(`Daily reminder set for ${state.preferences.reminderTime}`);
    } else {
      showToast('Daily reminder turned off');
    }
  };

  const handleSelectReminderTime = async (time: string) => {
    tapHaptic();
    updatePreferences({ reminderTime: time });
    if (state.preferences.reminderEnabled) {
      const res = await syncDailyReminder(true, time);
      showToast(res.scheduled ? `Reminder moved to ${time}` : res.reason || 'Reminder time saved');
    }
  };

  const handleSavePin = () => {
    if (!/^\d{4}$/.test(pinDraft.trim())) {
      showToast('Enter exactly 4 digits for PIN');
      return;
    }
    setPinCode(pinDraft.trim());
    setPinDraft('');
  };

  const handleToggleBiometrics = async (enabled: boolean) => {
    if (Platform.OS === 'web') {
      showToast('Biometrics work on iOS & Android');
      return;
    }
    if (enabled) {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw || !enrolled) {
        Alert.alert(
          'Biometrics unavailable',
          'Set up Face ID / Touch ID or fingerprint in your device settings first.',
        );
        return;
      }
      if (!state.preferences.pinEnabled) {
        showToast('Set a 4-digit backup PIN first');
        return;
      }
    }
    updatePreferences({ biometricsEnabled: enabled });
  };

  const handleExportPlain = async (kind: 'json' | 'csv') => {
    const today = getTodayIso();
    setBackupError('');
    try {
      if (kind === 'json') {
        await shareTextFile(
          buildJsonExport(state),
          `linden-backup-${today}.json`,
          'application/json',
        );
        markBackupDone();
        showToast('JSON backup exported');
      } else {
        await shareTextFile(
          buildDailyLogsCsv(state),
          `linden-logs-${today}.csv`,
          'text/csv',
        );
        showToast('CSV logs exported');
      }
    } catch {
      showToast('Export failed on this device');
    }
  };

  const handleExportEncrypted = async () => {
    setBackupError('');
    if (passphrase.trim().length < 6) {
      setBackupError('Enter a passphrase (6+ characters) to lock this backup.');
      return;
    }
    setBackupBusy(true);
    try {
      const today = getTodayIso();
      const env = await encryptPayload(buildJsonExport(state), passphrase.trim());
      await shareTextFile(
        JSON.stringify(env, null, 2),
        `linden-encrypted-${today}.linden.enc.json`,
        'application/json',
      );
      markBackupDone();
      showToast('AES-256 encrypted backup exported');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Encryption failed.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handlePickImportFile = async () => {
    setBackupError('');
    setPendingEnvelope(null);
    setImportPreview(null);
    try {
      const file = await pickTextBackupFile();
      if (!file) return;
      const env = isEncryptedEnvelope(file.content);
      if (env) {
        if (passphrase.trim().length >= 6) {
          setBackupBusy(true);
          const plain = await decryptPayload(env, passphrase.trim());
          setImportPreview(parseAndValidateBackup(plain));
        } else {
          setPendingEnvelope(env);
          setBackupError('Encrypted file detected—enter its passphrase above, then tap Unlock.');
        }
      } else {
        setImportPreview(parseAndValidateBackup(file.content));
      }
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Could not read backup file.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleUnlockPending = async () => {
    if (!pendingEnvelope) return;
    setBackupError('');
    setBackupBusy(true);
    try {
      const plain = await decryptPayload(pendingEnvelope, passphrase.trim());
      setImportPreview(parseAndValidateBackup(plain));
      setPendingEnvelope(null);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Unlock failed.');
    } finally {
      setBackupBusy(false);
    }
  };

  const applyImport = (mode: 'merge' | 'replace') => {
    if (!importPreview) return;
    importAppState(importPreview.state, mode);
    setImportPreview(null);
    setPendingEnvelope(null);
    onClose();
  };

  const handleSendOtp = async () => {
    setSyncNote('');
    setSyncBusy(true);
    try {
      await sendEmailOtp(syncEmail);
      setOtpSent(true);
      setSyncNote('Verification code sent to your email.');
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : 'Could not send code.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setSyncNote('');
    setSyncBusy(true);
    try {
      const s = await verifyEmailOtp(syncEmail, syncOtp);
      setSession(s);
      setOtpSent(false);
      setSyncOtp('');
      setSyncNote('Signed in. Enter your passphrase below to sync.');
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePushCloud = async () => {
    setSyncNote('');
    if (passphrase.trim().length < 6) {
      setSyncNote('Enter a 6+ character encryption passphrase first.');
      return;
    }
    setSyncBusy(true);
    try {
      const { updatedAt } = await pushEncryptedBackup(state, passphrase.trim());
      markBackupDone();
      setSyncNote(`Encrypted cloud snapshot saved (${formatMonthDayYear(updatedAt.slice(0, 10))}).`);
      showToast('Cloud backup synced');
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : 'Cloud push failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePullCloud = async () => {
    setSyncNote('');
    if (passphrase.trim().length < 6) {
      setSyncNote('Enter your encryption passphrase first.');
      return;
    }
    setSyncBusy(true);
    try {
      const { state: cloudState } = await pullEncryptedBackup(passphrase.trim());
      importAppState(cloudState, 'merge');
      setSyncNote('Merged latest encrypted cloud backup.');
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : 'Cloud pull failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleEraseAll = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    await clearAllData();
    onClose();
  };

  return (
    <AppModal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Text style={styles.title}>Preferences & Privacy</Text>
          <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={COLORS.ink} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Profile */}
          <SectionLabel>Profile & Mode</SectionLabel>
          <Card style={{ gap: 10 }}>
            <Text style={styles.fieldLabel}>Name shown on PDF report</Text>
            <TextInput
              value={state.preferences.displayName}
              onChangeText={(txt) => updatePreferences({ displayName: txt })}
              placeholder="Optional first name or nickname"
              placeholderTextColor={COLORS.inkFaint}
              style={styles.input}
            />
            <Text style={[styles.fieldLabel, { marginTop: 4 }]}>Focus mode</Text>
            <View style={styles.wrapChips}>
              {GOAL_MODE_OPTIONS.map((g) => {
                const active = state.preferences.goalMode === g.value;
                return (
                  <Pressable
                    key={g.value}
                    onPress={() => {
                      tapHaptic();
                      updatePreferences({
                        goalMode: g.value,
                        hideTtcFields: g.value === 'ttc' ? false : state.preferences.hideTtcFields,
                      });
                    }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {g.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          {/* Daily Reminders */}
          <SectionLabel style={{ marginTop: 18 }}>Gentle Daily Reminder</SectionLabel>
          <Card style={{ gap: 10 }}>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Quiet check-in nudge</Text>
                <Text style={styles.toggleSub}>
                  {Platform.OS === 'web'
                    ? 'Schedules native OS alerts when opened on iOS/Android.'
                    : 'No streaks or guilt—just one calm nudge a day.'}
                </Text>
              </View>
              <Switch
                value={state.preferences.reminderEnabled}
                onValueChange={handleToggleReminder}
                trackColor={{ true: COLORS.sage, false: COLORS.lineStrong }}
              />
            </View>
            <View style={styles.wrapChips}>
              {REMINDER_TIME_PRESETS.map((t) => {
                const active = state.preferences.reminderTime === t;
                return (
                  <Pressable
                    key={t}
                    onPress={() => handleSelectReminderTime(t)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {t}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          {/* Body-neutral toggles */}
          <SectionLabel style={{ marginTop: 18 }}>Calm & Body-Neutral Controls</SectionLabel>
          <Card style={{ gap: 12 }}>
            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Hide weight tracking</Text>
                <Text style={styles.toggleSub}>Removes weight field from check-ins & CSV</Text>
              </View>
              <Switch
                value={state.preferences.hideWeight}
                onValueChange={(v) => updatePreferences({ hideWeight: v })}
                trackColor={{ true: COLORS.sage, false: COLORS.lineStrong }}
              />
            </View>
            <View style={styles.divider} />
            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Hide TTC fields (LH & BBT)</Text>
                <Text style={styles.toggleSub}>Keep focus on symptoms & irregular cycles</Text>
              </View>
              <Switch
                value={state.preferences.hideTtcFields}
                onValueChange={(v) => updatePreferences({ hideTtcFields: v })}
                trackColor={{ true: COLORS.sage, false: COLORS.lineStrong }}
              />
            </View>
          </Card>

          {/* Protocols editor */}
          <SectionLabel style={{ marginTop: 18 }}>Meds, Supplements & Habits</SectionLabel>
          <Card style={{ gap: 10 }}>
            {state.protocols.map((p) => (
              <View key={p.id} style={styles.protoRow}>
                <Pressable
                  onPress={() => toggleProtocolActive(p.id)}
                  style={{ flex: 1 }}
                >
                  <Text style={[styles.protoName, !p.active && styles.protoPaused]}>
                    {p.name}
                  </Text>
                  <Text style={styles.protoMeta}>
                    {p.active ? 'Active' : 'Paused'} · {p.dosageNote || p.category}
                  </Text>
                </Pressable>
                <Pressable onPress={() => deleteProtocol(p.id)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={16} color={COLORS.inkFaint} />
                </Pressable>
              </View>
            ))}

            <Text style={[styles.fieldLabel, { marginTop: 4 }]}>Quick-add common item</Text>
            <View style={styles.wrapChips}>
              {STARTER_PROTOCOLS.map((sp) => (
                <Pressable
                  key={sp.name}
                  onPress={() => handleAddProtocol(sp.name, sp.category, sp.dosageNote, sp.schedule)}
                  style={styles.chip}
                >
                  <Text style={styles.chipText}>+ {sp.name}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.addRow}>
              <TextInput
                value={newProtoName}
                onChangeText={setNewProtoName}
                placeholder="Custom name"
                placeholderTextColor={COLORS.inkFaint}
                style={[styles.input, { flex: 1.2 }]}
              />
              <TextInput
                value={newProtoDose}
                onChangeText={setNewProtoDose}
                placeholder="Dose / note"
                placeholderTextColor={COLORS.inkFaint}
                style={[styles.input, { flex: 1 }]}
              />
            </View>
            <PillButton
              label="Add to daily checklist"
              variant="secondary"
              onPress={() => handleAddProtocol(newProtoName, 'supplement', newProtoDose)}
            />
          </Card>

          {/* Privacy Lock */}
          <SectionLabel style={{ marginTop: 18 }}>Privacy Lock (On-Device)</SectionLabel>
          <Card style={{ gap: 10 }}>
            <Text style={styles.toggleSub}>{BRAND.privacyPromise}</Text>
            {state.preferences.pinEnabled ? (
              <View style={{ gap: 10 }}>
                <View style={styles.toggleRow}>
                  <Text style={styles.toggleTitle}>4-digit PIN lock is active</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <PillButton
                      label="Lock now"
                      variant="secondary"
                      onPress={() => {
                        onClose();
                        lockApp();
                      }}
                      style={{ paddingVertical: 6, paddingHorizontal: 12 }}
                    />
                    <PillButton
                      label="Turn off"
                      variant="ghost"
                      onPress={disablePin}
                      style={{ paddingVertical: 6, paddingHorizontal: 10 }}
                    />
                  </View>
                </View>
                {Platform.OS !== 'web' && (
                  <View style={styles.toggleRow}>
                    <Text style={styles.toggleTitle}>Use Face ID / Touch ID</Text>
                    <Switch
                      value={state.preferences.biometricsEnabled}
                      onValueChange={handleToggleBiometrics}
                      trackColor={{ true: COLORS.sage, false: COLORS.lineStrong }}
                    />
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.addRow}>
                <TextInput
                  value={pinDraft}
                  onChangeText={setPinDraft}
                  maxLength={4}
                  keyboardType="number-pad"
                  secureTextEntry
                  placeholder="New 4-digit PIN"
                  placeholderTextColor={COLORS.inkFaint}
                  style={[styles.input, { flex: 1 }]}
                />
                <PillButton label="Enable" onPress={handleSavePin} />
              </View>
            )}
          </Card>

          {/* Backup, Encrypted Export & Restore */}
          <SectionLabel style={{ marginTop: 18 }}>Backup, Encryption & Restore</SectionLabel>
          <Card style={{ gap: 10 }}>
            {state.lastBackupAt ? (
              <Badge
                tone="sage"
                label={`Last backup: ${formatMonthDayYear(state.lastBackupAt.slice(0, 10))}`}
              />
            ) : null}

            <Text style={styles.fieldLabel}>
              Passphrase for AES-256-GCM encrypted backup / sync
            </Text>
            <TextInput
              value={passphrase}
              onChangeText={setPassphrase}
              secureTextEntry
              placeholder="6+ characters (never leaves this device)"
              placeholderTextColor={COLORS.inkFaint}
              style={styles.input}
            />

            <View style={styles.addRow}>
              <PillButton
                label={backupBusy ? 'Working…' : 'Encrypted backup'}
                disabled={backupBusy}
                onPress={handleExportEncrypted}
                style={{ flex: 1.25 }}
              />
              <PillButton
                label="Restore file"
                variant="secondary"
                disabled={backupBusy}
                onPress={handlePickImportFile}
                style={{ flex: 1 }}
              />
            </View>

            {pendingEnvelope && (
              <PillButton
                label="Unlock encrypted file with passphrase"
                variant="secondary"
                disabled={backupBusy}
                onPress={handleUnlockPending}
              />
            )}

            {importPreview && (
              <Card tone="sage" style={{ gap: 8, padding: 12 }}>
                <Text style={styles.toggleTitle}>Backup ready to restore</Text>
                <Text style={styles.toggleSub}>
                  {importPreview.counts.dailyLogs} check-ins · {importPreview.counts.cycleEvents} bleed days · {importPreview.counts.labResults} labs · {importPreview.counts.protocols} protocols
                </Text>
                <View style={styles.addRow}>
                  <PillButton
                    label="Merge"
                    onPress={() => applyImport('merge')}
                    style={{ flex: 1 }}
                  />
                  <PillButton
                    label="Replace all"
                    variant="danger"
                    onPress={() => applyImport('replace')}
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            )}

            {backupError ? <Text style={styles.errorText}>{backupError}</Text> : null}

            <View style={styles.divider} />
            <View style={styles.addRow}>
              <PillButton
                label="Export JSON"
                variant="secondary"
                onPress={() => handleExportPlain('json')}
                style={{ flex: 1 }}
              />
              <PillButton
                label="Export CSV"
                variant="secondary"
                onPress={() => handleExportPlain('csv')}
                style={{ flex: 1 }}
              />
            </View>
            <PillButton
              label="De-identified research snapshot (PII stripped)"
              variant="ghost"
              fullWidth
              onPress={async () => {
                try {
                  await shareTextFile(
                    buildDeidentifiedResearchExport(state),
                    `linden-deidentified-${getTodayIso()}.json`,
                    'application/json',
                  );
                  showToast('De-identified snapshot exported');
                } catch {
                  showToast('Export failed on this device');
                }
              }}
              style={{ paddingVertical: 8 }}
            />
          </Card>

          {/* Optional Supabase Zero-Knowledge Cloud Sync */}
          <SectionLabel style={{ marginTop: 18 }}>Optional Cloud Sync (Supabase)</SectionLabel>
          <Card tone={supabaseCfg.configured ? 'sage' : 'warm'} style={{ gap: 10 }}>
            {!supabaseCfg.configured ? (
              <>
                <View style={styles.toggleRow}>
                  <Text style={styles.toggleTitle}>Local-only mode active</Text>
                  <Badge tone="neutral" label="Zero keys needed" />
                </View>
                <Text style={styles.toggleSub}>
                  Your data stays strictly on this device. To enable zero-knowledge encrypted cross-device sync, run supabase/schema.sql in a Supabase project and set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.
                </Text>
              </>
            ) : !session ? (
              <>
                <Text style={styles.toggleSub}>
                  Sign in with an email verification code to sync AES-256 encrypted backups across devices.
                </Text>
                <TextInput
                  value={syncEmail}
                  onChangeText={setSyncEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.input}
                />
                {otpSent ? (
                  <>
                    <TextInput
                      value={syncOtp}
                      onChangeText={setSyncOtp}
                      keyboardType="number-pad"
                      placeholder="6-digit code from email"
                      placeholderTextColor={COLORS.inkFaint}
                      style={styles.input}
                    />
                    <PillButton
                      label={syncBusy ? 'Verifying…' : 'Verify & sign in'}
                      disabled={syncBusy}
                      onPress={handleVerifyOtp}
                    />
                  </>
                ) : (
                  <PillButton
                    label={syncBusy ? 'Sending…' : 'Send sign-in code'}
                    disabled={syncBusy || !syncEmail.includes('@')}
                    onPress={handleSendOtp}
                  />
                )}
              </>
            ) : (
              <>
                <View style={styles.toggleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.toggleTitle}>{session.email}</Text>
                    <Text style={styles.toggleSub}>Zero-knowledge encrypted sync ready</Text>
                  </View>
                  <PillButton
                    label="Sign out"
                    variant="ghost"
                    onPress={async () => {
                      await signOutSync();
                      setSession(null);
                      setSyncNote('Signed out.');
                    }}
                    style={{ paddingVertical: 6, paddingHorizontal: 10 }}
                  />
                </View>
                <View style={styles.addRow}>
                  <PillButton
                    label={syncBusy ? '…' : 'Push encrypted'}
                    disabled={syncBusy}
                    onPress={handlePushCloud}
                    style={{ flex: 1 }}
                  />
                  <PillButton
                    label={syncBusy ? '…' : 'Pull & merge'}
                    variant="secondary"
                    disabled={syncBusy}
                    onPress={handlePullCloud}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            )}
            {syncNote ? <Text style={styles.toggleSub}>{syncNote}</Text> : null}
          </Card>

          {/* Danger / Demo */}
          <SectionLabel style={{ marginTop: 18 }}>Reset & Sample Data</SectionLabel>
          <Card style={{ gap: 10 }}>
            <PillButton
              label="Load 90-day sample dataset"
              variant="secondary"
              onPress={() => {
                loadDemoData();
                onClose();
              }}
            />
            <PillButton
              label={
                confirmClear
                  ? 'Tap again to permanently erase all data'
                  : 'Erase all local data'
              }
              variant="danger"
              onPress={handleEraseAll}
            />
          </Card>

          <PillButton
            label="Safety, Privacy Policy & Clinical Sources"
            variant="ghost"
            fullWidth
            onPress={() => setLegalOpen(true)}
            style={{ marginTop: 10 }}
          />

          <Text style={styles.footer}>{BRAND.medicalDisclaimer}</Text>
        </ScrollView>
      </View>
      <LegalModal visible={legalOpen} onClose={() => setLegalOpen(false)} />
    </AppModal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  title: {
    fontFamily: FONTS.serifMedium,
    fontSize: 22,
    color: COLORS.ink,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  content: {
    paddingHorizontal: SPACE.md,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxl,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  fieldLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.inkSoft,
  },
  input: {
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sansRegular,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipActive: {
    backgroundColor: COLORS.sageSoft,
    borderColor: COLORS.sage,
  },
  chipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.inkSoft,
  },
  chipTextActive: {
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.sageDark,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  toggleSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
    lineHeight: 17,
  },
  errorText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.terracottaDark,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  protoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  protoName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  protoPaused: {
    color: COLORS.inkFaint,
    textDecorationLine: 'line-through',
  },
  protoMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  footer: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    textAlign: 'center',
    marginTop: 18,
    lineHeight: 16,
  },
});
