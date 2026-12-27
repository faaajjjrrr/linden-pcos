import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BotanicalMark } from '../components/BotanicalMark';
import { Card, PillButton } from '../components/Card';
import { BRAND } from '../constants/brand';
import { GOAL_MODE_OPTIONS } from '../constants/clinical';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { GoalMode } from '../types/models';
import { tapHaptic } from '../utils/haptics';

interface OnboardingResult {
  displayName: string;
  goalMode: GoalMode;
  hideWeight: boolean;
  hideTtcFields: boolean;
  useDemoData: boolean;
}

export function OnboardingScreen({
  onComplete,
}: {
  onComplete: (result: OnboardingResult) => void;
}) {
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [goalMode, setGoalMode] = useState<GoalMode>('symptoms');
  const [hideWeight, setHideWeight] = useState(true);
  const [hideTtcFields, setHideTtcFields] = useState(true);

  const selectGoal = (g: GoalMode) => {
    tapHaptic();
    setGoalMode(g);
    setHideTtcFields(g !== 'ttc');
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topRow}>
        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[styles.dot, i === step && styles.dotActive]}
            />
          ))}
        </View>
        {step > 0 && (
          <Pressable onPress={() => setStep(step - 1)}>
            <Text style={styles.backText}>Back</Text>
          </Pressable>
        )}
      </View>

      {step === 0 && (
        <View style={styles.stepWrap}>
          <View style={styles.heroMark}>
            <BotanicalMark size={54} />
          </View>
          <Text style={styles.kicker}>WELCOME TO {BRAND.name.toUpperCase()}</Text>
          <Text style={styles.h1}>A calm PCOS journal built for real cycles.</Text>
          <Text style={styles.body}>
            No rigid 28-day predictions. No “your period is late” panic. Just gentle daily tracking, lab trends, and a clear 1-page summary for your doctor.
          </Text>

          <Card tone="sage" style={styles.privacyCard}>
            <View style={styles.privacyHead}>
              <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.sageDark} />
              <Text style={styles.privacyTitle}>Private by design</Text>
            </View>
            <Text style={styles.privacyBody}>{BRAND.privacyPromise}</Text>
          </Card>

          <Text style={styles.disclaimer}>{BRAND.medicalDisclaimer}</Text>

          <PillButton
            label="Continue"
            fullWidth
            onPress={() => setStep(1)}
            style={styles.cta}
          />
        </View>
      )}

      {step === 1 && (
        <View style={styles.stepWrap}>
          <Text style={styles.kicker}>STEP 2 OF 3</Text>
          <Text style={styles.h2}>What brings you here today?</Text>
          <Text style={styles.body}>You can change this anytime in settings.</Text>

          <View style={styles.goalList}>
            {GOAL_MODE_OPTIONS.map((opt) => {
              const active = opt.value === goalMode;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => selectGoal(opt.value)}
                  style={[styles.goalCard, active && styles.goalCardActive]}
                >
                  <View style={styles.goalText}>
                    <Text style={[styles.goalTitle, active && styles.goalTitleActive]}>
                      {opt.title}
                    </Text>
                    <Text style={styles.goalSub}>{opt.subtitle}</Text>
                  </View>
                  <Ionicons
                    name={active ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={active ? COLORS.sage : COLORS.lineStrong}
                  />
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.inputLabel}>First name or nickname (optional)</Text>
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Used only inside this device & PDF report"
            placeholderTextColor={COLORS.inkFaint}
            style={styles.input}
          />

          <PillButton
            label="Next"
            fullWidth
            onPress={() => setStep(2)}
            style={styles.cta}
          />
        </View>
      )}

      {step === 2 && (
        <View style={styles.stepWrap}>
          <Text style={styles.kicker}>STEP 3 OF 3</Text>
          <Text style={styles.h2}>Keep the space calm & body-neutral</Text>
          <Text style={styles.body}>
            Choose which optional fields appear on your daily check-in.
          </Text>

          <Card style={styles.toggleCard}>
            <View style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text style={styles.toggleTitle}>Hide weight tracking</Text>
                <Text style={styles.toggleSub}>
                  Recommended if weight numbers add stress. Off by default.
                </Text>
              </View>
              <Switch
                value={hideWeight}
                onValueChange={setHideWeight}
                trackColor={{ true: COLORS.sage, false: COLORS.lineStrong }}
              />
            </View>
            <View style={styles.divider} />
            <View style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text style={styles.toggleTitle}>Hide TTC fields (LH & BBT)</Text>
                <Text style={styles.toggleSub}>
                  Keep focus on symptoms and irregular cycle rhythm.
                </Text>
              </View>
              <Switch
                value={hideTtcFields}
                onValueChange={setHideTtcFields}
                trackColor={{ true: COLORS.sage, false: COLORS.lineStrong }}
              />
            </View>
          </Card>

          <Text style={styles.startLabel}>How would you like to begin?</Text>
          <PillButton
            label="Explore with 90-day sample data"
            fullWidth
            onPress={() =>
              onComplete({
                displayName: displayName.trim() || 'Maya',
                goalMode,
                hideWeight,
                hideTtcFields,
                useDemoData: true,
              })
            }
          />
          <Text style={styles.helperHint}>
            Best for previewing patterns, lab trends, and the doctor PDF right away. Clear it anytime in Settings.
          </Text>

          <PillButton
            label="Start fresh with an empty journal"
            variant="secondary"
            fullWidth
            onPress={() =>
              onComplete({
                displayName: displayName.trim(),
                goalMode,
                hideWeight,
                hideTtcFields,
                useDemoData: false,
              })
            }
            style={{ marginTop: 10 }}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  container: {
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.xl,
    paddingBottom: SPACE.xxl,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACE.lg,
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    width: 18,
    height: 5,
    borderRadius: 99,
    backgroundColor: COLORS.line,
  },
  dotActive: {
    width: 32,
    backgroundColor: COLORS.sage,
  },
  backText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    color: COLORS.inkSoft,
  },
  stepWrap: {
    gap: 12,
  },
  heroMark: {
    width: 82,
    height: 82,
    borderRadius: 28,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  kicker: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    letterSpacing: 1.2,
    color: COLORS.sage,
  },
  h1: {
    fontFamily: FONTS.serifMedium,
    fontSize: 33,
    lineHeight: 38,
    color: COLORS.ink,
    letterSpacing: -0.6,
  },
  h2: {
    fontFamily: FONTS.serifMedium,
    fontSize: 27,
    lineHeight: 32,
    color: COLORS.ink,
    letterSpacing: -0.4,
  },
  body: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.inkSoft,
  },
  privacyCard: {
    marginTop: 10,
    gap: 6,
  },
  privacyHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  privacyTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    color: COLORS.sageDark,
  },
  privacyBody: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSoft,
  },
  disclaimer: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    lineHeight: 17,
    color: COLORS.inkMuted,
    marginTop: 4,
  },
  cta: {
    marginTop: 16,
  },
  goalList: {
    gap: 10,
    marginTop: 4,
  },
  goalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADII.lg,
    padding: 15,
    gap: 12,
  },
  goalCardActive: {
    borderColor: COLORS.sage,
    backgroundColor: COLORS.sageTint,
  },
  goalText: {
    flex: 1,
    gap: 2,
  },
  goalTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
    color: COLORS.ink,
  },
  goalTitleActive: {
    color: COLORS.sageDark,
  },
  goalSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.inkMuted,
  },
  inputLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.inkSoft,
    marginTop: 8,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTS.sansRegular,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  toggleCard: {
    gap: 14,
    marginTop: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14.5,
    color: COLORS.ink,
  },
  toggleSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.inkMuted,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  startLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12.5,
    color: COLORS.inkSoft,
    marginTop: 12,
    marginBottom: 2,
  },
  helperHint: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
});
