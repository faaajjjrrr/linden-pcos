import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Badge, Card, PillButton, SectionLabel } from '../components/Card';
import { Header } from '../components/Header';
import { BRAND } from '../constants/brand';
import { LAB_MARKER_MAP } from '../constants/clinical';
import { useAppState } from '../context/AppStateContext';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { computeCycleSummary } from '../utils/cycleEngine';
import { formatMonthDayYear, getTodayIso } from '../utils/dates';
import {
  buildDailyLogsCsv,
  buildDoctorReportHtml,
  buildJsonExport,
  getComputedLabPairs,
} from '../utils/exports';
import { successHaptic, tapHaptic } from '../utils/haptics';
import {
  computeProtocolAdherence,
  computeSymptomStats,
  getLogsInWindow,
} from '../utils/insightsEngine';
import { exportDoctorPdf, shareTextFile } from '../utils/platform';

export function ReportScreen({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  const {
    state,
    updateDoctorQuestions,
    updateClinicalNotes,
    lockApp,
    showToast,
  } = useAppState();
  const [windowDays, setWindowDays] = useState<90 | 180 | 365>(90);
  const [exporting, setExporting] = useState(false);

  const today = getTodayIso();
  const cycle = useMemo(
    () => computeCycleSummary(state.cycleEvents, today),
    [state.cycleEvents, today],
  );
  const logs = useMemo(
    () => getLogsInWindow(state.dailyLogs, windowDays, today),
    [state.dailyLogs, windowDays, today],
  );
  const topSymptoms = useMemo(
    () => computeSymptomStats(state.dailyLogs, windowDays).slice(0, 4),
    [state.dailyLogs, windowDays],
  );
  const derived = useMemo(
    () => getComputedLabPairs(state.labResults),
    [state.labResults],
  );
  const activeProtos = state.protocols.filter((p) => p.active);

  const questions = [0, 1, 2].map((i) => state.preferences.doctorQuestions[i] ?? '');

  const setQuestion = (idx: number, val: string) => {
    const next = [...questions];
    next[idx] = val;
    updateDoctorQuestions(next);
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      const html = buildDoctorReportHtml(state, windowDays);
      await exportDoctorPdf(html, `linden-visit-summary-${today}.pdf`);
      successHaptic();
      showToast('Doctor visit summary ready');
    } catch {
      showToast('Could not export PDF on this device');
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = buildDailyLogsCsv(state);
      await shareTextFile(csv, `linden-logs-${today}.csv`, 'text/csv');
      successHaptic();
      showToast('CSV export ready');
    } catch {
      showToast('Could not export CSV');
    }
  };

  const handleExportJson = async () => {
    try {
      const json = buildJsonExport(state);
      await shareTextFile(json, `linden-backup-${today}.json`, 'application/json');
      successHaptic();
      showToast('JSON backup exported');
    } catch {
      showToast('Could not export backup');
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Header
        title="Doctor report"
        subtitle="Walk into a 10-minute appointment with clear evidence"
        onOpenSettings={onOpenSettings}
        showLockButton={state.preferences.pinEnabled || state.preferences.biometricsEnabled}
        onLock={lockApp}
      />

      {/* Range Picker */}
      <View style={styles.section}>
        <View style={styles.seg}>
          {([90, 180, 365] as const).map((w) => {
            const active = w === windowDays;
            return (
              <Pressable
                key={w}
                onPress={() => {
                  tapHaptic();
                  setWindowDays(w);
                }}
                style={[styles.segBtn, active && styles.segBtnActive]}
              >
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {w === 90 ? '3 mo' : w === 180 ? '6 mo' : '1 yr'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Printable Preview Card */}
      <View style={styles.section}>
        <Card style={styles.paper}>
          <View style={styles.paperHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.paperBrand}>{BRAND.name} · Visit Summary</Text>
              <Text style={styles.paperSub}>
                {state.preferences.displayName || 'Patient'} · {formatMonthDayYear(today)}
              </Text>
            </View>
            <Badge tone="sage" label={`${logs.length} logs`} />
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpi}>
              <Text style={styles.kpiK}>Cycle Day</Text>
              <Text style={styles.kpiV}>
                {cycle.currentCycleDay ? `D${cycle.currentCycleDay}` : '—'}
              </Text>
            </View>
            <View style={styles.kpi}>
              <Text style={styles.kpiK}>Range</Text>
              <Text style={styles.kpiV}>
                {cycle.minLength !== null && cycle.maxLength !== null
                  ? `${cycle.minLength}–${cycle.maxLength}d`
                  : '—'}
              </Text>
            </View>
            <View style={styles.kpi}>
              <Text style={styles.kpiK}>HOMA-IR</Text>
              <Text style={styles.kpiV}>
                {derived.homaIR ? derived.homaIR.value : '—'}
              </Text>
            </View>
          </View>

          <View style={styles.paperBlock}>
            <Text style={styles.blockTitle}>TOP SYMPTOMS</Text>
            {topSymptoms.length === 0 ? (
              <Text style={styles.blockEmpty}>No symptoms logged yet.</Text>
            ) : (
              topSymptoms.map((s) => (
                <View key={s.key} style={styles.lineItem}>
                  <Text style={styles.lineLeft}>{s.label}</Text>
                  <Text style={styles.lineRight}>
                    {s.daysLogged}d ({s.pctOfLogs}%) · avg {s.avgSeverity}/3
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.paperBlock}>
            <Text style={styles.blockTitle}>ACTIVE PROTOCOLS</Text>
            {activeProtos.length === 0 ? (
              <Text style={styles.blockEmpty}>No active protocols added.</Text>
            ) : (
              activeProtos.slice(0, 5).map((p) => {
                const adh = computeProtocolAdherence(state.dailyLogs, p, 90);
                return (
                  <View key={p.id} style={styles.lineItem}>
                    <Text style={styles.lineLeft}>{p.name}</Text>
                    <Text style={styles.lineRight}>
                      {adh.possible > 0 ? `${adh.pct}% logged` : p.dosageNote || 'Active'}
                    </Text>
                  </View>
                );
              })
            )}
          </View>

          <View style={styles.paperBlock}>
            <Text style={styles.blockTitle}>LATEST LAB SNAPSHOT</Text>
            {state.labResults.length === 0 ? (
              <Text style={styles.blockEmpty}>No labs entered yet.</Text>
            ) : (
              [...state.labResults]
                .sort((a, b) => b.panelDate.localeCompare(a.panelDate))
                .slice(0, 4)
                .map((r) => (
                  <View key={r.id} style={styles.lineItem}>
                    <Text style={styles.lineLeft}>{LAB_MARKER_MAP[r.marker]?.shortLabel}</Text>
                    <Text style={styles.lineRight}>
                      {r.value} {r.unit}
                    </Text>
                  </View>
                ))
            )}
          </View>
        </Card>
      </View>

      {/* Editable Doctor Questions */}
      <View style={styles.section}>
        <SectionLabel>Your top 3 questions for the visit</SectionLabel>
        <Card style={{ gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.qRow}>
              <Text style={styles.qNum}>{i + 1}.</Text>
              <TextInput
                value={questions[i]}
                onChangeText={(txt) => setQuestion(i, txt)}
                placeholder={`Question ${i + 1}`}
                placeholderTextColor={COLORS.inkFaint}
                multiline
                style={styles.qInput}
              />
            </View>
          ))}
        </Card>
      </View>

      {/* Editable History & Ultrasound Notes */}
      <View style={styles.section}>
        <SectionLabel>History & ultrasound notes (included in PDF)</SectionLabel>
        <Card style={{ gap: 10 }}>
          <TextInput
            value={state.diagnosisNote}
            onChangeText={(txt) => updateClinicalNotes({ diagnosisNote: txt })}
            placeholder="e.g. Diagnosis history, cycle background, family notes…"
            placeholderTextColor={COLORS.inkFaint}
            multiline
            style={styles.qInput}
          />
          <TextInput
            value={state.ultrasoundNote}
            onChangeText={(txt) => updateClinicalNotes({ ultrasoundNote: txt })}
            placeholder="e.g. Prior pelvic ultrasound date & key notes…"
            placeholderTextColor={COLORS.inkFaint}
            multiline
            style={styles.qInput}
          />
        </Card>
      </View>

      {/* Export CTA */}
      <View style={styles.section}>
        <PillButton
          label={exporting ? 'Preparing PDF…' : 'Export 1-page Doctor PDF'}
          fullWidth
          disabled={exporting}
          onPress={handleExportPdf}
        />

        <View style={styles.secondaryExports}>
          <Pressable onPress={handleExportCsv} style={styles.exportTile}>
            <Ionicons name="grid-outline" size={18} color={COLORS.sageDark} />
            <Text style={styles.exportLabel}>Export CSV</Text>
          </Pressable>
          <Pressable onPress={handleExportJson} style={styles.exportTile}>
            <Ionicons name="archive-outline" size={18} color={COLORS.sageDark} />
            <Text style={styles.exportLabel}>JSON Backup</Text>
          </Pressable>
        </View>

        <Text style={styles.disclaimer}>{BRAND.medicalDisclaimer}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  content: {
    paddingBottom: 120,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  section: {
    paddingHorizontal: SPACE.md,
    marginTop: 14,
  },
  seg: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    padding: 4,
    borderRadius: RADII.pill,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: RADII.pill,
  },
  segBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  segTextActive: {
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.ink,
  },
  paper: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.lineStrong,
    gap: 14,
    padding: 18,
  },
  paperHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderBottomWidth: 2,
    borderBottomColor: COLORS.sage,
    paddingBottom: 10,
    gap: 8,
  },
  paperBrand: {
    fontFamily: FONTS.serifMedium,
    fontSize: 20,
    color: COLORS.sageDark,
  },
  paperSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 1,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpi: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADII.sm,
    padding: 9,
  },
  kpiK: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 10,
    color: COLORS.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  kpiV: {
    fontFamily: FONTS.serifMedium,
    fontSize: 18,
    color: COLORS.ink,
    marginTop: 2,
  },
  paperBlock: {
    gap: 5,
  },
  blockTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 10.5,
    letterSpacing: 0.9,
    color: COLORS.sage,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
    paddingBottom: 3,
    marginBottom: 2,
  },
  blockEmpty: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  lineItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  lineLeft: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  lineRight: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkSoft,
  },
  qRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  qNum: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.sageDark,
    paddingTop: 8,
  },
  qInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.ink,
  },
  secondaryExports: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  exportTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.pill,
    paddingVertical: 11,
  },
  exportLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.sageDark,
  },
  disclaimer: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    lineHeight: 16,
    color: COLORS.inkMuted,
    textAlign: 'center',
    marginTop: 12,
  },
});
