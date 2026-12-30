import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { BottomSheetScreen } from '../../src/components/BottomSheetScreen';
import { InvoiceViewerModal } from '../../src/components/InvoiceViewerModal';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi, customerHttpClient as api } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

type PaySection = 'RECOMMENDED' | 'UPI' | 'CARD' | 'NETBANKING' | null;

export default function MobileBookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useCustomerAuthStore((s) => s.user);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewedItemIds, setReviewedItemIds] = useState<Record<string, boolean>>({});
  const [invoicePath, setInvoicePath] = useState<string | null>(null);
  const [showAmountDetails, setShowAmountDetails] = useState(false);
  const [openMethod, setOpenMethod] = useState<PaySection>('UPI');
  const [defaultMethod, setDefaultMethod] = useState<PaySection>('UPI');
  const [upiId, setUpiId] = useState('');
  const [upiVerified, setUpiVerified] = useState(false);
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [pendingCashfreeTx, setPendingCashfreeTx] = useState<{
    txId: string;
    purpose: 'ADVANCE' | 'BALANCE';
    orderId: string;
    amountMinor: number;
  } | null>(null);
  const verifyingOnResumeRef = useRef(false);
  const [cardName, setCardName] = useState('');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const raw =
          Platform.OS === 'web'
            ? (globalThis as { localStorage?: { getItem: (k: string) => string | null } }).localStorage?.getItem('ts_cust_default_pay_method')
            : await SecureStore.getItemAsync('ts_cust_default_pay_method');
        if (raw) {
          const parsed = JSON.parse(raw) as {
            method?: PaySection;
            upiId?: string;
            bank?: string;
          };
          if (parsed.method) {
            setDefaultMethod(parsed.method);
            setOpenMethod(parsed.method);
          }
          if (parsed.upiId) {
            setUpiId(parsed.upiId);
            setUpiVerified(true);
          }
          if (parsed.bank) setSelectedBank(parsed.bank);
        }
      } catch {
        // Ignore storage read error
      }
    })();
  }, []);

  const saveDefaultPayMethod = async (method: PaySection) => {
    const payload = JSON.stringify({
      method,
      upiId: upiId.trim(),
      bank: selectedBank,
    });
    setDefaultMethod(method);
    try {
      if (Platform.OS === 'web') {
        (globalThis as { localStorage?: { setItem: (k: string, v: string) => void } }).localStorage?.setItem(
          'ts_cust_default_pay_method',
          payload
        );
      } else {
        await SecureStore.setItemAsync('ts_cust_default_pay_method', payload);
      }
    } catch {
      // Ignore
    }
  };

  const handlePayNow = (method: PaySection) => {
    setPayError(null);
    if (method === 'UPI') {
      const cleanUpi = upiId.trim();
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
        setPayError('Please enter a valid UPI ID (e.g. name@okaxis) and verify it.');
        return;
      }
      setUpiVerified(true);
    } else if (method === 'CARD') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 16) {
        setPayError('Enter a valid 16-digit card number.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setPayError('Enter card expiry in MM/YY format.');
        return;
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        setPayError('Enter valid 3 or 4 digit CVV.');
        return;
      }
      if (cardName.trim().length < 2) {
        setPayError('Enter cardholder name.');
        return;
      }
    } else if (method === 'NETBANKING' && !selectedBank.trim()) {
      setPayError('Please select a bank to continue.');
      return;
    }
    void saveDefaultPayMethod(method);
    payAdvanceMutation.mutate();
  };

  const handleGoToBookNow = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/booking/new');
    }
  };

  const { data } = useQuery({
    queryKey: ['mobile-booking', id],
    queryFn: () => customerApi.bookings.getById(id!),
    enabled: Boolean(id && user),
    refetchInterval: 10_000,
  });

  const cancelMutation = useMutation({
    mutationFn: () => customerApi.bookings.cancel(id!, { reason: 'Customer cancelled via app' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-booking', id] });
      await queryClient.invalidateQueries({ queryKey: ['mobile-home-bookings'] });
      if (Platform.OS === 'web') {
        (globalThis as { alert?: (m: string) => void }).alert?.('Booking cancelled successfully.');
      } else {
        Alert.alert('Booking Cancelled', 'Your booking has been cancelled.');
      }
      router.replace('/booking/new');
    },
    onError: (err) => {
      const msg = (err as Error).message || 'Failed to cancel booking';
      if (Platform.OS === 'web') {
        (globalThis as { alert?: (m: string) => void }).alert?.(msg);
      } else {
        Alert.alert('Cancel Error', msg);
      }
    },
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
        location?: { hostname?: string };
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
        const isLocalhost =
          g.location?.hostname === 'localhost' || g.location?.hostname === '127.0.0.1';
        await new Promise<void>((resolve, reject) => {
          const launch = async () => {
            try {
              const cf = g.Cashfree?.({ mode: orderData.gatewayOrder.cashfreeEnv || 'production' });
              if (!cf) return reject(new Error('Cashfree SDK unavailable'));
              const res = await cf.checkout({
                paymentSessionId: orderData.gatewayOrder.paymentSessionId!,
                // Avoid _modal iframe on localhost:8081 because Cashfree blocks unwhitelisted localhost iframes
                redirectTarget: isLocalhost ? '_blank' : '_modal',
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

      // Native Android / iOS: open Cashfree hosted checkout in device browser; verify when user returns to app
      const baseCheckout =
        orderData.gatewayOrder.cashfreeEnv === 'sandbox'
          ? 'https://payments-test.cashfree.com/order/#'
          : 'https://payments.cashfree.com/order/#';
      const checkoutUrl = `${baseCheckout}${encodeURIComponent(orderData.gatewayOrder.paymentSessionId)}`;
      await Linking.openURL(checkoutUrl);
      return 'PENDING_EXTERNAL' as const;
    }
    throw new Error('Cashfree payment session could not be created. Please check Cashfree gateway settings.');
  };

  useEffect(() => {
    if (!pendingCashfreeTx) return;
    const checkPending = async () => {
      if (verifyingOnResumeRef.current) return;
      verifyingOnResumeRef.current = true;
      try {
        await customerApi.payments.verifyCashfree(pendingCashfreeTx.txId);
        const completed = pendingCashfreeTx;
        setPendingCashfreeTx(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['mobile-booking', id] }),
          queryClient.invalidateQueries({ queryKey: ['mobile-home-bookings'] }),
          queryClient.invalidateQueries({ queryKey: ['mobile-tracking-tab-bookings'] }),
        ]);
        if (completed.purpose === 'ADVANCE') {
          router.replace(`/tracking/${id}`);
        } else {
          Alert.alert(
            'Balance Paid',
            `Payment ${completed.orderId} (${formatCurrencyMinor(completed.amountMinor)}) verified.`
          );
        }
      } catch {
        // Still pending or cancelled; user can retry or tap Verify Payment Status
      } finally {
        verifyingOnResumeRef.current = false;
      }
    };
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void checkPending();
    });
    return () => sub.remove();
  }, [pendingCashfreeTx, id, queryClient, router]);

  const payAdvanceMutation = useMutation({
    mutationFn: async () => {
      const orderRes = await customerApi.payments.createOrder(
        { bookingId: id!, purpose: 'ADVANCE' },
        `mob-adv-${id}-${Date.now()}`
      );
      const outcome = await completeOrder(orderRes.data);
      return { orderData: orderRes.data, outcome };
    },
    onSuccess: async ({ orderData, outcome }) => {
      if (outcome === 'PENDING_EXTERNAL') {
        setPendingCashfreeTx({
          txId: orderData.transaction.id,
          purpose: 'ADVANCE',
          orderId: orderData.gatewayOrder.orderId,
          amountMinor: orderData.gatewayOrder.amountMinor,
        });
        Alert.alert(
          'Complete Payment in Browser',
          'Cashfree checkout open ho gaya hai. Payment complete karne ke baad app par wapas aayein — hum payment automatically verify kar lenge.'
        );
        return;
      }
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
      const outcome = await completeOrder(orderRes.data);
      return { orderData: orderRes.data, outcome };
    },
    onSuccess: ({ orderData, outcome }) => {
      if (outcome === 'PENDING_EXTERNAL') {
        setPendingCashfreeTx({
          txId: orderData.transaction.id,
          purpose: 'BALANCE',
          orderId: orderData.gatewayOrder.orderId,
          amountMinor: orderData.gatewayOrder.amountMinor,
        });
        Alert.alert(
          'Complete Payment in Browser',
          'Cashfree checkout open ho gaya hai. Payment complete karne ke baad app par wapas aayein.'
        );
        return;
      }
      Alert.alert(
        'Balance Paid',
        `Payment ${orderData.gatewayOrder.orderId} (${formatCurrencyMinor(orderData.gatewayOrder.amountMinor)}) verified.`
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

  // ==================== STEP 3 OF 3: BOTTOM-POPUP PAYMENTS (CASHFREE) ====================
  if (booking.status === 'PAYMENT_PENDING') {
    return (
      <BottomSheetScreen
        title={`Payments · Step 3 of 3`}
        subtitle={`100% Secure Cashfree Checkout · Order #${booking.bookingCode}`}
        onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.payScroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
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
                  color="#123456"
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
                  <Text style={[styles.invVal, { color: '#123456' }]}>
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

          {/* 1. UPI with Verify & Pay + Direct Device UPI */}
          <View
            style={[
              styles.payOptionCard,
              openMethod === 'UPI' && { borderColor: '#123456', borderWidth: 1.5 },
            ]}
          >
            <Pressable
              style={styles.payMethodHeader}
              onPress={() => setOpenMethod((m) => (m === 'UPI' ? null : 'UPI'))}
            >
              <View style={styles.payMethodLeft}>
                <View style={styles.upiBoxIcon}>
                  <Text style={styles.upiBoxTxt}>UPI</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.payMethodTitle}>UPI</Text>
                    {defaultMethod === 'UPI' && (
                      <View style={{ backgroundColor: '#EAF4FF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                        <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#123456' }}>DEFAULT</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.payMethodSub}>Google Pay, PhonePe, Paytm or any UPI ID</Text>
                </View>
              </View>
              <Ionicons
                name={openMethod === 'UPI' ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.text}
              />
            </Pressable>

            {openMethod === 'UPI' && (
              <View style={[styles.methodExpandBody, { gap: 10 }]}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    value={upiId}
                    onChangeText={(t) => {
                      setUpiId(t);
                      setUpiVerified(false);
                      if (payError) setPayError(null);
                    }}
                    placeholder="Enter UPI ID * (e.g. name@okaxis)"
                    autoCapitalize="none"
                    style={{
                      flex: 1,
                      height: 44,
                      borderWidth: 1,
                      borderColor: upiVerified ? '#16A34A' : '#CBD5E1',
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      fontSize: 13,
                      color: '#123456',
                      backgroundColor: '#F8FAFC',
                    }}
                  />
                  <Pressable
                    disabled={payAdvanceMutation.isPending}
                    onPress={() => {
                      setPayError(null);
                      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
                        setPayError('Invalid UPI ID format (example: 9876543210@ybl).');
                        return;
                      }
                      setUpiVerified(true);
                      void handlePayNow('UPI');
                    }}
                    style={{
                      height: 44,
                      paddingHorizontal: 14,
                      borderRadius: 10,
                      backgroundColor: upiVerified ? '#16A34A' : '#123456',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'row',
                      gap: 4,
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                      {payAdvanceMutation.isPending
                        ? 'Paying...'
                        : upiVerified
                          ? '✓ Verified & Pay'
                          : 'Verify & Pay'}
                    </Text>
                  </Pressable>
                </View>

                {payError && openMethod === 'UPI' && (
                  <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>{payError}</Text>
                )}

                <Pressable
                  disabled={payAdvanceMutation.isPending}
                  onPress={() => {
                    setPayError(null);
                    payAdvanceMutation.mutate();
                  }}
                  style={{
                    height: 46,
                    borderRadius: 12,
                    backgroundColor: '#123456',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    opacity: payAdvanceMutation.isPending ? 0.6 : 1,
                  }}
                >
                  <Ionicons name="shield-checkmark-outline" size={17} color="#FFFFFF" />
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' }}>
                    {payAdvanceMutation.isPending
                      ? 'Opening Cashfree Checkout...'
                      : `Pay Now via Cashfree · ${advanceLabel}`}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 3. Credit / Debit / ATM Card */}
          <View
            style={[
              styles.payOptionCard,
              openMethod === 'CARD' && { borderColor: '#123456', borderWidth: 1.5 },
            ]}
          >
            <Pressable
              style={styles.payMethodHeader}
              onPress={() => setOpenMethod((m) => (m === 'CARD' ? null : 'CARD'))}
            >
              <View style={styles.payMethodLeft}>
                <Ionicons name="card-outline" size={20} color={COLORS.text} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.payMethodTitle}>Credit / Debit / ATM Card</Text>
                    {defaultMethod === 'CARD' && (
                      <View style={{ backgroundColor: '#EAF4FF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                        <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#123456' }}>DEFAULT</Text>
                      </View>
                    )}
                  </View>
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
              <View style={[styles.methodExpandBody, { gap: 10 }]}>
                <View>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                    Card Number *
                  </Text>
                  <TextInput
                    value={cardNumber}
                    onChangeText={(t) => {
                      const digits = t.replace(/\D/g, '').slice(0, 16);
                      setCardNumber(digits.replace(/(\d{4})(?=\d)/g, '$1 '));
                      if (payError) setPayError(null);
                    }}
                    placeholder="1234 5678 9012 3456"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    style={{
                      height: 44,
                      borderWidth: 1,
                      borderColor: '#CBD5E1',
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      fontSize: 13.5,
                      color: '#0F172A',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                      Expiry (MM/YY) *
                    </Text>
                    <TextInput
                      value={cardExpiry}
                      onChangeText={(t) => {
                        const d = t.replace(/\D/g, '').slice(0, 4);
                        setCardExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
                        if (payError) setPayError(null);
                      }}
                      placeholder="MM/YY"
                      placeholderTextColor="#94A3B8"
                      keyboardType="number-pad"
                      style={{
                        height: 44,
                        borderWidth: 1,
                        borderColor: '#CBD5E1',
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        fontSize: 13.5,
                        color: '#0F172A',
                        backgroundColor: '#FFFFFF',
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                      CVV *
                    </Text>
                    <TextInput
                      value={cardCvv}
                      onChangeText={(t) => {
                        setCardCvv(t.replace(/\D/g, '').slice(0, 4));
                        if (payError) setPayError(null);
                      }}
                      placeholder="3 digits"
                      placeholderTextColor="#94A3B8"
                      keyboardType="number-pad"
                      secureTextEntry
                      style={{
                        height: 44,
                        borderWidth: 1,
                        borderColor: '#CBD5E1',
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        fontSize: 13.5,
                        color: '#0F172A',
                        backgroundColor: '#FFFFFF',
                      }}
                    />
                  </View>
                </View>
                <View>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155', marginBottom: 4 }}>
                    Cardholder Name *
                  </Text>
                  <TextInput
                    value={cardName}
                    onChangeText={(t) => {
                      setCardName(t);
                      if (payError) setPayError(null);
                    }}
                    placeholder="Name as on card"
                    placeholderTextColor="#94A3B8"
                    style={{
                      height: 44,
                      borderWidth: 1,
                      borderColor: '#CBD5E1',
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      fontSize: 13.5,
                      color: '#0F172A',
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                </View>
                {payError && openMethod === 'CARD' && (
                  <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>{payError}</Text>
                )}
                <Pressable
                  style={[styles.goldPayBtn, payAdvanceMutation.isPending && { opacity: 0.6 }]}
                  disabled={payAdvanceMutation.isPending}
                  onPress={() => handlePayNow('CARD')}
                >
                  <Text style={styles.goldPayBtnText}>
                    {payAdvanceMutation.isPending
                      ? 'Opening Cashfree Card Checkout...'
                      : `Pay ${advanceLabel} with Card`}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          <Pressable
            style={[styles.cancelLinkBtn, cancelMutation.isPending && { opacity: 0.6 }]}
            disabled={cancelMutation.isPending}
            onPress={() => {
              if (Platform.OS === 'web') {
                const ok = (globalThis as { confirm?: (m: string) => boolean }).confirm?.(
                  'Cancel this booking?'
                );
                if (ok !== false) cancelMutation.mutate();
                return;
              }
              Alert.alert('Cancel Booking?', 'Confirm booking cancellation', [
                { text: 'No', style: 'cancel' },
                { text: 'Yes, Cancel', style: 'destructive', onPress: () => cancelMutation.mutate() },
              ]);
            }}
          >
            <Text style={styles.cancelLinkText}>
              {cancelMutation.isPending ? 'Cancelling Booking...' : 'Cancel Booking'}
            </Text>
          </Pressable>

          {/* Brand Footer Watermark */}
          <View
            style={{
              marginTop: 24,
              marginBottom: 16,
              paddingTop: 18,
              borderTopWidth: 1,
              borderTopColor: '#E2E8F0',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                fontSize: 28,
                fontWeight: '900',
                color: '#CBD5E1',
                lineHeight: 34,
                letterSpacing: -0.6,
                textAlign: 'center',
              }}
            >
              Thank You for{'\n'}choosing us ❤️
            </Text>
            <View
              style={{
                marginTop: 10,
                paddingHorizontal: 14,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: '#F1F5F9',
              }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '800',
                  color: '#64748B',
                  letterSpacing: 0.4,
                  textAlign: 'center',
                }}
              >
                We love Indore ❤️
              </Text>
            </View>
          </View>
        </ScrollView>
      </BottomSheetScreen>
    );
  }

  // ==================== CONFIRMED / ACTIVE / COMPLETED BOOKING DETAILS ====================
  return (
    <BottomSheetScreen
      title={`Booking #${booking.bookingCode}`}
      subtitle="Order details, Gate PIN, invoice & tracking"
      onClose={handleGoToBookNow}
    >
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
              <Text style={[styles.invVal, { color: '#123456' }]}>
                -{formatCurrencyMinor(discountTotal)}
              </Text>
            </View>
          )}
          <View style={styles.invDivider} />
          <View style={styles.invRow}>
            <Text style={styles.invTotalKey}>Total Amount</Text>
            <Text style={styles.invTotalVal}>{formatCurrencyMinor(booking.totalAmountMinor)}</Text>
          </View>
          {booking.advanceAmountMinor > 0 && (
            <View style={styles.invRow}>
              <Text style={styles.invKey}>
                Advance ({booking.advancePaidMinor > 0 ? 'Paid' : 'Due Now'})
              </Text>
              <Text style={[styles.invVal, { color: '#123456' }]}>
                {formatCurrencyMinor(booking.advanceAmountMinor)}
              </Text>
            </View>
          )}
          <View style={styles.invRow}>
            <Text style={styles.invKey}>
              Remaining Balance ({booking.remainingPaidMinor > 0 ? 'Paid' : 'On Delivery'})
            </Text>
            <Text style={styles.invVal}>{formatCurrencyMinor(booking.remainingAmountMinor)}</Text>
          </View>
          <Pressable
            style={{
              marginTop: 10,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingVertical: 9,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: COLORS.primary,
              backgroundColor: '#F8FAFC',
            }}
            onPress={() => {
              void (async () => {
                try {
                  const res = await api.get<{ invoiceUrl: string }>(
                    `/payments/booking-invoice/${booking.id}`
                  );
                  if (res?.data?.invoiceUrl) {
                    setInvoicePath(res.data.invoiceUrl);
                  }
                } catch (err) {
                  Alert.alert('Invoice', err instanceof Error ? err.message : 'Unable to open invoice');
                }
              })();
            }}
          >
            <Ionicons name="document-text-outline" size={16} color={COLORS.primary} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.primary }}>
              View / Download Invoice PDF
            </Text>
          </Pressable>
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
                <Text style={styles.otpLabel}>Gate PIN</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {item.deliveryOtp.slice(0, 4).split('').map((d, i) => (
                    <View
                      key={i}
                      style={{
                        width: 30,
                        height: 34,
                        borderRadius: 8,
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: '#E5E7EB',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 16, fontWeight: '900', color: COLORS.primary }}>
                        {d}
                      </Text>
                    </View>
                  ))}
                </View>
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

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Track"
              onPress={() => router.push(`/tracking/${booking.id}`)}
            />
          </View>
          {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label="Cancel"
                variant="danger"
                onPress={() =>
                  Alert.alert('Cancel Booking?', 'Confirm cancellation', [
                    { text: 'No' },
                    { text: 'Yes', onPress: () => cancelMutation.mutate() },
                  ])
                }
              />
            </View>
          )}
        </View>
      </ScrollView>
      <InvoiceViewerModal invoicePath={invoicePath} onClose={() => setInvoicePath(null)} />
    </BottomSheetScreen>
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
  totalBlueLabel: { fontSize: 14, fontWeight: '800', color: '#123456' },
  subTotalHint: { fontSize: 11, color: '#475569', marginTop: 2 },
  totalBlueAmount: { fontSize: 18, fontWeight: '900', color: '#123456' },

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
  offerGreenTitle: { fontSize: 14, fontWeight: '800', color: '#123456' },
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
  miniPayChipTxt: { fontSize: 10, fontWeight: '900', color: '#123456' },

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
  upiBadgeLabel: { fontSize: 11, fontWeight: '900', color: '#123456' },
  goldPayBtn: {
    backgroundColor: '#123456',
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
