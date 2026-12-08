import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import {
  Dimensions,
  Image,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BOOKING_TYPES } from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

type CapacityMeta = {
  key: string;
  label: string;
  sub: string;
  liters: number;
  title: string;
  desc: string;
  fallbackMinor: number;
};

const KNOWN_CAPACITY_META: Record<number, Omit<CapacityMeta, 'key' | 'liters'>> = {
  1000: {
    label: 'Mini',
    sub: '1,000 L',
    title: 'Mini Tanker',
    desc: 'Quick backup for small homes',
    fallbackMinor: 69900,
  },
  2000: {
    label: 'Small',
    sub: '2,000 L',
    title: 'Small Tanker',
    desc: 'Compact residential water supply',
    fallbackMinor: 99900,
  },
  3000: {
    label: 'Compact',
    sub: '3,000 L',
    title: 'Compact Tanker',
    desc: 'Duplex & independent houses',
    fallbackMinor: 119900,
  },
  5000: {
    label: 'Medium',
    sub: '5,000 L',
    title: 'Medium Tanker',
    desc: 'Ideal for independent homes & villas',
    fallbackMinor: 149900,
  },
  10000: {
    label: 'Large',
    sub: '10,000 L',
    title: 'Large Tanker',
    desc: 'Apartments, small buildings & events',
    fallbackMinor: 249900,
  },
  15000: {
    label: 'Heavy',
    sub: '15,000 L',
    title: 'Heavy Tanker',
    desc: 'Commercial complexes & hostels',
    fallbackMinor: 349900,
  },
  20000: {
    label: 'Jumbo',
    sub: '20,000 L',
    title: 'Jumbo Tanker',
    desc: 'Societies, commercial & construction',
    fallbackMinor: 449900,
  },
};

function buildCapacityMeta(liters: number): CapacityMeta {
  const known = KNOWN_CAPACITY_META[liters];
  if (known) {
    return { key: String(liters), liters, ...known };
  }
  const klLabel = liters >= 1000 ? `${Number((liters / 1000).toFixed(1))} KL` : `${liters} L`;
  return {
    key: String(liters),
    label: klLabel,
    sub: `${liters.toLocaleString('en-IN')} L`,
    liters,
    title: `${klLabel} Tanker`,
    desc: 'Available in your selected city zone',
    fallbackMinor: Math.max(69900, Math.round(liters * 22)),
  };
}

const DEFAULT_CAPACITIES = [3000, 6000, 10000];

const SOCIETY_HIGHLIGHTS = [
  { icon: 'repeat-outline' as const, title: 'Recurring schedules' },
  { icon: 'layers-outline' as const, title: 'Several tankers per slot' },
  { icon: 'document-text-outline' as const, title: 'One monthly GST invoice' },
  { icon: 'sunny-outline' as const, title: 'Priority in summer' },
];

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const BANNER_WIDTH = Math.min(SCREEN_WIDTH - 32, 420);
const REC_CARD_WIDTH = Math.min(SCREEN_WIDTH - 52, 360);

const DEFAULT_OFFERS = [
  {
    id: 'offer-1',
    tag: "Today's Exclusive Deals",
    subtitle: 'Get Special Offers',
    highlight: 'Up to 20% OFF',
    cta: 'Claim',
    route: '/booking/available?capacity=5000',
  },
  {
    id: 'offer-2',
    tag: 'Verified Tanker Supply',
    subtitle: 'Fast Water Tanker Express',
    highlight: '30-Min Delivery',
    cta: 'Book Now',
    route: '/booking/available?capacity=10000',
  },
  {
    id: 'offer-3',
    tag: 'Housing Societies Plan',
    subtitle: 'Recurring Tanker Slots',
    highlight: 'Save 15% Monthly',
    cta: 'Estimate',
    route: '/societies',
  },
] as const;

