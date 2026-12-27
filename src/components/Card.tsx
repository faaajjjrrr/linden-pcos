import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS, FONTS, RADII, SHADOWS, SPACE } from '../theme/tokens';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'white' | 'warm' | 'sage' | 'terracotta' | 'ochre';
}

export function Card({ children, style, tone = 'white' }: CardProps) {
  const toneStyle =
    tone === 'warm'
      ? styles.cardWarm
      : tone === 'sage'
        ? styles.cardSage
        : tone === 'terracotta'
          ? styles.cardTerracotta
          : tone === 'ochre'
            ? styles.cardOchre
            : styles.cardWhite;

  return <View style={[styles.card, toneStyle, style]}>{children}</View>;
}

export function SectionLabel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionRow, style]}>
      <Text style={styles.sectionLabel}>{children}</Text>
    </View>
  );
}

export function Badge({
  label,
  tone = 'sage',
}: {
  label: string;
  tone?: 'sage' | 'terracotta' | 'ochre' | 'neutral';
}) {
  const bg =
    tone === 'terracotta'
      ? COLORS.terracottaSoft
      : tone === 'ochre'
        ? COLORS.ochreSoft
        : tone === 'neutral'
          ? COLORS.surfaceMuted
          : COLORS.sageSoft;
  const fg =
    tone === 'terracotta'
      ? COLORS.terracottaDark
      : tone === 'ochre'
        ? COLORS.ochre
        : tone === 'neutral'
          ? COLORS.inkSoft
          : COLORS.sageDark;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

interface PillButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function PillButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  fullWidth = false,
  style,
}: PillButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.buttonBase,
        fullWidth && styles.fullWidth,
        variant === 'primary' && styles.btnPrimary,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        pressed && !disabled && styles.btnPressed,
        disabled && styles.btnDisabled,
        style,
      ]}
    >
      <Text
        style={[
          styles.btnText,
          variant === 'primary' && styles.btnPrimaryText,
          variant === 'secondary' && styles.btnSecondaryText,
          variant === 'ghost' && styles.btnGhostText,
          variant === 'danger' && styles.btnDangerText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.lg,
    padding: SPACE.md,
    borderWidth: 1,
    ...SHADOWS.card,
  },
  cardWhite: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.line,
  },
  cardWarm: {
    backgroundColor: COLORS.surfaceWarm,
    borderColor: COLORS.line,
  },
  cardSage: {
    backgroundColor: COLORS.sageTint,
    borderColor: COLORS.sageBorder,
  },
  cardTerracotta: {
    backgroundColor: COLORS.terracottaSoft,
    borderColor: COLORS.terracottaBorder,
  },
  cardOchre: {
    backgroundColor: COLORS.ochreSoft,
    borderColor: COLORS.ochreBorder,
  },
  sectionRow: {
    marginBottom: 8,
    marginTop: 4,
  },
  sectionLabel: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: COLORS.inkMuted,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  badgeText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
    letterSpacing: 0.2,
  },
  buttonBase: {
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  btnPrimary: {
    backgroundColor: COLORS.sage,
  },
  btnSecondary: {
    backgroundColor: COLORS.surfaceWarm,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
  },
  btnGhost: {
    backgroundColor: 'transparent',
  },
  btnDanger: {
    backgroundColor: COLORS.terracottaSoft,
    borderWidth: 1,
    borderColor: COLORS.terracottaBorder,
  },
  btnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
  },
  btnPrimaryText: {
    color: COLORS.white,
  },
  btnSecondaryText: {
    color: COLORS.ink,
  },
  btnGhostText: {
    color: COLORS.sageDark,
  },
  btnDangerText: {
    color: COLORS.terracottaDark,
  },
});
