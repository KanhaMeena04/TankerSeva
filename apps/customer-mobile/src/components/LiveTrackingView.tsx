import { useEffect, useState } from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@tankerseva/shared-constants';
import {
  formatCurrencyMinor,
  type BookingDTO,
  type TrackingPointDTO,
} from '@tankerseva/shared-types';
import { customerApi, mobileTokenStorage, SOCKET_URL } from '../services/api';
import { useCustomerAuthStore } from '../store/authStore';
import { COLORS } from '../theme/colors';
import { LiveMap } from './LiveMap';

const STEPS = ['Confirmed', 'On the Way', 'Arriving', 'Completed'] as const;

function getStepIndex(status?: string): number {
  if (!status) return 0;
  if (status === 'DELIVERED' || status === 'COMPLETED') return 3;
  if (status === 'ARRIVED') return 2;
  if (
    status === 'ON_THE_WAY' ||
    status === 'IN_TRANSIT' ||
    status === 'SUPPLIER_ACCEPTED' ||
    status === 'PARTIALLY_ALLOCATED' ||
    status === 'SUPPLIER_ALLOCATED'
  ) {
    return 1;
  }
  return 0;
}

function getFriendlyStatusLabel(status?: string): string {
  if (!status) return 'Confirmed';
  switch (status) {
    case 'SEARCHING_SUPPLIER':
    case 'CONFIRMED':
      return 'Confirmed';
    case 'SUPPLIER_ALLOCATED':
    case 'SUPPLIER_ACCEPTED':
      return 'Supplier Assigned';
    case 'ON_THE_WAY':
    case 'IN_TRANSIT':
      return 'On the Way';
    case 'ARRIVED':
      return 'Arriving Now';
    case 'DELIVERED':
    case 'COMPLETED':
      return 'Completed';
    default:
      return status.replace(/_/g, ' ');
  }
}

interface LiveTrackingViewProps {
  booking: BookingDTO;
  activeBookings?: BookingDTO[];
  onSelectBooking?: (bookingId: string) => void;
  showBackButton?: boolean;
  onRefresh?: () => void;
}

