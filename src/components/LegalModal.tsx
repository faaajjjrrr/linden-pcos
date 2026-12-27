import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppModal } from './AppModal';
import { BRAND } from '../constants/brand';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { Card, SectionLabel } from './Card';

export function LegalModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <AppModal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Text style={styles.title}>Safety, Privacy & Legal</Text>
          <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={COLORS.ink} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <SectionLabel>Medical Safety Notice</SectionLabel>
          <Card tone="ochre" style={{ gap: 6 }}>
            <Text style={styles.body}>{BRAND.medicalDisclaimer}</Text>
            <Text style={styles.body}>
              • Statistical pattern cards (Spearman ρ, Mann-Whitney U) reflect associations inside your logs—not medical causation or diagnosis.
            </Text>
            <Text style={styles.body}>
              • LH ovulation strip notes and observational BBT thermal shifts (3-over-6) are unreliable for contraception and may be absent or atypical in PCOS.
            </Text>
            <Text style={styles.body}>
              • If you experience severe pelvic pain, heavy bleeding soaking through protection hourly, sudden symptoms, or 90+ days without a bleed, seek evaluation from a qualified clinician.
            </Text>
          </Card>

          <SectionLabel style={{ marginTop: 18 }}>Privacy Policy Summary</SectionLabel>
          <Card style={{ gap: 8 }}>
            <Text style={styles.heading}>Local-First Storage</Text>
            <Text style={styles.body}>
              By default, all daily check-ins, bleeding events, lab values, notes, and protocols stay strictly on your device. No account is required, and zero advertising or cross-app tracking SDKs receive your health data.
            </Text>
            <Text style={styles.heading}>Optional Cloud Sync & OCR</Text>
            <Text style={styles.body}>
              If you enable Supabase cloud sync, backups are encrypted on-device with AES-256-GCM (PBKDF2-SHA256) using your passphrase before upload. If you use Photo/PDF Vision OCR, only the selected report file is sent for numeric extraction with instructions to ignore personal identifiers, and every extracted value requires your review before saving.
            </Text>
            <Text style={styles.heading}>Your Rights (Export & Erasure)</Text>
            <Text style={styles.body}>
              You may export your complete record (JSON, encrypted JSON, CSV, or Doctor PDF) or permanently erase all local data at any time from Settings.
            </Text>
          </Card>

          <SectionLabel style={{ marginTop: 18 }}>Evidence & Reference Basis</SectionLabel>
          <Card tone="sage" style={{ gap: 6 }}>
            <Text style={styles.body}>
              Linden’s educational notes, cycle gap framing, and lab markers are informed by public clinical guidance including the International Evidence-based Guideline for the Assessment and Management of Polycystic Ovary Syndrome (2023) and standard endocrine conversion formulas (HOMA-IR, IFCC/NGSP HbA1c).
            </Text>
          </Card>

          <Text style={styles.footer}>
            Template notice — replace with hosted Privacy Policy & Terms URLs and clinician reviewer sign-off prior to public App Store / Google Play submission.
          </Text>
        </ScrollView>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  title: {
    fontFamily: FONTS.serifMedium,
    fontSize: 22,
    color: COLORS.ink,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  content: {
    paddingHorizontal: SPACE.md,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xxl,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  heading: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.ink,
    marginTop: 4,
  },
  body: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.inkSoft,
  },
  footer: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: 18,
  },
});
