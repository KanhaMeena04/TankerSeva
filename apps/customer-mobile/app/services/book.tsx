import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { customerHttpClient } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

const SLOTS = ['09:00 AM - 11:00 AM', '11:00 AM - 02:00 PM', '02:00 PM - 05:00 PM', '05:00 PM - 07:00 PM'];

export default function ServiceBookingFormScreen() {
  const router = useRouter();
  const user = useCustomerAuthStore((s) => s.user);
  const params = useLocalSearchParams<{
    category?: string;
    subcategory?: string;
    title?: string;
    price?: string;
  }>();

  const categorySlug = typeof params.category === 'string' ? params.category : 'tank-cleaning';
  const subcategorySlug = typeof params.subcategory === 'string' ? params.subcategory : 'general';
  const serviceTitle = typeof params.title === 'string' ? params.title : 'Service Request';
  const estimatedPriceMinor = Number(params.price ?? 0) || 0;

  const [address, setAddress] = useState('');
  const [contactPhone, setContactPhone] = useState(user?.mobile ?? '');
  const [preferredDate, setPreferredDate] = useState(new Date().toISOString().slice(0, 10));
  const [preferredSlot, setPreferredSlot] = useState(SLOTS[0]);
  const [propertyType, setPropertyType] = useState('Home / Apartment');
  const [extraDetail, setExtraDetail] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ address?: string; phone?: string }>({});

  const bookMutation = useMutation({
    mutationFn: async () =>
      customerHttpClient.post('/services/bookings', {
        categorySlug,
        subcategorySlug,
        serviceTitle,
        address: address.trim(),
        contactPhone: contactPhone.trim(),
        preferredDate: preferredDate.trim(),
        preferredSlot,
        notes: notes.trim() || undefined,
        estimatedPriceMinor,
        serviceDetails: {
          propertyType,
          extraDetail: extraDetail.trim(),
        },
      }),
    onSuccess: () => {
      Alert.alert(
        'Booking Submitted',
        `${serviceTitle} request has been submitted. Our team will assign a verified provider shortly.`,
        [{ text: 'OK', onPress: () => router.replace('/(tabs)/bookings') }]
      );
    },
    onError: (err: unknown) => {
      Alert.alert('Booking Failed', err instanceof Error ? err.message : 'Unable to submit booking');
    },
  });

  const handleSubmit = () => {
    const nextErrors: { address?: string; phone?: string } = {};
    if (address.trim().length < 5) nextErrors.address = 'Enter complete service address';
    if (contactPhone.replace(/\D/g, '').length < 10) nextErrors.phone = 'Enter valid 10-digit mobile';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    bookMutation.mutate();
  };

  const extraLabel =
    categorySlug === 'tank-cleaning'
      ? 'Tank Type & Capacity (e.g. 2000L Overhead)'
      : categorySlug === 'ro-service'
      ? 'RO Brand / Model & Issue'
      : categorySlug === 'pump-plumbing'
      ? 'Motor HP / Plumbing Issue'
      : 'Meal / Cleaning Requirement Details';

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {serviceTitle}
        </Text>
        <View style={{ width: 36 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>{serviceTitle}</Text>
            <Text style={styles.summaryPrice}>
              {estimatedPriceMinor > 0
                ? `Starting at ₹${Math.round(estimatedPriceMinor / 100)}`
                : 'Custom Quotation'}
            </Text>
          </View>

          <Text style={styles.label}>Property Type</Text>
          <View style={styles.chipRow}>
            {['Home / Apartment', 'Society', 'Hostel / PG', 'Hotel / Office'].map((p) => (
              <Pressable
                key={p}
                style={[styles.chip, propertyType === p && styles.chipActive]}
                onPress={() => setPropertyType(p)}
              >
                <Text style={[styles.chipText, propertyType === p && styles.chipTextActive]}>
                  {p}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Service Address *</Text>
          <TextInput
            style={[styles.input, errors.address && styles.inputError]}
            value={address}
            onChangeText={(t) => {
              setAddress(t);
              if (errors.address) setErrors((e) => ({ ...e, address: undefined }));
            }}
            placeholder="Enter complete house/building address"
            multiline
          />
          {errors.address ? <Text style={styles.errorText}>{errors.address}</Text> : null}

          <Text style={styles.label}>Contact Mobile *</Text>
          <TextInput
            style={[styles.input, errors.phone && styles.inputError]}
            value={contactPhone}
            onChangeText={(t) => {
              setContactPhone(t);
              if (errors.phone) setErrors((e) => ({ ...e, phone: undefined }));
            }}
            keyboardType="phone-pad"
            placeholder="Enter 10-digit mobile number"
          />
          {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}

          <Text style={styles.label}>Preferred Date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={preferredDate}
            onChangeText={setPreferredDate}
            placeholder="YYYY-MM-DD"
          />

          <Text style={styles.label}>Preferred Time Slot</Text>
          <View style={styles.chipRow}>
            {SLOTS.map((slot) => (
              <Pressable
                key={slot}
                style={[styles.chip, preferredSlot === slot && styles.chipActive]}
                onPress={() => setPreferredSlot(slot)}
              >
                <Text style={[styles.chipText, preferredSlot === slot && styles.chipTextActive]}>
                  {slot}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>{extraLabel}</Text>
          <TextInput
            style={styles.input}
            value={extraDetail}
            onChangeText={setExtraDetail}
            placeholder="Enter details"
          />

          <Text style={styles.label}>Additional Notes (Optional)</Text>
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder="Any special instructions"
            multiline
          />

          <Pressable
            style={[styles.submitBtn, bookMutation.isPending && { opacity: 0.7 }]}
            onPress={handleSubmit}
            disabled={bookMutation.isPending}
          >
            <Text style={styles.submitText}>
              {bookMutation.isPending ? 'Submitting...' : 'Confirm Service Booking →'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: COLORS.navy },
  content: { padding: 16, paddingBottom: 32, gap: 10 },
  summaryCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 16,
    marginBottom: 6,
  },
  summaryTitle: { fontSize: 16, fontWeight: '800', color: COLORS.surface },
  summaryPrice: { fontSize: 13, color: COLORS.sand, marginTop: 4, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.navy, marginTop: 4 },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: COLORS.navy,
  },
  inputError: { borderColor: COLORS.danger },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.navy },
  chipTextActive: { color: COLORS.surface },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 12,
  },
  submitText: { color: COLORS.surface, fontSize: 15, fontWeight: '800' },
});
