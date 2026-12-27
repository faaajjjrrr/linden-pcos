import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, PillButton, SectionLabel } from '../components/Card';
import { CycleBarChart } from '../components/Charts';
import { Header } from '../components/Header';
import { BRAND } from '../constants/brand';
import { useAppState } from '../context/AppStateContext';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { FlowIntensity } from '../types/models';
import { detectBbtThermalShift } from '../utils/bbtEngine';
import { computeCycleSummary } from '../utils/cycleEngine';
import { computeBayesianCycleForecast } from '../utils/cycleForecast';
import { runOvulationHmm } from '../utils/ovulationHmm';
import {
  computeForwardPredictions,
  formatDateRange,
} from '../utils/predictionEngine';
import {
  formatMonthDayYear,
  formatShortDate,
  getLastNDates,
  getTodayIso,
} from '../utils/dates';

function flowColor(flow: FlowIntensity): string {
  switch (flow) {
    case 'spotting':
      return COLORS.flowSpotting;
    case 'light':
      return COLORS.flowLight;
    case 'medium':
      return COLORS.flowMedium;
    case 'heavy':
      return COLORS.flowHeavy;
    default:
      return COLORS.surfaceMuted;
  }
}

export function CycleScreen({
  onOpenSettings,
  onOpenCycleLog,
}: {
  onOpenSettings: () => void;
  onOpenCycleLog: (date: string) => void;
}) {
  const { state, lockApp } = useAppState();
  const today = getTodayIso();
  const summary = useMemo(
    () => computeCycleSummary(state.cycleEvents, today),
    [state.cycleEvents, today],
  );
  const bbtShift = useMemo(
    () => detectBbtThermalShift(state.cycleEvents),
    [state.cycleEvents],
  );
  const forecast = useMemo(
    () => computeBayesianCycleForecast(summary.completedCycles, summary.currentCycleDay),
    [summary.completedCycles, summary.currentCycleDay],
  );
  const hmm = useMemo(
    () => runOvulationHmm(state.cycleEvents),
    [state.cycleEvents],
  );
  const nextBleed = useMemo(
    () =>
      computeForwardPredictions(
        state.dailyLogs,
        state.cycleEvents,
        state.dailyLogs[today] ?? {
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
        },
        today,
      ).nextBleed,
    [state.dailyLogs, state.cycleEvents, today],
  );
  const last84 = useMemo(() => getLastNDates(84, today), [today]);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Header
        title="Cycle timeline"
        subtitle="Built for irregular rhythm—never “late period” alerts"
        onOpenSettings={onOpenSettings}
        showLockButton={state.preferences.pinEnabled || state.preferences.biometricsEnabled}
        onLock={lockApp}
      />

      {/* Clinical 90-day nudge */}
      {summary.needsLongGapNote && (
        <View style={styles.section}>
          <Card tone="ochre">
            <View style={styles.nudgeRow}>
              <Ionicons name="information-circle-outline" size={20} color={COLORS.ochre} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nudgeTitle}>Long gap worth noting (90+ days)</Text>
                <Text style={styles.nudgeBody}>
                  It has been {summary.currentCycleDay} days since your last logged full bleed. Bring this summary to your OB-GYN or endocrinologist to discuss endometrial protection options.
                </Text>
              </View>
            </View>
          </Card>
        </View>
      )}

      {/* KPI Row */}
      <View style={styles.section}>
        <View style={styles.kpiGrid}>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Current day</Text>
            <Text style={styles.kpiValue}>
              {summary.currentCycleDay ? `Day ${summary.currentCycleDay}` : '—'}
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Observed median</Text>
            <Text style={styles.kpiValue}>
              {summary.medianLength !== null ? `${summary.medianLength}d` : '—'}
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Min–max range</Text>
            <Text style={styles.kpiValue}>
              {summary.minLength !== null && summary.maxLength !== null
                ? `${summary.minLength}–${summary.maxLength}d`
                : '—'}
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Spotting events</Text>
            <Text style={styles.kpiValue}>{summary.spottingOnlyCount}</Text>
          </Card>
        </View>
      </View>

      {/* Bayesian Cycle-Window Probability Card */}
      <View style={styles.section}>
        <SectionLabel>Next period prediction (Bayesian · probabilistic)</SectionLabel>
        <Card tone="warm" style={{ gap: 10 }}>
          <View style={styles.forecastTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.forecastRange}>
                {nextBleed.window50Dates
                  ? formatDateRange(nextBleed.window50Dates)
                  : `Day ${forecast.window50[0]}–${forecast.window50[1]}`}
              </Text>
              <Text style={styles.forecastSub}>
                {nextBleed.medianDate
                  ? `Median ${formatShortDate(nextBleed.medianDate)} (Day ${nextBleed.medianDay}) · 80%: ${formatDateRange(nextBleed.window80Dates)}`
                  : `50% likely window · 80% range: Day ${forecast.window80[0]}–${forecast.window80[1]}`}
              </Text>
            </View>
            <Badge
              tone="sage"
              label={forecast.hasCurrentCycle ? `${forecast.probNext14DaysPct}% in 14d` : `Median ${forecast.posteriorMedianDays}d`}
            />
          </View>

          {/* Horizontal probability bar */}
          <View style={styles.rangeTrackWrap}>
            <View style={styles.rangeTrack}>
              {(() => {
                const lo = Math.min(forecast.window80[0], summary.currentCycleDay ?? forecast.window80[0]);
                const hi = Math.max(forecast.window80[1], lo + 10);
                const span = Math.max(1, hi - lo);
                const pct = (d: number) => Math.max(0, Math.min(100, ((d - lo) / span) * 100));
                const left80 = pct(forecast.window80[0]);
                const width80 = Math.max(4, pct(forecast.window80[1]) - left80);
                const left50 = pct(forecast.window50[0]);
                const width50 = Math.max(6, pct(forecast.window50[1]) - left50);
                return (
                  <>
                    <View style={[styles.band80, { left: `${left80}%`, width: `${width80}%` }]} />
                    <View style={[styles.band50, { left: `${left50}%`, width: `${width50}%` }]} />
                    {summary.currentCycleDay !== null && (
                      <View style={[styles.todayPin, { left: `${pct(summary.currentCycleDay)}%` }]} />
                    )}
                  </>
                );
              })()}
            </View>
            <View style={styles.rangeLabels}>
              <Text style={styles.rangeEdge}>Day {forecast.window80[0]}</Text>
              <Text style={styles.rangeEdge}>{forecast.sourceLabel}</Text>
              <Text style={styles.rangeEdge}>Day {forecast.window80[1]}</Text>
            </View>
          </View>

          {/* 30-day forward probability buckets */}
          {nextBleed.hasCurrentCycle && (
            <View style={styles.hazardRow}>
              {nextBleed.hazardBuckets.map((hb) => (
                <View key={hb.label} style={styles.hazardCol}>
                  <Text style={styles.hazardPct}>{hb.probPct}%</Text>
                  <View style={styles.hazardTrack}>
                    <View
                      style={[
                        styles.hazardFill,
                        { height: `${Math.max(8, Math.min(100, hb.probPct * 2.2))}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.hazardLabel}>{hb.label}</Text>
                </View>
              ))}
            </View>
          )}

          <Text style={styles.forecastDisclaimer}>{forecast.disclaimer}</Text>
        </Card>
      </View>

      {/* Distribution Chart */}
      <View style={styles.section}>
        <SectionLabel>Cycle gap distribution</SectionLabel>
        <Card>
          <CycleBarChart
            cycles={summary.completedCycles}
            currentDay={summary.currentCycleDay}
            medianLength={summary.medianLength}
          />
          {summary.variabilityDays !== null && (
            <Text style={styles.caption}>
              Variation across recorded cycles: {summary.variabilityDays} days.{' '}
              {summary.hasIrregularPattern
                ? 'Cycle gaps outside 21–35 days or shifting by 8+ days are common in PCOS.'
                : 'Recent completed cycles stayed fairly consistent.'}
            </Text>
          )}
        </Card>
      </View>

      {/* 12-week Tap-to-Log Dot Calendar */}
      <View style={styles.section}>
        <View style={styles.headerInline}>
          <SectionLabel style={{ marginBottom: 0 }}>Past 12 weeks (tap any day)</SectionLabel>
          <PillButton
            label="Log today"
            variant="secondary"
            onPress={() => onOpenCycleLog(today)}
            style={styles.miniBtn}
          />
        </View>
        <Card style={{ marginTop: 8 }}>
          <View style={styles.grid}>
            {last84.map((d) => {
              const ev = state.cycleEvents[d];
              const hasLog = Boolean(state.dailyLogs[d]);
              const isBleed = Boolean(ev && ev.flow !== 'none');
              const isToday = d === today;
              return (
                <Pressable
                  key={d}
                  onPress={() => onOpenCycleLog(d)}
                  style={[
                    styles.dayCell,
                    {
                      backgroundColor: isBleed
                        ? flowColor(ev!.flow)
                        : hasLog
                          ? COLORS.sageSoft
                          : COLORS.surfaceMuted,
                    },
                    isToday && styles.dayToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      isBleed && (ev!.flow === 'medium' || ev!.flow === 'heavy')
                        ? { color: COLORS.white }
                        : null,
                    ]}
                  >
                    {Number(d.slice(8))}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.legendRow}>
            <DotLegend color={COLORS.flowSpotting} label="Spotting" />
            <DotLegend color={COLORS.flowMedium} label="Full flow" />
            <DotLegend color={COLORS.sageSoft} label="Check-in" />
            <DotLegend color={COLORS.surfaceMuted} label="Unlogged" />
          </View>
        </Card>
      </View>

      {/* TTC nuance, BBT 3-over-6 & Multi-Signal HMM card if shown */}
      {!state.preferences.hideTtcFields && (
        <View style={styles.section}>
          <Card tone={bbtShift.detected || hmm.shiftDetected ? 'ochre' : 'sage'} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.ttcTitle}>BBT thermal shift (3-over-6)</Text>
              <Badge
                tone={bbtShift.detected ? 'ochre' : 'neutral'}
                label={bbtShift.detected && bbtShift.shiftDate ? formatShortDate(bbtShift.shiftDate) : `${bbtShift.sampleCount} temps`}
              />
            </View>
            <Text style={styles.ttcBody}>{bbtShift.note}</Text>
            {bbtShift.detected && bbtShift.coverlineC !== null && (
              <Text style={[styles.ttcBody, { fontFamily: FONTS.sansMedium }]}>
                Coverline: {bbtShift.coverlineC}°C · Pre avg {bbtShift.preShiftAvgC}°C → Post avg {bbtShift.postShiftAvgC}°C
              </Text>
            )}
            <View style={styles.ttcDivider} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={styles.ttcTitle}>Multi-signal PCOS HMM</Text>
              <Badge
                tone={hmm.shiftDetected ? 'ochre' : 'neutral'}
                label={hmm.observationCount >= 7 ? `${hmm.latestLutealProbPct}% luteal` : `${hmm.observationCount}/7 logs`}
              />
            </View>
            <Text style={styles.ttcBody}>{hmm.summary}</Text>
            <Text style={styles.ttcBody}>{BRAND.lhNote}</Text>
          </Card>
        </View>
      )}

      {/* Episode History */}
      <View style={styles.section}>
        <SectionLabel>Bleed & spotting log</SectionLabel>
        <Card style={styles.historyCard}>
          {summary.episodes.length === 0 ? (
            <Text style={styles.emptyText}>
              No bleeding or spotting episodes logged yet. Tap any date above to record one.
            </Text>
          ) : (
            [...summary.episodes]
              .reverse()
              .map((ep, idx, arr) => (
                <Pressable
                  key={ep.id}
                  onPress={() => onOpenCycleLog(ep.startDate)}
                  style={[
                    styles.epRow,
                    idx < arr.length - 1 && styles.epBorder,
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.epDate}>
                      {formatShortDate(ep.startDate)}
                      {ep.endDate !== ep.startDate ? ` – ${formatShortDate(ep.endDate)}` : ''}
                    </Text>
                    <Text style={styles.epMeta}>
                      {ep.durationDays} day{ep.durationDays === 1 ? '' : 's'} · Peak: {ep.peakFlow} · {formatMonthDayYear(ep.startDate)}
                    </Text>
                  </View>
                  <Badge
                    tone={ep.isSpottingOnly ? 'ochre' : 'terracotta'}
                    label={ep.isSpottingOnly ? 'Spotting' : 'Full bleed'}
                  />
                </Pressable>
              ))
          )}
        </Card>
      </View>
    </ScrollView>
  );
}

function DotLegend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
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
  nudgeRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  nudgeTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.ochre,
  },
  nudgeBody: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    color: COLORS.inkSoft,
    marginTop: 2,
    lineHeight: 18,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.3%',
    paddingVertical: 13,
  },
  kpiLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  kpiValue: {
    fontFamily: FONTS.serifMedium,
    fontSize: 24,
    color: COLORS.ink,
    marginTop: 2,
  },
  caption: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 10,
    lineHeight: 17,
  },
  forecastTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  forecastRange: {
    fontFamily: FONTS.serifMedium,
    fontSize: 22,
    color: COLORS.ink,
  },
  forecastSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    color: COLORS.inkSoft,
    marginTop: 1,
  },
  rangeTrackWrap: {
    gap: 5,
  },
  rangeTrack: {
    height: 14,
    borderRadius: 99,
    backgroundColor: COLORS.surfaceMuted,
    position: 'relative',
    overflow: 'hidden',
  },
  band80: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    borderRadius: 99,
    backgroundColor: COLORS.ochreBorder,
  },
  band50: {
    position: 'absolute',
    top: 1,
    bottom: 1,
    borderRadius: 99,
    backgroundColor: COLORS.sage,
  },
  todayPin: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: COLORS.terracotta,
    borderRadius: 2,
  },
  rangeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rangeEdge: {
    fontFamily: FONTS.sansRegular,
    fontSize: 10.5,
    color: COLORS.inkMuted,
  },
  forecastDisclaimer: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
    lineHeight: 15,
  },
  hazardRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  hazardCol: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  hazardPct: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.sageDark,
  },
  hazardTrack: {
    width: '100%',
    height: 36,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  hazardFill: {
    width: '100%',
    backgroundColor: COLORS.sage,
    borderRadius: RADII.xs,
  },
  hazardLabel: {
    fontFamily: FONTS.sansRegular,
    fontSize: 10.5,
    color: COLORS.inkMuted,
  },
  ttcDivider: {
    height: 1,
    backgroundColor: COLORS.line,
    marginVertical: 4,
  },
  headerInline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  miniBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    justifyContent: 'space-between',
  },
  dayCell: {
    width: '12.6%',
    aspectRatio: 1,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayToday: {
    borderWidth: 2,
    borderColor: COLORS.ink,
  },
  dayText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    color: COLORS.inkSoft,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendLabel: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  ttcTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.sageDark,
  },
  ttcBody: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    color: COLORS.inkSoft,
    marginTop: 2,
    lineHeight: 18,
  },
  historyCard: {
    paddingVertical: 4,
  },
  emptyText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.inkMuted,
    paddingVertical: 14,
    textAlign: 'center',
  },
  epRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 10,
  },
  epBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  epDate: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.ink,
  },
  epMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
});
