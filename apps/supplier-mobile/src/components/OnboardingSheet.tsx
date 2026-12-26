import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const SHEET_COLORS = {
  indigo: '#D4AF37',
  indigoPressed: '#B8911F',
  indigoSoft: '#FBF5DE',
  sky: '#F0D77B',
  lime: '#FBF5DE',
  title: '#2B2618',
  body: '#3D3624',
  muted: '#6E6857',
  placeholder: '#9C9481',
  border: '#ECE1B8',
  dashed: '#DEC982',
  surface: '#FFFFFF',
  surfaceMuted: '#FFFCF2',
  iconCircle: '#FBF5DE',
  divider: '#F3ECD0',
  badgeBg: '#FBF5DE',
  badgeBorder: '#E9D99B',
  badgeText: '#9C7812',
  required: '#EF4444',
  success: '#15803D',
  successBg: '#ECFDF3',
  successBorder: '#A7F3D0',
} as const;

interface GradientBackdropProps {
  children: React.ReactNode;
}

export function GradientBackdrop({ children }: GradientBackdropProps) {
  return (
    <View style={styles.gradientBase}>
      {children}
    </View>
  );
}

interface BottomPopupSheetProps {
  stepKey: string;
  children: React.ReactNode;
}

export function BottomPopupSheet({ stepKey, children }: BottomPopupSheetProps) {
  const translateY = useRef(new Animated.Value(48)).current;
  const opacity = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    translateY.setValue(48);
    opacity.setValue(0.85);
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        damping: 22,
        stiffness: 220,
        mass: 0.9,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [stepKey, translateY, opacity]);

  return (
    <Animated.View
      style={[
        styles.popupSheet,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View style={styles.dragHandleWrap}>
        <View style={styles.dragHandle} />
      </View>
      {children}
    </Animated.View>
  );
}

interface SectionHeadingProps {
  title: string;
  uppercase?: boolean;
  subtitle?: string;
}

export function SheetSectionHeading({ title, uppercase, subtitle }: SectionHeadingProps) {
  return (
    <View style={[styles.sectionHeadWrap, uppercase && styles.sectionHeadWrapCompact]}>
      <Text style={uppercase ? styles.sectionHeadUpper : styles.sectionHeadTitle}>
        {title}
      </Text>
      {!uppercase && <View style={styles.sectionHeadDivider} />}
      {subtitle ? <Text style={styles.sectionHeadSub}>{subtitle}</Text> : null}
    </View>
  );
}

interface HeroStatusCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  badgeText: string;
  badgeIcon?: keyof typeof Ionicons.glyphMap;
  tone?: 'pending' | 'success';
}

export function HeroStatusCard({
  icon,
  title,
  subtitle,
  badgeText,
  badgeIcon = 'time-outline',
  tone = 'pending',
}: HeroStatusCardProps) {
  const isSuccess = tone === 'success';
  return (
    <View style={styles.heroCard}>
      <View style={[styles.heroIconCircle, isSuccess && { backgroundColor: SHEET_COLORS.successBg }]}>
        <Ionicons
          name={icon}
          size={24}
          color={isSuccess ? SHEET_COLORS.success : SHEET_COLORS.title}
        />
      </View>
      <Text style={styles.heroTitle}>{title}</Text>
      <Text style={styles.heroSubtitle}>{subtitle}</Text>
      <View
        style={[
          styles.heroBadge,
          isSuccess && {
            backgroundColor: SHEET_COLORS.successBg,
            borderColor: SHEET_COLORS.successBorder,
          },
        ]}
      >
        <Ionicons
          name={badgeIcon}
          size={13}
          color={isSuccess ? SHEET_COLORS.success : SHEET_COLORS.badgeText}
        />
        <Text
          style={[
            styles.heroBadgeText,
            isSuccess && { color: SHEET_COLORS.success },
          ]}
        >
          {badgeText}
        </Text>
      </View>
    </View>
  );
}

export interface SelectOption {
  label: string;
  value: string;
  subtitle?: string;
}

interface SelectDropdownProps {
  label: string;
  required?: boolean;
  optional?: boolean;
  placeholder: string;
  value: string;
  customDisplayValue?: string;
  options: SelectOption[];
  onSelect: (value: string) => void;
  disabled?: boolean;
  searchable?: boolean;
  allowCustom?: boolean;
  searchPlaceholder?: string;
  onSelectCustom?: (text: string) => void;
}

