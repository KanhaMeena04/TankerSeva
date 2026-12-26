import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  Alert,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SUPPLIER_AVAILABILITY, SUPPLIER_VERIFICATION_STATUSES } from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

interface PromoSlide {
  key: string;
  titleLine1: string;
  titlePrefix?: string;
  titleHighlight: string;
  subtitle: string;
  image: ImageSourcePropType;
  fullBleed?: boolean;
}

const PROMO_SLIDES: PromoSlide[] = [
  {
    key: 'area',
    titleLine1: 'Get Tanker Bookings',
    titlePrefix: 'in ',
    titleHighlight: 'Your Area',
    subtitle: 'Stay Online. Receive Instant\n& Scheduled Orders',
    image: require('../../assets/home-banner-tanker.jpg'),
    fullBleed: true,
  },
  {
    key: 'fleet',
    titleLine1: 'Assign Drivers With',
    titleHighlight: 'Zero Hassle',
    subtitle: 'One active trip per driver\nwith real-time status updates',
    image: require('../../assets/onboard-hero-2.jpg'),
  },
  {
    key: 'payout',
    titleLine1: 'Automated Daily',
    titleHighlight: '9 PM Payouts',
    subtitle: 'Track advance UPI, gate cash\n& bank settlements in Wallet',
    image: require('../../assets/onboard-hero-3.jpg'),
  },
];

