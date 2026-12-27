import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, PillButton, SectionLabel } from '../components/Card';
import { LabTrendChart } from '../components/Charts';
import { Header } from '../components/Header';
import {
  LAB_CATEGORY_OPTIONS,
  LAB_MARKER_MAP,
} from '../constants/clinical';
import { LOINC_MAP } from '../constants/loinc';
import { POPULATION_BENCHMARKS } from '../constants/populationBenchmarks';
import { useAppState } from '../context/AppStateContext';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { LabCategory, LabMarkerKey, LabResult } from '../types/models';
import { formatMonthDayYear } from '../utils/dates';
import { getComputedLabPairs } from '../utils/exports';
import { tapHaptic } from '../utils/haptics';
import { normalizeLabResult } from '../utils/labUnits';

export function LabsScreen({
  onOpenSettings,
  onAddLab,
  onEditLab,
  onImportLab,
}: {
  onOpenSettings: () => void;
  onAddLab: (marker?: LabMarkerKey) => void;
  onEditLab: (entry: LabResult) => void;
  onImportLab: () => void;
}) {
  const { state, deleteLabResult, lockApp } = useAppState();
  const [category, setCategory] = useState<'all' | LabCategory>('all');
  const [expanded, setExpanded] = useState<LabMarkerKey | null>('fasting_insulin');

  const derived = useMemo(
    () => getComputedLabPairs(state.labResults),
    [state.labResults],
  );

  const groupedMarkers = useMemo(() => {
    const map = new Map<LabMarkerKey, LabResult[]>();
    for (const r of state.labResults) {
      const def = LAB_MARKER_MAP[r.marker];
      if (!def) continue;
      if (category !== 'all' && def.category !== category) continue;
      const list = map.get(r.marker) ?? [];
      list.push(r);
      map.set(r.marker, list);
    }
    return Array.from(map.entries())
      .map(([marker, items]) => ({
        marker,
        def: LAB_MARKER_MAP[marker],
        items: [...items].sort((a, b) => a.panelDate.localeCompare(b.panelDate)),
      }))
      .sort((a, b) => a.def.label.localeCompare(b.def.label));
  }, [state.labResults, category]);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Header
        title="Lab vault"
        subtitle="Track trends across bloodwork panels—never rely on one snapshot"
        onOpenSettings={onOpenSettings}
        showLockButton={state.preferences.pinEnabled || state.preferences.biometricsEnabled}
        onLock={lockApp}
      />

      {/* Computed Derived Markers */}
      <View style={styles.section}>
        <View style={styles.derivedGrid}>
          <Card tone="sage" style={styles.derivedCard}>
            <Text style={styles.derivedLabel}>Est. HOMA-IR</Text>
            <Text style={styles.derivedValue}>
              {derived.homaIR ? derived.homaIR.value : '—'}
            </Text>
            <Text style={styles.derivedHint}>
              {derived.homaIR
                ? `From ${formatMonthDayYear(derived.homaIR.date)} · NHANES P50: ${POPULATION_BENCHMARKS.homa_ir?.p50}`
                : 'Add fasting insulin + glucose'}
            </Text>
          </Card>

          <Card tone="warm" style={styles.derivedCard}>
            <Text style={styles.derivedLabel}>LH : FSH Ratio</Text>
            <Text style={styles.derivedValue}>
              {derived.lhFsh ? `${derived.lhFsh.value} : 1` : '—'}
            </Text>
            <Text style={styles.derivedHint}>
              {derived.lhFsh
                ? `${derived.lhFsh.lh} / ${derived.lhFsh.fsh} (context only)`
                : 'Add LH + FSH on same panel'}
            </Text>
          </Card>
        </View>
      </View>

      {/* Filter & Add */}
      <View style={styles.section}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {LAB_CATEGORY_OPTIONS.map((opt) => {
            const active = category === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  tapHaptic();
                  setCategory(opt.value);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <PillButton
            label="+ Add result"
            onPress={() => onAddLab()}
            style={{ flex: 1 }}
          />
          <PillButton
            label="Import report"
            variant="secondary"
            onPress={onImportLab}
            style={{ flex: 1 }}
          />
        </View>
      </View>

      {/* Marker Cards */}
      <View style={styles.section}>
        <SectionLabel>Recorded markers ({groupedMarkers.length})</SectionLabel>
        {groupedMarkers.length === 0 ? (
          <Card>
            <Text style={styles.empty}>
              No results in this category yet. Copy values from any lab PDF to track deltas over time.
            </Text>
          </Card>
        ) : (
          <View style={styles.list}>
            {groupedMarkers.map(({ marker, def, items }) => {
              const normItems = items.map((it) => normalizeLabResult(it));
              const latest = normItems[normItems.length - 1];
              const prev = normItems.length > 1 ? normItems[normItems.length - 2] : null;
              const delta = prev ? Number((latest.value - prev.value).toFixed(2)) : null;
              const refMin = latest.refMin ?? def.typicalMin;
              const refMax = latest.refMax ?? def.typicalMax;
              const outOfRange =
                (refMin !== undefined && latest.value < refMin) ||
                (refMax !== undefined && latest.value > refMax);
              const isOpen = expanded === marker;
              const anyConverted = normItems.some((n) => n.wasConverted);

              return (
                <Card key={marker} style={styles.markerCard}>
                  <Pressable
                    onPress={() => {
                      tapHaptic();
                      setExpanded(isOpen ? null : marker);
                    }}
                    style={styles.markerHead}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.markerName}>{def.label}</Text>
                      <Text style={styles.markerMeta}>
                        {formatMonthDayYear(latest.panelDate)}
                        {delta !== null
                          ? ` · ${delta > 0 ? '+' : ''}${delta} ${latest.unit} vs prior`
                          : ' · Single reading'}
                      </Text>
                    </View>
                    <View style={styles.valBlock}>
                      <Text style={styles.markerVal}>
                        {latest.value}{' '}
                        <Text style={styles.markerUnit}>{latest.unit}</Text>
                      </Text>
                      <Badge
                        tone={outOfRange ? 'ochre' : 'sage'}
                        label={outOfRange ? 'Outside ref' : 'In range'}
                      />
                    </View>
                  </Pressable>

                  {isOpen && (
                    <View style={styles.expandBody}>
                      <LabTrendChart
                        points={normItems.map((it) => ({
                          date: it.panelDate,
                          value: it.value,
                        }))}
                        refMin={refMin}
                        refMax={refMax}
                        unit={latest.unit}
                      />
                      {anyConverted && (
                        <Text style={styles.convertedNote}>
                          Mixed lab units auto-converted to {latest.unit} for trend comparison.
                        </Text>
                      )}
                      <Text style={styles.clinicalNote}>{def.clinicalNote}</Text>
                      {POPULATION_BENCHMARKS[marker] && (
                        <View style={styles.benchBox}>
                          <Text style={styles.benchText}>
                            Population context · Median {POPULATION_BENCHMARKS[marker]!.p50} (IQR {POPULATION_BENCHMARKS[marker]!.p25}–{POPULATION_BENCHMARKS[marker]!.p75} {POPULATION_BENCHMARKS[marker]!.unit})
                          </Text>
                          <Text style={styles.benchSource}>
                            {POPULATION_BENCHMARKS[marker]!.source} · n={POPULATION_BENCHMARKS[marker]!.n}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.loincTag}>
                        Standard ID: LOINC {LOINC_MAP[marker].code} · Canonical unit: {latest.unit}
                      </Text>

                      <View style={styles.historyList}>
                        {[...items].reverse().map((entry) => (
                          <View key={entry.id} style={styles.histRow}>
                            <Text style={styles.histDate}>
                              {formatMonthDayYear(entry.panelDate)}
                            </Text>
                            <Text style={styles.histVal}>
                              {entry.value} {entry.unit}
                            </Text>
                            <Pressable
                              onPress={() => onEditLab(entry)}
                              accessibilityLabel="Edit lab entry"
                              hitSlop={8}
                              style={{ marginRight: 10 }}
                            >
                              <Ionicons
                                name="pencil-outline"
                                size={15}
                                color={COLORS.sageDark}
                              />
                            </Pressable>
                            <Pressable
                              onPress={() => deleteLabResult(entry.id)}
                              accessibilityLabel="Delete lab entry"
                              hitSlop={8}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={15}
                                color={COLORS.inkFaint}
                              />
                            </Pressable>
                          </View>
                        ))}
                      </View>

                      <PillButton
                        label={`+ Log another ${def.shortLabel}`}
                        variant="secondary"
                        onPress={() => onAddLab(marker)}
                        style={{ marginTop: 10 }}
                      />
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.disclaimerText}>
          Always interpret lab values alongside your lab’s specific reference intervals, cycle day, fasting state, and clinician guidance.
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
  derivedGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  derivedCard: {
    flex: 1,
    gap: 2,
  },
  derivedLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.inkMuted,
  },
  derivedValue: {
    fontFamily: FONTS.serifMedium,
    fontSize: 24,
    color: COLORS.ink,
    marginTop: 2,
  },
  derivedHint: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkSoft,
    marginTop: 2,
  },
  filterRow: {
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  filterChipActive: {
    backgroundColor: COLORS.sage,
    borderColor: COLORS.sage,
  },
  filterText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.inkSoft,
  },
  filterTextActive: {
    color: COLORS.white,
    fontFamily: FONTS.sansSemiBold,
  },
  list: {
    gap: 10,
  },
  markerCard: {
    paddingVertical: 13,
  },
  markerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  markerName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  markerMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  valBlock: {
    alignItems: 'flex-end',
    gap: 4,
  },
  markerVal: {
    fontFamily: FONTS.serifMedium,
    fontSize: 19,
    color: COLORS.ink,
  },
  markerUnit: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  expandBody: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    gap: 8,
  },
  clinicalNote: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSoft,
    backgroundColor: COLORS.surfaceWarm,
    padding: 10,
    borderRadius: RADII.sm,
  },
  convertedNote: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    color: COLORS.sageDark,
    textAlign: 'center',
  },
  loincTag: {
    fontFamily: FONTS.sansRegular,
    fontSize: 10.5,
    color: COLORS.inkMuted,
  },
  benchBox: {
    backgroundColor: COLORS.sageTint,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 1,
  },
  benchText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
    color: COLORS.sageDark,
  },
  benchSource: {
    fontFamily: FONTS.sansRegular,
    fontSize: 10.5,
    color: COLORS.inkMuted,
  },
  historyList: {
    gap: 6,
    marginTop: 4,
  },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceMuted,
  },
  histDate: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    color: COLORS.inkMuted,
    flex: 1,
  },
  histVal: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.ink,
    marginRight: 12,
  },
  empty: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.inkMuted,
    textAlign: 'center',
    paddingVertical: 14,
  },
  disclaimerText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
});
