export const COLORS = {
  // Warm cream canvas & elevated papers
  canvas: '#FBF8F3',
  canvasAlt: '#F4EFE6',
  surface: '#FFFFFF',
  surfaceWarm: '#F8F4EC',
  surfaceMuted: '#EFEAE0',

  // Deep sage clinical primary
  sage: '#4F6F5B',
  sageDark: '#3A5444',
  sageSoft: '#E6EEE7',
  sageTint: '#EEF3EE',
  sageBorder: '#C7D6C9',

  // Muted terracotta warm accent (bleed / flares / attention without alarm red)
  terracotta: '#B96A55',
  terracottaDark: '#96503E',
  terracottaSoft: '#F6E6E0',
  terracottaBorder: '#E4C1B6',

  // Soft amber / ochre for early signals & neutral caution
  ochre: '#A87D3B',
  ochreSoft: '#F7EEDB',
  ochreBorder: '#E6D2AB',

  // Ink hierarchy
  ink: '#222823',
  inkSoft: '#4A544C',
  inkMuted: '#727C73',
  inkFaint: '#9DA69E',

  // Borders & hairlines
  line: '#E6E0D6',
  lineStrong: '#D5CEC2',

  // Flow intensity scale (warm muted terracotta)
  flowSpotting: '#E4B8AA',
  flowLight: '#D49581',
  flowMedium: '#BD6F59',
  flowHeavy: '#924838',

  // White / overlay
  white: '#FFFFFF',
  scrim: 'rgba(34, 40, 35, 0.36)',
} as const;

export const FONTS = {
  serifRegular: 'Fraunces_400Regular',
  serifMedium: 'Fraunces_500Medium',
  serifSemiBold: 'Fraunces_600SemiBold',
  sansRegular: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemiBold: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
} as const;

export const RADII = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const SPACE = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  xxl: 36,
} as const;

export const SHADOWS = {
  card: {
    shadowColor: '#2B332C',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2,
  },
  floating: {
    shadowColor: '#2B332C',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 6,
  },
} as const;
