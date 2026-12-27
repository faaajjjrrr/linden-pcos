import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppModal } from './AppModal';
import { LAB_MARKER_MAP } from '../constants/clinical';
import { COLORS, FONTS, RADII, SPACE } from '../theme/tokens';
import { LabResult } from '../types/models';
import { getTodayIso } from '../utils/dates';
import { tapHaptic } from '../utils/haptics';
import {
  getEnvOcrConfig,
  OcrProvider,
  runLabVisionOcr,
} from '../utils/labOcr';
import {
  candidatesToLabResults,
  ParsedLabCandidate,
  parseLabText,
} from '../utils/labParser';
import { pickLabReportFile } from '../utils/platform';
import { Badge, Card, PillButton } from './Card';

const SAMPLE_LAB_TEXT = `Panel Date: 2026-12-26
Fasting Insulin: 10.4 µIU/mL (2-15)
Fasting Glucose: 87 mg/dL (70-99)
HbA1c: 5.2 % (4.0-5.6)
Total Testosterone: 46 ng/dL (15-70)
Free Testosterone: 2.1 pg/mL (0.5-4.2)
SHBG: 44 nmol/L (24-122)
Vitamin D (25-OH): 41 ng/mL (30-80)`;

export function ImportLabSheet({
  visible,
  onImport,
  onClose,
}: {
  visible: boolean;
  onImport: (results: LabResult[]) => void;
  onClose: () => void;
}) {
  const envCfg = getEnvOcrConfig();
  const [mode, setMode] = useState<'text' | 'vision'>('text');
  const [rawText, setRawText] = useState('');
  const [panelDate, setPanelDate] = useState(getTodayIso());
  const [provider, setProvider] = useState<OcrProvider>(envCfg.provider);
  const [sessionKey, setSessionKey] = useState(envCfg.apiKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [candidates, setCandidates] = useState<ParsedLabCandidate[]>([]);

  const handleClose = () => {
    setCandidates([]);
    setError('');
    setBusy(false);
    onClose();
  };

  const handleParseText = () => {
    setError('');
    const parsed = parseLabText(rawText, panelDate);
    if (parsed.length === 0) {
      setError('No recognized PCOS markers found. Try pasting lines like "Fasting Insulin: 12.1 µIU/mL (2-15)".');
      return;
    }
    setCandidates(parsed);
  };

  const handlePickOcr = async (source: 'image' | 'pdf') => {
    setError('');
    setBusy(true);
    try {
      const picked = await pickLabReportFile(source);
      if (!picked) {
        setBusy(false);
        return;
      }
      const extracted = await runLabVisionOcr({
        base64Data: picked.base64,
        mimeType: picked.mimeType,
        provider,
        apiKey: sessionKey,
        overrideDate: panelDate,
      });
      if (extracted.length === 0) {
        setError('No supported markers detected in that file. Try pasting text instead.');
      } else {
        setCandidates(extracted);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vision OCR failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleCandidate = (id: string) => {
    tapHaptic();
    setCandidates((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c)),
    );
  };

  const updateCandidateValue = (id: string, txt: string) => {
    const val = Number(txt);
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, value: Number.isNaN(val) ? c.value : val } : c,
      ),
    );
  };

  const handleConfirm = () => {
    const entries = candidatesToLabResults(
      candidates,
      mode === 'vision' ? `Vision OCR (${provider})` : 'Lab text import',
    );
    if (entries.length === 0) {
      setError('Select at least one verified marker to save.');
      return;
    }
    onImport(entries);
    setRawText('');
    setCandidates([]);
    onClose();
  };

  const selectedCount = candidates.filter((c) => c.selected).length;

  return (
    <AppModal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <Pressable style={styles.scrim} onPress={handleClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>Import lab report</Text>
          <Text style={styles.sub}>
            Review every extracted number before saving—nothing enters your vault unconfirmed.
          </Text>

          {candidates.length === 0 ? (
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Mode Toggle */}
              <View style={styles.seg}>
                <Pressable
                  onPress={() => {
                    tapHaptic();
                    setMode('text');
                    setError('');
                  }}
                  style={[styles.segBtn, mode === 'text' && styles.segBtnActive]}
                >
                  <Text style={[styles.segText, mode === 'text' && styles.segTextActive]}>
                    Paste text (Offline)
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    tapHaptic();
                    setMode('vision');
                    setError('');
                  }}
                  style={[styles.segBtn, mode === 'vision' && styles.segBtnActive]}
                >
                  <Text style={[styles.segText, mode === 'vision' && styles.segTextActive]}>
                    Photo / PDF OCR
                  </Text>
                </Pressable>
              </View>

              <Text style={styles.label}>Default panel date (YYYY-MM-DD)</Text>
              <TextInput
                value={panelDate}
                onChangeText={setPanelDate}
                placeholder="2026-12-26"
                placeholderTextColor={COLORS.inkFaint}
                style={styles.input}
              />

              {mode === 'text' ? (
                <>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Paste lab report text</Text>
                    <Pressable onPress={() => setRawText(SAMPLE_LAB_TEXT)}>
                      <Text style={styles.sampleLink}>Fill sample</Text>
                    </Pressable>
                  </View>
                  <TextInput
                    value={rawText}
                    onChangeText={setRawText}
                    multiline
                    placeholder={'Fasting Insulin: 10.4 µIU/mL (2-15)\nHbA1c: 5.2 %'}
                    placeholderTextColor={COLORS.inkFaint}
                    style={[styles.input, styles.textArea]}
                  />
                  <Text style={styles.hint}>
                    Runs 100% locally on this device—no API key or internet required.
                  </Text>
                  <PillButton
                    label="Extract markers"
                    fullWidth
                    onPress={handleParseText}
                    style={{ marginTop: 14 }}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.label}>OCR Provider</Text>
                  <View style={styles.providerRow}>
                    {(['edge_function', 'gemini', 'openai'] as OcrProvider[]).map((p) => {
                      const active = provider === p;
                      return (
                        <Pressable
                          key={p}
                          onPress={() => setProvider(p)}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {p === 'edge_function'
                              ? 'Secure Proxy'
                              : p === 'gemini'
                                ? 'Gemini Flash'
                                : 'OpenAI Vision'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {provider === 'edge_function' ? (
                    <Text style={styles.hint}>
                      Uses your authenticated Supabase Edge Function (supabase/functions/lab-ocr) so no AI API key ever ships in the app.
                    </Text>
                  ) : (
                    <>
                      <Text style={styles.label}>
                        Session API key {envCfg.apiKey ? '(loaded from .env)' : '(optional)'}
                      </Text>
                      <TextInput
                        value={sessionKey}
                        onChangeText={setSessionKey}
                        secureTextEntry
                        placeholder={
                          provider === 'gemini'
                            ? 'Paste Gemini API key (memory only)'
                            : 'Paste OpenAI API key (memory only)'
                        }
                        placeholderTextColor={COLORS.inkFaint}
                        style={styles.input}
                      />
                      <Text style={styles.hint}>
                        For public App Store launches, switch to Secure Proxy above so provider keys remain server-side.
                      </Text>
                    </>
                  )}

                  <View style={styles.pickRow}>
                    <PillButton
                      label={busy ? 'Reading…' : 'Pick Photo'}
                      variant="secondary"
                      disabled={busy}
                      onPress={() => handlePickOcr('image')}
                      style={{ flex: 1 }}
                    />
                    <PillButton
                      label={busy ? 'Reading…' : 'Pick PDF'}
                      disabled={busy}
                      onPress={() => handlePickOcr('pdf')}
                      style={{ flex: 1 }}
                    />
                  </View>

                  {busy && (
                    <View style={styles.busyRow}>
                      <ActivityIndicator color={COLORS.sage} size="small" />
                      <Text style={styles.hint}>Extracting values…</Text>
                    </View>
                  )}
                </>
              )}

              {error ? <Text style={styles.error}>{error}</Text> : null}
            </ScrollView>
          ) : (
            <>
              <View style={styles.reviewHead}>
                <Badge tone="sage" label={`${selectedCount} selected`} />
                <Pressable onPress={() => setCandidates([])}>
                  <Text style={styles.sampleLink}>Start over</Text>
                </Pressable>
              </View>

              <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
                <View style={{ gap: 8 }}>
                  {candidates.map((c) => {
                    const def = LAB_MARKER_MAP[c.marker];
                    return (
                      <Card key={c.id} tone={c.selected ? 'sage' : 'white'} style={styles.candCard}>
                        <Pressable
                          onPress={() => toggleCandidate(c.id)}
                          style={styles.candTop}
                        >
                          <Ionicons
                            name={c.selected ? 'checkbox' : 'square-outline'}
                            size={20}
                            color={c.selected ? COLORS.sage : COLORS.lineStrong}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.candName}>{def.label}</Text>
                            <Text style={styles.candDate}>{c.panelDate}</Text>
                          </View>
                          <View style={styles.candValWrap}>
                            <TextInput
                              defaultValue={String(c.value)}
                              onChangeText={(t) => updateCandidateValue(c.id, t)}
                              keyboardType="decimal-pad"
                              style={styles.candInput}
                            />
                            <Text style={styles.candUnit}>{c.unit}</Text>
                          </View>
                        </Pressable>
                      </Card>
                    );
                  })}
                </View>
              </ScrollView>

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <View style={styles.btnRow}>
                <PillButton label="Cancel" variant="secondary" onPress={handleClose} style={{ flex: 1 }} />
                <PillButton
                  label={`Save ${selectedCount} verified`}
                  onPress={handleConfirm}
                  style={{ flex: 1.4 }}
                />
              </View>
            </>
          )}

          {candidates.length === 0 && (
            <PillButton
              label="Close"
              variant="ghost"
              fullWidth
              onPress={handleClose}
              style={{ marginTop: 8, paddingVertical: 8 }}
            />
          )}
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
    marginBottom: 12,
  },
  seg: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    padding: 4,
    borderRadius: RADII.pill,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: RADII.pill,
  },
  segBtnActive: {
    backgroundColor: COLORS.surface,
  },
  segText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.inkMuted,
  },
  segTextActive: {
    fontFamily: FONTS.sansSemiBold,
    color: COLORS.ink,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  label: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.inkSoft,
    marginTop: 12,
    marginBottom: 6,
  },
  sampleLink: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.sageDark,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sansRegular,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  textArea: {
    minHeight: 112,
    textAlignVertical: 'top',
  },
  hint: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    color: COLORS.inkMuted,
    marginTop: 6,
    lineHeight: 16,
  },
  providerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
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
  chipTextActive: {
    color: COLORS.white,
    fontFamily: FONTS.sansSemiBold,
  },
  pickRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  error: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.terracottaDark,
    marginTop: 10,
    lineHeight: 17,
  },
  reviewHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  candCard: {
    padding: 12,
  },
  candTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  candName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  candDate: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  candValWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  candInput: {
    width: 64,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.xs,
    paddingHorizontal: 7,
    paddingVertical: 5,
    textAlign: 'right',
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    color: COLORS.ink,
  },
  candUnit: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    color: COLORS.inkMuted,
    minWidth: 42,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
});
