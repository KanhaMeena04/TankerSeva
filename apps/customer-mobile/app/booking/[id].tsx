import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function MobileBookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewedItemIds, setReviewedItemIds] = useState<Record<string, boolean>>({});

  const { data } = useQuery({
    queryKey: ['mobile-booking', id],
    queryFn: () => customerApi.bookings.getById(id!),
    enabled: Boolean(id),
    refetchInterval: 10_000,
  });

  const cancelMutation = useMutation({
    mutationFn: () => customerApi.bookings.cancel(id!, { reason: 'Customer cancelled via app' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mobile-booking', id] }),
  });

  const completeOrder = async (orderData: {
    transaction: { id: string };
    gatewayOrder: { provider: string; paymentSessionId?: string; cashfreeEnv?: 'sandbox' | 'production' };
  }) => {
    if (orderData.gatewayOrder.provider === 'CASHFREE' && orderData.gatewayOrder.paymentSessionId) {
      const g = globalThis as { document?: { createElement: (t: string) => { src: string; onload: () => void; onerror: () => void }; body: { appendChild: (el: unknown) => void } }; Cashfree?: (opts: { mode: string }) => { checkout: (opts: { paymentSessionId: string; redirectTarget: string }) => Promise<{ error?: { message?: string } }> } };
      if (g.document) {
        await new Promise<void>((resolve, reject) => {
          const launch = async () => {
            try {
              const cf = g.Cashfree?.({ mode: orderData.gatewayOrder.cashfreeEnv || 'production' });
              if (!cf) return reject(new Error('Cashfree SDK unavailable'));
              const res = await cf.checkout({
                paymentSessionId: orderData.gatewayOrder.paymentSessionId!,
                redirectTarget: '_modal',
              });
              if (res?.error) return reject(new Error(res.error.message || 'Payment cancelled'));
              resolve();
            } catch (e) {
              reject(e);
            }
          };
          if (g.Cashfree) {
            void launch();
            return;
          }
          const script = g.document!.createElement('script');
          script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
          script.onload = () => void launch();
          script.onerror = () => reject(new Error('Failed to load Cashfree SDK'));
          g.document!.body.appendChild(script);
        });
        await customerApi.payments.verifyCashfree(orderData.transaction.id);
        return;
      }
    }
    await customerApi.payments.sandboxComplete(orderData.transaction.id);
  };

  const payAdvanceMutation = useMutation({
    mutationFn: async () => {
      const orderRes = await customerApi.payments.createOrder(
        { bookingId: id!, purpose: 'ADVANCE' },
        `mob-adv-${id}-${Date.now()}`
      );
      await completeOrder(orderRes.data);
      return orderRes.data;
    },
    onSuccess: () => {
      Alert.alert(
        'Booking Confirmed',
        'Advance verified! Request has been dispatched to eligible suppliers.'
      );
      void queryClient.invalidateQueries({ queryKey: ['mobile-booking', id] });
    },
    onError: (err) => Alert.alert('Payment Error', (err as Error).message),
  });

  const payBalanceMutation = useMutation({
    mutationFn: async (bookingItemId: string) => {
      const orderRes = await customerApi.payments.createOrder(
        { bookingId: id!, bookingItemId, purpose: 'BALANCE' },
        `mob-bal-${bookingItemId}-${Date.now()}`
      );
      await completeOrder(orderRes.data);
      return orderRes.data;
    },
    onSuccess: (data) => {
      Alert.alert(
        'Balance Paid',
        `Payment ${data.gatewayOrder.orderId} (${formatCurrencyMinor(data.gatewayOrder.amountMinor)}) verified. Share your 4-digit PIN with the driver.`
      );
      void queryClient.invalidateQueries({ queryKey: ['mobile-booking', id] });
    },
    onError: (err) => Alert.alert('Payment Error', (err as Error).message),
  });

  const reviewMutation = useMutation({
    mutationFn: (bookingItemId: string) =>
      customerApi.bookings.submitReview({
        bookingId: id!,
        bookingItemId,
        rating,
        comment: comment.trim() || undefined,
      }),
    onSuccess: (_res, bookingItemId) => {
      setReviewedItemIds((p) => ({ ...p, [bookingItemId]: true }));
      setComment('');
      Alert.alert('Thank You', 'Your supplier rating has been submitted.');
    },
    onError: (err) => Alert.alert('Review Error', (err as Error).message),
  });

  const booking = data?.data;
  if (!booking) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Loading booking...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <ScreenCard style={{ marginTop: 28 }}>
        <Text style={styles.code}>{booking.bookingCode}</Text>
        <Text style={styles.status}>Status: {booking.status}</Text>
        <Text style={styles.muted}>
          {booking.bookingType} · {booking.waterCategory} · Total {formatCurrencyMinor(booking.totalAmountMinor)}
        </Text>
        {booking.status === 'PAYMENT_PENDING' && (
          <View style={{ marginTop: 12 }}>
            <PrimaryButton
              label={
                payAdvanceMutation.isPending
                  ? 'Verifying Advance...'
                  : `Pay Advance (${formatCurrencyMinor(booking.advanceAmountMinor)}) & Dispatch`
              }
              onPress={() => payAdvanceMutation.mutate()}
              disabled={payAdvanceMutation.isPending}
            />
          </View>
        )}
      </ScreenCard>

      {booking.items.map((item) => (
        <ScreenCard key={item.id}>
          <Text style={styles.itemTitle}>
            {item.waterCategory} — {item.capacityLiters}L
          </Text>
          <Text style={styles.muted}>
            Status: {item.status}
            {item.estimatedArrivalMinutes ? ` · ETA: ${item.estimatedArrivalMinutes} mins` : ''}
          </Text>
          {item.deliveryOtp && (
            <View style={styles.otpBox}>
              <Text style={styles.otpLabel}>Fixed Delivery PIN / OTP</Text>
              <Text style={styles.otpVal}>{item.deliveryOtp}</Text>
            </View>
          )}
          {item.supplierDetailsVisible && item.supplierSnapshot && (
            <Text style={styles.supplierInfo}>
              Supplier: {item.supplierSnapshot.businessName} · Vehicle: {item.supplierSnapshot.vehicleNumber}
              {item.supplierSnapshot.driverName ? ` · Driver: ${item.supplierSnapshot.driverName} (${item.supplierSnapshot.driverMobile})` : ''}
            </Text>
          )}

          {item.remainingPaymentStatus === 'PENDING' && item.status !== 'CANCELLED' && (
            <View style={{ marginTop: 10 }}>
              <PrimaryButton
                label={`Pay Remaining Balance (${formatCurrencyMinor(item.pricing.remainingAmountMinor)})`}
                onPress={() => payBalanceMutation.mutate(item.id)}
              />
            </View>
          )}

          {(item.status === 'DELIVERED' || item.status === 'COMPLETED') && !reviewedItemIds[item.id] && (
            <View style={styles.reviewBox}>
              <Text style={styles.reviewTitle}>Rate Supplier Delivery</Text>
              <View style={styles.starRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable
                    key={star}
                    onPress={() => setRating(star)}
                    style={[styles.starChip, rating === star && styles.starChipActive]}
                  >
                    <Text style={{ fontWeight: '800', color: rating === star ? '#FFF' : COLORS.text }}>
                      {star} ★
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={comment}
                onChangeText={setComment}
                placeholder="Share feedback on water quality & timeliness..."
                style={styles.reviewInput}
              />
              <PrimaryButton
                label="Submit Rating"
                variant="secondary"
                onPress={() => reviewMutation.mutate(item.id)}
              />
            </View>
          )}
        </ScreenCard>
      ))}

      <View style={{ gap: 10 }}>
        <PrimaryButton label="Live GPS Tracking" onPress={() => router.push(`/tracking/${booking.id}`)} />
        {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
          <PrimaryButton
            label="Cancel Booking"
            variant="danger"
            onPress={() =>
              Alert.alert('Cancel Booking?', 'Confirm cancellation', [
                { text: 'No' },
                { text: 'Yes', onPress: () => cancelMutation.mutate() },
              ])
            }
          />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  code: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  status: { fontSize: 14, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  muted: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
  itemTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  otpBox: {
    marginTop: 10,
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  otpLabel: { fontSize: 12, fontWeight: '700', color: '#92400E' },
  otpVal: { fontSize: 20, fontWeight: '800', color: '#92400E', letterSpacing: 4 },
  supplierInfo: { marginTop: 8, fontSize: 13, fontWeight: '600', color: COLORS.text },
  reviewBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
  reviewTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  starRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  starChip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  starChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  reviewInput: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 10, marginBottom: 8 },
});
