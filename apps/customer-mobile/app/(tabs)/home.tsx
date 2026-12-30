import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { customerApi, customerHttpClient } from '../../src/services/api';
import { reverseGeocodePlace } from '../../src/services/geocoding';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { CustomerLoginSheet } from '../../src/components/CustomerLoginSheet';
import { COLORS } from '../../src/theme/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const BANNER_WIDTH = Math.min(SCREEN_WIDTH - 48, 420);
const REC_CARD_WIDTH = Math.min(SCREEN_WIDTH - 68, 360);

const SOCIETY_ICON_BY_KEY: Record<string, keyof typeof Ionicons.glyphMap> = {
  repeat: 'repeat-outline',
  layers: 'layers-outline',
  file: 'document-text-outline',
  sun: 'sunny-outline',
  shield: 'shield-checkmark-outline',
  headphones: 'headset-outline',
};

function formatRelTime(iso?: string): string {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

function SwipeableHomeNotifCard({
  children,
  onSwipeDelete,
}: {
  children: React.ReactNode;
  onSwipeDelete: () => void;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gs) => Math.abs(gs.dx) > 12 && Math.abs(gs.dy) < 15,
      onPanResponderMove: (_evt, gs) => translateX.setValue(gs.dx),
      onPanResponderRelease: (_evt, gs) => {
        if (Math.abs(gs.dx) > 85) {
          Animated.timing(translateX, {
            toValue: gs.dx > 0 ? 320 : -320,
            duration: 160,
            useNativeDriver: true,
          }).start(() => onSwipeDelete());
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;
  return (
    <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
      {children}
    </Animated.View>
  );
}

function DynamicBannerImage({ uri }: { uri: string }) {
  const [ratio, setRatio] = useState(16 / 9);
  return (
    <Image
      source={{ uri }}
      style={{ width: '100%', aspectRatio: ratio, borderRadius: 19 }}
      resizeMode="cover"
      onLoad={(e) => {
        const src = e.nativeEvent?.source;
        if (src?.width && src?.height) {
          const natural = src.width / src.height;
          setRatio(Math.min(Math.max(natural, 1.25), 2.8));
        }
      }}
    />
  );
}

export default function CustomerHomeScreen() {
  const router = useRouter();
  const homeParams = useLocalSearchParams<{
    addrCity?: string;
    addrLabel?: string;
    serviceable?: string;
  }>();
  const user = useCustomerAuthStore((s) => s.user);
  const [selectedSize, setSelectedSize] = useState<number>(6000);
  const [cityIndex, setCityIndex] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [filterCapacity, setFilterCapacity] = useState<number | null>(null);
  const [filterDeliveryTime, setFilterDeliveryTime] = useState<'ALL' | 'EXPRESS' | 'SCHEDULED'>('ALL');
  const [sortOrder, setSortOrder] = useState<'DEFAULT' | 'LOW_TO_HIGH' | 'HIGH_TO_LOW'>('DEFAULT');
  const [freeDeliveryOnly, setFreeDeliveryOnly] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [notifSelectMode, setNotifSelectMode] = useState(false);
  const [selectedNotifIds, setSelectedNotifIds] = useState<string[]>([]);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [deviceAreaLabel, setDeviceAreaLabel] = useState<string | null>(null);
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [deviceCoords, setDeviceCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [detectedCityName, setDetectedCityName] = useState('');
  const [unserviceableModalOpen, setUnserviceableModalOpen] = useState(false);
  const [cityServiceable, setCityServiceable] = useState(true);
  const serviceabilityCheckedRef = useRef(false);

  const requireAuth = (action: () => void) => {
    if (user || useCustomerAuthStore.getState().user) {
      action();
      return;
    }
    setPendingAction(() => action);
    setLoginPromptOpen(true);
  };

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        setDeviceCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude });
        const place = await reverseGeocodePlace(loc.coords.longitude, loc.coords.latitude);
        if (place) {
          const label = [place.title, place.city].filter(Boolean).join(', ');
          if (label) setDeviceAreaLabel(label);
          if (place.city) setDetectedCityName(place.city);
        }
      } catch {
        // Fallback to city center
      }
    })();
  }, []);

  const { data: citiesRes, isFetched: citiesFetched } = useQuery({
    queryKey: ['mobile-public-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const { data: cmsBannersRes } = useQuery({
    queryKey: ['mobile-cms-banners'],
    queryFn: () => customerApi.cms.listPublic('BANNER'),
  });
  const cities = citiesRes?.data ?? [];
  const cmsBanners = cmsBannersRes?.data ?? [];
  const activeCity = cities[cityIndex % Math.max(1, cities.length)];

  useEffect(() => {
    if (!homeParams.addrLabel && !homeParams.addrCity) return;
    if (homeParams.addrLabel) {
      setDeviceAreaLabel(homeParams.addrLabel);
    } else {
      setDeviceAreaLabel(null);
    }
    if (homeParams.addrCity && cities.length > 0) {
      const idx = cities.findIndex(
        (c) =>
          c.name.toLowerCase().includes(homeParams.addrCity!.toLowerCase()) ||
          homeParams.addrCity!.toLowerCase().includes(c.name.toLowerCase())
      );
      if (idx >= 0) {
        setCityIndex(idx);
        setCityServiceable(true);
      }
    }
    if (homeParams.serviceable === '0') {
      if (homeParams.addrCity) setDetectedCityName(homeParams.addrCity);
      setCityServiceable(false);
      setUnserviceableModalOpen(true);
    } else if (homeParams.serviceable === '1') {
      setCityServiceable(true);
    }
  }, [homeParams.addrCity, homeParams.addrLabel, homeParams.serviceable, cities]);

  useEffect(() => {
    if (serviceabilityCheckedRef.current || !citiesFetched) return;
    if (cities.length === 0) {
      serviceabilityCheckedRef.current = true;
      setCityServiceable(false);
      setUnserviceableModalOpen(true);
      return;
    }
    if (!deviceCoords) return;
    serviceabilityCheckedRef.current = true;

    const toRad = (d: number) => (d * Math.PI) / 180;
    const calcDistKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
      const R = 6371;
      const dLat = toRad(lat2 - lat1);
      const dLng = toRad(lng2 - lng1);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    const matchIdx = cities.findIndex((c) => {
      const [cLng, cLat] = c.center?.coordinates ?? [];
      if (typeof cLat === 'number' && typeof cLng === 'number') {
        const dist = calcDistKm(deviceCoords.lat, deviceCoords.lng, cLat, cLng);
        if (dist <= (c.defaultDeliveryRadiusKm ?? 25)) return true;
      }
      if (
        detectedCityName &&
        c.name.toLowerCase().includes(detectedCityName.trim().toLowerCase())
      ) {
        return true;
      }
      return false;
    });

    if (matchIdx >= 0) {
      setCityIndex(matchIdx);
      setCityServiceable(true);
    } else {
      setCityServiceable(false);
      setUnserviceableModalOpen(true);
    }
  }, [deviceCoords, detectedCityName, cities]);

  const isCityAvailable = cities.length > 0 && cityServiceable;

  const { data: catalogRes } = useQuery({
    queryKey: ['mobile-home-catalog', activeCity?.id],
    queryFn: () => customerApi.pricing.getCatalog(activeCity?.id ? { cityId: activeCity.id } : undefined),
  });
  const { data: societyProgramRes } = useQuery({
    queryKey: ['mobile-home-society-program', activeCity?.id],
    queryFn: () => customerApi.societies.getProgram(activeCity?.id),
  });

  const dynamicTankers = catalogRes?.data?.tankers ?? [];
  const availableSizes = dynamicTankers.map((t) => ({
    key: String(t.capacityLiters),
    label: t.capacityLiters >= 1000 ? `${t.capacityLiters / 1000} KL` : `${t.capacityLiters} L`,
    sub: `${t.capacityLiters.toLocaleString('en-IN')} L`,
    liters: t.capacityLiters,
    title: t.title,
    desc: t.subtitle || t.description,
    fallbackMinor: t.fullTotalMinor,
  }));

  useEffect(() => {
    if (availableSizes.length > 0 && !availableSizes.some((s) => s.liters === selectedSize)) {
      const preferred = availableSizes.find((s) => s.liters === 6000) ?? availableSizes[0];
      setSelectedSize(preferred.liters);
    }
  }, [activeCity?.id, availableSizes.map((s) => s.liters).join(',')]);

  const { data: bookingsRes } = useQuery({
    queryKey: ['mobile-home-bookings'],
    queryFn: () => customerApi.bookings.listMine({ page: 1, limit: 3 }),
    enabled: Boolean(user),
  });

  const { data: notifRes, refetch: refetchNotifs } = useQuery({
    queryKey: ['mobile-notifications'],
    queryFn: () => customerApi.notifications.list(),
    enabled: Boolean(user),
  });
  const notifications = notifRes?.data ?? [];
  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  const { data: savedAddrRes, refetch: refetchAddresses } = useQuery({
    queryKey: ['mobile-saved-addresses'],
    queryFn: () => customerApi.customers.listAddresses(),
    enabled: Boolean(user),
  });
  const { data: homeProfileRes } = useQuery({
    queryKey: ['mobile-customer-profile'],
    queryFn: () => customerApi.customers.getProfile(),
    enabled: Boolean(user),
  });
  const homeAvatarUrl = (homeProfileRes?.data as { avatarUrl?: string | null } | undefined)?.avatarUrl;
  const savedAddresses = savedAddrRes?.data ?? [];
  const defaultAddress = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];

  const societyProgram = societyProgramRes?.data;
  const societyHighlights = societyProgram?.features?.slice(0, 4) ?? [];

  const latestBooking = bookingsRes?.data.items?.[0];

  return (
    <View style={styles.safe}>
      <View style={styles.framedWhiteCard}>
        {/* Fixed Compact Top Curved Gold Header */}
        <View style={styles.mergedHeader}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={{ gap: 6 }}>
            <View style={{ alignItems: 'center', justifyContent: 'center' }}>
              <Image
                source={require('../../assets/logo.png')}
                style={{ width: 196, height: 52 }}
                resizeMode="contain"
              />
            </View>
            <View style={styles.topBar}>
              <Pressable style={{ flex: 1, paddingRight: 8 }} onPress={() => setLocationModalOpen(true)}>
                <View style={styles.locLabelRow}>
                  <Ionicons name="location" size={12} color={COLORS.navy} />
                  <Text style={styles.locSmallLabel}>Location</Text>
                </View>
                <View style={styles.locInline}>
                  <Text style={styles.locPillText} numberOfLines={1}>
                    {deviceAreaLabel ||
                      (defaultAddress?.localityName
                        ? `${defaultAddress.localityName}, ${activeCity?.name ?? ''}`
                        : activeCity
                          ? `${activeCity.name}, ${activeCity.state}`
                          : 'Select Location')}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={COLORS.navy} />
                </View>
              </Pressable>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Pressable
                  style={styles.bellWhiteBtn}
                  onPress={() => {
                    setNotifModalOpen(true);
                    void refetchNotifs();
                  }}
                >
                  <Ionicons name="notifications-outline" size={20} color={COLORS.navy} />
                  {unreadNotifCount > 0 && <View style={styles.notifDot} />}
                </Pressable>
                <Pressable style={styles.avatarWhite} onPress={() => router.push('/(tabs)/profile')}>
                  {homeAvatarUrl ? (
                    <Image
                      source={{ uri: homeAvatarUrl }}
                      style={{ width: 34, height: 34, borderRadius: 17 }}
                    />
                  ) : (
                    <Ionicons name="person" size={18} color={COLORS.navy} />
                  )}
                </Pressable>
              </View>
            </View>

            {/* Search Pill + White Circle Filter Button */}
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Ionicons name="search" size={18} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  value={searchText}
                  onChangeText={setSearchText}
                  onSubmitEditing={() => {
                    const q = searchText.trim();
                    router.push(
                      q ? (`/booking/available?q=${encodeURIComponent(q)}` as never) : '/booking/available'
                    );
                  }}
                  placeholder="Search tankers, 3 KL, 6 KL, 10 KL..."
                  placeholderTextColor={COLORS.muted}
                  returnKeyType="search"
                />
              </View>
              <Pressable
                style={styles.filterBtnWhite}
                onPress={() => setFilterModalOpen(true)}
              >
                <Ionicons name="options-outline" size={20} color={COLORS.navy} />
                {(filterCapacity !== null ||
                  filterDeliveryTime !== 'ALL' ||
                  sortOrder !== 'DEFAULT' ||
                  freeDeliveryOnly) && <View style={styles.filterActiveDotRed} />}
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <ScrollView style={styles.page} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.bodyPad}>
          {/* Dynamic Hero Banners Carousel (from Admin Panel) */}
          {cmsBanners.length > 0 && (
            <>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                snapToInterval={BANNER_WIDTH + 12}
                decelerationRate="fast"
                style={{ marginTop: 16 }}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / (BANNER_WIDTH + 12));
                  setActiveBannerIdx(idx);
                }}
              >
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {cmsBanners
                    .map((b, i) => ({
                      id: b.id,
                      tag: "Today's Deal",
                      subtitle: b.title,
                      highlight: b.subtitle || 'Book Instantly',
                      cta: 'Book Now',
                      imageUrl: b.imageUrl,
                      idx: i,
                    }))
                    .map((banner) => (
                      <Pressable
                        key={banner.id}
                        onPress={() => router.push('/booking/new?type=INSTANT')}
                        style={[
                          styles.offerCard,
                          { width: BANNER_WIDTH },
                          banner.imageUrl
                            ? {
                                height: undefined,
                                backgroundColor: '#FFFFFF',
                                paddingHorizontal: 0,
                                paddingVertical: 0,
                                overflow: 'hidden',
                              }
                            : undefined,
                        ]}
                      >
                        {banner.imageUrl ? (
                          <DynamicBannerImage uri={banner.imageUrl} />
                        ) : (
                          <>
                            <View style={styles.offerLeft}>
                              <View style={styles.offerTagPill}>
                                <Text style={styles.offerTagText}>{banner.tag}</Text>
                              </View>
                              <Text style={styles.offerSubtitle} numberOfLines={1}>
                                {banner.subtitle}
                              </Text>
                              <Text style={styles.offerHighlight} numberOfLines={1}>
                                {banner.highlight}
                              </Text>
                              <View style={styles.claimBtn}>
                                <Text style={styles.claimBtnText}>{banner.cta}</Text>
                              </View>
                            </View>

                            <View style={styles.offerRightVisual}>
                              <Image
                                source={
                                  banner.idx % 2 === 0
                                    ? require('../../assets/spl4.png')
                                    : require('../../assets/spl3.png')
                                }
                                style={{ width: '100%', height: '100%', borderRadius: 14 }}
                                resizeMode="contain"
                              />
                            </View>
                          </>
                        )}
                      </Pressable>
                    ))}
                </View>
              </ScrollView>

              {/* Carousel Dots */}
              <View style={styles.dotsRow}>
                {cmsBanners.map((_, i) => (
                  <View key={i} style={[styles.dot, activeBannerIdx === i && styles.dotActive]} />
                ))}
              </View>
            </>
          )}
        </View>

        <View style={styles.mainWhiteSheet}>
        {/* Unified Quick Actions Container (Matches Supplier App 2x2 Grid Card) */}
        <View style={[styles.quickActionsContainer, !isCityAvailable && { opacity: 0.55 }]}>
          <View style={[styles.actionsRow, { gap: 0, borderBottomWidth: 1, borderBottomColor: '#E6EEF5' }]}>
            <Pressable
              disabled={!isCityAvailable}
              style={[styles.actionCard, { borderRightWidth: 1, borderRightColor: '#E6EEF5' }]}
              onPress={() => router.push('/booking/new?type=INSTANT')}
            >
              <View style={styles.actionIcon}>
                <Ionicons name="flash" size={20} color="#123456" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>Instant Booking</Text>
                <Text style={styles.actionSub}>Get a tanker ASAP</Text>
              </View>
            </Pressable>

            <Pressable
              disabled={!isCityAvailable}
              style={styles.actionCard}
              onPress={() => router.push('/booking/new?type=SCHEDULED')}
            >
              <View style={styles.actionIcon}>
                <Ionicons name="calendar-outline" size={20} color="#123456" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>Schedule Booking</Text>
                <Text style={styles.actionSub}>Book for later date</Text>
              </View>
            </Pressable>
          </View>

          <View style={[styles.actionsRow, { gap: 0 }]}>
            <Pressable
              disabled={!isCityAvailable}
              style={[styles.actionCard, { borderRightWidth: 1, borderRightColor: '#E6EEF5' }]}
              onPress={() => router.push('/societies')}
            >
              <View style={styles.actionIcon}>
                <Ionicons name="business-outline" size={20} color="#123456" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>Society &amp; Corporate</Text>
                <Text style={styles.actionSub}>Bulk, Hospitals &amp; Hotels</Text>
              </View>
            </Pressable>

            <Pressable
              disabled={!isCityAvailable}
              style={styles.actionCard}
              onPress={() => requireAuth(() => router.push('/quick-bid' as never))}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#FDF4D1' }]}>
                <Ionicons name="flash-outline" size={20} color="#123456" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actionTitle}>Quick Bid</Text>
                <Text style={styles.actionSub}>Offer your price</Text>
              </View>
            </Pressable>
          </View>
        </View>

        {/* 1-Tap Repeat Last Order Bar */}
        {latestBooking && isCityAvailable && (
          <Pressable
            onPress={() => {
              const cap = latestBooking.items?.[0]?.capacityLiters ?? 6000;
              router.push(`/booking/new?capacity=${cap}&type=${latestBooking.bookingType}`);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#FEF9E7',
              borderWidth: 1,
              borderColor: '#E5DDA9',
              borderRadius: 16,
              paddingHorizontal: 14,
              paddingVertical: 11,
              marginBottom: 14,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: '#E8C65B',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="refresh" size={18} color="#123456" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#123456' }} numberOfLines={1}>
                  Last Order: {(latestBooking.items?.[0]?.capacityLiters ?? 6000).toLocaleString('en-IN')} L ·{' '}
                  {formatCurrencyMinor(latestBooking.totalAmountMinor)}
                </Text>
                <Text style={{ fontSize: 11, color: '#64748B' }}>Reorder in 1 Tap</Text>
              </View>
            </View>
            <View
              style={{
                backgroundColor: '#123456',
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>Reorder →</Text>
            </View>
          </Pressable>
        )}

        {/* Popular Picks Horizontal Cards */}
        <View style={[styles.sectionHeader, { marginTop: 2 }]}>
          <Text style={styles.sectionTitle}>Popular Picks</Text>
          {dynamicTankers.length > 0 && (
            <Pressable onPress={() => router.push('/booking/available')}>
              <Text style={styles.viewAll}>View All →</Text>
            </Pressable>
          )}
        </View>

        {dynamicTankers.length === 0 ? (
          <View style={{ backgroundColor: '#F8FAFC', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, marginBottom: 16, alignItems: 'center' }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#123456' }}>
              No tankers available in your city yet
            </Text>
            <Text style={{ fontSize: 12, color: '#64748B', marginTop: 4, textAlign: 'center' }}>
              Tanker options &amp; rates will appear once Admin configures your city and pricing catalog.
            </Text>
          </View>
        ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {dynamicTankers.map((t, idx) => ({
                  tag: t.badge || (idx === 0 ? 'BESTSELLER' : idx === 1 ? 'MOST BOOKED' : 'BULK SUPPLY'),
                  meta: {
                    key: String(t.capacityLiters),
                    label: `${t.capacityLiters / 1000} KL`,
                    sub: `${t.capacityLiters.toLocaleString('en-IN')} L`,
                    liters: t.capacityLiters,
                    title: t.title,
                    desc: t.subtitle || t.description,
                    fallbackMinor: t.fullTotalMinor,
                  },
                  title: t.title,
                  deliveryType: t.capacityLiters >= 10000 ? ('SCHEDULED' as const) : ('EXPRESS' as const),
                  freeDelivery: t.deliveryChargeMinor === 0,
                  imageUrl: t.imageUrl || undefined,
                  priceMinor: t.fullTotalMinor,
                  eta: t.deliveryTimeLabel,
                }))
              .filter((p) => (filterCapacity ? p.meta.liters === filterCapacity : true))
              .filter((p) => (filterDeliveryTime === 'ALL' ? true : p.deliveryType === filterDeliveryTime))
              .filter((p) => (freeDeliveryOnly ? p.freeDelivery : true))
              .filter((p) =>
                searchText.trim()
                  ? `${p.title} ${p.meta.desc}`.toLowerCase().includes(searchText.trim().toLowerCase())
                  : true
              )
              .sort((a, b) =>
                sortOrder === 'LOW_TO_HIGH'
                  ? a.priceMinor - b.priceMinor
                  : sortOrder === 'HIGH_TO_LOW'
                    ? b.priceMinor - a.priceMinor
                    : 0
              )
              .map((pick) => (
              <View key={pick.title + pick.tag} style={styles.pickCard}>
                <View style={[styles.pickTopVisual, { backgroundColor: '#FFFFFF', padding: pick.imageUrl ? 0 : 4, overflow: 'hidden' }]}>
                  <Image
                    source={pick.imageUrl ? { uri: pick.imageUrl } : require('../../assets/spl1 copy.png')}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode={pick.imageUrl ? 'cover' : 'contain'}
                  />
                  <View style={styles.pickTag}>
                    <Text style={styles.pickTagText}>{pick.tag}</Text>
                  </View>
                </View>
                <View style={styles.pickBody}>
                  <Text style={styles.pickTitle} numberOfLines={1}>
                    {pick.title}
                  </Text>
                  <Text style={styles.pickDesc} numberOfLines={2}>
                    {pick.meta.desc} · {pick.eta}
                  </Text>
                  <View style={styles.pickFooter}>
                    <Text style={styles.pickPrice}>
                      {formatCurrencyMinor(pick.priceMinor).replace(/\.00$/, '')}
                    </Text>
                    <Pressable
                      style={styles.pickBookBtn}
                      onPress={() =>
                        router.push(
                          `/booking/new?type=INSTANT&capacity=${pick.meta.liters}`
                        )
                      }
                    >
                      <Text style={styles.pickBookText}>Book Now</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
        )}

        {/* Best Plans for Society, Corporate & Hospitals (Dynamic from Admin Society Plan Packages) */}
        {(societyProgram?.packages ?? []).filter((p) => p.isActive !== false).length > 0 && (
        <>
        <View style={[styles.sectionHeader, { marginTop: 6 }]}>
          <Text style={styles.sectionTitle}>Best Plans for Society &amp; Corporate</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}
        >
          {(societyProgram?.packages ?? [])
            .filter((p) => p.isActive !== false)
            .map((pkg) => {
              const matchedTanker =
                dynamicTankers.find((t) => t.capacityLiters === pkg.capacityLiters) ??
                dynamicTankers[0];
              const unitMinor = matchedTanker?.fullTotalMinor ?? 0;
              const discountedUnitMinor = Math.round(
                unitMinor * (1 - (pkg.discountPercent ?? 0) / 100)
              );
              const weeklyMinor =
                discountedUnitMinor * (pkg.deliveriesPerWeek || 1) * (pkg.tankersPerDelivery || 1);
              return {
                tag: pkg.badge || pkg.code,
                title: pkg.name,
                sub: pkg.description || `${pkg.recommendedFor} • ${pkg.discountPercent}% OFF`,
                price:
                  weeklyMinor > 0
                    ? `${formatCurrencyMinor(weeklyMinor).replace(/\.00$/, '')}/wk`
                    : `${pkg.discountPercent}% OFF`,
                cap: pkg.capacityLiters,
                route: '/societies' as const,
              };
            })
            .map((combo, idx) => (
            <Pressable
              key={idx}
              style={{
                width: 224,
                backgroundColor: '#FFFFFF',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#D9E8EF',
                padding: 14,
                justifyContent: 'space-between',
              }}
              onPress={() => router.push(combo.route as never)}
            >
              <View>
                <View style={{ alignSelf: 'flex-start', backgroundColor: '#D8F5F0', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginBottom: 8 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#009F9A' }}>{combo.tag}</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#123456' }} numberOfLines={1}>{combo.title}</Text>
                <Text style={{ fontSize: 12, color: '#64748B', marginTop: 4 }} numberOfLines={2}>{combo.sub}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#123456' }}>{combo.price}</Text>
                <View style={{ backgroundColor: '#123456', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Book Now</Text>
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>
        </>
        )}

        {/* Built for Facility Managers & Housing Societies (Dynamic from Admin DB) */}
        <View style={styles.societyCard}>
          <View style={styles.societyPill}>
            <Ionicons name="business-outline" size={13} color={COLORS.primary} />
            <Text style={styles.societyPillText}>
              {societyProgram?.heroBadge || 'Apartments & Gated Communities'}
            </Text>
          </View>
          <Text style={styles.societyHeading}>
            {societyProgram?.heroTitle || 'Built for facility managers & societies'}
          </Text>
          <Text style={styles.societyLead}>
            {societyProgram?.heroSubtitle ||
              'Reliable bulk water supply with verified tankers, scheduled slots, gate OTP security, and clean monthly billing.'}
          </Text>

          <View style={styles.societyGrid}>
            {societyHighlights.map((feat) => (
              <View key={feat.title} style={styles.societyFeatItem}>
                <View style={styles.societyFeatIcon}>
                  <Ionicons
                    name={SOCIETY_ICON_BY_KEY[feat.icon] || 'shield-checkmark-outline'}
                    size={15}
                    color={COLORS.primary}
                  />
                </View>
                <Text style={styles.societyFeatTitle}>{feat.title}</Text>
              </View>
            ))}
          </View>

          <Pressable style={styles.societyCtaBtn} onPress={() => router.push('/societies')}>
            <Text style={styles.societyCtaText}>Bulk Booking for Society, Hostels &amp; Corporate →</Text>
          </Pressable>
        </View>

        {latestBooking && (
          <Pressable
            style={styles.activeOrderBar}
            onPress={() => router.push(`/booking/${latestBooking.id}`)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.activeOrderLabel}>Active Order #{latestBooking.bookingCode}</Text>
              <Text style={styles.activeOrderSub}>{latestBooking.status.replace(/_/g, ' ')}</Text>
            </View>
            <Text style={styles.activeOrderCta}>View Booking →</Text>
          </Pressable>
        )}
        </View>
      </ScrollView>
      </View>

      {/* Center Filter & Sort Modal */}
      <Modal
        visible={filterModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <View style={styles.filterBackdrop}>
          <View style={styles.filterCard}>
            <View style={styles.filterHead}>
              <Text style={styles.filterTitle}>Filter &amp; Sort Tankers</Text>
              <Pressable onPress={() => setFilterModalOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            <Text style={styles.filterLabel}>Tanker Size</Text>
            <View style={styles.filterChipRow}>
              <Pressable
                style={[styles.filterChip, filterCapacity === null && styles.filterChipActive]}
                onPress={() => setFilterCapacity(null)}
              >
                <Text style={[styles.filterChipTxt, filterCapacity === null && { color: '#FFFFFF' }]}>
                  All
                </Text>
              </Pressable>
              {availableSizes.map((s) => (
                <Pressable
                  key={s.liters}
                  style={[styles.filterChip, filterCapacity === s.liters && styles.filterChipActive]}
                  onPress={() => setFilterCapacity(s.liters)}
                >
                  <Text
                    style={[
                      styles.filterChipTxt,
                      filterCapacity === s.liters && { color: '#FFFFFF' },
                    ]}
                  >
                    {s.sub}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.filterLabel}>Delivery Time</Text>
            <View style={styles.filterChipRow}>
              {(
                [
                  { k: 'ALL', l: 'Any Time' },
                  { k: 'EXPRESS', l: 'Express (30-45m)' },
                  { k: 'SCHEDULED', l: 'Scheduled Slot' },
                ] as const
              ).map((t) => (
                <Pressable
                  key={t.k}
                  style={[styles.filterChip, filterDeliveryTime === t.k && styles.filterChipActive]}
                  onPress={() => setFilterDeliveryTime(t.k)}
                >
                  <Text
                    style={[
                      styles.filterChipTxt,
                      filterDeliveryTime === t.k && { color: '#FFFFFF' },
                    ]}
                  >
                    {t.l}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.filterLabel}>Sort by Price</Text>
            <View style={styles.filterChipRow}>
              {(
                [
                  { k: 'DEFAULT', l: 'Default' },
                  { k: 'LOW_TO_HIGH', l: 'Low to High' },
                  { k: 'HIGH_TO_LOW', l: 'High to Low' },
                ] as const
              ).map((s) => (
                <Pressable
                  key={s.k}
                  style={[styles.filterChip, sortOrder === s.k && styles.filterChipActive]}
                  onPress={() => setSortOrder(s.k)}
                >
                  <Text style={[styles.filterChipTxt, sortOrder === s.k && { color: '#FFFFFF' }]}>
                    {s.l}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Pressable
              style={styles.freeDeliveryToggle}
              onPress={() => setFreeDeliveryOnly((v) => !v)}
            >
              <Ionicons
                name={freeDeliveryOnly ? 'checkbox' : 'square-outline'}
                size={20}
                color={COLORS.primary}
              />
              <Text style={styles.freeDeliveryTxt}>Free Delivery / Zero Distance Fee Only</Text>
            </Pressable>

            <View style={styles.filterActions}>
              <Pressable
                style={styles.filterResetBtn}
                onPress={() => {
                  setFilterCapacity(null);
                  setFilterDeliveryTime('ALL');
                  setSortOrder('DEFAULT');
                  setFreeDeliveryOnly(false);
                }}
              >
                <Text style={styles.filterResetTxt}>Reset</Text>
              </Pressable>
              <Pressable
                style={styles.filterApplyBtn}
                onPress={() => {
                  setFilterModalOpen(false);
                  const qp: string[] = [];
                  if (filterCapacity) qp.push(`capacity=${filterCapacity}`);
                  if (filterDeliveryTime === 'EXPRESS') qp.push('type=INSTANT');
                  if (filterDeliveryTime === 'SCHEDULED') qp.push('type=SCHEDULED');
                  router.push(
                    (qp.length > 0 ? `/booking/available?${qp.join('&')}` : '/booking/available') as never
                  );
                }}
              >
                <Text style={styles.filterApplyTxt}>Apply Filters</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Notifications Bottom Sheet Popup (Screenshot 3 Style) */}
      <Modal
        visible={notifModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setNotifModalOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetPanel, { paddingHorizontal: 18, paddingBottom: 24 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: '#0F172A' }}>Notifications</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {unreadNotifCount > 0 && (
                  <Pressable
                    disabled={markingAllRead}
                    onPress={async () => {
                      setMarkingAllRead(true);
                      try {
                        await customerHttpClient.patch('/notifications/read-all');
                        await refetchNotifs();
                      } finally {
                        setMarkingAllRead(false);
                      }
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: '#EEF2FF',
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#4F46E5' }}>
                      {markingAllRead ? 'Marking...' : 'Mark all read'}
                    </Text>
                  </Pressable>
                )}
                <Pressable onPress={() => setNotifModalOpen(false)} hitSlop={8}>
                  <Ionicons name="close" size={22} color="#334155" />
                </Pressable>
              </View>
            </View>

            {/* All / Unread Filter Pills */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Pressable
                onPress={() => setNotifFilter('ALL')}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: notifFilter === 'ALL' ? '#E2E8F0' : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: notifFilter === 'ALL' ? '#CBD5E1' : '#E2E8F0',
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0F172A' }}>All</Text>
              </Pressable>
              <Pressable
                onPress={() => setNotifFilter('UNREAD')}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: notifFilter === 'UNREAD' ? '#E2E8F0' : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: notifFilter === 'UNREAD' ? '#CBD5E1' : '#E2E8F0',
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#334155' }}>
                  Unread ({unreadNotifCount})
                </Text>
              </Pressable>
              {notifications.length > 0 && (
                <Pressable
                  onPress={() => {
                    setNotifSelectMode((p) => !p);
                    setSelectedNotifIds([]);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: notifSelectMode ? '#EEF2FF' : '#F8FAFC',
                    borderWidth: 1,
                    borderColor: notifSelectMode ? '#6366F1' : '#E2E8F0',
                  }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: notifSelectMode ? '#4338CA' : '#334155' }}>
                    {notifSelectMode ? 'Cancel' : 'Select'}
                  </Text>
                </Pressable>
              )}
            </View>

            {notifSelectMode && notifications.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <Pressable
                  onPress={() => {
                    const visible = notifFilter === 'UNREAD' ? notifications.filter((n) => !n.isRead) : notifications;
                    setSelectedNotifIds(
                      selectedNotifIds.length === visible.length ? [] : visible.map((n) => n.id)
                    );
                  }}
                  style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1F5F9' }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F172A' }}>
                    {(() => {
                      const visible = notifFilter === 'UNREAD' ? notifications.filter((n) => !n.isRead) : notifications;
                      return visible.length > 0 && selectedNotifIds.length === visible.length
                        ? 'Unselect All'
                        : 'Select All';
                    })()}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={selectedNotifIds.length === 0}
                  onPress={async () => {
                    await customerHttpClient.post('/notifications/bulk-delete', { ids: selectedNotifIds });
                    setSelectedNotifIds([]);
                    setNotifSelectMode(false);
                    await refetchNotifs();
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: selectedNotifIds.length > 0 ? '#FEE2E2' : '#F1F5F9',
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: selectedNotifIds.length > 0 ? '#DC2626' : '#94A3B8' }}>
                    Delete ({selectedNotifIds.length})
                  </Text>
                </Pressable>
              </View>
            )}

            <ScrollView style={{ maxHeight: 390 }} showsVerticalScrollIndicator={false}>
              {(() => {
                const visibleNotifs =
                  notifFilter === 'UNREAD'
                    ? notifications.filter((n) => !n.isRead)
                    : notifications;
                if (visibleNotifs.length === 0) {
                  return (
                    <Text style={[styles.emptySheetTxt, { paddingVertical: 28 }]}>
                      {notifFilter === 'UNREAD' ? 'No unread notifications.' : 'No notifications yet.'}
                    </Text>
                  );
                }
                return visibleNotifs.map((n) => {
                  const isSelected = selectedNotifIds.includes(n.id);
                  return (
                    <SwipeableHomeNotifCard
                      key={n.id}
                      onSwipeDelete={async () => {
                        await customerHttpClient.delete(`/notifications/${n.id}`);
                        void refetchNotifs();
                      }}
                    >
                      <Pressable
                        style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        paddingVertical: 12,
                        paddingHorizontal: 10,
                        borderRadius: 12,
                        backgroundColor: !n.isRead ? '#F8FAFC' : '#FFFFFF',
                        borderBottomWidth: 1,
                        borderBottomColor: '#F1F5F9',
                      }}
                      onPress={async () => {
                        if (notifSelectMode) {
                          setSelectedNotifIds((prev) =>
                            prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]
                          );
                          return;
                        }
                        if (!n.isRead) {
                          await customerApi.notifications.markRead(n.id);
                          void refetchNotifs();
                        }
                      }}
                    >
                      {notifSelectMode ? (
                        <Ionicons
                          name={isSelected ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={isSelected ? '#0F2752' : '#94A3B8'}
                        />
                      ) : (
                        <View
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 20,
                            backgroundColor: !n.isRead ? '#EEF2FF' : '#F1F5F9',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons
                            name={!n.isRead ? 'notifications' : 'notifications-outline'}
                            size={19}
                            color={!n.isRead ? '#4F46E5' : '#64748B'}
                          />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }} numberOfLines={1}>
                          {n.title}
                        </Text>
                        <Text style={{ fontSize: 12.5, color: '#475569', marginTop: 2, lineHeight: 17 }} numberOfLines={2}>
                          {n.body}
                        </Text>
                        <Text style={{ fontSize: 11, color: '#94A3B8', marginTop: 4 }}>
                          {formatRelTime((n as { createdAt?: string }).createdAt)}
                        </Text>
                      </View>
                      {!n.isRead && !notifSelectMode && (
                        <View
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: '#4F46E5',
                          }}
                        />
                      )}
                      {!notifSelectMode && (
                        <Pressable
                          onPress={async () => {
                            await customerHttpClient.delete(`/notifications/${n.id}`);
                            void refetchNotifs();
                          }}
                          hitSlop={8}
                          style={{ padding: 4 }}
                        >
                          <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                        </Pressable>
                      )}
                    </Pressable>
                    </SwipeableHomeNotifCard>
                  );
                });
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Location & Saved Addresses Bottom Sheet Popup */}
      <Modal
        visible={locationModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setLocationModalOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetPanel}>
            <View style={styles.filterHead}>
              <Text style={styles.filterTitle}>Select Delivery Location</Text>
              <Pressable onPress={() => setLocationModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.gpsActionRow, { flex: 1, marginBottom: 0, justifyContent: 'center' }]}
                onPress={async () => {
                  try {
                    const { status } = await Location.requestForegroundPermissionsAsync();
                    if (status !== 'granted') return;
                    const pos = await Location.getCurrentPositionAsync({
                      accuracy: Location.Accuracy.Balanced,
                    });
                    const place = await reverseGeocodePlace(pos.coords.longitude, pos.coords.latitude);
                    if (place) {
                      const label = [place.title, place.city].filter(Boolean).join(', ');
                      if (label) setDeviceAreaLabel(label);
                    }
                    setLocationModalOpen(false);
                  } catch {
                    // Ignore GPS error
                  }
                }}
              >
                <Ionicons name="locate" size={16} color={COLORS.primary} />
                <Text style={[styles.gpsActionTxt, { fontSize: 12 }]} numberOfLines={1}>
                  Current Location
                </Text>
              </Pressable>

              <Pressable
                style={[styles.addAddrRowBtn, { flex: 1, marginBottom: 0, justifyContent: 'center' }]}
                onPress={() => {
                  setLocationModalOpen(false);
                  router.push('/booking/new?openAddAddress=1' as never);
                }}
              >
                <Ionicons name="add-circle-outline" size={16} color={COLORS.primary} />
                <Text style={[styles.gpsActionTxt, { fontSize: 12 }]} numberOfLines={1}>
                  Add New
                </Text>
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 280, marginTop: 10 }}>
              {savedAddresses.map((addr) => (
                <View key={addr.id} style={styles.savedAddrRow}>
                  <Pressable
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                    onPress={async () => {
                      await customerApi.customers.setDefaultAddress(addr.id);
                      setDeviceAreaLabel(null);
                      void refetchAddresses();
                      setLocationModalOpen(false);
                    }}
                  >
                    <Ionicons name="home-outline" size={18} color={COLORS.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.notifTitle}>
                        {addr.contactName} ({addr.label}) {addr.isDefault ? '· Default' : ''}
                      </Text>
                      <Text style={styles.notifBody} numberOfLines={2}>
                        {[addr.houseOrFlat, addr.localityName, addr.pincode].filter(Boolean).join(', ')}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    hitSlop={8}
                    onPress={() => {
                      setLocationModalOpen(false);
                      router.push(`/booking/new?editAddressId=${addr.id}` as never);
                    }}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      backgroundColor: '#EAF4FF',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="create-outline" size={16} color={COLORS.primary} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <CustomerLoginSheet
        visible={loginPromptOpen}
        onClose={() => {
          setLoginPromptOpen(false);
          setPendingAction(null);
        }}
        onAuthenticated={() => {
          const fn = pendingAction;
          setPendingAction(null);
          fn?.();
        }}
      />

      {/* Coming Soon / Unserviceable Location Thank You Popup */}
      <Modal
        visible={unserviceableModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setUnserviceableModalOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(18, 52, 86, 0.52)',
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 20,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 380,
              backgroundColor: '#FFFFFF',
              borderRadius: 24,
              borderWidth: 1.5,
              borderColor: '#123456',
              padding: 22,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 58,
                height: 58,
                borderRadius: 29,
                backgroundColor: '#EAF4FF',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <Ionicons name="location-outline" size={28} color="#123456" />
            </View>
            <Text
              style={{
                fontSize: 18,
                fontWeight: '900',
                color: '#123456',
                textAlign: 'center',
              }}
            >
              Coming Soon to Your City!
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: '#475569',
                textAlign: 'center',
                lineHeight: 19,
                marginTop: 8,
                marginBottom: 18,
              }}
            >
              Thank you for choosing TankerSeva! Currently we are not providing service at your
              location{deviceAreaLabel || detectedCityName ? ` (${deviceAreaLabel || detectedCityName})` : ''}. We are coming soon to your city!
            </Text>
            <Pressable
              onPress={() => setUnserviceableModalOpen(false)}
              style={{
                width: '100%',
                height: 46,
                borderRadius: 14,
                backgroundColor: '#123456',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
                Explore Available Cities →
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  servicesStripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 10,
  },
  servicesStripTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  servicesViewAll: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  servicesCircleRow: { gap: 14, paddingRight: 8, paddingBottom: 4 },
  serviceCircleItem: { width: 70, alignItems: 'center', gap: 6 },
  serviceCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  serviceCircleLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navy,
    textAlign: 'center',
    lineHeight: 14,
  },
  safe: { flex: 1, backgroundColor: COLORS.background },
  framedWhiteCard: { flex: 1, backgroundColor: COLORS.background },
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingBottom: 100 },
  mainWhiteSheet: {
    backgroundColor: COLORS.background,
    paddingTop: 4,
    paddingBottom: 14,
    marginTop: 0,
  },
  mergedHeader: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 12,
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
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -60,
    right: -20,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(209, 162, 34, 0.30)',
  },
  bodyPad: { paddingHorizontal: 16, backgroundColor: COLORS.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  topLeftGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  locSmallLabel: { fontSize: 11, color: '#334155', fontWeight: '700' },
  locInline: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  locPillText: { color: COLORS.navy, fontSize: 13.5, fontWeight: '900', maxWidth: 195 },
  bellWhiteBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.text },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seeAllText: { fontSize: 12, fontWeight: '800', color: COLORS.secondary },
  offerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#E5DDA9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    height: 138,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  offerLeft: { flex: 1, alignItems: 'flex-start' },
  offerTagPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  offerTagText: { fontSize: 10, fontWeight: '700', color: COLORS.text },
  offerSubtitle: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
  offerHighlight: { fontSize: 22, fontWeight: '900', color: COLORS.primary, marginTop: 2 },
  claimBtn: {
    marginTop: 12,
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 7,
  },
  claimBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  offerRightVisual: {
    width: 124,
    height: 112,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerVisualCap: { fontSize: 10, fontWeight: '800', color: COLORS.primary, marginTop: 4 },
  notifDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.secondary,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  locationIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationLabel: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },
  locationValue: { fontSize: 14, color: COLORS.text, fontWeight: '800' },
  heroBanner: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroTitle: { fontSize: 19, fontWeight: '900', color: '#FFFFFF', lineHeight: 24 },
  heroBadgesRow: { flexDirection: 'row', gap: 12, marginTop: 14 },
  heroBadgeItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heroBadgeText: { fontSize: 10, color: COLORS.sand, fontWeight: '600', lineHeight: 13 },
  heroRightVisual: {
    width: 82,
    height: 82,
    borderRadius: 16,
    backgroundColor: 'rgba(227, 220, 210, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTankerLabel: { fontSize: 10, fontWeight: '800', color: COLORS.secondary, marginTop: 4 },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8, marginBottom: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.border },
  dotActive: { width: 18, backgroundColor: COLORS.secondary },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  viewAll: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  sizeGridRow: { flexDirection: 'row', gap: 8, width: '100%' },
  sizeScrollRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  sizeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sizeCardActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  sizeCheck: {
    position: 'absolute',
    top: -6,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeLabel: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginTop: 6 },
  sizeSub: { fontSize: 10, color: COLORS.muted, marginTop: 2, textAlign: 'center' },
  recHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  recCard: {
    width: REC_CARD_WIDTH,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.secondary,
  },
  popularBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.secondary,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 10,
  },
  popularText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  recBody: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  recVisual: {
    width: 100,
    height: 110,
    borderRadius: 16,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  recVisualCap: { fontSize: 11, fontWeight: '800', color: COLORS.primary, marginTop: 6 },
  recTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  recCap: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  recPrice: { fontSize: 22, fontWeight: '900', color: COLORS.secondary, marginTop: 4 },
  etaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.sand,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 6,
  },
  etaText: { fontSize: 11, fontWeight: '700', color: COLORS.primary },
  bookNowBtn: {
    marginTop: 10,
    backgroundColor: COLORS.secondary,
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
  },
  bookNowText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  quickActionsContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5DDA9',
    overflow: 'hidden',
    marginTop: 2,
    marginBottom: 14,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  actionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    paddingHorizontal: 12,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FDF4D1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  actionSub: { fontSize: 10, color: COLORS.muted, marginTop: 2 },
  societyCard: {
    backgroundColor: '#F2FAFD',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  societyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: COLORS.sand,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
  },
  societyPillText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  societyHeading: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  societyLead: { fontSize: 12, color: COLORS.muted, lineHeight: 18, marginTop: 4, marginBottom: 12 },
  societyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  societyFeatItem: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  societyFeatIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  societyFeatTitle: { flex: 1, fontSize: 11, fontWeight: '800', color: COLORS.text },
  societyCtaBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
  },
  societyCtaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  activeOrderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.sand,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  activeOrderLabel: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  activeOrderSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  activeOrderCta: { fontSize: 12, fontWeight: '800', color: COLORS.secondary },
  pickCard: {
    width: 182,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pickTopVisual: {
    height: 116,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    overflow: 'hidden',
  },
  pickTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: COLORS.secondary,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pickTagText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  pickBody: { padding: 12 },
  pickTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  pickDesc: { fontSize: 11, color: COLORS.muted, marginTop: 3, lineHeight: 15, height: 30 },
  pickFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  pickPrice: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  pickBookBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pickBookText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  filterActiveDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  societyCenterTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  filterBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  filterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
  },
  filterHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  filterTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  filterLabel: { fontSize: 12, fontWeight: '800', color: COLORS.muted, marginTop: 10, marginBottom: 6 },
  filterChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#F8FAFC',
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipTxt: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  freeDeliveryToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  freeDeliveryTxt: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  filterActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  filterResetBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  filterResetTxt: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  filterApplyBtn: {
    flex: 1.4,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  filterApplyTxt: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  locLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  avatarWhite: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTextRed: { color: COLORS.primary, fontSize: 16, fontWeight: '900' },
  filterBtnWhite: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterActiveDotRed: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheetPanel: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    paddingBottom: 28,
  },
  emptySheetTxt: { fontSize: 13, color: COLORS.muted, textAlign: 'center', paddingVertical: 20 },
  notifItem: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  notifItemUnread: { backgroundColor: '#D8F5F0', borderColor: COLORS.primary },
  notifTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  notifBody: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  gpsActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#D8F5F0',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.primary,
    marginBottom: 8,
  },
  addAddrRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F2FAFD',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  gpsActionTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  savedAddrRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
});