function formatVerificationLabel(status: string): string {
  if (status === 'PENDING' || status === 'PENDING_VERIFICATION' || status === 'SUBMITTED') {
    return 'Pending Verification';
  }
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function SupplierDashboardScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useSupplierAuthStore((s) => s.user);
  const [modalDismissed, setModalDismissed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [bannerWidth, setBannerWidth] = useState(0);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data, isError } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });

  const availMutation = useMutation({
    mutationFn: (availability: string) => supplierApi.suppliers.updateAvailability(availability),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] }),
  });

  if (isError) {
    if (modalDismissed) {
      return (
        <SafeAreaView style={styles.errorRoot} edges={['top']}>
          <Card>
            <Text style={styles.title}>Complete Business &amp; KYC Onboarding</Text>
            <Text style={styles.errorDesc}>
              Submit your tanker business, PAN, and bank details to activate your partner profile.
            </Text>
            <ActionButton label="Start Onboarding" onPress={() => router.push('/(auth)/onboarding')} />
          </Card>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={styles.onboardOverlay} edges={['top', 'bottom']}>
        <View style={styles.onboardModalCard}>
          {/* Decorative subtle bottom wave inside modal card */}
          <Image
            source={require('../../assets/login-bottom-wave.png')}
            style={styles.onboardModalWave}
            resizeMode="cover"
          />

          {/* Close X Button */}
          <Pressable
            onPress={() => setModalDismissed(true)}
            hitSlop={10}
            style={styles.onboardCloseBtn}
          >
            <Ionicons name="close" size={18} color={COLORS.navy} />
          </Pressable>

          {/* Brand Lockup */}
          <View style={styles.onboardBrandRow}>
            <Image
              source={require('../../assets/logo.png')}
              style={{ width: 190, height: 64 }}
              resizeMode="contain"
            />
          </View>

          {/* Hero Illustration */}
          <Image
            source={require('../../assets/onboarding-modal-hero.jpg')}
            style={styles.onboardHeroImg}
            resizeMode="contain"
          />

          {/* Copy */}
          <Text style={styles.onboardTitle}>
            Complete Business &amp;{'\n'}KYC Onboarding
          </Text>
          <Text style={styles.onboardDesc}>
            Submit your tanker business, PAN, and bank details to activate your partner profile.
          </Text>

          {/* 3 Feature Tiles */}
          <View style={styles.onboardStepsRow}>
            <View style={styles.onboardStepTile}>
              <Ionicons name="person-outline" size={24} color={COLORS.primary} />
              <Text style={styles.onboardStepLabel}>Business{'\n'}Details</Text>
            </View>
            <View style={styles.onboardStepDivider} />
            <View style={styles.onboardStepTile}>
              <MaterialCommunityIcons name="card-account-details-outline" size={24} color={COLORS.primary} />
              <Text style={styles.onboardStepLabel}>PAN &amp; KYC{'\n'}Verification</Text>
            </View>
            <View style={styles.onboardStepDivider} />
            <View style={styles.onboardStepTile}>
              <MaterialCommunityIcons name="bank-outline" size={24} color={COLORS.primary} />
              <Text style={styles.onboardStepLabel}>Bank{'\n'}Details</Text>
            </View>
          </View>

          {/* Primary CTA */}
          <TouchableOpacity
            style={styles.onboardCta}
            activeOpacity={0.88}
            onPress={() => router.push('/(auth)/onboarding')}
          >
            <Text style={styles.onboardCtaText}>Start Onboarding</Text>
            <Ionicons name="arrow-forward" size={20} color={COLORS.surface} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const dash = data?.data;
  const isApproved = dash?.profile.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
  const isDutyOn = dash?.profile.availability === SUPPLIER_AVAILABILITY.ONLINE;
  const ownerName = user?.name ?? dash?.profile.businessName ?? 'Partner';
  const initials = ownerName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const supplierIdDisplay = dash?.profile.id
    ? `TS-SP-${dash.profile.id.slice(-4).toUpperCase()}`
    : null;

  const newRequestsCount = dash?.metrics.newRequests ?? 0;

  const handleCopyId = async () => {
    if (!supplierIdDisplay) return;
    try {
      const nav = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator;
      if (Platform.OS === 'web' && nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(supplierIdDisplay);
      } else {
        Alert.alert('Supplier ID', supplierIdDisplay);
      }
      setCopiedId(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopiedId(false), 1800);
    } catch {
      Alert.alert('Supplier ID', supplierIdDisplay);
    }
  };

  const handleToggleDuty = () => {
    if (availMutation.isPending) return;
    availMutation.mutate(
      isDutyOn ? SUPPLIER_AVAILABILITY.OFFLINE : SUPPLIER_AVAILABILITY.ONLINE
    );
  };

  const handleBannerScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (bannerWidth <= 0) return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / bannerWidth);
    if (idx !== activeSlide && idx >= 0 && idx < PROMO_SLIDES.length) {
      setActiveSlide(idx);
    }
  };

  const quickActions = [
    {
      label: 'Add Tanker',
      route: '/fleet/add' as const,
      bg: COLORS.background,
      kind: 'tanker' as const,
    },
    {
      label: 'Add Driver',
      route: '/drivers' as const,
      bg: COLORS.background,
      kind: 'driver' as const,
    },
    {
      label: 'Bookings',
      route: '/(tabs)/bookings' as const,
      bg: COLORS.background,
      kind: 'bookings' as const,
    },
    {
      label: 'Wallet',
      route: '/(tabs)/wallet' as const,
      bg: COLORS.background,
      kind: 'wallet' as const,
    },
  ];

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Top Curved TankerSeva Partner Header */}
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <View style={styles.headerTopRow}>
              <View
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 12,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                }}
              >
                <Image
                  source={require('../../assets/logo.png')}
                  style={{ width: 128, height: 38 }}
                  resizeMode="contain"
                />
              </View>

              <View style={styles.headerIcons}>
                <Pressable
                  accessibilityLabel="Notifications"
                  style={styles.iconGlass}
                  onPress={() => setNotifOpen(true)}
                >
                  <Ionicons name="notifications" size={20} color={COLORS.surface} />
                  {(newRequestsCount > 0 || (dash && !isApproved)) && (
                    <View style={styles.notifDot} />
                  )}
                </Pressable>
                <Pressable
                  accessibilityLabel="Support"
                  style={styles.iconGlass}
                  onPress={() => router.push('/(tabs)/profile')}
                >
                  <Ionicons name="headset-outline" size={20} color={COLORS.surface} />
                </Pressable>
              </View>
            </View>

            <View style={styles.partnerRow}>
              <Pressable
                accessibilityLabel="Open Profile"
                onPress={() => router.push('/(tabs)/profile')}
                style={styles.avatarRing}
              >
                <View style={styles.avatar}>
                  {((dash?.profile as unknown as { profilePhotoUrl?: string })?.profilePhotoUrl ||
                    (user as unknown as { avatarUrl?: string })?.avatarUrl) ? (
                    <Image
                      source={{
                        uri:
                          (dash?.profile as unknown as { profilePhotoUrl?: string })
                            ?.profilePhotoUrl ||
                          (user as unknown as { avatarUrl?: string })?.avatarUrl,
                      }}
                      style={{ width: '100%', height: '100%', borderRadius: 999 }}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.avatarText}>{initials || 'P'}</Text>
                  )}
                </View>
              </Pressable>

              <View style={styles.partnerMeta}>
                <Text style={styles.partnerName} numberOfLines={1}>
                  {ownerName}
                </Text>
                <Pressable
                  style={styles.idPill}
                  onPress={() => void handleCopyId()}
                  disabled={!supplierIdDisplay}
                >
                  <Text style={styles.idPillText} numberOfLines={1}>
                    {supplierIdDisplay
                      ? `Supplier ID: ${supplierIdDisplay}`
                      : (dash?.profile.businessName ?? (isApproved ? 'Verified Partner' : 'Pending KYC'))}
                  </Text>
                  {supplierIdDisplay && (
                    <Ionicons
                      name={copiedId ? 'checkmark' : 'copy-outline'}
                      size={12}
                      color={copiedId ? COLORS.aqua : COLORS.sand}
                    />
                  )}
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: isDutyOn, disabled: availMutation.isPending }}
                style={[styles.onlinePill, availMutation.isPending && styles.onlinePillBusy]}
                onPress={handleToggleDuty}
              >
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: isDutyOn ? COLORS.teal : COLORS.muted },
                  ]}
                />
                <Text style={styles.onlineText}>{isDutyOn ? 'Online' : 'Offline'}</Text>
                <View
                  style={[
                    styles.toggleTrack,
                    isDutyOn ? styles.toggleTrackOn : styles.toggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.toggleThumb,
                      isDutyOn ? styles.toggleThumbOn : styles.toggleThumbOff,
                    ]}
                  />
                </View>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {/* Pending Verification Banner */}
          {dash && !isApproved && (
            <Pressable
              style={({ pressed }) => [styles.pendingBanner, pressed && styles.cardPressed]}
              onPress={() => router.push('/(auth)/onboarding')}
            >
              <View style={styles.pendingIconWrap}>
                <MaterialCommunityIcons name="shield-account" size={28} color={COLORS.primary} />
                <View style={styles.pendingClockBadge}>
                  <Ionicons name="time" size={11} color={COLORS.primary} />
                </View>
              </View>

              <View style={{ flex: 1 }}>
                <View style={styles.pendingTitleRow}>
                  <Text style={styles.pendingTitle}>Verification Status:</Text>
                  <View style={styles.pendingPill}>
                    <Text style={styles.pendingPillText}>
                      {formatVerificationLabel(dash.profile.verificationStatus)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.pendingDesc}>
                  Your profile is awaiting Admin verification. You will start receiving bookings
                  automatically once approved.
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
            </Pressable>
          )}

          {/* Promo / Opportunity Carousel Card */}
          <View
            style={styles.bannerWrap}
            onLayout={(e) => {
              const w = Math.round(e.nativeEvent.layout.width);
              if (w > 0 && w !== bannerWidth) setBannerWidth(w);
            }}
          >
            <View style={styles.promoCardShell}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={handleBannerScroll}
                scrollEventThrottle={16}
                decelerationRate="fast"
              >
                {PROMO_SLIDES.map((slide) => (
                  <View
                    key={slide.key}
                    style={[
                      styles.promoSlide,
                      { width: bannerWidth > 0 ? bannerWidth : 340 },
                    ]}
                  >
                    {slide.fullBleed ? (
                      <Image
                        source={slide.image}
                        style={styles.promoBgRight}
                        resizeMode="contain"
                      />
                    ) : (
                      <Image
                        source={slide.image}
                        style={styles.promoThumbRight}
                        resizeMode="contain"
                      />
                    )}

                    <View style={styles.promoCopy}>
                      <Text style={styles.promoTitle}>
                        {slide.titleLine1}
                        {'\n'}
                        {slide.titlePrefix ? (
                          <Text style={styles.promoTitleDark}>{slide.titlePrefix}</Text>
                        ) : null}
                        <Text style={styles.promoTitleHighlight}>{slide.titleHighlight}</Text>
                      </Text>
                      <Text style={styles.promoSub}>{slide.subtitle}</Text>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>

            <View style={styles.dotsRow}>
              {PROMO_SLIDES.map((slide, idx) => (
                <View
                  key={slide.key}
                  style={[styles.dot, idx === activeSlide && styles.dotActive]}
                />
              ))}
            </View>
          </View>

          {/* Live New Booking Request Alert Card */}
          {newRequestsCount > 0 && (
            <Pressable
              style={({ pressed }) => [styles.newOrderCard, pressed && styles.cardPressed]}
              onPress={() => router.push('/(tabs)/bookings')}
            >
              <View style={styles.newOrderIconWrap}>
                <Ionicons name="flash" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.newOrderTitle}>
                  {newRequestsCount} New Booking Request{newRequestsCount > 1 ? 's' : ''}!
                </Text>
                <Text style={styles.newOrderSub}>
                  Tap to review order details and accept trip.
                </Text>
              </View>
              <View style={styles.newOrderCta}>
                <Text style={styles.newOrderCtaText}>View</Text>
                <Ionicons name="arrow-forward" size={13} color="#FFFFFF" />
              </View>
            </Pressable>
          )}

          {/* Unified 6-Card Metric Container (3x2 grid inside single white card with thin brand border) */}
          <View style={styles.unifiedMetricsCard}>
            <View style={styles.metricGridRow}>
              <Pressable
                style={({ pressed }) => [styles.metricCell, pressed && styles.metricCellPressed]}
                onPress={() => router.push('/(tabs)/wallet')}
              >
                <View style={[styles.metricIconCircle, { backgroundColor: '#E6F8F6' }]}>
                  <Ionicons name="wallet-outline" size={20} color={COLORS.teal} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>
                    {formatCurrencyMinor(dash?.metrics.totalEarningsMinor ?? 0)}
                  </Text>
                  <Text style={styles.metricLabel} numberOfLines={1}>
                    Total Earnings
                  </Text>
                </View>
              </Pressable>

              <View style={styles.metricVDivider} />

              <Pressable
                style={({ pressed }) => [styles.metricCell, pressed && styles.metricCellPressed]}
                onPress={() => router.push('/(tabs)/bookings')}
              >
                <View style={[styles.metricIconCircle, { backgroundColor: '#EDF6FD' }]}>
                  <MaterialCommunityIcons name="truck-outline" size={22} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricValue}>{dash?.metrics.activeTrips ?? 0}</Text>
                  <Text style={styles.metricLabel} numberOfLines={1}>
                    Active Trips
                  </Text>
                </View>
              </Pressable>
            </View>

            <View style={styles.metricHDivider} />

            <View style={styles.metricGridRow}>
              <Pressable
                style={({ pressed }) => [styles.metricCell, pressed && styles.metricCellPressed]}
                onPress={() => router.push('/(tabs)/bookings')}
              >
                <View style={[styles.metricIconCircle, { backgroundColor: '#E6F8F6' }]}>
                  <Ionicons name="checkmark-circle-outline" size={21} color={COLORS.teal} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricValue}>{dash?.metrics.completedBookings ?? 0}</Text>
                  <Text style={styles.metricLabel} numberOfLines={1}>
                    Completed Trips
                  </Text>
                </View>
              </Pressable>

              <View style={styles.metricVDivider} />

              <Pressable
                style={({ pressed }) => [styles.metricCell, pressed && styles.metricCellPressed]}
                onPress={() => router.push('/(tabs)/bookings')}
              >
                <View style={[styles.metricIconCircle, { backgroundColor: '#FEF2F2' }]}>
                  <MaterialCommunityIcons name="calendar-check-outline" size={20} color={COLORS.danger} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricValue}>{dash?.metrics.todayBookings ?? 0}</Text>
                  <Text style={styles.metricLabel} numberOfLines={1}>
                    Today&apos;s Bookings
                  </Text>
                </View>
              </Pressable>
            </View>

            <View style={styles.metricHDivider} />

            <View style={styles.metricGridRow}>
              <Pressable
                style={({ pressed }) => [styles.metricCell, pressed && styles.metricCellPressed]}
                onPress={() => router.push('/(tabs)/bookings')}
              >
                <View style={[styles.metricIconCircle, { backgroundColor: '#EDF6FD' }]}>
                  <Ionicons name="flash-outline" size={20} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricValue}>{newRequestsCount}</Text>
                  <Text style={styles.metricLabel} numberOfLines={1}>
                    New Requests
                  </Text>
                </View>
              </Pressable>

              <View style={styles.metricVDivider} />

              <Pressable
                style={({ pressed }) => [styles.metricCell, pressed && styles.metricCellPressed]}
                onPress={() => router.push('/(tabs)/fleet')}
              >
                <View style={[styles.metricIconCircle, { backgroundColor: '#E6F8F6' }]}>
                  <Ionicons name="calendar-outline" size={20} color={COLORS.teal} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricValue}>{dash?.metrics.scheduledBookings ?? 0}</Text>
                  <Text style={styles.metricLabel} numberOfLines={1}>
                    Scheduled
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {/* Supplier Wallet Card */}
          <View style={styles.walletCard}>
            <View style={styles.walletAccentCircle} />
            <View style={styles.walletInfo}>
              <Text style={styles.walletLabel}>Supplier Wallet</Text>
              <Text style={styles.walletAmount} numberOfLines={1} adjustsFontSizeToFit>
                {formatCurrencyMinor(dash?.wallet.availableBalanceMinor ?? 0)}
              </Text>
              <Text style={styles.walletSub}>Available for Withdrawal</Text>
            </View>

            <View style={styles.walletDivider} />

            <Image
              source={require('../../assets/home-wallet-3d.jpg')}
              style={styles.walletArt}
              resizeMode="contain"
            />

            <Pressable
              style={({ pressed }) => [styles.withdrawBtn, pressed && styles.cardPressed]}
              onPress={() => router.push('/(tabs)/wallet')}
            >
              <Text style={styles.withdrawText}>Wallet &amp; Payouts</Text>
              <Ionicons name="chevron-forward" size={13} color={COLORS.navy} />
            </Pressable>
          </View>

          {/* Quick Actions */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
          </View>

          <View style={styles.quickRow}>
            {quickActions.map((item) => (
              <Pressable
                key={item.label}
                style={({ pressed }) => [styles.quickItem, pressed && styles.cardPressed]}
                onPress={() => router.push(item.route)}
              >
                <View style={[styles.quickIconWrap, { backgroundColor: item.bg }]}>
                  {item.kind === 'tanker' && (
                    <View>
                      <MaterialCommunityIcons name="tanker-truck" size={26} color={COLORS.primary} />
                      <View style={styles.quickPlusDot}>
                        <Ionicons name="add" size={10} color={COLORS.surface} />
                      </View>
                    </View>
                  )}
                  {item.kind === 'driver' && (
                    <MaterialCommunityIcons name="account-tie-outline" size={26} color={COLORS.teal} />
                  )}
                  {item.kind === 'bookings' && (
                    <MaterialCommunityIcons name="calendar-text-outline" size={25} color={COLORS.primary} />
                  )}
                  {item.kind === 'wallet' && (
                    <Ionicons name="wallet-outline" size={25} color={COLORS.teal} />
                  )}
                </View>
                <Text style={styles.quickLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Notifications Bottom Popup Sheet */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNotifOpen(false)}
      >
        <Pressable
          style={styles.notifOverlay}
          onPress={() => setNotifOpen(false)}
        >
          <Pressable style={styles.notifSheet} onPress={() => {}}>
            <View style={styles.notifHandle} />
            <View style={styles.notifHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.notifTitle}>Notifications</Text>
                <Text style={styles.notifSub} numberOfLines={1}>
                  Updates for {ownerName}
                </Text>
              </View>
              <Pressable
                onPress={() => setNotifOpen(false)}
                hitSlop={10}
                style={styles.notifCloseBtn}
              >
                <Ionicons name="close" size={20} color={COLORS.navy} />
              </Pressable>
            </View>

            <ScrollView style={styles.notifList} showsVerticalScrollIndicator={false}>
              {dash && !isApproved ? (
                <Pressable
                  style={styles.notifItem}
                  onPress={() => {
                    setNotifOpen(false);
                    router.push('/(auth)/onboarding');
                  }}
                >
                  <View style={[styles.notifIconCircle, { backgroundColor: '#EDF6FD' }]}>
                    <Ionicons name="shield-checkmark-outline" size={20} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.notifItemTitle}>KYC Verification Pending</Text>
                    <Text style={styles.notifItemDesc}>
                      Status: {formatVerificationLabel(dash.profile.verificationStatus)}. You will receive bookings once approved.
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
                </Pressable>
              ) : null}

              {newRequestsCount > 0 ? (
                <Pressable
                  style={[styles.notifItem, { borderColor: COLORS.primary, backgroundColor: '#EDF6FD' }]}
                  onPress={() => {
                    setNotifOpen(false);
                    router.push('/(tabs)/bookings');
                  }}
                >
                  <View style={[styles.notifIconCircle, { backgroundColor: COLORS.primary }]}>
                    <Ionicons name="flash" size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.notifItemTitle}>
                      {newRequestsCount} New Booking Request{newRequestsCount > 1 ? 's' : ''}
                    </Text>
                    <Text style={styles.notifItemDesc}>
                      Open Bookings tab to review and accept.
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.primary} />
                </Pressable>
              ) : null}

              {(dash?.metrics.activeTrips ?? 0) > 0 ? (
                <Pressable
                  style={styles.notifItem}
                  onPress={() => {
                    setNotifOpen(false);
                    router.push('/(tabs)/bookings');
                  }}
                >
                  <View style={[styles.notifIconCircle, { backgroundColor: '#E6F8F6' }]}>
                    <MaterialCommunityIcons name="truck-fast-outline" size={20} color={COLORS.teal} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.notifItemTitle}>
                      {dash?.metrics.activeTrips} Active Trip{(dash?.metrics.activeTrips ?? 0) > 1 ? 's' : ''}
                    </Text>
                    <Text style={styles.notifItemDesc}>
                      Track ongoing water tanker deliveries.
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
                </Pressable>
              ) : null}

              {(dash?.metrics.scheduledBookings ?? 0) > 0 ? (
                <Pressable
                  style={styles.notifItem}
                  onPress={() => {
                    setNotifOpen(false);
                    router.push('/(tabs)/fleet');
                  }}
                >
                  <View style={[styles.notifIconCircle, { backgroundColor: '#EDF6FD' }]}>
                    <Ionicons name="calendar-outline" size={19} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.notifItemTitle}>
                      {dash?.metrics.scheduledBookings} Scheduled Booking{(dash?.metrics.scheduledBookings ?? 0) > 1 ? 's' : ''}
                    </Text>
                    <Text style={styles.notifItemDesc}>
                      Check your fleet availability and schedule.
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
                </Pressable>
              ) : null}

              {(!dash || isApproved) &&
              newRequestsCount === 0 &&
              (dash?.metrics.activeTrips ?? 0) === 0 &&
              (dash?.metrics.scheduledBookings ?? 0) === 0 ? (
                <View style={styles.notifEmpty}>
                  <View style={[styles.notifIconCircle, { backgroundColor: '#E6F8F6', width: 52, height: 52, borderRadius: 26 }]}>
                    <Ionicons name="checkmark-done" size={24} color={COLORS.teal} />
                  </View>
                  <Text style={styles.notifEmptyTitle}>You&apos;re all caught up!</Text>
                  <Text style={styles.notifEmptyDesc}>
                    New booking requests and account alerts will appear here.
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
  },
  android: {
    elevation: 2,
  },
  default: {
    boxShadow: '0px 4px 14px rgba(18, 52, 86, 0.06)',
  },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 42 },
  cardPressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  errorRoot: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: COLORS.background },
  errorDesc: { fontSize: 13, color: COLORS.muted, marginBottom: 14 },
  onboardOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    backgroundColor: 'rgba(18, 52, 86, 0.42)',
  },
  onboardModalCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: COLORS.surface,
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 38,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  onboardModalWave: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: 36,
    opacity: 0.9,
  },
  onboardCloseBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  onboardBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  onboardLogoMark: {
    width: 36,
    height: 40,
  },
  onboardWordmark: {
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.4,
    lineHeight: 24,
  },
  onboardPartnerPill: {
    marginTop: 2,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 13,
    paddingVertical: 1.5,
    borderRadius: 999,
  },
  onboardPartnerText: {
    color: COLORS.surface,
    fontSize: 11.5,
    fontWeight: '700',
  },
  onboardHeroImg: {
    width: '100%',
    height: 148,
    marginVertical: 4,
  },
  onboardTitle: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '900',
    color: COLORS.navy,
    textAlign: 'center',
    marginTop: 4,
  },
  onboardDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  onboardStepsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 20,
  },
  onboardStepTile: {
    flex: 1,
    backgroundColor: COLORS.sand,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  onboardStepLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
    color: COLORS.navy,
    textAlign: 'center',
  },
  onboardStepDivider: {
    width: 10,
    height: 1.5,
    backgroundColor: COLORS.border,
  },
  onboardCta: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    zIndex: 2,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
  onboardCtaText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.surface,
  },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.navy, marginBottom: 6 },

  /* Header */
  headerOuter: {
    backgroundColor: COLORS.navy,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    position: 'relative',
  },
  headerGlowLeft: {
    position: 'absolute',
    top: -40,
    left: -30,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(8, 120, 201, 0.24)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -60,
    right: -20,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(0, 159, 154, 0.22)',
  },
  headerInner: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(37, 188, 235, 0.45)',
  },
  logo: { width: 25, height: 25 },
  brandTextBlock: { alignItems: 'flex-start', gap: 2 },
  brandTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.surface,
    letterSpacing: -0.3,
    lineHeight: 22,
  },
  brandTitleAccent: { color: COLORS.aqua },
  partnerBadge: {
    backgroundColor: COLORS.teal,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
  },
  partnerBadgeText: {
    fontSize: 10.5,
    color: COLORS.surface,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  headerIcons: { flexDirection: 'row', gap: 10 },
  iconGlass: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.13)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
    borderWidth: 1.5,
    borderColor: COLORS.navy,
  },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  avatarRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.aqua,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
    backgroundColor: 'rgba(8, 120, 201, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '800', color: COLORS.surface },
  partnerMeta: { flex: 1, gap: 4 },
  partnerName: { fontSize: 17, fontWeight: '800', color: COLORS.surface },
  idPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.13)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: '100%',
  },
  idPillText: { fontSize: 11, color: COLORS.sand, fontWeight: '600' },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.13)',
    paddingLeft: 10,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: 999,
  },
  onlinePillBusy: { opacity: 0.7 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  onlineText: { fontSize: 12.5, fontWeight: '700', color: COLORS.surface },
  toggleTrack: {
    width: 40,
    height: 22,
    borderRadius: 11,
    padding: 2,
    justifyContent: 'center',
  },
  toggleTrackOn: { backgroundColor: COLORS.teal, alignItems: 'flex-end' },
  toggleTrackOff: { backgroundColor: COLORS.muted, alignItems: 'flex-start' },
  toggleThumb: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.surface,
  },
  toggleThumbOn: {},
  toggleThumbOff: {},

  /* Body */
  body: { paddingHorizontal: 16, paddingTop: 14, gap: 14 },

  /* Verification Status Banner */
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
    ...cardShadow,
  },
  pendingIconWrap: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pendingClockBadge: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pendingTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  pendingTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.navy },
  pendingPill: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pendingPillText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  pendingDesc: { fontSize: 11.5, color: COLORS.muted, lineHeight: 16.5 },

  /* Promo Carousel */
  bannerWrap: { gap: 8 },
  promoCardShell: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  promoSlide: {
    height: 124,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  promoBgRight: {
    position: 'absolute',
    right: -12,
    bottom: 0,
    top: 0,
    width: '66%',
    height: '100%',
  },
  promoThumbRight: {
    position: 'absolute',
    right: 6,
    top: 10,
    bottom: 10,
    width: '44%',
    height: 104,
  },
  promoCopy: {
    width: '56%',
    paddingLeft: 16,
    paddingRight: 4,
    gap: 5,
    zIndex: 2,
  },
  promoTitle: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: -0.2,
  },
  promoTitleDark: { color: COLORS.navy },
  promoTitleHighlight: { color: COLORS.primary },
  promoSub: {
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.muted,
    fontWeight: '500',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    width: 18,
    backgroundColor: COLORS.navy,
  },

  /* 2x2 KPI Grid */
  kpiRows: { gap: 10 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 14,
    borderWidth: 1,
  },
  kpiIconBox: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.navy,
    lineHeight: 22,
  },
  kpiLabel: {
    fontSize: 11.5,
    color: COLORS.muted,
    fontWeight: '600',
    marginTop: 2,
  },

  /* Active Trips & Scheduled Split Row */
  splitRow: { flexDirection: 'row', gap: 10 },
  splitCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...cardShadow,
  },
  splitIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitTitle: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
  splitValue: { fontSize: 21, fontWeight: '900', color: COLORS.navy, lineHeight: 25, marginTop: 1 },
  splitHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  splitHint: { fontSize: 10.5, color: COLORS.muted, fontWeight: '600', flexShrink: 1 },

  /* Supplier Wallet Card */
  walletCard: {
    backgroundColor: COLORS.navy,
    borderRadius: 20,
    paddingLeft: 15,
    paddingRight: 11,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: COLORS.navy,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.22,
        shadowRadius: 14,
      },
      android: {
        elevation: 6,
      },
      default: {
        boxShadow: '0px 8px 20px rgba(18, 52, 86, 0.24)',
      },
    }),
  },
  walletAccentCircle: {
    position: 'absolute',
    left: -28,
    bottom: -42,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(0, 159, 154, 0.22)',
  },
  walletInfo: { flex: 1, minWidth: 102, zIndex: 2 },
  walletLabel: { fontSize: 12, color: COLORS.sand, fontWeight: '700' },
  walletAmount: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.surface,
    marginTop: 2,
    letterSpacing: -0.3,
  },
  walletSub: { fontSize: 10, color: COLORS.aqua, marginTop: 2, fontWeight: '500' },
  walletDivider: {
    width: 1,
    height: 48,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  walletArt: {
    width: 58,
    height: 58,
  },
  withdrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 999,
    zIndex: 2,
  },
  withdrawText: { fontSize: 10.5, fontWeight: '800', color: COLORS.navy },

  /* Quick Actions */
  sectionHeader: { marginTop: 2 },
  sectionTitle: { fontSize: 17, fontWeight: '900', color: COLORS.navy },
  quickRow: {
    flexDirection: 'row',
    gap: 9,
  },
  quickItem: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#C9DFEE',
    gap: 7,
    ...cardShadow,
  },
  quickIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickPlusDot: {
    position: 'absolute',
    right: -3,
    bottom: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.teal,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  quickLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navy,
    textAlign: 'center',
  },

  /* Live New Order Card */
  newOrderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EDF6FD',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 13,
    ...cardShadow,
  },
  newOrderIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newOrderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.navy,
  },
  newOrderSub: {
    fontSize: 11.5,
    color: COLORS.muted,
    marginTop: 1,
  },
  newOrderCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  newOrderCtaText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  /* Unified 6-Card Metric Container */
  unifiedMetricsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#C2DDF0',
    overflow: 'hidden',
    ...cardShadow,
  },
  metricGridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  metricCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 14,
  },
  metricCellPressed: {
    backgroundColor: '#F6FAFE',
  },
  metricIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: -0.3,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 1,
  },
  metricVDivider: {
    width: 1,
    backgroundColor: '#E6F0F7',
  },
  metricHDivider: {
    height: 1,
    backgroundColor: '#E6F0F7',
  },

  /* Notifications Bottom Popup */
  notifOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.42)',
    justifyContent: 'flex-end',
  },
  notifSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#C2DDF0',
    maxHeight: '65%',
    paddingBottom: 24,
  },
  notifHandle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  notifHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E6F0F7',
  },
  notifTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.navy,
  },
  notifSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 1,
  },
  notifCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EDF6FD',
    borderWidth: 1,
    borderColor: '#C9DFEE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifList: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  notifItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#C9DFEE',
    borderRadius: 14,
    padding: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  notifIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifItemTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  notifItemDesc: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  notifEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
    gap: 8,
  },
  notifEmptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
  },
  notifEmptyDesc: {
    fontSize: 12.5,
    color: COLORS.muted,
    textAlign: 'center',
    maxWidth: 260,
  },
});


