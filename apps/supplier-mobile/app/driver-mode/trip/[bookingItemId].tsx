import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiClientError } from '@tankerseva/api-client';
import { supplierApi } from '../../../src/services/api';
import {
  startActiveTripTracking,
  stopActiveTripTracking,
} from '../../../src/services/locationTask';
import { COLORS } from '../../../src/theme/colors';

// Lazy-load react-native-maps only on native platforms to avoid web bundle errors
const NativeMaps =
  Platform.OS === 'web'
    ? null
    : (require('react-native-maps') as typeof import('react-native-maps'));

type DriverStage =
  | 'DETAILS'
  | 'ACCEPTED'
  | 'TRACKING'
  | 'REACHED_CONFIRM'
  | 'VERIFY_OTP'
  | 'COMPLETED';

interface DriverTripDetail {
  _id: string;
  id?: string;
  waterCategory?: string;
  capacityLiters: number;
  status: string;
  tripStartedAt?: string;
  deliveredAt?: string;
  completedAt?: string;
  bookingId?: {
    bookingCode?: string;
    bookingType?: string;
    scheduledDate?: string;
    scheduledSlotLabel?: string;
    deliveryLocation?: { coordinates?: [number, number] };
    deliveryAddress?: {
      houseOrFlat?: string;
      landmark?: string;
      cityName?: string;
      contactMobile?: string;
    };
    customerId?: {
      name?: string;
      mobile?: string;
    };
  };
  booking?: DriverTripDetail['bookingId'];
}

