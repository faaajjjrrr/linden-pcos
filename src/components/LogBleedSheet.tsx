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
import { BRAND } from '../constants/brand';
import { FLOW_OPTIONS } from '../constants/clinical';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import {
  CervicalMucus,
  CycleEvent,
  FlowIntensity,
  LhStripResult,
} from '../types/models';
import { formatWeekdayDate } from '../utils/dates';
import { tapHaptic } from '../utils/haptics';
import { PillButton } from './Card';

const MUCUS_OPTIONS: { value: CervicalMucus; label: string }[] = [
  { value: 'none', label: 'Skip' },
  { value: 'dry', label: 'Dry' },
  { value: 'sticky', label: 'Sticky' },
  { value: 'creamy', label: 'Creamy' },
  { value: 'eggwhite', label: 'Egg-white' },
];

export function LogBleedSheet({
  visible,
  date,
  existing,
  showTtcFields,
  tempUnit,
  onSave,
  onOpenCheckIn,
  onClose,
}: {
  visible: boolean;
  date: string;
  existing?: CycleEvent;
  showTtcFields: boolean;
  tempUnit: 'C' | 'F';
  onSave: (event: CycleEvent) => void;
  onOpenCheckIn?: (date: string) => void;
  onClose: () => void;
}) {
  const [flow, setFlow] = useState<FlowIntensity>('none');
  const [lhResult, setLhResult] = useState<LhStripResult>('none');
  const [mucus, setMucus] = useState<CervicalMucus>('none');
  const [bbtText, setBbtText] = useState('');

  useEffect(() => {
    if (visible) {
      setFlow(existing?.flow ?? 'none');
      setLhResult(existing?.lhResult ?? 'none');
      setMucus(existing?.cervicalMucus ?? 'none');
      setBbtText(existing?.bbt !== undefined ? String(existing.bbt) : '');
    }
  }, [visible, existing, date]);

  const handleSave = () => {
    const parsedBbt = bbtText.trim() ? Number(bbtText.trim()) : undefined;
    onSave({
      date,
      flow,
      lhResult: showTtcFields ? lhResult : existing?.lhResult,
      cervicalMucus: showTtcFields ? mucus : existing?.cervicalMucus,
      bbt:
        showTtcFields && parsedBbt !== undefined && !Number.isNaN(parsedBbt)
          ? parsedBbt
          : existing?.bbt,
      bbtUnit: showTtcFields ? tempUnit : existing?.bbtUnit,
    });
    onClose();
  };

  return (
    <AppModal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>Log cycle day</Text>
          <Text style={styles.date}>{formatWeekdayDate(date)}</Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.label}>Bleeding / Spotting</Text>
            <View style={styles.chips}>
              {FLOW_OPTIONS.map((opt) => {
                const active = flow === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      tapHaptic();
                      setFlow(opt.value);
                    }}
                    style={[styles.chip, active && styles.chipTerracotta]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTerracottaText,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {showTtcFields && (
              <>
                <Text style={styles.label}>LH Ovulation Strip (optional)</Text>
                <View style={styles.chips}>
                  {(['none', 'negative', 'positive'] as LhStripResult[]).map((v) => {
                    const active = lhResult === v;
                    return (
                      <Pressable
                        key={v}
                        onPress={() => {
                          tapHaptic();
                          setLhResult(v);
                        }}
                        style={[styles.chip, active && styles.chipSage]}
                      >
                        <Text style={[styles.chipText, active && styles.chipSageText]}>
                          {v === 'none' ? 'Skip' : v === 'negative' ? 'Negative' : 'Positive'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.pcosNote}>{BRAND.lhNote}</Text>

                <Text style={styles.label}>Cervical Mucus (optional)</Text>
                <View style={styles.chips}>
                  {MUCUS_OPTIONS.map((m) => {
                    const active = mucus === m.value;
                    return (
                      <Pressable
                        key={m.value}
                        onPress={() => {
                          tapHaptic();
                          setMucus(m.value);
                        }}
                        style={[styles.chip, active && styles.chipSage]}
                      >
                        <Text style={[styles.chipText, active && styles.chipSageText]}>
                          {m.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.label}>Basal Body Temp (°{tempUnit})</Text>
                <TextInput
                  value={bbtText}
                  onChangeText={setBbtText}
                  keyboardType="decimal-pad"
                  placeholder={tempUnit === 'C' ? 'e.g. 36.45' : 'e.g. 97.6'}
                  placeholderTextColor={COLORS.inkFaint}
                  style={styles.input}
                />
              </>
            )}
          </ScrollView>

          {onOpenCheckIn && (
            <PillButton
              label="Edit full symptom check-in for this day"
              variant="ghost"
              fullWidth
              onPress={() => {
                onClose();
                onOpenCheckIn(date);
              }}
              style={{ marginTop: 12, paddingVertical: 8 }}
            />
          )}

          <View style={styles.btnRow}>
            <PillButton label="Cancel" variant="secondary" onPress={onClose} style={styles.half} />
            <PillButton label="Save day" onPress={handleSave} style={styles.half} />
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
    maxHeight: '85%',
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
  date: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    color: COLORS.inkMuted,
    marginBottom: 14,
  },
  label: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.inkSoft,
    marginTop: 12,
    marginBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  chipTerracotta: {
    backgroundColor: COLORS.terracottaSoft,
    borderColor: COLORS.terracotta,
  },
  chipTerracottaText: {
    color: COLORS.terracottaDark,
    fontFamily: FONTS.sansSemiBold,
  },
  chipSage: {
    backgroundColor: COLORS.sageSoft,
    borderColor: COLORS.sage,
  },
  chipSageText: {
    color: COLORS.sageDark,
    fontFamily: FONTS.sansSemiBold,
  },
  chipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.inkSoft,
  },
  pcosNote: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.ochre,
    backgroundColor: COLORS.ochreSoft,
    padding: 9,
    borderRadius: RADII.sm,
    marginTop: 8,
    lineHeight: 16,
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
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  half: {
    flex: 1,
  },
});
