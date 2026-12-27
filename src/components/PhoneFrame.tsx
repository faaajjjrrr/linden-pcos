import { Ionicons } from '@expo/vector-icons';
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { COLORS, FONTS, RADII } from '../theme/tokens';

interface FrameInsets {
  top: number;
  bottom: number;
  inFrame: boolean;
}

const FrameInsetsContext = createContext<FrameInsets>({
  top: 0,
  bottom: 0,
  inFrame: false,
});

const OverlayElementContext = createContext<HTMLElement | null>(null);

export function usePhoneFrameInsets(): FrameInsets {
  return useContext(FrameInsetsContext);
}

export function usePhoneOverlayElement(): HTMLElement | null {
  return useContext(OverlayElementContext);
}

// iPhone 18 Pro Max logical display geometry (6.9" Pro Max class: 440 x 956 pt)
const SCREEN_W = 440;
const SCREEN_H = 956;
const BEZEL = 11;
const OUTER_W = SCREEN_W + BEZEL * 2;
const OUTER_H = SCREEN_H + BEZEL * 2;

function formatClock(): string {
  const now = new Date();
  const h = now.getHours() % 12 || 12;
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function PhoneFrame({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const [framed, setFramed] = useState(true);
  const [clock, setClock] = useState(formatClock);
  const [overlayEl, setOverlayEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const id = setInterval(() => setClock(formatClock()), 30_000);
    return () => clearInterval(id);
  }, []);

  const canFrame = Platform.OS === 'web' && width >= 540;
  if (!canFrame || !framed) {
    return (
      <FrameInsetsContext.Provider value={{ top: 0, bottom: 0, inFrame: false }}>
        <OverlayElementContext.Provider value={null}>
          <View style={styles.plainRoot}>
            {children}
            {canFrame && !framed && (
              <Pressable
                onPress={() => setFramed(true)}
                style={({ pressed }) => [styles.restorePill, pressed && { opacity: 0.8 }]}
              >
                <Ionicons name="phone-portrait-outline" size={14} color={COLORS.sageDark} />
                <Text style={styles.restoreText}>iPhone 18 Pro Max</Text>
              </Pressable>
            )}
          </View>
        </OverlayElementContext.Provider>
      </FrameInsetsContext.Provider>
    );
  }

  // Fit entire chassis cleanly inside current browser window height/width
  const availH = Math.max(420, height - 64);
  const availW = Math.max(300, width - 48);
  const scale = Math.min(1, availH / OUTER_H, availW / OUTER_W);
  const scaledW = OUTER_W * scale;
  const scaledH = OUTER_H * scale;

  return (
    <FrameInsetsContext.Provider value={{ top: 52, bottom: 26, inFrame: true }}>
      <OverlayElementContext.Provider value={overlayEl}>
        <View style={styles.stage}>
          {/* Minimal top bar outside device */}
          <View style={styles.stageBar}>
            <View style={styles.specBadge}>
              <View style={styles.specDot} />
              <Text style={styles.specText}>iPhone 18 Pro Max · 6.9″ · 440 × 956</Text>
            </View>
            <Pressable
              onPress={() => setFramed(false)}
              style={({ pressed }) => [styles.modeBtn, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="expand-outline" size={13} color={COLORS.inkSoft} />
              <Text style={styles.modeText}>Full width</Text>
            </Pressable>
          </View>

          {/* Scaled chassis slot so centering & flex layout remain exact */}
          <View style={[styles.slot, { width: scaledW, height: scaledH }]}>
            <View
              style={[
                styles.chassis,
                {
                  transform: [{ scale }],
                },
              ]}
            >
              {/* Hardware side buttons */}
              <View style={[styles.sideBtnLeft, { top: 158, height: 34 }]} />
              <View style={[styles.sideBtnLeft, { top: 218, height: 64 }]} />
              <View style={[styles.sideBtnLeft, { top: 294, height: 64 }]} />
              <View style={[styles.sideBtnRight, { top: 238, height: 96 }]} />
              <View style={[styles.sideBtnRight, { top: 560, height: 74, opacity: 0.72 }]} />

              {/* Glass screen */}
              <View style={styles.screen}>
                {/* App content inside screen */}
                <View style={styles.appArea}>{children}</View>

                {/* Portal target for in-frame modals & bottom sheets */}
                <View
                  ref={(node) => setOverlayEl(node as unknown as HTMLElement | null)}
                  style={styles.portalHost}
                  pointerEvents="box-none"
                />

                {/* Status bar overlay + Dynamic Island */}
                <View style={styles.statusBar} pointerEvents="none">
                  <Text style={styles.clock}>{clock}</Text>

                  <View style={styles.island}>
                    <View style={styles.lensOuter}>
                      <View style={styles.lensInner} />
                    </View>
                  </View>

                  <View style={styles.statusIcons}>
                    <Ionicons name="cellular" size={15} color={COLORS.ink} />
                    <Ionicons name="wifi" size={15} color={COLORS.ink} />
                    <View style={styles.batteryOuter}>
                      <View style={styles.batteryFill} />
                    </View>
                    <View style={styles.batteryCap} />
                  </View>
                </View>

                {/* Home indicator */}
                <View style={styles.homeBarWrap} pointerEvents="none">
                  <View style={styles.homeBar} />
                </View>
              </View>
            </View>
          </View>
        </View>
      </OverlayElementContext.Provider>
    </FrameInsetsContext.Provider>
  );
}

const styles = StyleSheet.create({
  plainRoot: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  restorePill: {
    position: 'absolute',
    top: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  restoreText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    color: COLORS.sageDark,
  },
  stage: {
    flex: 1,
    backgroundColor: '#ECE7DD',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  stageBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  specBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: '#D9D2C5',
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  specDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.sage,
  },
  specText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.inkSoft,
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: '#D9D2C5',
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  modeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    color: COLORS.inkSoft,
  },
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chassis: {
    width: OUTER_W,
    height: OUTER_H,
    borderRadius: 65,
    backgroundColor: '#161817',
    padding: BEZEL,
    borderWidth: 3.5,
    borderColor: '#9C968B', // Natural Titanium outer rim
    shadowColor: '#1D221E',
    shadowOpacity: 0.28,
    shadowOffset: { width: 0, height: 24 },
    shadowRadius: 52,
    elevation: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideBtnLeft: {
    position: 'absolute',
    left: -6,
    width: 4,
    borderTopLeftRadius: 3,
    borderBottomLeftRadius: 3,
    backgroundColor: '#8A847A',
  },
  sideBtnRight: {
    position: 'absolute',
    right: -6,
    width: 4,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: '#8A847A',
  },
  screen: {
    width: SCREEN_W,
    height: SCREEN_H,
    borderRadius: 54,
    overflow: 'hidden',
    backgroundColor: COLORS.canvas,
    position: 'relative',
  },
  appArea: {
    flex: 1,
  },
  portalHost: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
  },
  statusBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 52,
    paddingHorizontal: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.canvas,
    zIndex: 80,
  },
  clock: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
    color: COLORS.ink,
    width: 58,
    letterSpacing: -0.2,
  },
  island: {
    width: 120,
    height: 33,
    borderRadius: 20,
    backgroundColor: '#0E100F',
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: 11,
  },
  lensOuter: {
    width: 12,
    height: 12,
    borderRadius: 99,
    backgroundColor: '#1B2228',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2A333B',
  },
  lensInner: {
    width: 5,
    height: 5,
    borderRadius: 99,
    backgroundColor: '#2B4257',
  },
  statusIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    width: 66,
  },
  batteryOuter: {
    width: 22,
    height: 11,
    borderRadius: 3.5,
    borderWidth: 1.2,
    borderColor: COLORS.ink,
    padding: 1.5,
    justifyContent: 'center',
  },
  batteryFill: {
    flex: 1,
    borderRadius: 1.5,
    backgroundColor: COLORS.ink,
  },
  batteryCap: {
    width: 2,
    height: 4.5,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: COLORS.ink,
    marginLeft: -3.5,
  },
  homeBarWrap: {
    position: 'absolute',
    bottom: 8,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 90,
  },
  homeBar: {
    width: 138,
    height: 5,
    borderRadius: 99,
    backgroundColor: 'rgba(34, 40, 35, 0.28)',
  },
});
