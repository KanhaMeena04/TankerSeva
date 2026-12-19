import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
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
import { ApiClientError } from '@tankerseva/api-client';
import { supplierApi } from '../../../src/services/api';
import { COLORS } from '../../../src/theme/colors';
import { formatInrCompact } from '../../../src/utils/bookingUi';

const REJECTION_REASONS = [
  'No Tanker Available',
  'Driver Not Available',
  'Area Not Serviceable',
  'Capacity Not Suitable',
  'High Demand / Busy',
  'Other (Specify)',
];

interface OfferRecord {
  _id: string;
  bookingItemId: {
    _id: string;
    waterCategory: string;
    capacityLiters: number;
    pricing?: { totalMinor?: number };
  };
  bookingId: {
    bookingCode: string;
    deliveryAddress?: { houseOrFlat?: string; localityName?: string };
  };
}

export default function RejectBookingScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { bookingItemId } = useLocalSearchParams<{ bookingItemId: string }>();

  const [selectedReason, setSelectedReason] = useState<string>(REJECTION_REASONS[0]);
  const [note, setNote] = useState('');

  const { data: offersRes } = useQuery({
    queryKey: ['sup-offers'],
    queryFn: () => supplierApi.suppliers.listIncomingOffers(),
  });
  const offers = (offersRes?.data as OfferRecord[]) ?? [];
  const offer = offers.find((o) => o.bookingItemId?._id === bookingItemId);

  const rejectMutation = useMutation({
    mutationFn: () => {
      const reasonText =
        selectedReason === 'Other (Specify)'
          ? note.trim() || 'Unavailable right now'
          : note.trim()
            ? `${selectedReason} — ${note.trim()}`
            : selectedReason;
      return supplierApi.suppliers.rejectOffer(String(bookingItemId), reasonText);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
      Alert.alert('Booking Rejected', 'This request has been reassigned to another partner.');
      router.replace('/(tabs)/bookings');
    },
    onError: (err) =>
      Alert.alert(
        'Cannot Reject',
        err instanceof ApiClientError ? err.message : (err as Error).message
      ),
  });

  const amountMinor = offer?.bookingItemId?.pricing?.totalMinor ?? 0;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
          </Pressable>
          <Text style={styles.headerTitle}>Reject Booking</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.summaryCard}>
          <Text style={styles.bookingCode}>
            #{offer?.bookingId?.bookingCode ?? 'NEW-REQUEST'}
          </Text>
          <Text style={styles.summarySub}>
            {offer?.bookingId?.deliveryAddress?.houseOrFlat ?? 'Delivery request'}
            {offer?.bookingItemId
              ? ` · ${offer.bookingItemId.capacityLiters.toLocaleString('en-IN')} L`
              : ''}
          </Text>
          {amountMinor > 0 && (
            <Text style={styles.amount}>{formatInrCompact(amountMinor)}</Text>
          )}
        </View>

        <View style={styles.reasonsCard}>
          <Text style={styles.sectionTitle}>Select Rejection Reason</Text>
          <View style={{ gap: 9 }}>
            {REJECTION_REASONS.map((reason) => {
              const selected = selectedReason === reason;
              return (
                <Pressable
                  key={reason}
                  style={[styles.reasonRow, selected && styles.reasonRowActive]}
                  onPress={() => setSelectedReason(reason)}
                >
                  <View style={[styles.radioOuter, selected && styles.radioOuterActive]}>
                    {selected && <Ionicons name="checkmark" size={14} color={COLORS.surface} />}
                  </View>
                  <Text
                    style={[
                      styles.reasonText,
                      selected && { color: COLORS.navy, fontWeight: '800' },
                    ]}
                  >
                    {reason}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.noteBox}>
            <TextInput
              value={note}
              onChangeText={(txt) => setNote(txt.slice(0, 200))}
              multiline
              placeholder="Add a note (optional)"
              placeholderTextColor={COLORS.muted}
              style={styles.noteInput}
              textAlignVertical="top"
            />
            <Text style={styles.charCount}>{note.length}/200</Text>
          </View>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          disabled={rejectMutation.isPending}
          style={[styles.rejectBtn, rejectMutation.isPending && { opacity: 0.6 }]}
          onPress={() => rejectMutation.mutate()}
        >
          <Text style={styles.rejectBtnText}>
            {rejectMutation.isPending ? 'Rejecting...' : 'Reject Booking'}
          </Text>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

const SOFT_SHADOW = Platform.select({
  ios: {
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  android: { elevation: 3 },
  default: { boxShadow: '0px 4px 16px rgba(18, 52, 86, 0.06)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 28, gap: 16 },

  headerOuter: {
    backgroundColor: COLORS.navy,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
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
    backgroundColor: 'rgba(8, 120, 201, 0.26)',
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
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.13)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.surface },

  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 4,
    ...SOFT_SHADOW,
  },
  bookingCode: { fontSize: 16, fontWeight: '900', color: COLORS.navy },
  summarySub: { fontSize: 13, color: COLORS.muted },
  amount: { fontSize: 15, fontWeight: '900', color: COLORS.teal, marginTop: 4 },

  reasonsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 14,
    ...SOFT_SHADOW,
  },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', color: COLORS.navy },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  reasonRowActive: { borderColor: COLORS.teal, backgroundColor: COLORS.surface },
  radioOuter: {
    width: 21,
    height: 21,
    borderRadius: 10.5,
    borderWidth: 1.8,
    borderColor: COLORS.muted,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  radioOuterActive: { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
  reasonText: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.navy },

  noteBox: {
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    padding: 12,
    minHeight: 100,
    justifyContent: 'space-between',
  },
  noteInput: { fontSize: 13.5, color: COLORS.navy, minHeight: 72, padding: 0 },
  charCount: { fontSize: 11, color: COLORS.muted, textAlign: 'right' },

  bottomBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  rejectBtn: {
    backgroundColor: COLORS.danger,
    borderRadius: 14,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtnText: { fontSize: 15.5, fontWeight: '800', color: COLORS.surface },
});