export function SelectDropdown({
  label,
  required,
  optional,
  placeholder,
  value,
  customDisplayValue,
  options,
  onSelect,
  disabled,
  searchable,
  allowCustom,
  searchPlaceholder,
  onSelectCustom,
}: SelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedOption = options.find((o) => o.value === value);

  const filteredOptions = searchable && query.trim()
    ? options.filter((o) =>
        o.label.toLowerCase().includes(query.trim().toLowerCase())
      )
    : options;

  const trimmedQuery = query.trim();
  const hasExactMatch = options.some(
    (o) => o.label.toLowerCase() === trimmedQuery.toLowerCase()
  );

  const displayText =
    customDisplayValue && customDisplayValue.trim().length > 0
      ? customDisplayValue
      : selectedOption
      ? selectedOption.label
      : placeholder;

  const hasValue = Boolean(
    (customDisplayValue && customDisplayValue.trim().length > 0) || selectedOption
  );

  const closeModal = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={styles.dropdownFieldWrap}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={styles.requiredMark}> *</Text> : null}
        {optional ? <Text style={styles.optionalMark}> (Optional)</Text> : null}
      </Text>
      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.dropdownTrigger, disabled && { opacity: 0.65 }]}
      >
        <Text
          style={[
            styles.dropdownValue,
            !hasValue && styles.dropdownPlaceholder,
          ]}
          numberOfLines={1}
        >
          {displayText}
        </Text>
        <Ionicons name="chevron-down" size={16} color={SHEET_COLORS.muted} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={closeModal}
      >
        <Pressable style={styles.modalOverlay} onPress={closeModal}>
          <Pressable style={styles.pickerSheet} onPress={() => {}}>
            <View style={styles.dragHandleWrap}>
              <View style={styles.dragHandle} />
            </View>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>Select {label}</Text>
              <Pressable onPress={closeModal} hitSlop={10}>
                <Ionicons name="close" size={22} color={SHEET_COLORS.title} />
              </Pressable>
            </View>

            {searchable && (
              <View style={styles.pickerSearchWrap}>
                <Ionicons name="search-outline" size={17} color={SHEET_COLORS.muted} />
                <TextInput
                  style={styles.pickerSearchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={searchPlaceholder ?? `Search or type ${label.toLowerCase()}...`}
                  placeholderTextColor={SHEET_COLORS.placeholder}
                  autoCapitalize="words"
                />
                {query.length > 0 && (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={17} color={SHEET_COLORS.placeholder} />
                  </Pressable>
                )}
              </View>
            )}

            <ScrollView
              style={styles.pickerList}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {allowCustom && trimmedQuery.length > 0 && !hasExactMatch && onSelectCustom && (
                <TouchableOpacity
                  style={styles.customOptionRow}
                  activeOpacity={0.75}
                  onPress={() => {
                    onSelectCustom(trimmedQuery);
                    closeModal();
                  }}
                >
                  <Ionicons name="add-circle-outline" size={20} color={SHEET_COLORS.indigo} />
                  <Text style={styles.customOptionText}>
                    Use "{trimmedQuery}"
                  </Text>
                </TouchableOpacity>
              )}

              {filteredOptions.length === 0 ? (
                <Text style={styles.pickerEmpty}>
                  {allowCustom
                    ? 'No matching zones found. Tap above to use typed zone.'
                    : 'No options available'}
                </Text>
              ) : (
                filteredOptions.map((opt) => {
                  const active = opt.value === value && !customDisplayValue;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.pickerRow, active && styles.pickerRowActive]}
                      activeOpacity={0.75}
                      onPress={() => {
                        onSelect(opt.value);
                        closeModal();
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.pickerRowLabel,
                            active && { color: SHEET_COLORS.indigo, fontWeight: '700' },
                          ]}
                        >
                          {opt.label}
                        </Text>
                        {opt.subtitle ? (
                          <Text style={styles.pickerRowSub}>{opt.subtitle}</Text>
                        ) : null}
                      </View>
                      {active ? (
                        <Ionicons name="checkmark-circle" size={20} color={SHEET_COLORS.indigo} />
                      ) : null}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

interface DashedUploadBoxProps {
  label: string;
  uploaded?: boolean;
  uploadedText?: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  hint?: string;
}

export function DashedUploadBox({
  label,
  uploaded,
  uploadedText = 'Image Uploaded',
  onPress,
  icon = 'card-outline',
  hint = 'PNG, JPG up to 5MB',
}: DashedUploadBoxProps) {
  return (
    <View style={styles.uploadBoxWrap}>
      <Text style={styles.uploadBoxLabel}>{label}</Text>
      <Pressable
        onPress={onPress}
        style={[
          styles.dashedBox,
          uploaded && styles.dashedBoxUploaded,
        ]}
      >
        <View
          style={[
            styles.uploadIconCircle,
            uploaded && { backgroundColor: SHEET_COLORS.successBg },
          ]}
        >
          <Ionicons
            name={uploaded ? 'checkmark-circle' : icon}
            size={22}
            color={uploaded ? SHEET_COLORS.success : SHEET_COLORS.muted}
          />
        </View>
        <Text
          style={[
            styles.uploadTapTitle,
            uploaded && { color: SHEET_COLORS.success },
          ]}
        >
          {uploaded ? uploadedText : 'Tap to upload'}
        </Text>
        <Text style={styles.uploadTapHint}>
          {uploaded ? 'Tap again to replace file' : hint}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  gradientBase: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    position: 'relative',
    overflow: 'hidden',
  },
  popupSheet: {
    flex: 1,
    backgroundColor: SHEET_COLORS.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#E8D89E',
    marginHorizontal: 8,
    shadowColor: '#D4AF37',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    overflow: 'hidden',
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  sectionHeadWrap: {
    marginTop: 6,
    marginBottom: 14,
  },
  sectionHeadWrapCompact: {
    marginTop: 10,
    marginBottom: 12,
  },
  sectionHeadTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: SHEET_COLORS.title,
    marginBottom: 8,
  },
  sectionHeadDivider: {
    height: 1,
    backgroundColor: SHEET_COLORS.divider,
  },
  sectionHeadUpper: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E293B',
    letterSpacing: 0.6,
  },
  sectionHeadSub: {
    fontSize: 12,
    color: SHEET_COLORS.muted,
    marginTop: 4,
    lineHeight: 17,
  },
  heroCard: {
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 16,
    backgroundColor: SHEET_COLORS.surface,
    paddingHorizontal: 18,
    paddingVertical: 20,
    alignItems: 'center',
    marginBottom: 18,
  },
  heroIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: SHEET_COLORS.iconCircle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heroTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: SHEET_COLORS.title,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 13,
    color: SHEET_COLORS.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 14,
    maxWidth: 280,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: SHEET_COLORS.badgeBg,
    borderWidth: 1,
    borderColor: SHEET_COLORS.badgeBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  heroBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: SHEET_COLORS.badgeText,
  },
  dropdownFieldWrap: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: SHEET_COLORS.body,
    marginBottom: 6,
  },
  requiredMark: {
    color: SHEET_COLORS.required,
    fontWeight: '700',
  },
  optionalMark: {
    color: SHEET_COLORS.placeholder,
    fontWeight: '500',
    fontSize: 11.5,
  },
  pickerSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 11,
    backgroundColor: SHEET_COLORS.surfaceMuted,
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 13.5,
    color: SHEET_COLORS.title,
    paddingVertical: 0,
  },
  customOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: SHEET_COLORS.indigoSoft,
    marginBottom: 6,
  },
  customOptionText: {
    fontSize: 14,
    fontWeight: '700',
    color: SHEET_COLORS.indigo,
  },
  dropdownTrigger: {
    height: 46,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 11,
    backgroundColor: SHEET_COLORS.surface,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dropdownValue: {
    flex: 1,
    fontSize: 13.5,
    color: SHEET_COLORS.title,
    fontWeight: '500',
  },
  dropdownPlaceholder: {
    color: SHEET_COLORS.placeholder,
    fontWeight: '400',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: SHEET_COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '60%',
    paddingBottom: 24,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: SHEET_COLORS.divider,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },
  pickerList: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  pickerEmpty: {
    textAlign: 'center',
    color: SHEET_COLORS.muted,
    paddingVertical: 24,
    fontSize: 13.5,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    marginBottom: 4,
  },
  pickerRowActive: {
    backgroundColor: SHEET_COLORS.indigoSoft,
  },
  pickerRowLabel: {
    fontSize: 14.5,
    fontWeight: '600',
    color: SHEET_COLORS.title,
  },
  pickerRowSub: {
    fontSize: 12,
    color: SHEET_COLORS.muted,
    marginTop: 2,
  },
  uploadBoxWrap: {
    marginBottom: 14,
  },
  uploadBoxLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: SHEET_COLORS.body,
    marginBottom: 7,
  },
  dashedBox: {
    height: 126,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: SHEET_COLORS.dashed,
    borderRadius: 14,
    backgroundColor: SHEET_COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  dashedBoxUploaded: {
    borderColor: SHEET_COLORS.success,
    backgroundColor: SHEET_COLORS.successBg,
  },
  uploadIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SHEET_COLORS.iconCircle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  uploadTapTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },
  uploadTapHint: {
    fontSize: 11.5,
    color: SHEET_COLORS.muted,
    marginTop: 3,
  },
});