export function LiveTrackingView({
  booking,
  activeBookings = [],
  onSelectBooking,
  showBackButton = false,
  onRefresh,
}: LiveTrackingViewProps) {
  const router = useRouter();
  const user = useCustomerAuthStore((s) => s.user);
  const [livePoint, setLivePoint] = useState<TrackingPointDTO | null>(null);

  const { data: profileRes } = useQuery({
    queryKey: ['mobile-customer-profile'],
    queryFn: () => customerApi.customers.getProfile(),
    enabled: Boolean(user),
  });

  const { data: trackingRes, refetch } = useQuery({
    queryKey: ['mobile-tracking-live', booking.id],
    queryFn: () => customerApi.bookings.getTracking(booking.id),
    enabled: Boolean(booking.id),
    refetchInterval: 10_000,
  });

  useEffect(() => {
    if (!booking.id) return;
    let active = true;
    let socketInstance: ReturnType<typeof io> | null = null;

    (async () => {
      const token = await mobileTokenStorage.getAccessToken();
      if (!token || !active) return;
      socketInstance = io(SOCKET_URL, { auth: { token } });
      socketInstance.on('connect', () => {
        socketInstance?.emit(SOCKET_EVENTS.JOIN_BOOKING_ROOM, booking.id);
      });
      socketInstance.on(SOCKET_EVENTS.DRIVER_LOCATION_BROADCAST, (pt: TrackingPointDTO) => {
        setLivePoint(pt);
      });
    })();

    return () => {
      active = false;
      socketInstance?.disconnect();
    };
  }, [booking.id]);

  const item = booking.items[0];
  const latestPoint = livePoint ?? trackingRes?.data.items?.[0]?.latestPoint;
  const lat =
    latestPoint?.location.coordinates[1] ??
    booking.deliveryAddress.location?.coordinates?.[1] ??
    22.7196;
  const lon =
    latestPoint?.location.coordinates[0] ??
    booking.deliveryAddress.location?.coordinates?.[0] ??
    75.8577;

  const activeStatus = item?.status ?? booking.status;
  const stepIdx = getStepIndex(activeStatus);
  const statusLabel = getFriendlyStatusLabel(activeStatus);
  const etaMinutes = latestPoint?.etaMinutes ?? item?.estimatedArrivalMinutes;
  const etaDisplay = etaMinutes ? `${etaMinutes} min` : stepIdx >= 3 ? 'Done' : 'Live';

  const rawPin = item?.deliveryOtp || profileRes?.data.fixedDeliveryPin || '----';
  const pinDigits = rawPin.slice(0, 4).padEnd(4, '-').split('');

  const remainingDueMinor = Math.max(
    0,
    booking.remainingAmountMinor - booking.remainingPaidMinor
  );
  const supplier = item?.supplierSnapshot;
  const capacityLiters = item?.capacityLiters ?? 6000;
  const createdTime = new Date(booking.createdAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={styles.safe}>
      {/* Curved Gold Header matching Customer App Theme */}
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']}>
          <View style={styles.brandTopBar}>
            <Pressable
              style={styles.topIconBtn}
              onPress={() => (showBackButton ? router.back() : router.replace('/(tabs)/home'))}
            >
              <Ionicons
                name={showBackButton ? 'arrow-back' : 'home-outline'}
                size={20}
                color={COLORS.navy}
              />
            </Pressable>

            <View style={styles.brandCenter}>
              <Image
                source={require('../../assets/logo.png')}
                style={{ width: 136, height: 34 }}
                resizeMode="contain"
              />
              <Text style={styles.brandSub}>Live Tanker Tracking</Text>
            </View>

            <View style={styles.topRightGroup}>
              <Pressable style={styles.avatarCircle} onPress={() => router.push('/(tabs)/profile')}>
                <Ionicons name="person" size={17} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Page Title */}
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heading}>Live Tracking</Text>
            <Text style={styles.sub}>Track your active &amp; scheduled tankers in real-time</Text>
          </View>
        </View>

        {/* Active & Scheduled Bookings Switcher */}
        {activeBookings.length > 1 && onSelectBooking && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
          >
            {activeBookings.map((ab) => {
              const selected = ab.id === booking.id;
              return (
                <Pressable
                  key={ab.id}
                  onPress={() => onSelectBooking(ab.id)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    borderWidth: 1.5,
                    borderColor: selected ? '#123456' : '#CBD5E1',
                    backgroundColor: selected ? '#123456' : '#FFFFFF',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '800',
                      color: selected ? '#FFFFFF' : '#123456',
                    }}
                  >
                    #{ab.bookingCode} · {ab.bookingType === 'SCHEDULED' ? 'Scheduled' : 'Instant'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.mainWhiteSheet}>
        {/* Map Card with Floating Green ETA Pill */}
        <View style={styles.mapBox}>
          <LiveMap latitude={lat} longitude={lon} title={`Order #${booking.bookingCode}`} />

          <View style={styles.floatingStatusPill}>
            <MaterialCommunityIcons name="tanker-truck" size={18} color="#FFFFFF" />
            <View>
              <Text style={styles.floatingStatusTitle}>{statusLabel}</Text>
              <Text style={styles.floatingEtaSub}>
                {etaMinutes ? `ETA: ${etaMinutes} min` : `Order #${booking.bookingCode}`}
              </Text>
            </View>
          </View>

          <Pressable
            style={styles.recenterBtn}
            onPress={() => {
              void refetch();
              onRefresh?.();
            }}
          >
            <Ionicons name="locate" size={18} color={COLORS.primary} />
          </Pressable>
        </View>

        {/* Draft / Pending Payment Action Card */}
        {booking.status === 'PAYMENT_PENDING' && (
          <View
            style={{
              backgroundColor: '#FFFBEB',
              borderWidth: 1.5,
              borderColor: '#123456',
              borderRadius: 18,
              padding: 14,
              marginBottom: 12,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  backgroundColor: '#FEF3C7',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="wallet-outline" size={20} color="#B45309" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#123456' }}>
                  Payment Pending · Confirm Booking
                </Text>
                <Text style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                  Pay advance {formatCurrencyMinor(booking.advanceAmountMinor)} now to assign a verified supplier &amp; start live tracking.
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => router.push(`/booking/${booking.id}`)}
              style={{
                height: 46,
                borderRadius: 14,
                backgroundColor: '#123456',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }}>
                Pay Now &amp; Confirm Booking ({formatCurrencyMinor(booking.advanceAmountMinor)}) →
              </Text>
            </Pressable>
          </View>
        )}

        {/* Tanker Info & ETA Card */}
        <View style={styles.card}>
          <View style={styles.tankerRow}>
            <View style={styles.tankerArt}>
              <MaterialCommunityIcons name="tanker-truck" size={40} color={COLORS.primary} />
              <Text style={styles.tankerArtBadge}>{capacityLiters / 1000} KL</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.tankerTitle}>Water Tanker</Text>
              <Text style={styles.tankerCap}>
                Capacity: {capacityLiters.toLocaleString('en-IN')} Liters
              </Text>
              <Text style={styles.priceOrange}>
                {formatCurrencyMinor(booking.totalAmountMinor)}
              </Text>
            </View>

            <View style={styles.rightEtaCol}>
              <View style={styles.greenStatusBadge}>
                <Text style={styles.greenStatusText}>{statusLabel}</Text>
                <MaterialCommunityIcons name="tanker-truck" size={13} color="#FFFFFF" />
              </View>
              <View style={styles.etaChipBox}>
                <Ionicons name="time-outline" size={14} color={COLORS.primary} />
                <View>
                  <Text style={styles.etaMiniLabel}>ETA</Text>
                  <Text style={styles.etaMiniVal}>{etaDisplay}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* 4-Step Connected Timeline Card */}
        <View style={styles.card}>
          <View style={styles.timelineTrack} />
          <View style={styles.stepperRow}>
            {STEPS.map((label, idx) => {
              const done = idx < stepIdx;
              const current = idx === stepIdx;
              return (
                <View key={label} style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepCircle,
                      done && styles.stepCircleDone,
                      current && styles.stepCircleCurrent,
                    ]}
                  >
                    {done ? (
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                    ) : current ? (
                      <MaterialCommunityIcons name="tanker-truck" size={14} color="#FFFFFF" />
                    ) : (
                      <Ionicons name="ellipse" size={8} color="#CBD5E1" />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      (done || current) && { color: COLORS.primary, fontWeight: '800' },
                    ]}
                  >
                    {label}
                  </Text>
                  <Text style={styles.stepTimeSub}>
                    {idx === 0 ? createdTime : current && etaMinutes ? `${etaMinutes} min` : ' '}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Unified Container: Delivery OTP + Payable Amount + Supplier + Actions */}
        <View style={styles.unifiedTrackingBox}>
          <View style={styles.twoCol}>
            <View style={[styles.card, styles.otpCardTint, { flex: 1.05, marginBottom: 0 }]}>
              <View style={styles.cardMiniHeader}>
                <Ionicons name="shield-checkmark" size={16} color="#123456" />
                <Text style={styles.smallCardTitle}>Delivery OTP</Text>
              </View>

              <View style={styles.otpRow}>
                {pinDigits.map((d, i) => (
                  <View key={i} style={styles.otpBox}>
                    <Text style={styles.otpDigit}>{d}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.smallHint}>Share this code with the supplier on delivery</Text>
            </View>

            <View style={[styles.card, { flex: 0.95, marginBottom: 0 }]}>
              <View style={styles.cardMiniHeader}>
                <Ionicons name="cash-outline" size={16} color="#123456" />
                <Text style={styles.smallCardTitle}>Payable Amount</Text>
              </View>

              <Text style={styles.payableBig}>
                {remainingDueMinor > 0 ? formatCurrencyMinor(remainingDueMinor) : '₹0 (Paid)'}
              </Text>

              <Pressable
                style={styles.payDeliveryPill}
                onPress={() => router.push(`/booking/${booking.id}`)}
              >
                <Ionicons name="wallet-outline" size={14} color={COLORS.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.payDeliveryText}>
                    {remainingDueMinor > 0 ? 'Pay on Delivery' : 'Payment Settled'}
                  </Text>
                  <Text style={styles.payDeliverySub}>
                    {remainingDueMinor > 0 ? '(Cash / UPI)' : 'View Invoice'}
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {/* Supplier / Driver Card */}
          <View style={[styles.card, { marginBottom: 0 }]}>
            <View style={styles.driverRow}>
              <View style={styles.driverAvatar}>
                <Ionicons name="person" size={22} color={COLORS.primary} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.driverTiny}>Supplier / Driver</Text>
                <Text style={styles.driverName} numberOfLines={1}>
                  {supplier?.driverName ||
                    supplier?.ownerName ||
                    supplier?.businessName ||
                    'Assigning verified supplier...'}
                </Text>
                <Text style={styles.driverMeta} numberOfLines={1}>
                  {supplier?.vehicleNumber
                    ? `Vehicle: ${supplier.vehicleNumber}`
                    : booking.status === 'PAYMENT_PENDING'
                      ? `Order #${booking.bookingCode} · Awaiting advance payment`
                      : `Order #${booking.bookingCode} · Searching nearby suppliers`}
                </Text>
              </View>

              {(supplier?.driverMobile || supplier?.mobile) && (
                <Pressable
                  style={styles.callCircleBtn}
                  onPress={() => Linking.openURL(`tel:${supplier.driverMobile || supplier.mobile}`)}
                >
                  <Ionicons name="call-outline" size={18} color={COLORS.primary} />
                </Pressable>
              )}

              <Pressable
                style={styles.callCircleBtn}
                onPress={() => router.push(`/booking/${booking.id}`)}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={18} color={COLORS.primary} />
              </Pressable>
            </View>
          </View>

          {/* Water Quality & TDS Tested Badge */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#ECFDF5',
              borderWidth: 1,
              borderColor: '#A7F3D0',
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="water" size={16} color="#059669" />
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#065F46' }}>
                Verified Water Quality · TDS Tested (&lt; 150 ppm)
              </Text>
            </View>
            <Ionicons name="shield-checkmark" size={16} color="#059669" />
          </View>

          {/* Delivery Complete Referral Card ("Share & Earn ₹50") */}
          {stepIdx === 3 && (
            <View
              style={{
                backgroundColor: '#FEF9E7',
                borderWidth: 1,
                borderColor: '#E5DDA9',
                borderRadius: 14,
                padding: 13,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#123456' }}>
                  Delivery Complete! Share &amp; Earn ₹50
                </Text>
                <Text style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                  Invite friends with your code{' '}
                  {(profileRes?.data as { referralCode?: string } | undefined)?.referralCode || 'TANKERSEVA'}
                </Text>
              </View>
              <Pressable
                style={{
                  backgroundColor: '#123456',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 10,
                }}
                onPress={() => {
                  const prof = profileRes?.data as
                    | {
                        referralCode?: string;
                        referralConfig?: { welcomeRewardMinor?: number; shareMessage?: string; posterUrl?: string };
                      }
                    | undefined;
                  const code = prof?.referralCode || '';
                  const welcomeRs = Math.round((prof?.referralConfig?.welcomeRewardMinor ?? 5000) / 100);
                  const playUrl =
                    'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.customer';
                  const customTpl = prof?.referralConfig?.shareMessage?.trim();
                  const posterUrl = prof?.referralConfig?.posterUrl?.trim();
                  const baseMsg = customTpl
                    ? customTpl
                        .replace(/\{code\}/g, code)
                        .replace(/\{reward\}/g, String(welcomeRs))
                        .replace(/\{url\}/g, playUrl)
                    : `Book verified water tankers on TankerSeva! Use my referral code ${code} to get ₹${welcomeRs} bonus in your wallet: ${playUrl}`;
                  const fullMsg = posterUrl ? `${baseMsg}\n\n🖼️ ${posterUrl}` : baseMsg;
                  void Share.share({
                    message: fullMsg,
                    url: posterUrl,
                  });
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>Share</Text>
              </Pressable>
            </View>
          )}

          {/* Bottom Triple Action Row */}
          <View style={styles.twoCol}>
            <Pressable
              style={styles.detailsOutlineBtn}
              onPress={() => router.push(`/booking/${booking.id}`)}
            >
              <Ionicons name="calendar-outline" size={15} color={COLORS.primary} />
              <Text style={styles.detailsOutlineText}>Details</Text>
            </Pressable>

            <Pressable
              style={styles.detailsOutlineBtn}
              onPress={() => {
                void Share.share({
                  message: `Track my TankerSeva Water Tanker #${booking.bookingCode} (${statusLabel}, ETA: ${etaDisplay}): https://tankerseva.in/bookings/${booking.id}`,
                });
              }}
            >
              <Ionicons name="share-social-outline" size={15} color={COLORS.primary} />
              <Text style={styles.detailsOutlineText}>Share ETA</Text>
            </Pressable>

            <Pressable style={styles.helpAmberBtn} onPress={() => router.push('/support-chat' as never)}>
              <Ionicons name="headset-outline" size={15} color="#FFFFFF" />
              <Text style={styles.helpAmberText}>Help</Text>
            </Pressable>
          </View>
        </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F7F6' },
  headerOuter: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 16,
    paddingBottom: 14,
    overflow: 'hidden',
  },
  headerGlowLeft: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.22)',
    top: -40,
    left: -30,
  },
  headerGlowRight: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(212,163,40,0.28)',
    bottom: -30,
    right: -20,
  },
  mainWhiteSheet: {
    backgroundColor: 'transparent',
    gap: 12,
  },
  unifiedTrackingBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 10,
    marginBottom: 14,
  },
  page: { flex: 1, backgroundColor: '#F5F7F6' },
  content: { padding: 14, paddingBottom: 100, gap: 12 },

  brandTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  topIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  brandCenter: { alignItems: 'center' },
  brandLogoRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  brandLogo: { width: 22, height: 22, borderRadius: 6 },
  brandTitle: { fontSize: 17, fontWeight: '900', color: COLORS.primary },
  brandTitleCopper: { color: '#123456' },
  brandSub: { fontSize: 10, color: COLORS.muted, fontWeight: '600' },
  topRightGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  titleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  heading: { fontSize: 21, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },

  mapBox: {
    height: 210,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#DCE3DF',
    backgroundColor: COLORS.sand,
    position: 'relative',
  },
  floatingStatusPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#123456',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4,
  },
  floatingStatusTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  floatingEtaSub: { color: '#D1FAE5', fontSize: 10, fontWeight: '600' },
  recenterBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 5,
    elevation: 4,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E5EAE7',
    position: 'relative',
  },
  tankerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tankerArt: {
    width: 68,
    height: 62,
    borderRadius: 14,
    backgroundColor: '#D8F5F0',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tankerArtBadge: { fontSize: 10, fontWeight: '800', color: COLORS.primary },
  tankerTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  tankerCap: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  priceOrange: { fontSize: 18, fontWeight: '900', color: '#123456', marginTop: 4 },
  rightEtaCol: { alignItems: 'flex-end', gap: 6 },
  greenStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#123456',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  greenStatusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  etaChipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D8F5F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  etaMiniLabel: { fontSize: 9, color: COLORS.muted, fontWeight: '700' },
  etaMiniVal: { fontSize: 13, fontWeight: '900', color: COLORS.primary },

  timelineTrack: {
    position: 'absolute',
    top: 26,
    left: 42,
    right: 42,
    height: 2,
    backgroundColor: '#E2E8F0',
  },
  stepperRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stepItem: { flex: 1, alignItems: 'center' },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleDone: { backgroundColor: '#123456', borderColor: '#123456' },
  stepCircleCurrent: {
    backgroundColor: COLORS.primary,
    borderColor: '#86EFAC',
    borderWidth: 3,
  },
  stepLabel: { fontSize: 11, color: COLORS.muted, marginTop: 5, textAlign: 'center' },
  stepTimeSub: { fontSize: 9, color: COLORS.muted, marginTop: 1 },

  twoCol: { flexDirection: 'row', gap: 10 },
  otpCardTint: { backgroundColor: '#FFF9F2', borderColor: '#FDE6C9' },
  cardMiniHeader: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 },
  smallCardTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  otpRow: { flexDirection: 'row', gap: 4, justifyContent: 'space-between' },
  otpBox: {
    flex: 1,
    maxWidth: 30,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpDigit: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  smallHint: { fontSize: 10, color: COLORS.muted, marginTop: 8, lineHeight: 14 },

  payableBig: { fontSize: 20, fontWeight: '900', color: '#123456' },
  payDeliveryPill: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D8F5F0',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  payDeliveryText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  payDeliverySub: { fontSize: 9, color: COLORS.muted },

  driverRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  driverAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EAF5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverTiny: { fontSize: 10, color: COLORS.muted, fontWeight: '600' },
  driverName: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  driverMeta: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  callCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  detailsOutlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingVertical: 13,
  },
  detailsOutlineText: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  helpAmberBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#123456',
    borderRadius: 999,
    paddingVertical: 13,
  },
  helpAmberText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
