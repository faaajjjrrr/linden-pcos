import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BotanicalMark } from '../components/BotanicalMark';
import { PillButton } from '../components/Card';
import { COLORS, FONTS, RADII } from '../theme/tokens';
import { tapHaptic, warnHaptic } from '../utils/haptics';
import { hashPin } from '../utils/pinHash';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

export function LockScreen({
  pinHash,
  pinSalt,
  biometricsEnabled,
  onUnlock,
}: {
  pinHash: string | null;
  pinSalt: string | null;
  biometricsEnabled: boolean;
  onUnlock: () => void;
}) {
  const [entered, setEntered] = useState('');
  const [error, setError] = useState('');

  const tryBiometric = async () => {
    if (Platform.OS === 'web') return;
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw || !enrolled) return;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock your Linden journal',
        cancelLabel: 'Use PIN',
      });
      if (result.success) {
        onUnlock();
      }
    } catch {
      // Fall back to PIN
    }
  };

  useEffect(() => {
    if (biometricsEnabled && Platform.OS !== 'web') {
      void tryBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePress = (key: string) => {
    tapHaptic();
    setError('');
    if (key === 'bio') {
      void tryBiometric();
      return;
    }
    if (key === 'del') {
      setEntered((prev) => prev.slice(0, -1));
      return;
    }
    if (entered.length >= 4) return;
    const next = entered + key;
    setEntered(next);
    if (next.length === 4) {
      if (pinHash && pinSalt && hashPin(next, pinSalt) === pinHash) {
        onUnlock();
      } else {
        warnHaptic();
        setError('Incorrect PIN. Try again.');
        setTimeout(() => setEntered(''), 240);
      }
    }
  };

  return (
    <View style={styles.root}>
      <BotanicalMark size={40} />
      <Text style={styles.title}>Linden is locked</Text>
      <Text style={styles.sub}>Enter your 4-digit PIN to view your private journal.</Text>

      <View style={styles.dots}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[styles.dot, i < entered.length && styles.dotFilled]}
          />
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : <View style={styles.errorSpacer} />}

      {pinHash ? (
        <View style={styles.pad}>
          {KEYS.map((k) => {
            if (k === 'bio') {
              return (
                <Pressable
                  key={k}
                  onPress={() => handlePress(k)}
                  disabled={!biometricsEnabled || Platform.OS === 'web'}
                  style={({ pressed }) => [
                    styles.key,
                    styles.keyGhost,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  {biometricsEnabled && Platform.OS !== 'web' && (
                    <Ionicons name="finger-print" size={26} color={COLORS.sageDark} />
                  )}
                </Pressable>
              );
            }
            if (k === 'del') {
              return (
                <Pressable
                  key={k}
                  onPress={() => handlePress(k)}
                  style={({ pressed }) => [
                    styles.key,
                    styles.keyGhost,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Ionicons name="backspace-outline" size={24} color={COLORS.inkSoft} />
                </Pressable>
              );
            }
            return (
              <Pressable
                key={k}
                onPress={() => handlePress(k)}
                style={({ pressed }) => [
                  styles.key,
                  pressed && { backgroundColor: COLORS.sageSoft },
                ]}
              >
                <Text style={styles.keyText}>{k}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <PillButton label="Unlock with Biometrics" onPress={tryBiometric} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  title: {
    fontFamily: FONTS.serifMedium,
    fontSize: 26,
    color: COLORS.ink,
    marginTop: 8,
  },
  sub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13.5,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: 20,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 99,
    borderWidth: 1.5,
    borderColor: COLORS.sageBorder,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: COLORS.sage,
    borderColor: COLORS.sage,
  },
  error: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.terracottaDark,
    height: 20,
  },
  errorSpacer: {
    height: 20,
  },
  pad: {
    width: 264,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
    marginTop: 8,
  },
  key: {
    width: 74,
    height: 74,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyGhost: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  keyText: {
    fontFamily: FONTS.serifRegular,
    fontSize: 26,
    color: COLORS.ink,
  },
});
