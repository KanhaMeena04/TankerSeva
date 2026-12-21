import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOWS, SPACING, TYPE } from '../theme/theme';

export function Card({
  children,
  style,
  elevated = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
}) {
  return (
    <View style={[styles.card, elevated ? SHADOWS.elevated : SHADOWS.card, style]}>
      {children}
    </View>
  );
}

export function ActionButton({
  label,
  onPress,
  disabled,
  variant = 'primary',
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'navy' | 'outline' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}) {
  const bg =
    variant === 'primary'
      ? COLORS.primary
      : variant === 'secondary'
        ? COLORS.teal
        : variant === 'navy'
          ? COLORS.navy
          : variant === 'danger'
            ? COLORS.danger
            : COLORS.surface;
  const color = variant === 'outline' ? COLORS.primary : COLORS.surface;
  const borderColor = variant === 'outline' ? COLORS.primary : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' ? 1.25 : 0,
        },
        variant === 'primary' && !disabled && SHADOWS.cta,
        disabled && { opacity: 0.5 },
        pressed && !disabled && { opacity: 0.92, transform: [{ scale: 0.988 }] },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={18} color={color} /> : null}
      <Text style={[styles.btnText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <View style={styles.headerOuter}>
      <View style={styles.headerGlowLeft} />
      <View style={styles.headerGlowRight} />
      <SafeAreaView edges={['top']} style={styles.headerInner}>
        {onBack ? (
          <Pressable
            accessibilityLabel="Back"
            style={styles.backBtn}
            onPress={onBack}
          >
            <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}

        <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightSlot ? <View>{rightSlot}</View> : <View style={{ width: 40 }} />}
      </SafeAreaView>
    </View>
  );
}

export function StatusPill({
  label,
  tone = 'info',
  style,
}: {
  label: string;
  tone?: 'success' | 'info' | 'warning' | 'danger' | 'neutral';
  style?: ViewStyle;
}) {
  const color =
    tone === 'success'
      ? COLORS.teal
      : tone === 'danger'
        ? COLORS.danger
        : tone === 'warning'
          ? COLORS.warning
          : tone === 'info'
            ? COLORS.primary
            : COLORS.muted;

  return (
    <View style={[styles.pill, { borderColor: color }, style]}>
      <View style={[styles.pillDot, { backgroundColor: color }]} />
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

export function SectionTitle({
  title,
  overline = false,
  style,
}: {
  title: string;
  overline?: boolean;
  style?: TextStyle;
}) {
  return <Text style={[overline ? TYPE.overline : TYPE.h3, style]}>{title}</Text>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btn: {
    minHeight: 50,
    borderRadius: RADIUS.md + 2,
    paddingVertical: 13,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: {
    ...TYPE.button,
  },

  headerOuter: {
    backgroundColor: COLORS.navy,
    borderBottomLeftRadius: RADIUS.xxl,
    borderBottomRightRadius: RADIUS.xxl,
    overflow: 'hidden',
    position: 'relative',
  },
  headerGlowLeft: {
    position: 'absolute',
    top: -40,
    left: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(8, 120, 201, 0.28)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -55,
    right: -20,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(0, 159, 154, 0.26)',
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    paddingBottom: 18,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...TYPE.h3,
    color: COLORS.surface,
    fontSize: 18.5,
  },
  headerSub: {
    ...TYPE.caption,
    color: COLORS.sand,
    marginTop: 1,
  },

  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    backgroundColor: COLORS.surface,
  },
  pillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