export default function DriverTripExecutionScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { bookingItemId } = useLocalSearchParams<{ bookingItemId: string }>();

  const [stage, setStage] = useState<DriverStage>('DETAILS');
  const [driverCoords, setDriverCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [otp, setOtp] = useState('');
  const [flowError, setFlowError] = useState<string | null>(null);
  const otpRef = useRef<TextInput>(null);

  const { data: tripsRes, isLoading } = useQuery({
    queryKey: ['driver-my-trips'],
    queryFn: () => supplierApi.driver.listMyTrips(),
  });

  const { data: profileRes } = useQuery({
    queryKey: ['driver-my-profile'],
    queryFn: () => supplierApi.driver.getMyProfile(),
  });

  const trips = (tripsRes?.data as unknown as DriverTripDetail[]) ?? [];
  const item = useMemo(
    () => trips.find((t) => (t.id || t._id) === bookingItemId) ?? null,
    [trips, bookingItemId]
  );
  const ownerInfo = profileRes?.data?.owner;

  useEffect(() => {
    if (!item) return;
    if (item.status === 'DELIVERED' || item.status === 'COMPLETED') {
      setStage('COMPLETED');
    } else if (item.status === 'ARRIVED') {
      setStage('VERIFY_OTP');
    } else if (item.status === 'TRIP_STARTED' || item.status === 'APPROACHING') {
      setStage('TRACKING');
      void startActiveTripTracking(String(bookingItemId));
    }
  }, [item?.status, bookingItemId]);

  useEffect(() => {
    if (Platform.OS === 'web' || stage !== 'TRACKING') return;
    let active = true;
    void Location.requestForegroundPermissionsAsync().then(async ({ status }) => {
      if (!active || status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }).catch(() => null);
      if (active && loc?.coords) {
        setDriverCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      }
    });
    return () => {
      active = false;
    };
  }, [stage]);

  const booking = item?.booking || item?.bookingId;
  const bookingCode =
    booking?.bookingCode ?? `TSB-${String(bookingItemId || '').slice(-5).toUpperCase()}`;
  const customerName = booking?.customerId?.name || 'Customer';
  const customerMobile =
    booking?.deliveryAddress?.contactMobile || booking?.customerId?.mobile || '';
  const addr = booking?.deliveryAddress;
  const fullAddress =
    [addr?.houseOrFlat, addr?.landmark, addr?.cityName].filter(Boolean).join(', ') ||
    'Delivery address';
  const slotLabel = booking?.scheduledSlotLabel || 'Instant Dispatch';
  const capacityLabel = `${(item?.capacityLiters ?? 5000).toLocaleString('en-IN')} L`;

  const destCoords = useMemo(() => {
    const c = booking?.deliveryLocation?.coordinates;
    if (Array.isArray(c) && c.length === 2) {
      return { lng: c[0], lat: c[1] };
    }
    return { lat: 22.7196, lng: 75.8577 };
  }, [booking]);

  const startMutation = useMutation({
    mutationFn: async () => {
      setFlowError(null);
      const res = await supplierApi.suppliers.startTrip(String(bookingItemId), 25);
      await startActiveTripTracking(String(bookingItemId));
      return res;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['driver-my-trips'] });
      setStage('TRACKING');
    },
    onError: (err) => {
      setFlowError(err instanceof ApiClientError ? err.message : 'Unable to start delivery.');
    },
  });

  const reachedMutation = useMutation({
    mutationFn: () => {
      setFlowError(null);
      return supplierApi.suppliers.updateDeliveryStatus(String(bookingItemId), 'ARRIVED');
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['driver-my-trips'] });
      setStage('VERIFY_OTP');
    },
    onError: (err) => {
      setFlowError(err instanceof ApiClientError ? err.message : 'Could not update status.');
    },
  });

  const verifyOtpMutation = useMutation({
    mutationFn: async () => {
      setFlowError(null);
      let lng = driverCoords?.lng ?? destCoords.lng;
      let lat = driverCoords?.lat ?? destCoords.lat;
      if (Platform.OS !== 'web') {
        try {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.status === 'granted') {
            const cur = await Location.getCurrentPositionAsync({});
            lng = cur.coords.longitude;
            lat = cur.coords.latitude;
          }
        } catch {
          // Use fallback coordinates
        }
      }
      const res = await supplierApi.suppliers.verifyDeliveryOtp(String(bookingItemId), {
        otp: otp.trim(),
        location: { type: 'Point', coordinates: [lng, lat] },
      });
      await stopActiveTripTracking();
      return res;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['driver-my-trips'] });
      setStage('COMPLETED');
    },
    onError: (err) => {
      setFlowError(
        err instanceof ApiClientError ? err.message : 'Invalid Gate PIN. Please re-check with customer.'
      );
    },
  });

  const handleCall = (phone?: string) => {
    if (!phone) return;
    void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() =>
      Alert.alert('Dialer Unavailable', phone)
    );
  };

  const handleWhatsApp = (phone?: string) => {
    if (!phone) return;
    const digits = phone.replace(/\D/g, '');
    const waNum = digits.length === 10 ? `91${digits}` : digits;
    void Linking.openURL(`https://wa.me/${waNum}`).catch(() =>
      Alert.alert('WhatsApp Unavailable', phone)
    );
  };

  const openExternalGoogleMaps = () => {
    const dest = `${destCoords.lat},${destCoords.lng}`;
    void Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`
    );
  };

  const headerTitle =
    stage === 'DETAILS'
      ? 'Booking Details'
      : stage === 'ACCEPTED'
      ? 'Delivery Assigned'
      : stage === 'TRACKING'
      ? 'Active Delivery'
      : stage === 'REACHED_CONFIRM'
      ? 'Update Delivery'
      : stage === 'VERIFY_OTP'
      ? 'Complete Delivery'
      : 'Delivery Completed';

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={COLORS.primary} size="large" />
      </View>
    );
  }

  if (!item) {
    return (
      <SafeAreaView style={styles.center} edges={['top', 'bottom']}>
        <Text style={styles.missingTitle}>Assigned delivery not found</Text>
        <Pressable style={styles.primaryBtn} onPress={() => router.replace('/driver-mode')}>
          <Text style={styles.primaryBtnText}>Back to Driver Home</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const MapViewComp = NativeMaps?.default;
  const MarkerComp = NativeMaps?.Marker;
  const PolylineComp = NativeMaps?.Polyline;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.headerOuter}>
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={COLORS.navy} />
          </Pressable>
          <Text style={styles.headerTitle}>{headerTitle}</Text>
          {stage === 'TRACKING' ? (
            <View style={styles.progressBadge}>
              <Text style={styles.progressBadgeText}>In Progress</Text>
            </View>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </SafeAreaView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {flowError ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color="#B91C1C" />
            <Text style={styles.errorText}>{flowError}</Text>
          </View>
        ) : null}

        {/* STEP 2: BOOKING DETAILS */}
        {stage === 'DETAILS' && (
          <>
            <View style={styles.assignBanner}>
              <Text style={styles.assignBannerTag}>New Assignment</Text>
              <Text style={styles.assignBannerCode}>{bookingCode}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeading}>Customer Details</Text>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={styles.custAvatar}>
                    <Ionicons name="person" size={20} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.custName}>{customerName}</Text>
                    <Text style={styles.custPhone}>{customerMobile || '—'}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {customerMobile ? (
                    <>
                      <Pressable
                        style={styles.circleAction}
                        onPress={() => handleCall(customerMobile)}
                      >
                        <Ionicons name="call" size={17} color={COLORS.navy} />
                      </Pressable>
                      <Pressable
                        style={[styles.circleAction, { backgroundColor: '#DCFCE7' }]}
                        onPress={() => handleWhatsApp(customerMobile)}
                      >
                        <Ionicons name="logo-whatsapp" size={18} color="#15803D" />
                      </Pressable>
                    </>
                  ) : null}
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeading}>Delivery Details</Text>
              <View style={styles.metaLine}>
                <Ionicons name="location-outline" size={16} color={COLORS.primary} />
                <Text style={styles.metaVal}>{fullAddress}</Text>
              </View>
              <View style={styles.metaLine}>
                <Ionicons name="calendar-outline" size={16} color={COLORS.muted} />
                <Text style={styles.metaVal}>{slotLabel}</Text>
              </View>
              <View style={styles.metaLine}>
                <MaterialCommunityIcons name="water" size={16} color={COLORS.primary} />
                <Text style={styles.metaVal}>Standard Water</Text>
              </View>
              <View style={styles.metaLine}>
                <MaterialCommunityIcons name="tanker-truck" size={16} color={COLORS.teal} />
                <Text style={styles.metaVal}>{capacityLabel}</Text>
              </View>
            </View>

            {ownerInfo ? (
              <View style={styles.card}>
                <Text style={styles.cardHeading}>Tanker Owner</Text>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.custName}>{ownerInfo.businessName}</Text>
                    <Text style={styles.custPhone}>
                      {ownerInfo.ownerName} · {ownerInfo.mobile}
                    </Text>
                  </View>
                  <Pressable
                    style={styles.circleAction}
                    onPress={() => handleCall(ownerInfo.mobile)}
                  >
                    <Ionicons name="call" size={17} color={COLORS.navy} />
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={styles.btnRow}>
              <Pressable
                style={styles.declineBtn}
                onPress={() => router.replace('/driver-mode')}
              >
                <Text style={styles.declineBtnText}>Decline</Text>
              </Pressable>
              <Pressable
                style={[styles.primaryBtn, { flex: 1.4 }]}
                onPress={() => setStage('ACCEPTED')}
              >
                <Text style={styles.primaryBtnText}>Accept Delivery</Text>
              </Pressable>
            </View>
          </>
        )}

        {/* STEP 3: ASSIGNMENT ACCEPTED */}
        {stage === 'ACCEPTED' && (
          <View style={styles.centerCard}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark" size={34} color="#FFFFFF" />
            </View>
            <Text style={styles.bigTitle}>Delivery Assigned!</Text>
            <Text style={styles.subText}>You have accepted the booking.</Text>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryCode}>{bookingCode}</Text>
              <View style={styles.metaLine}>
                <Ionicons name="location-outline" size={15} color={COLORS.primary} />
                <Text style={styles.metaVal}>{fullAddress}</Text>
              </View>
              <View style={styles.metaLine}>
                <Ionicons name="time-outline" size={15} color={COLORS.muted} />
                <Text style={styles.metaVal}>{slotLabel}</Text>
              </View>
              <View style={styles.metaLine}>
                <MaterialCommunityIcons name="tanker-truck" size={15} color={COLORS.teal} />
                <Text style={styles.metaVal}>{capacityLabel} (Standard Water)</Text>
              </View>
            </View>

            <Pressable
              disabled={startMutation.isPending}
              style={[styles.primaryBtn, { width: '100%' }, startMutation.isPending && { opacity: 0.6 }]}
              onPress={() => startMutation.mutate()}
            >
              <Ionicons name="play" size={17} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {startMutation.isPending ? 'Starting Live GPS...' : 'Start Delivery'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* STEP 4: ON THE WAY (LIVE GOOGLE MAP + TIMELINE) */}
        {stage === 'TRACKING' && (
          <>
            <View style={styles.mapCard}>
              {MapViewComp && MarkerComp ? (
                <MapViewComp
                  style={styles.mapView}
                  initialRegion={{
                    latitude: driverCoords?.lat ?? destCoords.lat,
                    longitude: driverCoords?.lng ?? destCoords.lng,
                    latitudeDelta: 0.04,
                    longitudeDelta: 0.04,
                  }}
                >
                  <MarkerComp
                    coordinate={{ latitude: destCoords.lat, longitude: destCoords.lng }}
                    title={customerName}
                    description={fullAddress}
                    pinColor="#DC2626"
                  />
                  {driverCoords ? (
                    <MarkerComp
                      coordinate={{ latitude: driverCoords.lat, longitude: driverCoords.lng }}
                      title="Your Tanker"
                      pinColor="#0878C9"
                    />
                  ) : null}
                  {driverCoords && PolylineComp ? (
                    <PolylineComp
                      coordinates={[
                        { latitude: driverCoords.lat, longitude: driverCoords.lng },
                        { latitude: destCoords.lat, longitude: destCoords.lng },
                      ]}
                      strokeColor={COLORS.primary}
                      strokeWidth={4}
                    />
                  ) : null}
                </MapViewComp>
              ) : (
                <View style={styles.mapFallback}>
                  <Ionicons name="navigate-circle" size={38} color={COLORS.primary} />
                  <Text style={styles.mapFallbackText}>Live GPS Tracking Active</Text>
                </View>
              )}
              <Pressable style={styles.navPillBtn} onPress={openExternalGoogleMaps}>
                <Ionicons name="navigate" size={14} color="#FFFFFF" />
                <Text style={styles.navPillText}>Open Google Maps</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.summaryCode}>{bookingCode}</Text>
                  <Text style={styles.metaVal}>Customer: {customerName}</Text>
                  <Text style={styles.metaVal}>Address: {fullAddress}</Text>
                  <Text style={styles.metaVal}>Water: {capacityLabel} (Standard)</Text>
                </View>
                {customerMobile ? (
                  <Pressable
                    style={styles.circleAction}
                    onPress={() => handleCall(customerMobile)}
                  >
                    <Ionicons name="call" size={18} color={COLORS.navy} />
                  </Pressable>
                ) : null}
              </View>

              {/* 4-step Delivery Timeline */}
              <View style={styles.timeline}>
                {[
                  { label: 'Accepted', done: true, active: false },
                  { label: 'On the Way (Live GPS Sharing)', done: false, active: true },
                  { label: 'Reached Location', done: false, active: false },
                  { label: 'Delivered', done: false, active: false },
                ].map((s, idx) => (
                  <View key={s.label} style={styles.timelineRow}>
                    <View
                      style={[
                        styles.timelineDot,
                        s.done && { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
                        s.active && { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
                      ]}
                    >
                      {s.done && <Ionicons name="checkmark" size={11} color="#FFFFFF" />}
                    </View>
                    <Text
                      style={[
                        styles.timelineText,
                        (s.done || s.active) && { color: COLORS.navy, fontWeight: '800' },
                      ]}
                    >
                      {idx + 1}. {s.label}
                    </Text>
                  </View>
                ))}
              </View>

              <Pressable
                style={[styles.primaryBtn, { width: '100%' }]}
                onPress={() => setStage('REACHED_CONFIRM')}
              >
                <Ionicons name="location" size={18} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Mark as Reached</Text>
              </Pressable>
            </View>
          </>
        )}

        {/* STEP 5: REACHED LOCATION CONFIRMATION */}
        {stage === 'REACHED_CONFIRM' && (
          <View style={styles.centerCard}>
            <View style={[styles.successCircle, { backgroundColor: '#DCFCE7' }]}>
              <Ionicons name="location" size={32} color={COLORS.teal} />
            </View>
            <Text style={styles.bigTitle}>Reached at Location?</Text>
            <Text style={styles.subText}>You have arrived at the customer&apos;s address.</Text>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryCode}>{bookingCode}</Text>
              <Text style={styles.metaVal}>Customer: {customerName}</Text>
              <Text style={styles.metaVal}>Address: {fullAddress}</Text>
              <Text style={styles.metaVal}>Water: {capacityLabel}</Text>
            </View>

            <Pressable
              disabled={reachedMutation.isPending}
              style={[styles.primaryBtn, { width: '100%' }]}
              onPress={() => reachedMutation.mutate()}
            >
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {reachedMutation.isPending ? 'Updating...' : 'Confirm Reached'}
              </Text>
            </Pressable>

            <Pressable
              style={[styles.declineBtn, { width: '100%' }]}
              onPress={() => setStage('TRACKING')}
            >
              <Text style={styles.declineBtnText}>Still on the Way</Text>
            </Pressable>
          </View>
        )}

        {/* STEP 6: DELIVERY VERIFICATION (4-DIGIT OTP) */}
        {stage === 'VERIFY_OTP' && (
          <View style={styles.centerCard}>
            <View style={[styles.successCircle, { backgroundColor: '#EFF6FF' }]}>
              <Ionicons name="keypad" size={30} color={COLORS.primary} />
            </View>
            <Text style={styles.bigTitle}>Enter Delivery OTP</Text>
            <Text style={styles.subText}>
              Ask the customer for their 4-digit Gate PIN to complete the delivery.
            </Text>

            <Pressable style={styles.otpBoxesRow} onPress={() => otpRef.current?.focus()}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={[styles.otpBox, otp[i] ? styles.otpBoxFilled : null]}>
                  <Text style={styles.otpBoxText}>{otp[i] || ''}</Text>
                </View>
              ))}
            </Pressable>

            <TextInput
              ref={otpRef}
              value={otp}
              onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
              autoFocus
              style={styles.hiddenOtpInput}
            />

            <Pressable
              disabled={verifyOtpMutation.isPending || otp.length !== 4}
              style={[
                styles.primaryBtn,
                { width: '100%' },
                (verifyOtpMutation.isPending || otp.length !== 4) && { opacity: 0.5 },
              ]}
              onPress={() => verifyOtpMutation.mutate()}
            >
              <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {verifyOtpMutation.isPending ? 'Verifying...' : 'Verify & Complete'}
              </Text>
            </Pressable>

            {ownerInfo?.mobile ? (
              <Pressable
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}
                onPress={() => handleCall(ownerInfo.mobile)}
              >
                <Ionicons name="call-outline" size={15} color={COLORS.primary} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.primary }}>
                  Can&apos;t get OTP? Contact Owner
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}

        {/* STEP 7: DELIVERY COMPLETED */}
        {stage === 'COMPLETED' && (
          <View style={styles.centerCard}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark-done" size={32} color="#FFFFFF" />
            </View>
            <Text style={styles.bigTitle}>Delivery Completed!</Text>
            <Text style={styles.subText}>
              The water delivery has been successfully completed.
            </Text>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryCode}>{bookingCode}</Text>
              <Text style={styles.metaVal}>Customer: {customerName}</Text>
              <Text style={styles.metaVal}>Water: {capacityLabel} (Standard)</Text>
              <Text style={styles.metaVal}>Address: {fullAddress}</Text>
            </View>

            <Pressable
              style={[styles.primaryBtn, { width: '100%' }]}
              onPress={() => router.replace('/driver-mode')}
            >
              <Ionicons name="home" size={17} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Back to Home</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 12 },
  missingTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy },
  headerOuter: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '900', color: COLORS.navy },
  progressBadge: {
    backgroundColor: COLORS.navy,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  progressBadgeText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  content: { padding: 16, gap: 14, paddingBottom: 36 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    padding: 12,
  },
  errorText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: '#B91C1C' },

  assignBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  assignBannerTag: { fontSize: 12, fontWeight: '800', color: '#92400E' },
  assignBannerCode: { fontSize: 13, fontWeight: '900', color: COLORS.navy },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 10,
  },
  cardHeading: { fontSize: 14, fontWeight: '900', color: COLORS.navy },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  custAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  custName: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  custPhone: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
  circleAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metaVal: { flex: 1, fontSize: 13, fontWeight: '600', color: '#334155', lineHeight: 18 },

  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  declineBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineBtnText: { fontSize: 14, fontWeight: '800', color: '#DC2626' },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },

  centerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigTitle: { fontSize: 20, fontWeight: '900', color: COLORS.navy, textAlign: 'center' },
  subText: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 18 },
  summaryBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryCode: { fontSize: 15, fontWeight: '900', color: COLORS.navy, marginBottom: 2 },

  mapCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    height: 210,
    position: 'relative',
  },
  mapView: { flex: 1 },
  mapFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#EFF6FF' },
  mapFallbackText: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
  navPillBtn: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  navPillText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },

  timeline: { gap: 10, marginVertical: 4 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timelineDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineText: { fontSize: 13, color: COLORS.muted, fontWeight: '600' },

  otpBoxesRow: { flexDirection: 'row', gap: 12, marginVertical: 8 },
  otpBox: {
    width: 54,
    height: 58,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxFilled: { borderColor: COLORS.primary, backgroundColor: '#EFF6FF' },
  otpBoxText: { fontSize: 22, fontWeight: '900', color: COLORS.navy },
  hiddenOtpInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
});
