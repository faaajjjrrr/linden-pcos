import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppModal } from './AppModal';
import { computeHomaIR, LAB_MARKERS, LAB_MARKER_MAP } from '../constants/clinical';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { LabMarkerKey, LabResult } from '../types/models';
import { getTodayIso } from '../utils/dates';
import { tapHaptic } from '../utils/haptics';
import { normalizeLabValue } from '../utils/labUnits';
import { PillButton } from './Card';

export function AddLabSheet({
  visible,
  initialMarker,
  editingEntry,
  existingLabs = [],
  onSave,
  onClose,
}: {
  visible: boolean;
  initialMarker?: LabMarkerKey;
  editingEntry?: LabResult | null;
  existingLabs?: LabResult[];
  onSave: (entry: LabResult, isEdit: boolean) => void;
  onClose: () => void;
}) {
  const [marker, setMarker] = useState<LabMarkerKey>('fasting_insulin');
  const [panelDate, setPanelDate] = useState(getTodayIso());
  const [valueText, setValueText] = useState('');
  const [unit, setUnit] = useState('µIU/mL');
  const [refMinText, setRefMinText] = useState('');
  const [refMaxText, setRefMaxText] = useState('');
  const [source, setSource] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      if (editingEntry) {
        setMarker(editingEntry.marker);
        setUnit(editingEntry.unit);
        setRefMinText(editingEntry.refMin !== undefined ? String(editingEntry.refMin) : '');
        setRefMaxText(editingEntry.refMax !== undefined ? String(editingEntry.refMax) : '');
        setPanelDate(editingEntry.panelDate);
        setValueText(String(editingEntry.value));
        setSource(editingEntry.source ?? '');
        setError('');
      } else {
        const m = initialMarker ?? 'fasting_insulin';
        const def = LAB_MARKER_MAP[m];
        setMarker(m);
        setUnit(def.defaultUnit);
        setRefMinText(def.typicalMin !== undefined ? String(def.typicalMin) : '');
        setRefMaxText(def.typicalMax !== undefined ? String(def.typicalMax) : '');
        setPanelDate(getTodayIso());
        setValueText('');
        setSource('');
        setError('');
      }
    }
  }, [visible, initialMarker, editingEntry]);

  const handleSelectMarker = (m: LabMarkerKey) => {
    tapHaptic();
    const def = LAB_MARKER_MAP[m];
    setMarker(m);
    setUnit(def.defaultUnit);
    setRefMinText(def.typicalMin !== undefined ? String(def.typicalMin) : '');
    setRefMaxText(def.typicalMax !== undefined ? String(def.typicalMax) : '');
  };

  const handleSave = () => {
    const val = Number(valueText.trim());
    if (!valueText.trim() || Number.isNaN(val) || val < 0) {
      setError('Enter a valid numeric lab value.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(panelDate.trim())) {
      setError('Use YYYY-MM-DD format for the panel date.');
      return;
    }
    const refMin = refMinText.trim() ? Number(refMinText.trim()) : undefined;
    const refMax = refMaxText.trim() ? Number(refMaxText.trim()) : undefined;

    onSave(
      {
        id: editingEntry?.id ?? `lab-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        panelDate: panelDate.trim(),
        marker,
        value: val,
        unit: unit.trim() || LAB_MARKER_MAP[marker].defaultUnit,
        refMin: refMin !== undefined && !Number.isNaN(refMin) ? refMin : undefined,
        refMax: refMax !== undefined && !Number.isNaN(refMax) ? refMax : undefined,
        source: source.trim() || undefined,
      },
      Boolean(editingEntry),
    );
    onClose();
  };

  return (
    <AppModal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>{editingEntry ? 'Edit lab result' : 'Add lab result'}</Text>
          <Text style={styles.sub}>
            Copy values straight from your lab report PDF. Everything stays on this device.
          </Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.label}>Marker</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.markerRow}
            >
              {LAB_MARKERS.map((m) => {
                const active = m.key === marker;
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => handleSelectMarker(m.key)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipActiveText]}>
                      {m.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.note}>{LAB_MARKER_MAP[marker].clinicalNote}</Text>

            {(() => {
              const num = Number(valueText.trim());
              if (!valueText.trim() || Number.isNaN(num) || num <= 0) return null;
              if (marker !== 'fasting_insulin' && marker !== 'fasting_glucose') return null;
              const partnerMarker = marker === 'fasting_insulin' ? 'fasting_glucose' : 'fasting_insulin';
              const partner = existingLabs.find(
                (l) => l.marker === partnerMarker && l.panelDate === panelDate.trim(),
              );
              if (!partner) return null;
              const ins =
                marker === 'fasting_insulin'
                  ? normalizeLabValue('fasting_insulin', num, unit)
                  : normalizeLabValue('fasting_insulin', partner.value, partner.unit);
              const glu =
                marker === 'fasting_glucose'
                  ? normalizeLabValue('fasting_glucose', num, unit)
                  : normalizeLabValue('fasting_glucose', partner.value, partner.unit);
              const homa = computeHomaIR(ins.value, glu.value, glu.unit);
              if (homa === null) return null;
              return (
                <Text style={[styles.note, { backgroundColor: COLORS.sageSoft, color: COLORS.sageDark, fontFamily: FONTS.sansSemiBold }]}>
                  Live HOMA-IR preview for {panelDate.trim()}: {homa}
                </Text>
              );
            })()}

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={styles.label}>Value</Text>
                <TextInput
                  value={valueText}
                  onChangeText={setValueText}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 12.4"
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.input}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>Unit</Text>
                <TextInput
                  value={unit}
                  onChangeText={setUnit}
                  placeholder="e.g. ng/dL"
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.label}>Panel date (YYYY-MM-DD)</Text>
            <TextInput
              value={panelDate}
              onChangeText={setPanelDate}
              placeholder="2026-12-26"
              placeholderTextColor={COLORS.inkFaint}
              style={styles.input}
            />

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={styles.label}>Lab ref min</Text>
                <TextInput
                  value={refMinText}
                  onChangeText={setRefMinText}
                  keyboardType="decimal-pad"
                  placeholder="Optional"
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.input}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>Lab ref max</Text>
                <TextInput
                  value={refMaxText}
                  onChangeText={setRefMaxText}
                  keyboardType="decimal-pad"
                  placeholder="Optional"
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.label}>Lab / Clinic note (optional)</Text>
            <TextInput
              value={source}
              onChangeText={setSource}
              placeholder="e.g. Morning fasting draw, cycle day 3"
              placeholderTextColor={COLORS.inkFaint}
              style={styles.input}
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.btnRow}>
            <PillButton label="Cancel" variant="secondary" onPress={onClose} style={styles.half} />
            <PillButton label={editingEntry ? 'Update result' : 'Save result'} onPress={handleSave} style={styles.half} />
          </View>
        </Pressable>
      </Pressable>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: COLORS.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    padding: SPACE.lg,
    paddingBottom: SPACE.xl,
    maxHeight: '90%',
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: COLORS.lineStrong,
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: FONTS.serifMedium,
    fontSize: 22,
    color: COLORS.ink,
  },
  sub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    color: COLORS.inkMuted,
    marginTop: 2,
    marginBottom: 10,
  },
  label: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.inkSoft,
    marginTop: 12,
    marginBottom: 6,
  },
  markerRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipActive: {
    backgroundColor: COLORS.sage,
    borderColor: COLORS.sage,
  },
  chipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.inkSoft,
  },
  chipActiveText: {
    color: COLORS.white,
    fontFamily: FONTS.sansSemiBold,
  },
  note: {
    marginTop: 8,
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkSoft,
    backgroundColor: COLORS.sageTint,
    padding: 9,
    borderRadius: RADII.sm,
    lineHeight: 16,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    color: COLORS.ink,
  },
  error: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.terracottaDark,
    marginTop: 10,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  half: {
    flex: 1,
  },
});