export default function CustomerHomeScreen() {
  const router = useRouter();
  const user = useCustomerAuthStore((s) => s.user);
  const [selectedSize, setSelectedSize] = useState<number>(5000);
  const [cityIndex] = useState(0);
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [searchText, setSearchText] = useState('');
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [filterCapacity, setFilterCapacity] = useState<number | null>(null);
  const [filterDeliveryTime, setFilterDeliveryTime] = useState<'ALL' | 'EXPRESS' | 'SCHEDULED'>('ALL');
  const [sortOrder, setSortOrder] = useState<'DEFAULT' | 'LOW_TO_HIGH' | 'HIGH_TO_LOW'>('DEFAULT');
  const [freeDeliveryOnly, setFreeDeliveryOnly] = useState(false);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [deviceAreaLabel, setDeviceAreaLabel] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({});
        setCoords([loc.coords.longitude, loc.coords.latitude]);
      } catch {
        // Fallback to city center
      }
    })();
  }, []);

  const { data: citiesRes } = useQuery({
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
  const availableSizes = DEFAULT_CAPACITIES.map(buildCapacityMeta);

  useEffect(() => {
    if (availableSizes.length > 0 && !availableSizes.some((s) => s.liters === selectedSize)) {
      const preferred = availableSizes.find((s) => s.liters === 5000) ?? availableSizes[0];
      setSelectedSize(preferred.liters);
    }
  }, [activeCity?.id, availableSizes.map((s) => s.liters).join(',')]);

  const { data: bookingsRes } = useQuery({
    queryKey: ['mobile-home-bookings'],
    queryFn: () => customerApi.bookings.listMine({ page: 1, limit: 3 }),
    enabled: Boolean(user),
  });

  const { data: notifRes, refetch: refetchNotifs } = useQuery({
    queryKey: ['mobile-home-notifications'],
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
  const savedAddresses = savedAddrRes?.data ?? [];
  const defaultAddress = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];

  const largestCap = 10000;
  const mediumCap = 3000;
  const secondCap = 6000;

  const { data: quotesMap } = useQuery({
    queryKey: ['mobile-home-quotes', activeCity?.id, selectedSize, mediumCap, secondCap, largestCap],
    enabled: Boolean(activeCity?.id),
    queryFn: async () => {
      if (!activeCity) return {} as Record<string, number>;
      const point = coords ?? activeCity.center.coordinates;
      const targets: Array<{ key: string; cap: number; cat: 'DRINKING' | 'NON_DRINKING' }> = [
        { key: `DRINKING_${selectedSize}`, cap: selectedSize, cat: 'DRINKING' },
        { key: `NON_DRINKING_${selectedSize}`, cap: selectedSize, cat: 'NON_DRINKING' },
        { key: `DRINKING_${mediumCap}`, cap: mediumCap, cat: 'DRINKING' },
        { key: `DRINKING_${secondCap}`, cap: secondCap, cat: 'DRINKING' },
        { key: `NON_DRINKING_${largestCap}`, cap: largestCap, cat: 'NON_DRINKING' },
      ];
      const uniqueTargets = targets.filter(
        (t, idx, arr) => arr.findIndex((x) => x.key === t.key) === idx
      );
      const out: Record<string, number> = {};
      await Promise.all(
        uniqueTargets.map(async (t) => {
          try {
            const res = await customerApi.pricing.calculateQuote({
              cityId: activeCity.id,
              bookingType: BOOKING_TYPES.INSTANT,
              waterCategory: t.cat,
              items: [{ waterCategory: t.cat, capacityLiters: t.cap }],
              deliveryLocation: { type: 'Point', coordinates: point },
            });
            out[t.key] = res.data.totalMinor;
          } catch {
            // Keep size fallback estimate if pricing rule is not configured for a variant
          }
        })
      );
      return out;
    },
  });

  const latestBooking = bookingsRes?.data.items?.[0];
  const initials = (user?.name || 'T').slice(0, 1).toUpperCase();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.page} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Curved Forest Green Header (Location + Bell + Profile Avatar + Search Pill) */}
        <View style={styles.mergedHeader}>
          <View style={styles.topBar}>
            <Pressable style={{ flex: 1, paddingRight: 8 }} onPress={() => setLocationModalOpen(true)}>
              <View style={styles.locLabelRow}>
                <Ionicons name="location" size={12} color="#FFFFFF" />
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
                <Ionicons name="chevron-down" size={14} color={COLORS.sand} />
              </View>
            </Pressable>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable style={styles.bellWhiteBtn} onPress={() => setNotifModalOpen(true)}>
                <Ionicons name="notifications-outline" size={20} color={COLORS.primary} />
                {unreadNotifCount > 0 && <View style={styles.notifDot} />}
              </Pressable>
              <Pressable style={styles.avatarWhite} onPress={() => router.push('/(tabs)/profile')}>
                <Text style={styles.avatarTextRed}>{initials}</Text>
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
                placeholder="Search tankers, 5 KL, 10 KL..."
                placeholderTextColor={COLORS.muted}
                returnKeyType="search"
              />
            </View>
            <Pressable
              style={styles.filterBtnWhite}
              onPress={() => setFilterModalOpen(true)}
            >
              <Ionicons name="options-outline" size={20} color={COLORS.primary} />
              {(filterCapacity !== null ||
                filterDeliveryTime !== 'ALL' ||
                sortOrder !== 'DEFAULT' ||
                freeDeliveryOnly) && <View style={styles.filterActiveDotRed} />}
            </Pressable>
          </View>
        </View>

        <View style={styles.bodyPad}>
          {/* Dynamic Hero Banners Carousel (from Admin Panel) */}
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
              {(cmsBanners.length > 1
                ? cmsBanners.map((b, i) => ({
                    id: b.id,
                    tag: "Today's Deal",
                    subtitle: b.title,
                    highlight: b.subtitle || 'Book Instantly',
                    cta: 'Book Now',
                    imageUrl: b.imageUrl,
                    idx: i,
                  }))
                : cmsBanners.length === 1
                  ? [
                      {
                        id: cmsBanners[0].id,
                        tag: "Today's Deal",
                        subtitle: cmsBanners[0].title,
                        highlight: cmsBanners[0].subtitle || 'Book Instantly',
                        cta: 'Book Now',
                        imageUrl: cmsBanners[0].imageUrl,
                        idx: 0,
                      },
                      ...DEFAULT_OFFERS.slice(0, 2).map((o, i) => ({
                        ...o,
                        cta: 'Book Now',
                        imageUrl: undefined,
                        idx: i + 1,
                      })),
                    ]
                  : DEFAULT_OFFERS.map((o, i) => ({ ...o, cta: 'Book Now', imageUrl: undefined, idx: i }))
              ).map((banner) => (
                <Pressable
                  key={banner.id}
                  onPress={() => router.push('/booking/new?type=INSTANT')}
                  style={[styles.offerCard, { width: BANNER_WIDTH }]}
                >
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
                    {banner.imageUrl ? (
                      <Image
                        source={{ uri: banner.imageUrl }}
                        style={{ width: '100%', height: '100%', borderRadius: 14 }}
                        resizeMode="cover"
                      />
                    ) : (
                      <>
                        <MaterialCommunityIcons
                          name="tanker-truck"
                          size={50}
                          color={COLORS.primary}
                        />
                        <Text style={styles.offerVisualCap}>TankerSeva</Text>
                      </>
                    )}
                  </View>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          {/* Carousel Dots */}
          <View style={styles.dotsRow}>
            {(cmsBanners.length > 0 ? cmsBanners : DEFAULT_OFFERS).map((_, i) => (
              <View key={i} style={[styles.dot, activeBannerIdx === i && styles.dotActive]} />
            ))}
          </View>

        {/* Quick Actions: Instant & Schedule + Centered Society/Apartment Booking */}
        <View style={styles.actionsRow}>
          <Pressable
            style={styles.actionCard}
            onPress={() => router.push('/booking/new?type=INSTANT')}
          >
            <View style={[styles.actionIcon, { backgroundColor: COLORS.sand }]}>
              <Ionicons name="flash" size={20} color={COLORS.secondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Instant Booking</Text>
              <Text style={styles.actionSub}>Get a tanker ASAP</Text>
            </View>
          </Pressable>

          <Pressable
            style={styles.actionCard}
            onPress={() => router.push('/booking/new?type=SCHEDULED')}
          >
            <View style={[styles.actionIcon, { backgroundColor: COLORS.sand }]}>
              <Ionicons name="calendar-outline" size={20} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Schedule Booking</Text>
              <Text style={styles.actionSub}>Book for later date</Text>
            </View>
          </Pressable>
        </View>

        <Pressable
          style={styles.societyCenterTab}
          onPress={() => router.push('/societies')}
        >
          <View style={[styles.actionIcon, { backgroundColor: '#D8F5F0' }]}>
            <Ionicons name="business-outline" size={20} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>Society / Apartment Booking</Text>
            <Text style={styles.actionSub}>Priority bulk supply &amp; monthly plans</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
        </Pressable>

        {/* Popular Picks Horizontal Cards */}
        <View style={[styles.sectionHeader, { marginTop: 2 }]}>
          <Text style={styles.sectionTitle}>Popular Picks</Text>
          <Pressable onPress={() => router.push('/booking/available')}>
            <Text style={styles.viewAll}>View All →</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[
              {
                tag: 'BESTSELLER',
                meta: buildCapacityMeta(mediumCap),
                title: `${mediumCap >= 1000 ? `${mediumCap / 1000} KL` : `${mediumCap} L`} Tanker`,
                deliveryType: 'EXPRESS' as const,
                freeDelivery: true,
                imageUrl:
                  cmsBanners[0]?.imageUrl ||
                  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
                priceMinor: quotesMap?.[`DRINKING_${mediumCap}`] ?? buildCapacityMeta(mediumCap).fallbackMinor,
              },
              {
                tag: 'MOST BOOKED',
                meta: buildCapacityMeta(secondCap),
                title: `${secondCap >= 1000 ? `${secondCap / 1000} KL` : `${secondCap} L`} Tanker`,
                deliveryType: 'EXPRESS' as const,
                freeDelivery: true,
                imageUrl:
                  cmsBanners[1]?.imageUrl ||
                  'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?auto=format&fit=crop&w=600&q=80',
                priceMinor: quotesMap?.[`DRINKING_${secondCap}`] ?? buildCapacityMeta(secondCap).fallbackMinor,
              },
              {
                tag: 'BULK SUPPLY',
                meta: buildCapacityMeta(largestCap),
                title: `${largestCap >= 1000 ? `${largestCap / 1000} KL` : `${largestCap} L`} Tanker`,
                deliveryType: 'SCHEDULED' as const,
                freeDelivery: false,
                imageUrl:
                  cmsBanners[2]?.imageUrl ||
                  'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=600&q=80',
                priceMinor:
                  quotesMap?.[`NON_DRINKING_${largestCap}`] ??
                  Math.round(buildCapacityMeta(largestCap).fallbackMinor * 0.85),
              },
            ]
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
                <View style={styles.pickTopVisual}>
                  <Image
                    source={{ uri: pick.imageUrl }}
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
                    resizeMode="cover"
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
                    {pick.meta.desc}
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

        {/* Built for Facility Managers & Housing Societies (matches customer-web /societies) */}
        <View style={styles.societyCard}>
          <View style={styles.societyPill}>
            <Ionicons name="business-outline" size={13} color={COLORS.primary} />
            <Text style={styles.societyPillText}>Apartments &amp; Gated Communities</Text>
          </View>
          <Text style={styles.societyHeading}>Built for facility managers &amp; societies</Text>
          <Text style={styles.societyLead}>
            Reliable bulk water supply with verified tankers, scheduled slots, gate OTP security, and
            clean monthly billing.
          </Text>

          <View style={styles.societyGrid}>
            {SOCIETY_HIGHLIGHTS.map((feat) => (
              <View key={feat.title} style={styles.societyFeatItem}>
                <View style={styles.societyFeatIcon}>
                  <Ionicons name={feat.icon} size={15} color={COLORS.primary} />
                </View>
                <Text style={styles.societyFeatTitle}>{feat.title}</Text>
              </View>
            ))}
          </View>

          <Pressable style={styles.societyCtaBtn} onPress={() => router.push('/societies')}>
            <Text style={styles.societyCtaText}>Estimate Monthly Water Bill →</Text>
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
                onPress={() => setFilterModalOpen(false)}
              >
                <Text style={styles.filterApplyTxt}>Apply Filters</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Notifications Bottom Sheet Popup */}
      <Modal
        visible={notifModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setNotifModalOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetPanel}>
            <View style={styles.filterHead}>
              <Text style={styles.filterTitle}>Notifications</Text>
              <Pressable onPress={() => setNotifModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {notifications.length === 0 ? (
                <Text style={styles.emptySheetTxt}>No notifications yet.</Text>
              ) : (
                notifications.map((n) => (
                  <Pressable
                    key={n.id}
                    style={[styles.notifItem, !n.isRead && styles.notifItemUnread]}
                    onPress={async () => {
                      if (!n.isRead) {
                        await customerApi.notifications.markRead(n.id);
                        void refetchNotifs();
                      }
                    }}
                  >
                    <Text style={styles.notifTitle}>{n.title}</Text>
                    <Text style={styles.notifBody}>{n.body}</Text>
                  </Pressable>
                ))
              )}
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

            <Pressable
              style={styles.gpsActionRow}
              onPress={async () => {
                try {
                  const { status } = await Location.requestForegroundPermissionsAsync();
                  if (status !== 'granted') return;
                  const pos = await Location.getCurrentPositionAsync({});
                  setCoords([pos.coords.longitude, pos.coords.latitude]);
                  const rev = await Location.reverseGeocodeAsync({
                    latitude: pos.coords.latitude,
                    longitude: pos.coords.longitude,
                  });
                  const first = rev[0];
                  if (first) {
                    const label = [first.subregion || first.district || first.name, first.city]
                      .filter(Boolean)
                      .join(', ');
                    if (label) setDeviceAreaLabel(label);
                  }
                  setLocationModalOpen(false);
                } catch {
                  // Ignore GPS error
                }
              }}
            >
              <Ionicons name="locate" size={18} color={COLORS.primary} />
              <Text style={styles.gpsActionTxt}>Use Current Device Location</Text>
            </Pressable>

            <Pressable
              style={styles.addAddrRowBtn}
              onPress={() => {
                setLocationModalOpen(false);
                router.push('/booking/new');
              }}
            >
              <Ionicons name="add-circle-outline" size={18} color={COLORS.primary} />
              <Text style={styles.gpsActionTxt}>Add New Delivery Address</Text>
            </Pressable>

            <ScrollView style={{ maxHeight: 280, marginTop: 10 }}>
              {savedAddresses.map((addr) => (
                <Pressable
                  key={addr.id}
                  style={styles.savedAddrRow}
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
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { paddingBottom: 100 },
  mergedHeader: {
    backgroundColor: COLORS.primary,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 22,
  },
  bodyPad: { paddingHorizontal: 16, backgroundColor: '#FFFFFF' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  topLeftGroup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  locSmallLabel: { fontSize: 11, color: COLORS.sand, fontWeight: '600' },
  locInline: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  locPillText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', maxWidth: 185 },
  bellWhiteBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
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
    backgroundColor: '#F9FAF8',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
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
    width: 112,
    height: 112,
    borderRadius: 18,
    backgroundColor: COLORS.sand,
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
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginVertical: 12 },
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
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 6, marginBottom: 18 },
  actionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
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
    height: 90,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  pickTag: {
    position: 'absolute',
    top: 8,
    left: 8,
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
