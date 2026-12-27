import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADII, SHADOWS } from '../theme/tokens';
import { TabKey } from '../types/models';

const TABS: {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'today', label: 'Today', icon: 'leaf-outline', activeIcon: 'leaf' },
  { key: 'cycle', label: 'Cycle', icon: 'calendar-outline', activeIcon: 'calendar' },
  { key: 'labs', label: 'Labs', icon: 'flask-outline', activeIcon: 'flask' },
  { key: 'insights', label: 'Patterns', icon: 'sparkles-outline', activeIcon: 'sparkles' },
  { key: 'report', label: 'Report', icon: 'document-text-outline', activeIcon: 'document-text' },
];

export function TabBar({
  activeTab,
  onSelect,
  bottomInset = 10,
}: {
  activeTab: TabKey;
  onSelect: (tab: TabKey) => void;
  bottomInset?: number;
}) {
  return (
    <View style={[styles.outer, { paddingBottom: Math.max(10, bottomInset) }]}>
      <View style={styles.pill}>
        {TABS.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelect(tab.key)}
              style={({ pressed }) => [
                styles.item,
                active && styles.itemActive,
                pressed && { opacity: 0.78 },
              ]}
            >
              <Ionicons
                name={active ? tab.activeIcon : tab.icon}
                size={19}
                color={active ? COLORS.sageDark : COLORS.inkMuted}
              />
              <Text style={[styles.label, active && styles.labelActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 14,
    pointerEvents: 'box-none',
  },
  pill: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: RADII.xl,
    padding: 6,
    borderWidth: 1,
    borderColor: COLORS.line,
    ...SHADOWS.floating,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: RADII.lg,
    gap: 2,
  },
  itemActive: {
    backgroundColor: COLORS.sageSoft,
  },
  label: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    color: COLORS.inkMuted,
  },
  labelActive: {
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.sageDark,
  },
});
