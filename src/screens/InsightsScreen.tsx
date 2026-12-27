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
import { SymptomFrequencyBars } from '../components/Charts';
import { Header } from '../components/Header';
import { useAppState } from '../context/AppStateContext';
import { SymptomKey } from '../types/models';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { addDays, formatShortDate, getTodayIso } from '../utils/dates';
import { tapHaptic } from '../utils/haptics';
import {
  computeInsights,
  computeMultivariableDrivers,
  computeProtocolAdherence,
  computeSymptomStats,
  scoreExperiment,
} from '../utils/insightsEngine';
import { buildEducationalPatternProfile } from '../utils/patternProfile';
import { computeForwardPredictions } from '../utils/predictionEngine';

export function InsightsScreen({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}) {
  const {
    state,
    addExperiment,
    toggleExperimentStatus,
    updateExperimentReflection,
    deleteExperiment,
    lockApp,
  } = useAppState();
  const [windowDays, setWindowDays] = useState<30 | 60 | 90>(90);
  const [showNewExp, setShowNewExp] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expTargets, setExpTargets] = useState<SymptomKey[]>(['fatigue', 'cravings']);
  const [expProtoId, setExpProtoId] = useState<string | undefined>(undefined);

  const TARGET_CHOICES: { key: SymptomKey; label: string }[] = [
    { key: 'cravings', label: 'Cravings' },
    { key: 'bloating', label: 'Bloating' },
    { key: 'fatigue', label: 'Fatigue' },
    { key: 'acne', label: 'Acne' },
    { key: 'anxiety', label: 'Anxiety' },
    { key: 'mood_low', label: 'Low mood' },
  ];

  const toggleExpTarget = (k: SymptomKey) => {
    tapHaptic();
    setExpTargets((prev) =>
      prev.includes(k)
        ? prev.length > 1
          ? prev.filter((x) => x !== k)
          : prev
        : [...prev, k],
    );
  };

  const insights = useMemo(
    () => computeInsights(state.dailyLogs, state.protocols, windowDays),
    [state.dailyLogs, state.protocols, windowDays],
  );
  const symptomStats = useMemo(
    () => computeSymptomStats(state.dailyLogs, windowDays),
    [state.dailyLogs, windowDays],
  );
  const ridgeDrivers = useMemo(
    () => computeMultivariableDrivers(state.dailyLogs, windowDays),
    [state.dailyLogs, windowDays],
  );
  const clueProfile = useMemo(
    () => buildEducationalPatternProfile(state),
    [state],
  );
  const backtest = useMemo(() => {
    const today = getTodayIso();
    const todayLog = state.dailyLogs[today] ?? {
      date: today,
      energy: 3,
      mood: 3,
      sleepHours: 7,
      sleepQuality: 3,
      stress: 3,
      symptoms: {},
      movement: [],
      mealPatterns: [],
      protocolsTaken: [],
      updatedAt: today,
    };
    return computeForwardPredictions(state.dailyLogs, state.cycleEvents, todayLog, today).backtest;
  }, [state.dailyLogs, state.cycleEvents]);

  const handleAddExperiment = () => {
    const t = expTitle.trim();
    if (!t) return;
    const today = getTodayIso();
    addExperiment({
      id: `exp-${Date.now()}`,
      title: t,
      protocolId: expProtoId,
      startDate: today,
      endDate: addDays(today, 28),
      targetSymptoms: expTargets,
      status: 'active',
    });
    setExpTitle('');
    setExpTargets(['fatigue', 'cravings']);
    setExpProtoId(undefined);
    setShowNewExp(false);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Header
        title="Patterns"
        subtitle="Transparent correlations from your own logs—not black-box guesses"
        onOpenSettings={onOpenSettings}
        showLockButton={state.preferences.pinEnabled || state.preferences.biometricsEnabled}
        onLock={lockApp}
      />

      {/* Window Selector */}
      <View style={styles.section}>
        <View style={styles.seg}>
          {([30, 60, 90] as const).map((w) => {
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
                  {w} days
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Correlation Cards */}
      <View style={styles.section}>
        <SectionLabel>Signals Linden noticed</SectionLabel>
        <View style={styles.cardList}>
          {insights.map((card) => (
            <Card
              key={card.id}
              tone={
                card.tone === 'positive'
                  ? 'sage'
                  : card.tone === 'attention'
                    ? 'ochre'
                    : 'white'
              }
            >
              <View style={styles.insightTop}>
                <Badge
                  tone={
                    card.confidence === 'stronger'
                      ? 'sage'
                      : card.confidence === 'moderate'
                        ? 'ochre'
                        : 'neutral'
                  }
                  label={card.confidenceText}
                />
                <Text style={styles.metricTag}>{card.metricLabel}</Text>
              </View>
              <Text style={styles.insightTitle}>{card.title}</Text>
              <Text style={styles.insightBody}>{card.summary}</Text>
              <Text style={styles.evidenceText}>{card.evidenceLine}</Text>
              {card.confounderNote ? (
                <View style={styles.confounderBox}>
                  <Text style={styles.confounderText}>{card.confounderNote}</Text>
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      </View>

      {/* Forecast Holdout Accuracy Card */}
      <View style={styles.section}>
        <SectionLabel>Prediction accuracy (rolling backtest)</SectionLabel>
        <Card tone={backtest.ready ? 'sage' : 'white'} style={{ gap: 8 }}>
          <View style={styles.insightTop}>
            <Text style={styles.expTitle}>Out-of-sample check</Text>
            <Badge
              tone={backtest.ready ? 'sage' : 'neutral'}
              label={backtest.ready ? `${backtest.testDays} unseen days` : 'Collecting data'}
            />
          </View>
          <Text style={styles.expScoreSummary}>{backtest.summary}</Text>
          {backtest.ready && (
            <View style={styles.deltaWrap}>
              {backtest.energyMae !== null && (
                <View style={styles.deltaPill}>
                  <Text style={styles.deltaText}>Energy MAE: {backtest.energyMae} pts</Text>
                </View>
              )}
              {backtest.acneBalancedAccPct !== null && (
                <View style={styles.deltaPill}>
                  <Text style={styles.deltaText}>48h Acne Acc: {backtest.acneBalancedAccPct}%</Text>
                </View>
              )}
              {backtest.cravingsBalancedAccPct !== null && (
                <View style={styles.deltaPill}>
                  <Text style={styles.deltaText}>Cravings Acc: {backtest.cravingsBalancedAccPct}%</Text>
                </View>
              )}
            </View>
          )}
        </Card>
      </View>

      {/* Multivariable Ridge Drivers */}
      {ridgeDrivers.length > 0 && (
        <View style={styles.section}>
          <SectionLabel>Adjusted drivers (multivariable Ridge)</SectionLabel>
          <View style={styles.cardList}>
            {ridgeDrivers.map(({ targetLabel, result }) => (
              <Card key={targetLabel} tone="warm" style={{ gap: 8 }}>
                <View style={styles.insightTop}>
                  <Text style={styles.expTitle}>{targetLabel}</Text>
                  <Badge tone="neutral" label={`R² = ${result.r2} · n=${result.n}`} />
                </View>
                <Text style={styles.expDates}>
                  Unique standardized weight (β) holding the other habits constant:
                </Text>
                {result.weights.map((w) => (
                  <View key={w.feature} style={styles.betaRow}>
                    <Text style={styles.betaLabel}>{w.feature}</Text>
                    <View style={styles.betaTrack}>
                      <View
                        style={[
                          styles.betaFill,
                          {
                            width: `${Math.min(100, Math.max(6, Math.abs(w.beta) * 140))}%`,
                            backgroundColor: w.beta >= 0 ? COLORS.sage : COLORS.terracotta,
                          },
                        ]}
                      />
                    </View>
                    <Text style={styles.betaVal}>
                      {w.beta > 0 ? '+' : ''}
                      {w.beta.toFixed(2)}
                    </Text>
                  </View>
                ))}
              </Card>
            ))}
          </View>
        </View>
      )}

      {/* Educational Clue Profile (Non-Diagnostic) */}
      <View style={styles.section}>
        <SectionLabel>Educational clue profile (not a diagnosis)</SectionLabel>
        <Card style={{ gap: 10 }}>
          <Text style={styles.expScoreSummary}>{clueProfile.summary}</Text>
          {clueProfile.dimensions.map((dim) => (
            <View key={dim.key} style={styles.adhRow}>
              <View style={styles.adhHead}>
                <Text style={styles.adhName}>{dim.label}</Text>
                <Text style={styles.adhPct}>
                  {dim.score !== null ? `${dim.score}/100 cues` : 'More data needed'}
                </Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${dim.score !== null ? Math.max(6, dim.score) : 0}%`,
                      backgroundColor:
                        (dim.score ?? 0) >= 60 ? COLORS.ochre : COLORS.sage,
                    },
                  ]}
                />
              </View>
              {dim.evidence.length > 0 && (
                <Text style={styles.evidenceText}>{dim.evidence.join(' · ')}</Text>
              )}
            </View>
          ))}
          <Text style={styles.profileDisclaimer}>{clueProfile.disclaimer}</Text>
        </Card>
      </View>

      {/* Symptom Frequency */}
      <View style={styles.section}>
        <SectionLabel>Top symptoms ({windowDays} days)</SectionLabel>
        <Card>
          <SymptomFrequencyBars stats={symptomStats} />
        </Card>
      </View>

      {/* Protocol Adherence */}
      {state.protocols.filter((p) => p.active).length > 0 && (
        <View style={styles.section}>
          <SectionLabel>Protocol consistency (past {Math.min(windowDays, 30)} days)</SectionLabel>
          <Card style={{ gap: 11 }}>
            {state.protocols
              .filter((p) => p.active)
              .map((proto) => {
                const adh = computeProtocolAdherence(
                  state.dailyLogs,
                  proto,
                  Math.min(windowDays, 30),
                );
                return (
                  <View key={proto.id} style={styles.adhRow}>
                    <View style={styles.adhHead}>
                      <Text style={styles.adhName}>{proto.name}</Text>
                      <Text style={styles.adhPct}>
                        {adh.pct}% ({adh.taken}/{adh.possible}d)
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${Math.max(4, adh.pct)}%` }]} />
                    </View>
                  </View>
                );
              })}
          </Card>
        </View>
      )}

      {/* Gentle N=1 Experiments */}
      <View style={styles.section}>
        <View style={styles.expHeader}>
          <SectionLabel style={{ marginBottom: 0 }}>Personal experiments</SectionLabel>
          <Pressable onPress={() => setShowNewExp((v) => !v)}>
            <Text style={styles.addLink}>{showNewExp ? 'Cancel' : '+ New 4-week test'}</Text>
          </Pressable>
        </View>

        {showNewExp && (
          <Card style={{ marginTop: 8, gap: 10 }}>
            <TextInput
              value={expTitle}
              onChangeText={setExpTitle}
              placeholder="e.g. Protein breakfast before coffee"
              placeholderTextColor={COLORS.inkFaint}
              style={styles.input}
            />
            <Text style={styles.expMetaLabel}>Target symptoms to score</Text>
            <View style={styles.expChipRow}>
              {TARGET_CHOICES.map((c) => {
                const active = expTargets.includes(c.key);
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => toggleExpTarget(c.key)}
                    style={[styles.expChip, active && styles.expChipActive]}
                  >
                    <Text style={[styles.expChipText, active && styles.expChipTextActive]}>
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {state.protocols.filter((p) => p.active).length > 0 && (
              <>
                <Text style={styles.expMetaLabel}>Link to protocol (optional)</Text>
                <View style={styles.expChipRow}>
                  <Pressable
                    onPress={() => setExpProtoId(undefined)}
                    style={[styles.expChip, !expProtoId && styles.expChipActive]}
                  >
                    <Text style={[styles.expChipText, !expProtoId && styles.expChipTextActive]}>
                      Any day
                    </Text>
                  </Pressable>
                  {state.protocols
                    .filter((p) => p.active)
                    .map((p) => {
                      const active = expProtoId === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => setExpProtoId(p.id)}
                          style={[styles.expChip, active && styles.expChipActive]}
                        >
                          <Text style={[styles.expChipText, active && styles.expChipTextActive]}>
                            {p.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                </View>
              </>
            )}
            <PillButton label="Start 4-week experiment" onPress={handleAddExperiment} />
          </Card>
        )}

        <View style={[styles.cardList, { marginTop: 8 }]}>
          {state.experiments.length === 0 ? (
            <Card>
              <Text style={styles.empty}>
                Test one gentle habit change at a time (e.g., 10-minute walk after dinner) and review how symptoms respond.
              </Text>
            </Card>
          ) : (
            state.experiments.map((exp) => {
              const score = scoreExperiment(state.dailyLogs, exp);
              return (
                <Card key={exp.id} tone={exp.status === 'active' ? 'warm' : 'white'}>
                  <View style={styles.expTop}>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                      <Badge
                        tone={exp.status === 'active' ? 'sage' : 'neutral'}
                        label={exp.status === 'active' ? 'Active' : 'Completed'}
                      />
                      <Badge
                        tone={
                          score.verdict === 'improving'
                            ? 'sage'
                            : score.verdict === 'worsening'
                              ? 'terracotta'
                              : 'ochre'
                        }
                        label={score.verdictLabel}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <Pressable onPress={() => toggleExperimentStatus(exp.id)} hitSlop={6}>
                        <Ionicons
                          name={exp.status === 'active' ? 'checkmark-done-outline' : 'refresh-outline'}
                          size={18}
                          color={COLORS.sageDark}
                        />
                      </Pressable>
                      <Pressable onPress={() => deleteExperiment(exp.id)} hitSlop={6}>
                        <Ionicons name="trash-outline" size={16} color={COLORS.inkFaint} />
                      </Pressable>
                    </View>
                  </View>
                  <Text style={styles.expTitle}>{exp.title}</Text>
                  <Text style={styles.expDates}>
                    {formatShortDate(exp.startDate)} → {formatShortDate(exp.endDate)}
                  </Text>
                  <Text style={styles.expScoreSummary}>{score.summary}</Text>
                  {score.symptomDeltas.length > 0 && (
                    <View style={styles.deltaWrap}>
                      {score.symptomDeltas.map((d) => (
                        <View key={d.key} style={styles.deltaPill}>
                          <Text style={styles.deltaText}>
                            {d.label}: {d.beforeAvg} → {d.duringAvg} ({d.delta > 0 ? '+' : ''}
                            {d.delta})
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                  <TextInput
                    value={exp.reflection ?? ''}
                    onChangeText={(txt) => updateExperimentReflection(exp.id, txt)}
                    placeholder="Add reflection note…"
                    placeholderTextColor={COLORS.inkFaint}
                    multiline
                    style={[styles.input, { marginTop: 8, paddingVertical: 7, fontSize: 12.5 }]}
                  />
                </Card>
              );
            })
          )}
        </View>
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
  cardList: {
    gap: 10,
  },
  insightTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  metricTag: {
    fontFamily: FONTS.sansBold,
    fontSize: 12.5,
    color: COLORS.sageDark,
  },
  insightTitle: {
    fontFamily: FONTS.serifMedium,
    fontSize: 18,
    color: COLORS.ink,
  },
  insightBody: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSoft,
    marginTop: 4,
  },
  evidenceText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    color: COLORS.inkMuted,
    marginTop: 8,
  },
  confounderBox: {
    marginTop: 7,
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderRadius: RADII.xs,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.ochreBorder,
  },
  confounderText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.ochre,
  },
  expScoreSummary: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSoft,
    marginTop: 5,
  },
  deltaWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  deltaPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  deltaText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    color: COLORS.inkSoft,
  },
  betaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  betaLabel: {
    width: 122,
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.inkSoft,
  },
  betaTrack: {
    flex: 1,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  betaFill: {
    height: '100%',
    borderRadius: 99,
  },
  betaVal: {
    width: 40,
    textAlign: 'right',
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.ink,
  },
  profileDisclaimer: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
    lineHeight: 15,
    marginTop: 2,
  },
  adhRow: {
    gap: 5,
  },
  adhHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  adhName: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  adhPct: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
  },
  barTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: COLORS.sage,
    borderRadius: 99,
  },
  expHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addLink: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.sageDark,
  },
  expMetaLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.inkSoft,
  },
  expChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  expChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  expChipActive: {
    backgroundColor: COLORS.sageSoft,
    borderColor: COLORS.sage,
  },
  expChipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.inkSoft,
  },
  expChipTextActive: {
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.sageDark,
  },
  input: {
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.ink,
  },
  expTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  expTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
    color: COLORS.ink,
  },
  expDates: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  expReflection: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    color: COLORS.inkSoft,
    marginTop: 6,
    lineHeight: 18,
  },
  empty: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
    paddingVertical: 10,
  },
});
