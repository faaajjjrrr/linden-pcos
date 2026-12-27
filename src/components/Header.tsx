import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { BotanicalMark } from './BotanicalMark';

interface HeaderProps {
  title: string;
  subtitle?: string;
  showBrand?: boolean;
  onOpenSettings: () => void;
  showLockButton?: boolean;
  onLock?: () => void;
  isDemo?: boolean;
}

export function Header({
  title,
  subtitle,
  showBrand = false,
  onOpenSettings,
  showLockButton = false,
  onLock,
  isDemo = false,
}: HeaderProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.left}>
        {showBrand && (
          <View style={styles.brandRow}>
            <BotanicalMark size={22} />
            <Text style={styles.brandName}>Linden</Text>
            {isDemo && (
              <View style={styles.demoChip}>
                <Text style={styles.demoText}>Sample data</Text>
              </View>
            )}
          </View>
        )}
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>

      <View style={styles.actions}>
        {showLockButton && onLock && (
          <Pressable
            onPress={onLock}
            accessibilityLabel="Lock journal"
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <Ionicons name="lock-closed-outline" size={18} color={COLORS.inkSoft} />
          </Pressable>
        )}
        <Pressable
          onPress={onOpenSettings}
          accessibilityLabel="Open settings"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="options-outline" size={19} color={COLORS.inkSoft} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.md,
    paddingTop: SPACE.sm,
    paddingBottom: SPACE.sm,
  },
  left: {
    flex: 1,
    paddingRight: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  brandName: {
    fontFamily: FONTS.serifMedium,
    fontSize: 16,
    color: COLORS.sageDark,
    letterSpacing: -0.2,
  },
  demoChip: {
    marginLeft: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ochreSoft,
    borderWidth: 1,
    borderColor: COLORS.ochreBorder,
  },
  demoText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 10,
    color: COLORS.ochre,
  },
  title: {
    fontFamily: FONTS.serifMedium,
    fontSize: 28,
    lineHeight: 33,
    color: COLORS.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13.5,
    color: COLORS.inkMuted,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
