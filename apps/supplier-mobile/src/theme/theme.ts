import { Platform, type TextStyle, type ViewStyle } from 'react-native';
import { COLORS } from './colors';

export { COLORS };

/**
 * Unified font family stack for TankerSeva Supplier Partner.
 * On Web, Plus Jakarta Sans is loaded via Google Fonts in app/_layout.tsx.
 * On iOS/Android, system geometric sans with tuned weights & letter-spacing is used.
 */
export const FONT_FAMILY = Platform.select({
  web: "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  ios: 'System',
  android: 'sans-serif',
  default: undefined,
});

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 26,
  header: 28,
  pill: 999,
} as const;

export const SHADOWS: Record<'none' | 'card' | 'elevated' | 'cta' | 'floating', ViewStyle> = {
  none: {},
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: COLORS.navy,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
    },
    android: { elevation: 2 },
    default: { boxShadow: '0px 3px 14px rgba(43, 38, 24, 0.06)' } as ViewStyle,
  })!,
  elevated: Platform.select<ViewStyle>({
    ios: {
      shadowColor: COLORS.navy,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.1,
      shadowRadius: 16,
    },
    android: { elevation: 5 },
    default: { boxShadow: '0px 6px 22px rgba(43, 38, 24, 0.10)' } as ViewStyle,
  })!,
  cta: Platform.select<ViewStyle>({
    ios: {
      shadowColor: COLORS.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.28,
      shadowRadius: 14,
    },
    android: { elevation: 5 },
    default: { boxShadow: '0px 6px 18px rgba(212, 175, 55, 0.30)' } as ViewStyle,
  })!,
  floating: Platform.select<ViewStyle>({
    ios: {
      shadowColor: COLORS.navy,
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.08,
      shadowRadius: 14,
    },
    android: { elevation: 12 },
    default: { boxShadow: '0px -4px 20px rgba(43, 38, 24, 0.08)' } as ViewStyle,
  })!,
};

const baseFont: TextStyle = FONT_FAMILY ? { fontFamily: FONT_FAMILY } : {};

export const TYPE: Record<
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'title'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'overline'
  | 'kpiLg'
  | 'kpiMd'
  | 'kpiSm'
  | 'button',
  TextStyle
> = {
  display: {
    ...baseFont,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: COLORS.text,
  },
  h1: {
    ...baseFont,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: COLORS.text,
  },
  h2: {
    ...baseFont,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
    letterSpacing: -0.35,
    color: COLORS.text,
  },
  h3: {
    ...baseFont,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    letterSpacing: -0.25,
    color: COLORS.text,
  },
  title: {
    ...baseFont,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: -0.15,
    color: COLORS.text,
  },
  body: {
    ...baseFont,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    color: COLORS.text,
  },
  bodyStrong: {
    ...baseFont,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: COLORS.text,
  },
  label: {
    ...baseFont,
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.1,
    color: COLORS.text,
  },
  caption: {
    ...baseFont,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
    color: COLORS.muted,
  },
  overline: {
    ...baseFont,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: COLORS.muted,
  },
  kpiLg: {
    ...baseFont,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '900',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
    color: COLORS.text,
  },
  kpiMd: {
    ...baseFont,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    color: COLORS.text,
  },
  kpiSm: {
    ...baseFont,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '800',
    letterSpacing: -0.25,
    fontVariant: ['tabular-nums'],
    color: COLORS.text,
  },
  button: {
    ...baseFont,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
};
