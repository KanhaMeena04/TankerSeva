import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiClientError } from '@tankerseva/api-client';
import { supplierApi } from '../../src/services/api';
import { startActiveTripTracking, stopActiveTripTracking } from '../../src/services/locationTask';
import { COLORS } from '../../src/theme/colors';
import {
  formatDateTime,
  formatInrCompact,
  normalizeBookingItem,
  type SupplierBookingItemRecord,
} from '../../src/utils/bookingUi';

type DeliveryStage = 'DETAILS' | 'TRACKING' | 'VERIFY_OTP' | 'PAYMENT' | 'COMPLETED';

export default function DeliveryExecutionScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { bookingItemId } = useLocalSearchParams<{ bookingItemId: string }>();

  const [stage, setStage] = useState<DeliveryStage>('DETAILS');
  const [etaMinutes, setEtaMinutes] = useState('25');
  const [otp, setOtp] = useState('');
  const [cashAmountInr, setCashAmountInr] = useState('');
  const [upiRef, setUpiRef] = useState('');
  const [paymentCollected, setPaymentCollected] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'DIRECT_CASH' | 'DIRECT_UPI'>('ONLINE');
  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [flowError, setFlowError] = useState<string | null>(null);
  const otpInputRef = useRef<TextInput>(null);

  const { data: itemsRes, isLoading } = useQuery({
    queryKey: ['sup-items'],
    queryFn: () => supplierApi.suppliers.listSupplierBookings(),
  });

  const { data: tankersRes } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });

  const { data: driversRes } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });

  const rawItems = (itemsRes?.data as SupplierBookingItemRecord[]) ?? [];
  const tankers = tankersRes?.data ?? [];
  const drivers = driversRes?.data ?? [];

  const booking = useMemo(() => {
    const match = rawItems.find((i) => (i.id || i._id) === bookingItemId);
    if (!match) return null;
    return normalizeBookingItem(match, tankers, drivers);
  }, [rawItems, tankers, drivers, bookingItemId]);

  const coords = useMemo(() => {
    const rawAny = booking?.raw as Record<string, unknown> | undefined;
    const loc = rawAny?.deliveryLocation as { coordinates?: [number, number] } | undefined;
    if (loc && Array.isArray(loc.coordinates) && loc.coordinates.length === 2) {
      return { lng: loc.coordinates[0], lat: loc.coordinates[1] };
    }
    return null;
  }, [booking]);

  const openGoogleMaps = () => {
    const destination = coords
      ? `${coords.lat},${coords.lng}`
      : encodeURIComponent(booking?.deliveryAddressLine || 'Indore, Madhya Pradesh');
    const url = `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
    void Linking.openURL(url).catch(() =>
      Alert.alert('Maps Unavailable', 'Could not open Google Maps.')
    );
  };

  const handleCall = (phone?: string) => {
    if (!phone || phone === '—') return;
    const cleaned = phone.replace(/[^\d+]/g, '');
    void Linking.openURL(`tel:${cleaned}`).catch(() =>
      Alert.alert('Dialer Unavailable', phone)
    );
  };

  const pricing = booking?.raw.pricing;
  const totalMinor = booking?.totalMinor ?? 0;
  const baseMinor = pricing?.basePriceMinor ?? totalMinor;
  const deliveryFeeMinor = pricing?.deliveryChargeMinor ?? 0;
  const taxMinor = pricing?.taxMinor ?? 0;
  const remainingDueMinor = booking?.remainingMinor ?? 0;

  const startMutation = useMutation({
    mutationFn: async () => {
      setFlowError(null);
      const res = await supplierApi.suppliers.startTrip(
        String(bookingItemId),
        Number(etaMinutes) || 25
      );
      await startActiveTripTracking(String(bookingItemId));
      return res;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
      setStage('TRACKING');
    },
    onError: (err) => {
      setFlowError(err instanceof ApiClientError ? err.message : 'Could not start trip.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: (status: 'APPROACHING' | 'ARRIVED') => {
      setFlowError(null);
      return supplierApi.suppliers.updateDeliveryStatus(String(bookingItemId), status);
    },
    onSuccess: (_d, status) => {
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
      if (status === 'ARRIVED') {
        setStage('VERIFY_OTP');
      } else {
        Alert.alert('Customer Notified', 'Approaching status sent to customer.');
      }
    },
    onError: (err) => {
      setFlowError(err instanceof ApiClientError ? err.message : 'Status update failed.');
    },
  });

  const directCollectMutation = useMutation({
    mutationFn: (method: 'DIRECT_CASH' | 'DIRECT_UPI') => {
      setFlowError(null);
      const amount = Number(cashAmountInr) > 0
        ? Math.round(Number(cashAmountInr) * 100)
        : remainingDueMinor || totalMinor;
      return supplierApi.suppliers.recordDirectCollection({
        bookingItemId: String(bookingItemId),
        method,
        amountMinor: amount,
        upiReference: upiRef.trim() || undefined,
      });
    },
    onSuccess: (_d, method) => {
      setPaymentCollected(true);
      setPaymentMethod(method);
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
    },
    onError: (err) => {
      setFlowError(err instanceof ApiClientError ? err.message : 'Payment recording failed.');
    },
  });

  const rateCustomerMutation = useMutation({
    mutationFn: () =>
      supplierApi.suppliers.rateCustomer(String(bookingItemId), {
        rating,
        comment: reviewText.trim() || undefined,
      }),
    onSuccess: () => {
      setReviewSubmitted(true);
    },
    onError: (err) => {
      Alert.alert(
        'Could not save review',
        err instanceof ApiClientError ? err.message : 'Please try again.'
      );
    },
  });

  const assignDriverMutation = useMutation({
    mutationFn: (driverId: string) =>
      supplierApi.suppliers.assignDriver(String(bookingItemId), driverId),
    onSuccess: () => {
      setDriverModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
      Alert.alert(
        'Assigned to Driver',
        'Driver can now see this trip in Driver Mode and follow the same delivery flow.'
      );
    },
    onError: (err) => {
      Alert.alert(
        'Cannot Assign Driver',
        err instanceof ApiClientError ? err.message : 'Failed to assign driver.'
      );
    },
  });

  const verifyOtpMutation = useMutation({
    mutationFn: async () => {
      setFlowError(null);
      let pt: [number, number] = coords ? [coords.lng, coords.lat] : [75.8577, 22.7196];
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({});
          pt = [loc.coords.longitude, loc.coords.latitude];
        }
      } catch {
        // fallback to destination coords
      }
      const res = await supplierApi.suppliers.verifyDeliveryOtp(String(bookingItemId), {
        otp: otp.trim(),
        location: { type: 'Point', coordinates: pt },
      });
      await stopActiveTripTracking();
      return res;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
      setStage('PAYMENT');
    },
    onError: (err) => {
      setFlowError(
        err instanceof ApiClientError
          ? err.message
          : 'Invalid 4-digit Gate PIN. Please ask customer and retry.'
      );
    },
  });

  const statusLabel =
    stage === 'COMPLETED'
      ? 'Completed'
      : stage === 'PAYMENT'
      ? 'Payment Received'
      : stage === 'VERIFY_OTP'
      ? 'Arrived'
      : stage === 'TRACKING'
      ? 'On The Way'
      : booking?.statusLabel || 'Accepted';

  if (isLoading) {
    return (
      <View style={styles.root}>
        <StatusBar style="dark" />
        <SafeAreaView style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading trip details...</Text>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.flex} edges={['top']}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            style={styles.topBackBtn}
            onPress={() => {
              if (stage === 'TRACKING') setStage('DETAILS');
              else if (stage === 'VERIFY_OTP') setStage('TRACKING');
              else router.back();
            }}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.navy} />
          </Pressable>
          <Text style={styles.topTitle}>
            {stage === 'DETAILS'
              ? 'Booking Details'
              : stage === 'TRACKING'
              ? 'Live Tracking'
              : stage === 'VERIFY_OTP'
              ? 'Verify Gate PIN'
              : stage === 'PAYMENT'
              ? 'Payment Received'
              : 'Job Completed'}
          </Text>
          <View style={styles.topStatusPill}>
            <Text style={styles.topStatusText}>{statusLabel}</Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* STEP 2: MAP HERO ABOVE BOTTOM POPUP */}
          {stage === 'TRACKING' && (
            <View style={styles.mapHero}>
              <View style={styles.mapBadgeRow}>
                <View style={styles.liveGpsPill}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveGpsText}>Live GPS Tracking Active</Text>
                </View>
              </View>
              <MaterialCommunityIcons name="map-marker-path" size={56} color={COLORS.primary} />
              <Text style={styles.mapEtaTitle}>~{etaMinutes || '25'} min to destination</Text>
              <Text style={styles.mapAddrSub} numberOfLines={2}>
                {booking?.deliveryAddressLine || 'Customer Delivery Site'}
              </Text>
              <TouchableOpacity style={styles.openMapsBtn} onPress={openGoogleMaps} activeOpacity={0.85}>
                <Ionicons name="navigate" size={16} color="#FFFFFF" />
                <Text style={styles.openMapsText}>Open Google Maps Route</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* White Rounded Bottom Popup Sheet */}
          <View style={styles.popupSheet}>
            <View style={styles.dragHandle} />
            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.sheetScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* STEP 1: BOOKING DETAILS */}
              {stage === 'DETAILS' && (
                <>
                  <View style={styles.cardBox}>
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={styles.metaLabel}>BOOKING ID</Text>
                        <Text style={styles.bookingCode}>
                          #{booking?.bookingCode || bookingItemId?.slice(-6).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.statusChipGreen}>
                        <Text style={styles.statusChipGreenText}>{statusLabel}</Text>
                      </View>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.customerRow}>
                      <View style={styles.custAvatar}>
                        <Text style={styles.custAvatarText}>
                          {(booking?.customerName || 'C').slice(0, 2).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.custName}>{booking?.customerName || 'Customer'}</Text>
                        <Text style={styles.custPhone}>
                          {booking?.customerMobile || 'Phone available on trip'}
                        </Text>
                      </View>
                      <Pressable
                        style={styles.roundActionBtn}
                        onPress={() => handleCall(booking?.customerMobile)}
                      >
                        <Ionicons name="call" size={18} color={COLORS.primary} />
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.cardBox}>
                    <Text style={styles.metaLabel}>SERVICE &amp; TANKER</Text>
                    <Text style={styles.detailStrong}>
                      {booking?.capacityLabel
                        ? `${booking.capacityLabel} Water Tanker`
                        : 'Water Tanker Delivery'}
                      {booking?.tankerNumber && booking.tankerNumber !== 'Unassigned'
                        ? ` · ${booking.tankerNumber}`
                        : ''}
                    </Text>

                    <View style={styles.divider} />

                    <View style={styles.infoIconRow}>
                      <Ionicons name="location-outline" size={18} color={COLORS.primary} />
                      <View style={styles.flex}>
                        <Text style={styles.metaLabel}>DELIVERY ADDRESS</Text>
                        <Text style={styles.detailBody}>
                          {booking?.deliveryAddressLine || 'Customer delivery location'}
                        </Text>
                        <Pressable onPress={openGoogleMaps} style={{ marginTop: 4 }}>
                          <Text style={styles.mapLinkText}>View on Google Maps →</Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.infoIconRow}>
                      <Ionicons name="calendar-outline" size={18} color={COLORS.teal} />
                      <View style={styles.flex}>
                        <Text style={styles.metaLabel}>SCHEDULED TIME</Text>
                        <Text style={styles.detailBody}>
                          {booking?.createdAt ? formatDateTime(booking.createdAt, true) : 'Instant Delivery'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.rowBetween}>
                      <Text style={styles.metaLabel}>ESTIMATED TOTAL</Text>
                      <Text style={styles.priceBig}>{formatInrCompact(totalMinor)}</Text>
                    </View>
                  </View>

                  {drivers.length > 0 && (
                    <TouchableOpacity
                      style={styles.assignDriverBtn}
                      onPress={() => setDriverModalOpen(true)}
                      activeOpacity={0.85}
                    >
                      <MaterialCommunityIcons name="steering" size={18} color={COLORS.primary} />
                      <Text style={styles.assignDriverText}>
                        {booking?.driverName && booking.driverName !== 'Unassigned'
                          ? `Assigned: ${booking.driverName} (Change)`
                          : 'Assign to Driver (Fleet Owner)'}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <View style={styles.etaBox}>
                    <Ionicons name="time-outline" size={18} color={COLORS.muted} />
                    <Text style={styles.etaLabel}>Estimated ETA (mins):</Text>
                    <TextInput
                      style={styles.etaInput}
                      value={etaMinutes}
                      onChangeText={(t) => setEtaMinutes(t.replace(/\D/g, '').slice(0, 3))}
                      keyboardType="number-pad"
                    />
                  </View>

                  {flowError ? (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorText}>{flowError}</Text>
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={[styles.primaryBtn, startMutation.isPending && { opacity: 0.6 }]}
                    disabled={startMutation.isPending}
                    onPress={() => startMutation.mutate()}
                    activeOpacity={0.88}
                  >
                    <Text style={styles.primaryBtnText}>
                      {startMutation.isPending ? 'Starting Trip...' : 'Start — On The Way'}
                    </Text>
                    <Ionicons name="navigate-outline" size={19} color="#FFFFFF" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.outlineBtn}
                    onPress={() => router.back()}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.outlineBtnText}>Back to Bookings</Text>
                  </TouchableOpacity>
                </>
              )}

              {/* STEP 2: LIVE TRACKING BOTTOM CARD */}
              {stage === 'TRACKING' && (
                <>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text style={styles.trackingEtaBig}>{etaMinutes || '25'} min</Text>
                      <Text style={styles.metaSub}>To reach customer destination</Text>
                    </View>
                    <Pressable
                      style={styles.roundActionBtn}
                      onPress={() => handleCall(booking?.customerMobile)}
                    >
                      <Ionicons name="call" size={18} color={COLORS.primary} />
                    </Pressable>
                  </View>

                  <View style={styles.divider} />

                  <View style={styles.customerRow}>
                    <View style={styles.custAvatar}>
                      <Text style={styles.custAvatarText}>
                        {(booking?.customerName || 'C').slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.custName}>{booking?.customerName || 'Customer'}</Text>
                      <Text style={styles.custPhone}>
                        {booking?.customerMobile || 'Tap call button to connect'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.routeBox}>
                    <View style={styles.routeRow}>
                      <Ionicons name="radio-button-on" size={15} color={COLORS.teal} />
                      <Text style={styles.routeText} numberOfLines={1}>
                        Your live GPS location (Sharing with customer)
                      </Text>
                    </View>
                    <View style={styles.routeLine} />
                    <View style={styles.routeRow}>
                      <Ionicons name="location" size={16} color={COLORS.danger} />
                      <Text style={styles.routeText} numberOfLines={2}>
                        {booking?.deliveryAddressLine || 'Customer drop-off address'}
                      </Text>
                    </View>
                  </View>

                  {flowError ? (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorText}>{flowError}</Text>
                    </View>
                  ) : null}

                  <View style={styles.twoBtnRow}>
                    <TouchableOpacity
                      style={[styles.outlineBtn, { flex: 1, marginTop: 0 }]}
                      onPress={() => statusMutation.mutate('APPROACHING')}
                      disabled={statusMutation.isPending}
                    >
                      <Text style={styles.outlineBtnText}>Approaching</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { flex: 1.4, marginTop: 0 }]}
                      onPress={() => statusMutation.mutate('ARRIVED')}
                      disabled={statusMutation.isPending}
                    >
                      <Text style={styles.primaryBtnText}>Reached Site</Text>
                      <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {/* STEP 3: 4-DIGIT GATE PIN / OTP VERIFICATION */}
              {stage === 'VERIFY_OTP' && (
                <>
                  <View style={styles.otpHero}>
                    <View style={styles.otpCircle}>
                      <Ionicons name="lock-closed" size={28} color={COLORS.primary} />
                    </View>
                    <Text style={styles.otpSub}>Please verify with customer</Text>
                    <Text style={styles.otpTitle}>Enter the 4-digit Gate PIN</Text>
                  </View>

                  {/* 4 Visual PIN Boxes driven by hidden TextInput */}
                  <Pressable
                    style={styles.otpBoxesRow}
                    onPress={() => otpInputRef.current?.focus()}
                  >
                    {[0, 1, 2, 3].map((i) => {
                      const digit = otp[i] ?? '';
                      const isFocused = otp.length === i;
                      return (
                        <View
                          key={i}
                          style={[
                            styles.otpBox,
                            isFocused && styles.otpBoxFocused,
                            digit && styles.otpBoxFilled,
                          ]}
                        >
                          <Text style={styles.otpDigitText}>{digit}</Text>
                        </View>
                      );
                    })}
                    <TextInput
                      ref={otpInputRef}
                      value={otp}
                      onChangeText={(t) => {
                        setOtp(t.replace(/\D/g, '').slice(0, 4));
                        if (flowError) setFlowError(null);
                      }}
                      keyboardType="number-pad"
                      maxLength={4}
                      autoFocus
                      style={styles.hiddenOtpInput}
                    />
                  </Pressable>

                  {/* Optional Direct Balance Collection Card */}
                  <View style={styles.collectCard}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.collectTitle}>Collect Balance (if COD / Pending)</Text>
                      {paymentCollected ? (
                        <View style={styles.statusChipGreen}>
                          <Text style={styles.statusChipGreenText}>Collected</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.twoBtnRow}>
                      <TextInput
                        style={[styles.smallInput, { flex: 1 }]}
                        value={cashAmountInr}
                        onChangeText={setCashAmountInr}
                        keyboardType="numeric"
                        placeholder={
                          remainingDueMinor > 0
                            ? `₹${Math.round(remainingDueMinor / 100)}`
                            : 'Amount (₹)'
                        }
                        placeholderTextColor={COLORS.muted}
                      />
                      <TextInput
                        style={[styles.smallInput, { flex: 1.2 }]}
                        value={upiRef}
                        onChangeText={setUpiRef}
                        placeholder="UPI Ref (opt)"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                    <View style={[styles.twoBtnRow, { marginTop: 8 }]}>
                      <TouchableOpacity
                        style={styles.miniActionBtn}
                        onPress={() => directCollectMutation.mutate('DIRECT_CASH')}
                        disabled={directCollectMutation.isPending}
                      >
                        <Ionicons name="cash-outline" size={15} color={COLORS.primary} />
                        <Text style={styles.miniActionText}>Cash Received</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.miniActionBtn}
                        onPress={() => directCollectMutation.mutate('DIRECT_UPI')}
                        disabled={directCollectMutation.isPending}
                      >
                        <Ionicons name="qr-code-outline" size={15} color={COLORS.teal} />
                        <Text style={[styles.miniActionText, { color: COLORS.teal }]}>
                          UPI Received
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {flowError ? (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorText}>{flowError}</Text>
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={[
                      styles.primaryBtn,
                      (verifyOtpMutation.isPending || otp.length < 4) && { opacity: 0.5 },
                    ]}
                    disabled={verifyOtpMutation.isPending || otp.length < 4}
                    onPress={() => verifyOtpMutation.mutate()}
                    activeOpacity={0.88}
                  >
                    <Text style={styles.primaryBtnText}>
                      {verifyOtpMutation.isPending ? 'Verifying...' : 'Customer Verified'}
                    </Text>
                    <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                  </TouchableOpacity>
                </>
              )}

              {/* STEP 4: PAYMENT RECEIVED */}
              {stage === 'PAYMENT' && (
                <View style={styles.centerStage}>
                  <View style={styles.successRing}>
                    <View style={styles.successCircle}>
                      <Ionicons name="checkmark" size={42} color="#FFFFFF" />
                    </View>
                  </View>
                  <Text style={styles.successTitle}>Payment Received</Text>
                  <Text style={styles.successSub}>
                    Payment of {formatInrCompact(totalMinor)} recorded ({paymentMethod.replace('_', ' ')}).
                  </Text>

                  <View style={styles.thanksBox}>
                    <Text style={styles.thanksText}>Thanks for completing this water delivery!</Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.outlineBtn, { width: '100%' }]}
                    onPress={() => setReceiptModalOpen(true)}
                  >
                    <Text style={styles.outlineBtnText}>View Receipt / Quotation</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { width: '100%' }]}
                    onPress={() => setStage('COMPLETED')}
                  >
                    <Text style={styles.primaryBtnText}>Complete Job &amp; Rate Customer</Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.ghostBtn, { width: '100%' }]}
                    onPress={() => router.replace('/(tabs)/dashboard')}
                  >
                    <Text style={styles.ghostBtnText}>Back to Home</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* STEP 5: JOB COMPLETED + RATE & REVIEW CUSTOMER */}
              {stage === 'COMPLETED' && (
                <>
                  <View style={styles.completedHero}>
                    <Ionicons name="checkmark-circle" size={44} color={COLORS.teal} />
                    <Text style={styles.successTitle}>Job Completed!</Text>
                    <Text style={styles.successSub}>
                      You are now ready for the next water tanker booking.
                    </Text>
                  </View>

                  {/* Rate & Review Customer Card */}
                  <View style={styles.cardBox}>
                    <Text style={styles.reviewHeading}>
                      How was your experience with {booking?.customerName || 'the customer'}?
                    </Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Pressable key={star} onPress={() => setRating(star)} hitSlop={8}>
                          <Ionicons
                            name={star <= rating ? 'star' : 'star-outline'}
                            size={34}
                            color={star <= rating ? '#F59E0B' : COLORS.border}
                          />
                        </Pressable>
                      ))}
                    </View>
                    <TextInput
                      style={styles.reviewInput}
                      value={reviewText}
                      onChangeText={setReviewText}
                      multiline
                      placeholder="Write your feedback here..."
                      placeholderTextColor={COLORS.muted}
                    />
                    {reviewSubmitted ? (
                      <View style={styles.reviewDonePill}>
                        <Ionicons name="checkmark-circle" size={18} color={COLORS.teal} />
                        <Text style={styles.reviewDoneText}>
                          Thank you! Rating ({rating}/5) recorded.
                        </Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={[
                          styles.primaryBtn,
                          rateCustomerMutation.isPending && { opacity: 0.6 },
                        ]}
                        disabled={rateCustomerMutation.isPending}
                        onPress={() => rateCustomerMutation.mutate()}
                      >
                        <Text style={styles.primaryBtnText}>
                          {rateCustomerMutation.isPending ? 'Saving...' : 'Submit Review'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Quotation / Fare Summary */}
                  <View style={styles.cardBox}>
                    <Text style={styles.metaLabel}>FARE / QUOTATION SUMMARY</Text>
                    <View style={styles.quoteRow}>
                      <Text style={styles.quoteLabel}>Tanker Base Amount</Text>
                      <Text style={styles.quoteVal}>{formatInrCompact(baseMinor)}</Text>
                    </View>
                    {deliveryFeeMinor > 0 ? (
                      <View style={styles.quoteRow}>
                        <Text style={styles.quoteLabel}>Delivery Charges</Text>
                        <Text style={styles.quoteVal}>{formatInrCompact(deliveryFeeMinor)}</Text>
                      </View>
                    ) : null}
                    {taxMinor > 0 ? (
                      <View style={styles.quoteRow}>
                        <Text style={styles.quoteLabel}>GST / Taxes</Text>
                        <Text style={styles.quoteVal}>{formatInrCompact(taxMinor)}</Text>
                      </View>
                    ) : null}
                    <View style={styles.divider} />
                    <View style={styles.quoteRow}>
                      <Text style={styles.quoteTotalLabel}>Total Payable</Text>
                      <Text style={styles.quoteTotalVal}>{formatInrCompact(totalMinor)}</Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => router.replace('/(tabs)/dashboard')}
                  >
                    <Text style={styles.primaryBtnText}>Back to Home</Text>
                    <Ionicons name="home-outline" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* Assign to Driver Modal (Multiple Tanker Owners) */}
      <Modal
        visible={driverModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDriverModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setDriverModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.dragHandle} />
            <Text style={styles.modalTitle}>Assign to Driver</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {drivers.map((d) => {
                const dId = d.id || (d as unknown as { _id?: string })._id || '';
                return (
                  <TouchableOpacity
                    key={dId}
                    style={styles.driverRow}
                    onPress={() => assignDriverMutation.mutate(dId)}
                  >
                    <View style={styles.custAvatar}>
                      <Text style={styles.custAvatarText}>
                        {(d.name || 'D').slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.custName}>{d.name}</Text>
                      <Text style={styles.custPhone}>{d.mobile}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Receipt / Quotation Modal */}
      <Modal
        visible={receiptModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setReceiptModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setReceiptModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.dragHandle} />
            <Text style={styles.modalTitle}>Delivery Receipt &amp; Quotation</Text>
            <View style={styles.cardBox}>
              <View style={styles.quoteRow}>
                <Text style={styles.quoteLabel}>Booking ID</Text>
                <Text style={styles.quoteVal}>
                  #{booking?.bookingCode || bookingItemId?.slice(-6).toUpperCase()}
                </Text>
              </View>
              <View style={styles.quoteRow}>
                <Text style={styles.quoteLabel}>Base Amount</Text>
                <Text style={styles.quoteVal}>{formatInrCompact(baseMinor)}</Text>
              </View>
              {deliveryFeeMinor > 0 ? (
                <View style={styles.quoteRow}>
                  <Text style={styles.quoteLabel}>Delivery Charges</Text>
                  <Text style={styles.quoteVal}>{formatInrCompact(deliveryFeeMinor)}</Text>
                </View>
              ) : null}
              {taxMinor > 0 ? (
                <View style={styles.quoteRow}>
                  <Text style={styles.quoteLabel}>Taxes / GST</Text>
                  <Text style={styles.quoteVal}>{formatInrCompact(taxMinor)}</Text>
                </View>
              ) : null}
              <View style={styles.divider} />
              <View style={styles.quoteRow}>
                <Text style={styles.quoteTotalLabel}>Total Paid</Text>
                <Text style={styles.quoteTotalVal}>{formatInrCompact(totalMinor)}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setReceiptModalOpen(false)}
            >
              <Text style={styles.primaryBtnText}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { fontSize: 13.5, color: COLORS.muted, fontWeight: '600' },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  topBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { flex: 1, fontSize: 18, fontWeight: '800', color: COLORS.navy },
  topStatusPill: {
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  topStatusText: { fontSize: 11.5, fontWeight: '800', color: COLORS.primary },

  mapHero: {
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 20,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 6,
  },
  mapBadgeRow: { width: '100%', alignItems: 'flex-start', marginBottom: 4 },
  liveGpsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#E9D99B',
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.teal },
  liveGpsText: { fontSize: 11, fontWeight: '700', color: COLORS.teal },
  mapEtaTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy },
  mapAddrSub: { fontSize: 12, color: COLORS.muted, textAlign: 'center', maxWidth: 280 },
  openMapsBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  openMapsText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },

  popupSheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#E8D89E',
    marginHorizontal: 6,
    overflow: 'hidden',
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 6,
  },
  sheetScroll: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 32 },

  cardBox: {
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 16,
    padding: 15,
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  divider: { height: 1, backgroundColor: '#F3ECD0', marginVertical: 12 },
  metaLabel: { fontSize: 10.5, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.6 },
  metaSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  bookingCode: { fontSize: 18, fontWeight: '900', color: COLORS.navy, marginTop: 2 },
  statusChipGreen: {
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#E9D99B',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  statusChipGreenText: { fontSize: 11.5, fontWeight: '800', color: COLORS.teal },

  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  custAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  custAvatarText: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  custName: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  custPhone: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
  roundActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
  },

  detailStrong: { fontSize: 15, fontWeight: '800', color: COLORS.navy, marginTop: 4 },
  detailBody: { fontSize: 13.5, fontWeight: '600', color: COLORS.navy, marginTop: 3, lineHeight: 19 },
  infoIconRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mapLinkText: { fontSize: 12.5, fontWeight: '800', color: COLORS.primary },
  priceBig: { fontSize: 20, fontWeight: '900', color: COLORS.navy },

  assignDriverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FBF5DE',
    borderWidth: 1.4,
    borderColor: COLORS.primary,
    borderStyle: 'dashed',
    borderRadius: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  assignDriverText: { fontSize: 13.5, fontWeight: '800', color: COLORS.primary },

  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 12,
    paddingHorizontal: 13,
    height: 46,
    marginBottom: 12,
  },
  etaLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: COLORS.navy },
  etaInput: { width: 64, fontSize: 15, fontWeight: '800', color: COLORS.primary, textAlign: 'right' },

  trackingEtaBig: { fontSize: 26, fontWeight: '900', color: COLORS.navy },
  routeBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F3ECD0',
    padding: 13,
    marginVertical: 14,
  },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeLine: {
    width: 1.5,
    height: 16,
    backgroundColor: '#CBD5E1',
    marginLeft: 7,
    marginVertical: 3,
  },
  routeText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: COLORS.navy },

  otpHero: { alignItems: 'center', marginBottom: 20, marginTop: 6 },
  otpCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  otpSub: { fontSize: 13, color: COLORS.muted, fontWeight: '600' },
  otpTitle: { fontSize: 19, fontWeight: '900', color: COLORS.navy, marginTop: 4 },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 20,
    position: 'relative',
  },
  otpBox: {
    width: 58,
    height: 62,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#ECE1B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxFocused: { borderColor: COLORS.primary, backgroundColor: '#FFFFFF' },
  otpBoxFilled: { borderColor: COLORS.teal, backgroundColor: '#FBF5DE' },
  otpDigitText: { fontSize: 24, fontWeight: '900', color: COLORS.navy },
  hiddenOtpInput: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },

  collectCard: {
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 14,
    padding: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
    gap: 8,
  },
  collectTitle: { fontSize: 12.5, fontWeight: '800', color: COLORS.navy },
  smallInput: {
    height: 40,
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    fontSize: 13,
    color: COLORS.navy,
  },
  miniActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE1B8',
  },
  miniActionText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },

  centerStage: { alignItems: 'center', paddingTop: 18 },
  successRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FBF5DE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedHero: { alignItems: 'center', gap: 6, marginBottom: 16 },
  successTitle: { fontSize: 22, fontWeight: '900', color: COLORS.navy, textAlign: 'center' },
  successSub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 19 },
  thanksBox: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F3ECD0',
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    alignItems: 'center',
    marginVertical: 16,
  },
  thanksText: { fontSize: 13, fontWeight: '600', color: COLORS.muted },

  reviewHeading: { fontSize: 15, fontWeight: '800', color: COLORS.navy, textAlign: 'center' },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 14 },
  reviewInput: {
    height: 82,
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.navy,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  reviewDonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FBF5DE',
    borderRadius: 12,
    paddingVertical: 11,
  },
  reviewDoneText: { fontSize: 13, fontWeight: '800', color: COLORS.teal },

  quoteRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  quoteLabel: { fontSize: 13, color: COLORS.muted, fontWeight: '500' },
  quoteVal: { fontSize: 13.5, color: COLORS.navy, fontWeight: '700' },
  quoteTotalLabel: { fontSize: 15, fontWeight: '900', color: COLORS.navy },
  quoteTotalVal: { fontSize: 17, fontWeight: '900', color: COLORS.primary },

  twoBtnRow: { flexDirection: 'row', gap: 10 },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 11,
    padding: 11,
    marginBottom: 12,
  },
  errorText: { fontSize: 12.5, fontWeight: '700', color: '#B91C1C' },

  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  outlineBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  outlineBtnText: { color: COLORS.navy, fontSize: 14, fontWeight: '700' },
  ghostBtn: { height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  ghostBtnText: { color: COLORS.primary, fontSize: 14, fontWeight: '800' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.42)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy, marginVertical: 12 },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
});
