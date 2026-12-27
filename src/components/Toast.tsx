import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADII, SHADOWS } from '../theme/tokens';

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.wrap} pointerEvents="none">
      <View style={styles.pill}>
        <Ionicons name="checkmark-circle" size={16} color={COLORS.sageSoft} />
        <Text style={styles.text}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: 104,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 40,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    ...SHADOWS.floating,
  },
  text: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.white,
  },
});
