import { useState } from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

type PaySection = 'RECOMMENDED' | 'UPI' | 'CARD' | 'NETBANKING' | null;

export default function MobileBookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewedItemIds, setReviewedItemIds] = useState<Record<string, boolean>>({});
  const [showAmountDetails, setShowAmountDetails] = useState(false);
  const [openMethod, setOpenMethod] = useState<PaySection>('RECOMMENDED');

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
    gatewayOrder: {
      provider: string;
      paymentSessionId?: string;
      cashfreeEnv?: 'sandbox' | 'production';
    };
  }) => {
    if (orderData.gatewayOrder.provider === 'CASHFREE' && orderData.gatewayOrder.paymentSessionId) {
      const g = globalThis as {
        document?: {
          createElement: (t: string) => {
            src: string;
            onload: () => void;
            onerror: () => void;
          };
          body: { appendChild: (el: unknown) => void };
        };
        Cashfree?: (opts: { mode: string }) => {
          checkout: (opts: {
            paymentSessionId: string;
            redirectTarget: string;
          }) => Promise<{ error?: { message?: string } }>;
        };
      };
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
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-booking', id] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-home-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-tracking-tab-bookings'] }),
      ]);
      // Redirect straight to Screenshot 3 Live Tracking screen
      router.replace(`/tracking/${id}`);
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
    onSuccess: (resData) => {
      Alert.alert(
        'Balance Paid',
        `Payment ${resData.gatewayOrder.orderId} (${formatCurrencyMinor(resData.gatewayOrder.amountMinor)}) verified.`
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
      <SafeAreaView style={styles.loadingWrap} edges={['top', 'bottom', 'left', 'right']}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading booking &amp; payment details...</Text>
      </SafeAreaView>
    );
  }

  const baseTotal = booking.items.reduce((s, i) => s + i.pricing.basePriceMinor, 0);
  const distTotal = booking.items.reduce((s, i) => s + i.pricing.distanceChargeMinor, 0);
  const feeTotal = booking.items.reduce((s, i) => s + i.pricing.platformFeeMinor, 0);
  const taxTotal = booking.items.reduce((s, i) => s + i.pricing.taxMinor, 0);
  const discountTotal = booking.items.reduce((s, i) => s + i.pricing.discountMinor, 0);
  const advancePercent = booking.items[0]?.pricing.advancePercent ?? 25;
  const advanceLabel = formatCurrencyMinor(booking.advanceAmountMinor);

  // ==================== SCREENSHOT 2: STEP 3 OF 3 PAYMENTS ====================
  if (booking.status === 'PAYMENT_PENDING') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#F3F4F6' }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.payTopBar}>
          <Pressable onPress={() => router.back()} style={{ padding: 4 }}>
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepMiniText}>Step 3 of 3</Text>
            <Text style={styles.payHeading}>Payments</Text>
          </View>
          <View style={styles.secureBadge}>
            <Ionicons name="lock-closed" size={12} color={COLORS.text} />
            <Text style={styles.secureBadgeText}>100% Secure</Text>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.payScroll}>
          {/* Collapsible Payable Amount Banner */}
          <Pressable
            style={styles.totalAmountBar}
            onPress={() => setShowAmountDetails((v) => !v)}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.totalDropRow}>
                <Text style={styles.totalBlueLabel}>Advance Payable ({advancePercent}%)</Text>
                <Ionicons
                  name={showAmountDetails ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color="#1D4ED8"
                />
              </View>
              <Text style={styles.subTotalHint}>
                Order #{booking.bookingCode} · Total {formatCurrencyMinor(booking.totalAmountMinor)}
              </Text>
            </View>
            <Text style={styles.totalBlueAmount}>{advanceLabel}</Text>
          </Pressable>

          {showAmountDetails && (
            <View style={styles.expandedInvoiceCard}>
              <View style={styles.invRow}>
                <Text style={styles.invKey}>Tanker Charge ({booking.items.length}x)</Text>
                <Text style={styles.invVal}>{formatCurrencyMinor(baseTotal)}</Text>
              </View>
              {distTotal > 0 && (
                <View style={styles.invRow}>
                  <Text style={styles.invKey}>Distance Charge</Text>
                  <Text style={styles.invVal}>{formatCurrencyMinor(distTotal)}</Text>
                </View>
              )}
              {feeTotal > 0 && (
                <View style={styles.invRow}>
                  <Text style={styles.invKey}>Platform Fee</Text>
                  <Text style={styles.invVal}>{formatCurrencyMinor(feeTotal)}</Text>
                </View>
              )}
              {taxTotal > 0 && (
                <View style={styles.invRow}>
                  <Text style={styles.invKey}>Taxes &amp; GST</Text>
                  <Text style={styles.invVal}>{formatCurrencyMinor(taxTotal)}</Text>
                </View>
              )}
              {discountTotal > 0 && (
                <View style={styles.invRow}>
                  <Text style={styles.invKey}>Coupon Discount</Text>
                  <Text style={[styles.invVal, { color: '#0878C9' }]}>
                    -{formatCurrencyMinor(discountTotal)}
                  </Text>
                </View>
              )}
              <View style={styles.invDivider} />
              <View style={styles.invRow}>
                <Text style={styles.invTotalKey}>Remaining on Delivery (Cash / UPI)</Text>
                <Text style={styles.invTotalVal}>
                  {formatCurrencyMinor(booking.remainingAmountMinor)}
                </Text>
              </View>
            </View>
          )}

          {/* Green Assurance / Dispatch Offer Banner */}
          <View style={styles.offerGreenStrip}>
            <View style={{ flex: 1 }}>
              <Text style={styles.offerGreenTitle}>Instant Verified Tanker Dispatch</Text>
              <Text style={styles.offerGreenSub}>
                Pay {advancePercent}% now · Remaining {formatCurrencyMinor(booking.remainingAmountMinor)} on delivery
              </Text>
            </View>
            <View style={styles.payIconCluster}>
              <View style={styles.miniPayChip}>
                <Text style={styles.miniPayChipTxt}>UPI</Text>
              </View>
              <View style={styles.miniPayChip}>
                <Ionicons name="card-outline" size={13} color={COLORS.primary} />
              </View>
            </View>
          </View>

          {/* 1. Recommended for You (Google Pay / Instant UPI) */}
          <View style={styles.payOptionCard}>
            <Pressable
              style={styles.payMethodHeader}
              onPress={() =>
                setOpenMethod((m) => (m === 'RECOMMENDED' ? null : 'RECOMMENDED'))
              }
            >
              <View style={styles.payMethodLeft}>
                <Ionicons name="thumbs-up-outline" size={18} color={COLORS.text} />
                <Text style={styles.payMethodTitle}>Recommended for You</Text>
              </View>
              <Ionicons
                name={openMethod === 'RECOMMENDED' ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.text}
              />
            </Pressable>

            {openMethod === 'RECOMMENDED' && (
              <View style={styles.recMethodInner}>
                <View style={styles.gpayRow}>
                  <Text style={styles.gpayText}>Google Pay / Instant UPI</Text>
                  <View style={styles.upiLogoBadge}>
                    <MaterialCommunityIcons name="contactless-payment" size={18} color="#1D4ED8" />
                    <Text style={styles.upiBadgeLabel}>UPI</Text>
                  </View>
                </View>

                <Pressable
                  style={[styles.goldPayBtn, payAdvanceMutation.isPending && { opacity: 0.6 }]}
                  disabled={payAdvanceMutation.isPending}
                  onPress={() => payAdvanceMutation.mutate()}
                >
                  <Text style={styles.goldPayBtnText}>
                    {payAdvanceMutation.isPending ? 'Processing Payment...' : `Pay ${advanceLabel}`}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 2. UPI */}
          <View style={styles.payOptionCard}>
            <Pressable
              style={styles.payMethodHeader}
              onPress={() => setOpenMethod((m) => (m === 'UPI' ? null : 'UPI'))}
            >
              <View style={styles.payMethodLeft}>
                <View style={styles.upiBoxIcon}>
                  <Text style={styles.upiBoxTxt}>UPI</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.payMethodTitle}>UPI</Text>
                  <Text style={styles.payMethodSub}>Pay by Google Pay, PhonePe, Paytm or any UPI app</Text>
                </View>
              </View>
              <Ionicons
                name={openMethod === 'UPI' ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.text}
              />
            </Pressable>

            {openMethod === 'UPI' && (
              <View style={styles.methodExpandBody}>
                <Pressable
                  style={[styles.goldPayBtn, payAdvanceMutation.isPending && { opacity: 0.6 }]}
                  disabled={payAdvanceMutation.isPending}
                  onPress={() => payAdvanceMutation.mutate()}
                >
                  <Text style={styles.goldPayBtnText}>
                    {payAdvanceMutation.isPending
                      ? 'Opening Cashfree UPI...'
                      : `Pay ${advanceLabel} via UPI`}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 3. Credit / Debit / ATM Card */}
          <View style={styles.payOptionCard}>
            <Pressable
              style={styles.payMethodHeader}
              onPress={() => setOpenMethod((m) => (m === 'CARD' ? null : 'CARD'))}
            >
              <View style={styles.payMethodLeft}>
                <Ionicons name="card-outline" size={20} color={COLORS.text} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.payMethodTitle}>Credit / Debit / ATM Card</Text>
                  <Text style={styles.payMethodSub}>Secured cards checkout as per RBI guidelines</Text>
                </View>
              </View>
              <Ionicons
                name={openMethod === 'CARD' ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.text}
              />
            </Pressable>

            {openMethod === 'CARD' && (
              <View style={styles.methodExpandBody}>
                <Pressable
                  style={[styles.goldPayBtn, payAdvanceMutation.isPending && { opacity: 0.6 }]}
                  disabled={payAdvanceMutation.isPending}
                  onPress={() => payAdvanceMutation.mutate()}
                >
                  <Text style={styles.goldPayBtnText}>
                    {payAdvanceMutation.isPending
                      ? 'Opening Secure Checkout...'
                      : `Pay ${advanceLabel} with Card`}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 4. NetBanking / Wallets */}
          <View style={styles.payOptionCard}>
            <Pressable
              style={styles.payMethodHeader}
              onPress={() => setOpenMethod((m) => (m === 'NETBANKING' ? null : 'NETBANKING'))}
            >
              <View style={styles.payMethodLeft}>
                <Ionicons name="business-outline" size={20} color={COLORS.text} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.payMethodTitle}>NetBanking &amp; Wallets</Text>
                  <Text style={styles.payMethodSub}>All major Indian banks supported</Text>
                </View>
              </View>
              <Ionicons
                name={openMethod === 'NETBANKING' ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.text}
              />
            </Pressable>

            {openMethod === 'NETBANKING' && (
              <View style={styles.methodExpandBody}>
                <Pressable
                  style={[styles.goldPayBtn, payAdvanceMutation.isPending && { opacity: 0.6 }]}
                  disabled={payAdvanceMutation.isPending}
                  onPress={() => payAdvanceMutation.mutate()}
                >
                  <Text style={styles.goldPayBtnText}>
                    {payAdvanceMutation.isPending
                      ? 'Connecting Gateway...'
                      : `Pay ${advanceLabel} via NetBanking`}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          <Pressable
            style={styles.cancelLinkBtn}
            onPress={() =>
              Alert.alert('Cancel Booking?', 'Confirm booking cancellation', [
                { text: 'No' },
                { text: 'Yes', onPress: () => cancelMutation.mutate() },
              ])
            }
          >
            <Text style={styles.cancelLinkText}>Cancel Booking</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==================== CONFIRMED / ACTIVE / COMPLETED BOOKING DETAILS ====================
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F3F4F6' }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.topHeader}>
        <Pressable onPress={() => router.back()} style={{ padding: 4 }}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Booking #{booking.bookingCode}</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
        <ScreenCard>
          <View style={styles.codeRow}>
            <Text style={styles.code}>#{booking.bookingCode}</Text>
            <View style={styles.statusPill}>
              <Text style={styles.statusPillText}>{booking.status.replace(/_/g, ' ')}</Text>
            </View>
          </View>
          <Text style={styles.muted}>
            {booking.bookingType === 'INSTANT'
              ? 'Instant Delivery'
              : `Scheduled (${booking.scheduledSlotLabel || booking.scheduledDate || ''})`}{' '}
            · Water Tanker Supply
          </Text>
          <View style={styles.addrSummaryBox}>
            <Ionicons name="location-outline" size={15} color={COLORS.primary} />
            <Text style={styles.addrSummaryText} numberOfLines={2}>
              {booking.deliveryAddress.contactName} ({booking.deliveryAddress.contactMobile}) —{' '}
              {[
                booking.deliveryAddress.houseOrFlat,
                booking.deliveryAddress.localityName,
                booking.deliveryAddress.pincode,
              ]
                .filter(Boolean)
                .join(', ')}
            </Text>
          </View>
        </ScreenCard>

        {/* Invoice / Price Details Card */}
        <ScreenCard>
          <Text style={styles.invoiceTitle}>Invoice &amp; Payment Breakdown</Text>
          <View style={styles.invRow}>
            <Text style={styles.invKey}>Tanker Charge ({booking.items.length}x)</Text>
            <Text style={styles.invVal}>{formatCurrencyMinor(baseTotal)}</Text>
          </View>
          {distTotal > 0 && (
            <View style={styles.invRow}>
              <Text style={styles.invKey}>Distance Charge</Text>
              <Text style={styles.invVal}>{formatCurrencyMinor(distTotal)}</Text>
            </View>
          )}
          {feeTotal > 0 && (
            <View style={styles.invRow}>
              <Text style={styles.invKey}>Platform Fee</Text>
              <Text style={styles.invVal}>{formatCurrencyMinor(feeTotal)}</Text>
            </View>
          )}
          {taxTotal > 0 && (
            <View style={styles.invRow}>
              <Text style={styles.invKey}>Taxes &amp; GST</Text>
              <Text style={styles.invVal}>{formatCurrencyMinor(taxTotal)}</Text>
            </View>
          )}
          {discountTotal > 0 && (
            <View style={styles.invRow}>
              <Text style={styles.invKey}>
                Coupon Discount{booking.couponCode ? ` (${booking.couponCode})` : ''}
              </Text>
              <Text style={[styles.invVal, { color: '#0878C9' }]}>
                -{formatCurrencyMinor(discountTotal)}
              </Text>
            </View>
          )}
          <View style={styles.invDivider} />
          <View style={styles.invRow}>
            <Text style={styles.invTotalKey}>Total Amount</Text>
            <Text style={styles.invTotalVal}>{formatCurrencyMinor(booking.totalAmountMinor)}</Text>
          </View>
          <View style={styles.invRow}>
            <Text style={styles.invKey}>
              Advance ({booking.advancePaidMinor > 0 ? 'Paid' : 'Due Now'})
            </Text>
            <Text style={[styles.invVal, { color: '#0878C9' }]}>
              {formatCurrencyMinor(booking.advanceAmountMinor)}
            </Text>
          </View>
          <View style={styles.invRow}>
            <Text style={styles.invKey}>
              Remaining Balance ({booking.remainingPaidMinor > 0 ? 'Paid' : 'On Delivery'})
            </Text>
            <Text style={styles.invVal}>{formatCurrencyMinor(booking.remainingAmountMinor)}</Text>
          </View>
        </ScreenCard>

        {booking.items.map((item, idx) => (
          <ScreenCard key={item.id}>
            <Text style={styles.itemTitle}>
              Tanker #{idx + 1} — {item.capacityLiters.toLocaleString('en-IN')} L Water Tanker
            </Text>
            <Text style={styles.muted}>
              Status: {item.status.replace(/_/g, ' ')}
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
                Supplier: {item.supplierSnapshot.businessName} · Vehicle:{' '}
                {item.supplierSnapshot.vehicleNumber}
                {item.supplierSnapshot.driverName
                  ? ` · Driver: ${item.supplierSnapshot.driverName} (${item.supplierSnapshot.driverMobile})`
                  : ''}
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

            {(item.status === 'DELIVERED' || item.status === 'COMPLETED') &&
              !reviewedItemIds[item.id] && (
                <View style={styles.reviewBox}>
                  <Text style={styles.reviewTitle}>Rate Supplier Delivery</Text>
                  <View style={styles.starRow}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Pressable
                        key={star}
                        onPress={() => setRating(star)}
                        style={[styles.starChip, rating === star && styles.starChipActive]}
                      >
                        <Text
                          style={{ fontWeight: '800', color: rating === star ? '#FFF' : COLORS.text }}
                        >
                          {star} ★
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Share feedback on delivery & timeliness..."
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
          <PrimaryButton
            label="Live GPS Tracking"
            onPress={() => router.push(`/tracking/${booking.id}`)}
          />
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
  },
  loadingText: { fontSize: 13, color: COLORS.muted, marginTop: 10 },

  // Payment Screen Styles (Screenshot 2)
  payTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  stepMiniText: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },
  payHeading: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  secureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  secureBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  payScroll: { padding: 14, paddingBottom: 32, gap: 10 },

  totalAmountBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EFF4FF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  totalDropRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  totalBlueLabel: { fontSize: 14, fontWeight: '800', color: '#1D4ED8' },
  subTotalHint: { fontSize: 11, color: '#475569', marginTop: 2 },
  totalBlueAmount: { fontSize: 18, fontWeight: '900', color: '#1D4ED8' },

  expandedInvoiceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },

  offerGreenStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#D8F5F0',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  offerGreenTitle: { fontSize: 14, fontWeight: '800', color: '#0878C9' },
  offerGreenSub: { fontSize: 11, color: '#166534', marginTop: 2 },
  payIconCluster: { flexDirection: 'row', gap: 4 },
  miniPayChip: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPayChipTxt: { fontSize: 10, fontWeight: '900', color: '#1D4ED8' },

  payOptionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  payMethodHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  payMethodLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  payMethodTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  payMethodSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  recMethodInner: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  gpayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  gpayText: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  upiLogoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  upiBadgeLabel: { fontSize: 11, fontWeight: '900', color: '#1D4ED8' },
  goldPayBtn: {
    backgroundColor: '#0878C9',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldPayBtnText: { fontSize: 15, fontWeight: '900', color: '#FFFFFF' },
  upiBoxIcon: {
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  upiBoxTxt: { fontSize: 9, fontWeight: '900', color: COLORS.text },
  methodExpandBody: { marginTop: 12 },
  cancelLinkBtn: { alignItems: 'center', paddingVertical: 10 },
  cancelLinkText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },

  // Confirmed / Details Screen Styles
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  codeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  code: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  statusPill: {
    backgroundColor: '#D8F5F0',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusPillText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  addrSummaryBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 9,
  },
  addrSummaryText: { flex: 1, fontSize: 12, color: '#334155', lineHeight: 16 },
  invoiceTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  invRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  invKey: { fontSize: 13, color: '#475569' },
  invVal: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  invDivider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 6 },
  invTotalKey: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  invTotalVal: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  muted: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  itemTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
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
  starChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  starChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  reviewInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
});
