import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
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
import {
  FLOW_OPTIONS,
  MEAL_OPTIONS,
  MOVEMENT_OPTIONS,
  SYMPTOM_CATALOG,
} from '../constants/clinical';
import { useAppState } from '../context/AppStateContext';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import {
  DailyLog,
  FlowIntensity,
  MealPatternTag,
  MovementTag,
  Severity,
  SymptomKey,
} from '../types/models';
import { computeCycleSummary } from '../utils/cycleEngine';
import {
  computeForwardPredictions,
  formatDateRange,
} from '../utils/predictionEngine';
import {
  addDays,
  formatShortDate,
  formatWeekdayDate,
  getTodayIso,
  greetingForHour,
} from '../utils/dates';
import { successHaptic, tapHaptic } from '../utils/haptics';

const SEVERITY_LABELS: Record<Severity, string> = {
  0: '',
  1: 'Mild',
  2: 'Mod',
  3: 'Strong',
};

function ScaleDots({
  label,
  value,
  onChange,
  lowText,
  highText,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  lowText: string;
  highText: string;
}) {
  return (
    <View style={styles.scaleRow}>
      <View style={styles.scaleHeader}>
        <Text style={styles.scaleLabel}>{label}</Text>
        <Text style={styles.scaleVal}>
          {value}/5 · {value <= 2 ? lowText : value >= 4 ? highText : 'Steady'}
        </Text>
      </View>
      <View style={styles.scaleButtons}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n === value;
          return (
            <Pressable
              key={n}
              onPress={() => {
                tapHaptic();
                onChange(n);
              }}
              style={[styles.scalePill, active && styles.scalePillActive]}
            >
              <Text style={[styles.scalePillText, active && styles.scalePillTextActive]}>
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function TodayScreen({
  selectedDate,
  onSelectDate,
  onOpenSettings,
  onOpenCycleLog,
}: {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onOpenSettings: () => void;
  onOpenCycleLog: (date: string) => void;
}) {
  const { state, upsertDailyLog, upsertCycleEvent, lockApp, showToast } = useAppState();
  const today = getTodayIso();
  const isToday = selectedDate === today;
  const existingLog = state.dailyLogs[selectedDate];
  const existingEvent = state.cycleEvents[selectedDate];

  const [weightInput, setWeightInput] = useState(
    existingLog?.weight !== undefined ? String(existingLog.weight) : '',
  );
  const [noteExpanded, setNoteExpanded] = useState(Boolean(existingLog?.note));
  const [noteInput, setNoteInput] = useState(existingLog?.note ?? '');

  useEffect(() => {
    setWeightInput(existingLog?.weight !== undefined ? String(existingLog.weight) : '');
    setNoteInput(existingLog?.note ?? '');
    setNoteExpanded(Boolean(existingLog?.note));
  }, [selectedDate, existingLog?.weight, existingLog?.note]);

  const draft: DailyLog = useMemo(
    () =>
      existingLog ?? {
        date: selectedDate,
        energy: 3,
        mood: 3,
        sleepHours: 7,
        sleepQuality: 3,
        stress: 3,
        symptoms: {},
        movement: [],
        mealPatterns: [],
        protocolsTaken: [],
        updatedAt: new Date().toISOString(),
      },
    [existingLog, selectedDate],
  );

  const cycle = useMemo(
    () => computeCycleSummary(state.cycleEvents, today),
    [state.cycleEvents, today],
  );
  const predictions = useMemo(
    () => computeForwardPredictions(state.dailyLogs, state.cycleEvents, draft, selectedDate),
    [state.dailyLogs, state.cycleEvents, draft, selectedDate],
  );

  const activeProtos = state.protocols.filter((p) => p.active);
  const currentFlow: FlowIntensity = existingEvent?.flow ?? 'none';

  const commit = (patch: Partial<DailyLog>) => {
    upsertDailyLog({
      ...draft,
      ...patch,
      date: selectedDate,
      updatedAt: new Date().toISOString(),
    });
  };

  const cycleSymptom = (key: SymptomKey) => {
    tapHaptic();
    const cur = (draft.symptoms[key] ?? 0) as Severity;
    const next = ((cur + 1) % 4) as Severity;
    const updated = { ...draft.symptoms };
    if (next === 0) delete updated[key];
    else updated[key] = next;
    commit({ symptoms: updated });
  };

  const toggleMovement = (tag: MovementTag) => {
    tapHaptic();
    const has = draft.movement.includes(tag);
    commit({
      movement: has
        ? draft.movement.filter((m) => m !== tag)
        : [...draft.movement, tag],
    });
  };

  const toggleMeal = (tag: MealPatternTag) => {
    tapHaptic();
    const has = draft.mealPatterns.includes(tag);
    commit({
      mealPatterns: has
        ? draft.mealPatterns.filter((m) => m !== tag)
        : [...draft.mealPatterns, tag],
    });
  };

  const toggleProtocol = (id: string) => {
    tapHaptic();
    const has = draft.protocolsTaken.includes(id);
    commit({
      protocolsTaken: has
        ? draft.protocolsTaken.filter((x) => x !== id)
        : [...draft.protocolsTaken, id],
    });
  };

  const setFlow = (flow: FlowIntensity) => {
    tapHaptic();
    upsertCycleEvent({
      ...(existingEvent ?? { date: selectedDate, flow }),
      date: selectedDate,
      flow,
    });
  };

  const saveWeightAndNote = () => {
    successHaptic();
    const parsed = weightInput.trim() ? Number(weightInput.trim()) : undefined;
    commit({
      note: noteInput.trim() || undefined,
      weight:
        !state.preferences.hideWeight && parsed !== undefined && !Number.isNaN(parsed)
          ? parsed
          : existingLog?.weight,
      weightUnit: state.preferences.weightUnit,
    });
    showToast(isToday ? 'Check-in saved privately' : `Saved ${formatShortDate(selectedDate)}`);
  };

  const firstName = state.preferences.displayName
    ? `, ${state.preferences.displayName}`
    : '';

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Header
        showBrand
        isDemo={state.preferences.isDemoData}
        title={isToday ? `${greetingForHour()}${firstName}` : formatShortDate(selectedDate)}
        subtitle={isToday ? formatWeekdayDate(today) : `Editing past check-in · ${formatWeekdayDate(selectedDate)}`}
        onOpenSettings={onOpenSettings}
        showLockButton={state.preferences.pinEnabled || state.preferences.biometricsEnabled}
        onLock={lockApp}
      />

      {/* Date switcher for backfilling past days without guilt */}
      <View style={styles.dateBar}>
        <Pressable
          onPress={() => {
            tapHaptic();
            onSelectDate(addDays(selectedDate, -1));
          }}
          style={styles.dateArrow}
          accessibilityLabel="Previous day"
        >
          <Ionicons name="chevron-back" size={16} color={COLORS.inkSoft} />
        </Pressable>
        <Pressable
          onPress={() => {
            tapHaptic();
            onSelectDate(today);
          }}
          style={[styles.datePill, !isToday && styles.datePillPast]}
        >
          <Text style={[styles.datePillText, !isToday && { color: COLORS.ochre }]}>
            {isToday ? 'Today' : `${formatShortDate(selectedDate)} · Tap for today`}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            tapHaptic();
            if (!isToday) onSelectDate(addDays(selectedDate, 1));
          }}
          disabled={isToday}
          style={[styles.dateArrow, isToday && { opacity: 0.35 }]}
          accessibilityLabel="Next day"
        >
          <Ionicons name="chevron-forward" size={16} color={COLORS.inkSoft} />
        </Pressable>
      </View>

      {/* Cycle-agnostic status banner */}
      <View style={styles.section}>
        <Card tone={cycle.needsLongGapNote ? 'ochre' : 'sage'}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Badge
                tone={cycle.needsLongGapNote ? 'ochre' : 'sage'}
                label={
                  cycle.needsLongGapNote
                    ? '90+ day gap note'
                    : cycle.currentCycleDay
                      ? 'Cycle rhythm'
                      : 'No rush'
                }
              />
              <Text style={styles.heroTitle}>{cycle.headlineLabel}</Text>
              <Text style={styles.heroSub}>{cycle.subLabel}</Text>
            </View>
            <Pressable
              onPress={() => onOpenCycleLog(selectedDate)}
              style={({ pressed }) => [
                styles.heroAction,
                pressed && { opacity: 0.78 },
              ]}
            >
              <Ionicons name="water-outline" size={16} color={COLORS.sageDark} />
              <Text style={styles.heroActionText}>Details</Text>
            </Pressable>
          </View>
        </Card>
      </View>

      {/* Live Forward Predictions Card (updates as you tap sleep, stress, movement, meals!) */}
      <View style={styles.section}>
        <SectionLabel>Live forecast · updates as you log</SectionLabel>
        <Card tone="warm" style={{ gap: 10 }}>
          {/* Next bleed calendar prediction */}
          <View style={styles.predRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.predKicker}>Next period estimate (50% window)</Text>
              <Text style={styles.predMain}>
                {predictions.nextBleed.window50Dates
                  ? formatDateRange(predictions.nextBleed.window50Dates)
                  : `Day ${predictions.nextBleed.window50Days[0]}–${predictions.nextBleed.window50Days[1]}`}
              </Text>
              <Text style={styles.predMeta}>
                {predictions.nextBleed.medianDate
                  ? `Median ${formatShortDate(predictions.nextBleed.medianDate)} · 80%: ${formatDateRange(predictions.nextBleed.window80Dates)}`
                  : 'Log a full bleed to anchor calendar dates.'}
              </Text>
            </View>
            <Badge
              tone="sage"
              label={
                predictions.nextBleed.hasCurrentCycle
                  ? `${predictions.nextBleed.probNext14Pct}% / 14d`
                  : 'Prior'
              }
            />
          </View>

          <View style={styles.predDivider} />

          {predictions.tomorrowEnergy ? (
            <>
              <View style={styles.predRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.predKicker}>
                    {isToday ? 'Tomorrow’s energy forecast' : 'Next-day energy forecast'}
                  </Text>
                  <Text style={styles.predMain}>
                    {predictions.tomorrowEnergy.predicted.toFixed(1)} / 5
                    <Text style={styles.predRange}>
                      {' '}
                      ({predictions.tomorrowEnergy.low.toFixed(1)}–{predictions.tomorrowEnergy.high.toFixed(1)})
                    </Text>
                  </Text>
                  {predictions.tomorrowEnergy.drivers.length > 0 && (
                    <Text style={styles.predMeta}>
                      Live inputs: {predictions.tomorrowEnergy.drivers.join(' · ')}
                    </Text>
                  )}
                </View>
                <Badge
                  tone="neutral"
                  label={`±${predictions.tomorrowEnergy.mae.toFixed(1)}`}
                />
              </View>

              {predictions.flareRisks.length > 0 && (
                <View style={styles.flareGrid}>
                  {predictions.flareRisks.map((fr) => (
                    <View
                      key={fr.key}
                      style={[
                        styles.flareTile,
                        fr.level === 'elevated' && styles.flareElevated,
                        fr.level === 'moderate' && styles.flareModerate,
                      ]}
                    >
                      <Text style={styles.flareTop}>
                        {fr.label} <Text style={styles.flareH}>{fr.horizonLabel}</Text>
                      </Text>
                      <Text
                        style={[
                          styles.flarePct,
                          fr.level === 'elevated' && { color: COLORS.terracottaDark },
                          fr.level === 'moderate' && { color: COLORS.ochre },
                        ]}
                      >
                        {fr.probabilityPct}%
                      </Text>
                      <Text style={styles.flareReason} numberOfLines={2}>
                        {fr.reason}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          ) : (
            <Text style={styles.predMeta}>{predictions.backtest.summary}</Text>
          )}

          <Text style={styles.predFootnote}>
            Personal probabilistic forecast from your logs—never guaranteed or for contraception.
          </Text>
        </Card>
      </View>

      {/* Quick Flow Strip */}
      <View style={styles.section}>
        <SectionLabel>Today’s bleeding or spotting</SectionLabel>
        <View style={styles.chipWrap}>
          {FLOW_OPTIONS.map((opt) => {
            const active = currentFlow === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setFlow(opt.value)}
                style={[
                  styles.chip,
                  active && opt.value !== 'none' && styles.chipTerracotta,
                  active && opt.value === 'none' && styles.chipSage,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    active && opt.value !== 'none' && styles.chipTerracottaText,
                    active && opt.value === 'none' && styles.chipSageText,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Quick 30s Check-in Scales */}
      <View style={styles.section}>
        <SectionLabel>30-second check-in</SectionLabel>
        <Card style={styles.scaleCard}>
          <ScaleDots
            label="Energy"
            value={draft.energy}
            onChange={(n) => commit({ energy: n })}
            lowText="Drained"
            highText="Charged"
          />
          <ScaleDots
            label="Mood"
            value={draft.mood}
            onChange={(n) => commit({ mood: n })}
            lowText="Tender"
            highText="Clear"
          />
          <ScaleDots
            label="Stress"
            value={draft.stress}
            onChange={(n) => commit({ stress: n })}
            lowText="Calm"
            highText="Wired"
          />

          <View style={styles.sleepRow}>
            <Text style={styles.scaleLabel}>Sleep last night</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  commit({ sleepHours: Math.max(0, Number((draft.sleepHours - 0.5).toFixed(1))) });
                }}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={16} color={COLORS.ink} />
              </Pressable>
              <Text style={styles.sleepVal}>{draft.sleepHours.toFixed(1)} hrs</Text>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  commit({ sleepHours: Math.min(14, Number((draft.sleepHours + 0.5).toFixed(1))) });
                }}
                style={styles.stepBtn}
              >
                <Ionicons name="add" size={16} color={COLORS.ink} />
              </Pressable>
            </View>
          </View>
        </Card>
      </View>

      {/* Symptoms Grid (tap to cycle Mild / Mod / Strong) */}
      <View style={styles.section}>
        <View style={styles.labelRow}>
          <SectionLabel style={{ marginBottom: 0 }}>Symptoms</SectionLabel>
          <Text style={styles.labelHint}>Tap to cycle mild · mod · strong</Text>
        </View>
        <View style={styles.symptomGrid}>
          {SYMPTOM_CATALOG.map((sym) => {
            const sev = (draft.symptoms[sym.key] ?? 0) as Severity;
            return (
              <Pressable
                key={sym.key}
                onPress={() => cycleSymptom(sym.key)}
                style={[
                  styles.symChip,
                  sev === 1 && styles.symMild,
                  sev === 2 && styles.symMod,
                  sev === 3 && styles.symStrong,
                ]}
              >
                <Text
                  style={[
                    styles.symText,
                    sev >= 1 && styles.symTextActive,
                    sev === 3 && { color: COLORS.terracottaDark },
                  ]}
                >
                  {sym.shortLabel}
                </Text>
                {sev > 0 && (
                  <View style={styles.sevBadge}>
                    <Text
                      style={[
                        styles.sevBadgeText,
                        sev === 3 && { color: COLORS.terracottaDark },
                      ]}
                    >
                      {SEVERITY_LABELS[sev]}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Protocols & Habits */}
      {activeProtos.length > 0 && (
        <View style={styles.section}>
          <SectionLabel>Today’s meds, supplements & habits</SectionLabel>
          <Card style={styles.protoCard}>
            {activeProtos.map((proto, idx) => {
              const taken = draft.protocolsTaken.includes(proto.id);
              return (
                <Pressable
                  key={proto.id}
                  onPress={() => toggleProtocol(proto.id)}
                  style={[
                    styles.protoRow,
                    idx < activeProtos.length - 1 && styles.protoBorder,
                  ]}
                >
                  <Ionicons
                    name={taken ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={taken ? COLORS.sage : COLORS.lineStrong}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.protoName, taken && styles.protoNameDone]}>
                      {proto.name}
                    </Text>
                    <Text style={styles.protoSub}>
                      {[proto.dosageNote, proto.category].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Badge tone={taken ? 'sage' : 'neutral'} label={taken ? 'Done' : 'Tap'} />
                </Pressable>
              );
            })}
          </Card>
        </View>
      )}

      {/* Movement & Meal Context (non-restrictive) */}
      <View style={styles.section}>
        <SectionLabel>Movement (gentle or rest counts)</SectionLabel>
        <View style={styles.chipWrap}>
          {MOVEMENT_OPTIONS.map((m) => {
            const active = draft.movement.includes(m.value);
            return (
              <Pressable
                key={m.value}
                onPress={() => toggleMovement(m.value)}
                style={[styles.chip, active && styles.chipSage]}
              >
                <Text style={[styles.chipText, active && styles.chipSageText]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <SectionLabel>Meal pattern (no calorie counting)</SectionLabel>
        <View style={styles.chipWrap}>
          {MEAL_OPTIONS.map((m) => {
            const active = draft.mealPatterns.includes(m.value);
            return (
              <Pressable
                key={m.value}
                onPress={() => toggleMeal(m.value)}
                style={[styles.chip, active && styles.chipSage]}
              >
                <Text style={[styles.chipText, active && styles.chipSageText]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Optional Weight (only if user opted in) */}
      {!state.preferences.hideWeight && (
        <View style={styles.section}>
          <SectionLabel>Optional weight ({state.preferences.weightUnit})</SectionLabel>
          <TextInput
            value={weightInput}
            onChangeText={setWeightInput}
            keyboardType="decimal-pad"
            placeholder={`Optional (${state.preferences.weightUnit})`}
            placeholderTextColor={COLORS.inkFaint}
            style={styles.input}
          />
        </View>
      )}

      {/* Daily Note */}
      <View style={styles.section}>
        <Pressable
          onPress={() => setNoteExpanded((v) => !v)}
          style={styles.noteToggle}
        >
          <Text style={styles.noteToggleText}>
            {noteExpanded ? 'Hide journal note' : '+ Add a short note for today'}
          </Text>
        </Pressable>
        {noteExpanded && (
          <Card style={{ marginTop: 8 }}>
            <TextInput
              value={noteInput}
              onChangeText={setNoteInput}
              multiline
              placeholder="Any context—new supplement, stress spike, ovulation pain, sleep changes…"
              placeholderTextColor={COLORS.inkFaint}
              style={styles.noteInput}
            />
          </Card>
        )}
      </View>

      {/* Save confirmation button */}
      <View style={styles.section}>
        <PillButton
          label={
            isToday
              ? existingLog
                ? 'Save check-in updates'
                : 'Complete today’s check-in'
              : `Save updates for ${formatShortDate(selectedDate)}`
          }
          fullWidth
          onPress={saveWeightAndNote}
        />
        <Text style={styles.autoSaveHint}>
          Every chip auto-saves privately on this device. No streaks to lose if you miss a day.
        </Text>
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
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.md,
    gap: 8,
    marginTop: 2,
  },
  dateArrow: {
    width: 32,
    height: 32,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  datePillPast: {
    backgroundColor: COLORS.ochreSoft,
    borderColor: COLORS.ochreBorder,
  },
  datePillText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.inkSoft,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  heroTitle: {
    fontFamily: FONTS.serifMedium,
    fontSize: 25,
    color: COLORS.ink,
    marginTop: 8,
  },
  heroSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSoft,
    marginTop: 3,
  },
  heroAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  heroActionText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.sageDark,
  },
  predRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  predKicker: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 10.5,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: COLORS.inkMuted,
  },
  predMain: {
    fontFamily: FONTS.serifMedium,
    fontSize: 20,
    color: COLORS.ink,
    marginTop: 2,
  },
  predRange: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  predMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkSoft,
    marginTop: 2,
    lineHeight: 16,
  },
  predDivider: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  flareGrid: {
    flexDirection: 'row',
    gap: 7,
  },
  flareTile: {
    flex: 1,
    backgroundColor: COLORS.sageTint,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.sm,
    padding: 8,
    gap: 2,
  },
  flareModerate: {
    backgroundColor: COLORS.ochreSoft,
    borderColor: COLORS.ochreBorder,
  },
  flareElevated: {
    backgroundColor: COLORS.terracottaSoft,
    borderColor: COLORS.terracottaBorder,
  },
  flareTop: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 10.5,
    color: COLORS.ink,
  },
  flareH: {
    fontFamily: FONTS.sansRegular,
    color: COLORS.inkMuted,
  },
  flarePct: {
    fontFamily: FONTS.serifMedium,
    fontSize: 18,
    color: COLORS.sageDark,
  },
  flareReason: {
    fontFamily: FONTS.sansRegular,
    fontSize: 9.5,
    lineHeight: 12.5,
    color: COLORS.inkSoft,
  },
  predFootnote: {
    fontFamily: FONTS.sansRegular,
    fontSize: 10.5,
    color: COLORS.inkMuted,
    lineHeight: 14,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipSage: {
    backgroundColor: COLORS.sageSoft,
    borderColor: COLORS.sage,
  },
  chipSageText: {
    color: COLORS.sageDark,
    fontFamily: FONTS.sansSemiBold,
  },
  chipTerracotta: {
    backgroundColor: COLORS.terracottaSoft,
    borderColor: COLORS.terracotta,
  },
  chipTerracottaText: {
    color: COLORS.terracottaDark,
    fontFamily: FONTS.sansSemiBold,
  },
  chipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.inkSoft,
  },
  scaleCard: {
    gap: 14,
  },
  scaleRow: {
    gap: 7,
  },
  scaleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  scaleLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  scaleVal: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  scaleButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  scalePill: {
    flex: 1,
    height: 36,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scalePillActive: {
    backgroundColor: COLORS.sage,
    borderColor: COLORS.sage,
  },
  scalePillText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.inkSoft,
  },
  scalePillTextActive: {
    color: COLORS.white,
  },
  sleepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sleepVal: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.ink,
    minWidth: 58,
    textAlign: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  labelHint: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  symptomGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  symChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  symMild: {
    backgroundColor: COLORS.sageTint,
    borderColor: COLORS.sageBorder,
  },
  symMod: {
    backgroundColor: COLORS.ochreSoft,
    borderColor: COLORS.ochreBorder,
  },
  symStrong: {
    backgroundColor: COLORS.terracottaSoft,
    borderColor: COLORS.terracottaBorder,
  },
  symText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.inkSoft,
  },
  symTextActive: {
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.ink,
  },
  sevBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  sevBadgeText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 10,
    color: COLORS.inkSoft,
  },
  protoCard: {
    paddingVertical: 6,
  },
  protoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
  },
  protoBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  protoName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  protoNameDone: {
    color: COLORS.sageDark,
  },
  protoSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.sm,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.ink,
  },
  noteToggle: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  noteToggleText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.sageDark,
  },
  noteInput: {
    minHeight: 74,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.ink,
    textAlignVertical: 'top',
  },
  autoSaveHint: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 16,
  },
});
