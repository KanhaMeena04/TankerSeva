import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supplierApi, supplierHttpClient } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { NotificationsSheet } from '../../src/components/NotificationsSheet';
import { connectSupplierOfferSocket } from '../../src/services/offerNotifications';
import { startOrderRingLoop, stopOrderRingLoop } from '../../src/services/orderRingTone';
import { COLORS } from '../../src/theme/colors';
import {
  DATE_RANGE_OPTIONS,
  formatInrCompact,
  matchesDateRange,
  normalizeBookingItem,
  type BookingBucket,
  type DateRangeKey,
  type NormalizedBookingView,
  type SupplierBookingItemRecord,
} from '../../src/utils/bookingUi';

interface OfferRecord {
  _id: string;
  expiresAt?: string;
  bookingItemId: { _id: string; waterCategory: string; capacityLiters: number };
  bookingId: {
    bookingCode: string;
    deliveryAddress?: { houseOrFlat?: string; contactName?: string; contactMobile?: string };
  };
}

type WaterFilterKey = 'ALL' | 'STANDARD' | 'DRINKING' | 'NON_DRINKING';
type SortKey = 'NEWEST' | 'OLDEST' | 'AMOUNT_HIGH';

const STAT_TABS: Array<{
  key: BookingBucket;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeColor: string;
}> = [
  { key: 'ALL', label: 'All', icon: 'layers-outline', activeColor: COLORS.teal },
  { key: 'ACTIVE', label: 'Active', icon: 'play-circle-outline', activeColor: COLORS.teal },
  { key: 'COMPLETED', label: 'Completed', icon: 'checkmark-circle-outline', activeColor: COLORS.primary },
  { key: 'CANCELLED', label: 'Cancelled', icon: 'close-circle-outline', activeColor: COLORS.warning },
  { key: 'REJECTED', label: 'Rejected', icon: 'ban-outline', activeColor: COLORS.danger },
];

const WATER_FILTERS: Array<{ key: WaterFilterKey; label: string }> = [
  { key: 'ALL', label: 'All Types' },
  { key: 'STANDARD', label: 'Standard' },
];

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: 'NEWEST', label: 'Newest First' },
  { key: 'OLDEST', label: 'Oldest First' },
  { key: 'AMOUNT_HIGH', label: 'Highest Amount' },
];

export default function SupplierBookingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const scrollRef = useRef<ScrollView>(null);
  const user = useSupplierAuthStore((s) => s.user);

  const [selectedDriverByOffer, setSelectedDriverByOffer] = useState<Record<string, string>>({});
  const [etaMinutesByOffer, setEtaMinutesByOffer] = useState<Record<string, string>>({});
  const [activeBucket, setActiveBucket] = useState<BookingBucket>('ALL');
  const [dateRange, setDateRange] = useState<DateRangeKey>('ALL_TIME');
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [waterFilter, setWaterFilter] = useState<WaterFilterKey>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('NEWEST');
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { data: dashRes } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
    enabled: Boolean(user),
    refetchOnMount: 'always',
  });

  const { data: offersRes, refetch: refetchOffers } = useQuery({
    queryKey: ['sup-offers'],
    queryFn: () => supplierApi.suppliers.listIncomingOffers(),
    enabled: Boolean(user),
    refetchInterval: 8_000,
    refetchOnMount: 'always',
  });

  const {
    data: itemsRes,
    isLoading: itemsLoading,
    refetch: refetchItems,
  } = useQuery({
    queryKey: ['sup-items'],
    queryFn: () => supplierApi.suppliers.listSupplierBookings(),
    enabled: Boolean(user),
    refetchInterval: 15_000,
    refetchOnMount: 'always',
  });

  const { data: tankersRes, refetch: refetchTankers } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
    enabled: Boolean(user),
    refetchOnMount: 'always',
  });

  const { data: driversRes, refetch: refetchDrivers } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
    enabled: Boolean(user),
    refetchOnMount: 'always',
  });

  const hideBookingMutation = useMutation({
    mutationFn: (itemId: string) =>
      supplierHttpClient.patch(`/bookings/supplier/items/${itemId}/hide`, { hidden: true }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['sup-items'] }),
  });

  useEffect(() => {
    const supplierId = dashRes?.data.profile.id;
    if (!supplierId) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void connectSupplierOfferSocket(supplierId, () => {
      if (!active) return;
      void queryClient.invalidateQueries({ queryKey: ['sup-offers'] });
    }).then((fn) => {
      if (!active) {
        fn?.();
        return;
      }
      cleanup = fn;
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [dashRes?.data.profile.id, queryClient]);

  const offers = (offersRes?.data as OfferRecord[]) ?? [];

  // Ring TONE.mpeg continuously in a loop while any incoming booking offer awaits Accept / Reject
  useEffect(() => {
    if (offers.length > 0) {
      void startOrderRingLoop();
    } else {
      stopOrderRingLoop();
    }
    return () => {
      stopOrderRingLoop();
    };
  }, [offers.length]);
  const tankers = tankersRes?.data ?? [];
  const drivers = driversRes?.data ?? [];
  const rawItems = (itemsRes?.data as SupplierBookingItemRecord[]) ?? [];

  const normalizedBookings = useMemo<NormalizedBookingView[]>(
    () => rawItems.map((item) => normalizeBookingItem(item, tankers, drivers)),
    [rawItems, tankers, drivers]
  );

  const dateFilteredBookings = useMemo(
    () =>
      normalizedBookings.filter((b) =>
        matchesDateRange(b.createdAt || b.raw.booking?.scheduledDate, dateRange)
      ),
    [normalizedBookings, dateRange]
  );

  const counts = useMemo(() => {
    const map: Record<BookingBucket, number> = {
      ALL: dateFilteredBookings.length,
      ACTIVE: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      REJECTED: 0,
    };
    for (const b of dateFilteredBookings) {
      map[b.bucket] += 1;
    }
    return map;
  }, [dateFilteredBookings]);

  const visibleBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = dateFilteredBookings.filter((b) => {
      if (activeBucket !== 'ALL' && b.bucket !== activeBucket) return false;
      if (waterFilter !== 'ALL' && b.raw.waterCategory !== waterFilter) return false;
      if (!q) return true;
      return (
        b.bookingCode.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.customerMobile.toLowerCase().includes(q) ||
        b.tankerNumber.toLowerCase().includes(q) ||
        b.driverName.toLowerCase().includes(q) ||
        b.deliveryAddressLine.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'AMOUNT_HIGH') return b.totalMinor - a.totalMinor;
      const ta = a.dateObj?.getTime() ?? 0;
      const tb = b.dateObj?.getTime() ?? 0;
      return sortBy === 'OLDEST' ? ta - tb : tb - ta;
    });
  }, [dateFilteredBookings, activeBucket, waterFilter, searchQuery, sortBy]);

  const activeDateLabel =
    DATE_RANGE_OPTIONS.find((opt) => opt.key === dateRange)?.label ?? 'All Time';
  const hasExtraFilters = waterFilter !== 'ALL' || sortBy !== 'NEWEST';

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refetchOffers(), refetchItems(), refetchTankers(), refetchDrivers()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={COLORS.primary}
            colors={[COLORS.primary, COLORS.teal]}
          />
        }
      >
        {/* Top Curved Brand Header */}
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <View style={styles.headerTopRow}>
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingLeft: 44 }}><Image source={require('../../assets/logo.png')} style={{ width: 172, height: 50 }} resizeMode="contain" /></View>

              <View style={styles.headerIcons}>
                <Pressable
                  accessibilityLabel="Notifications"
                  style={styles.iconGlass}
                  onPress={() => setNotifOpen(true)}
                >
                  <Ionicons name="notifications" size={20} color={COLORS.navy} />
                  {offers.length > 0 && <View style={styles.notifDot} />}
                </Pressable>
              </View>
            </View>

            <View style={styles.titleRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.pageTitle}>Bookings</Text>
                <Text style={styles.pageSubtitle}>
                  Manage and track all your tanker bookings
                </Text>
              </View>

              <Pressable
                style={styles.datePill}
                onPress={() => setDateModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Select booking date range"
              >
                <Ionicons name="calendar-outline" size={16} color={COLORS.navy} />
                <Text style={styles.datePillText}>{activeDateLabel}</Text>
                <Ionicons name="chevron-down" size={15} color={COLORS.navy} />
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {/* Stat Filter Tabs Card overlapping the curved header */}
          <View style={styles.statsCard}>
            {STAT_TABS.map((tab, idx) => {
              const selected = activeBucket === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveBucket(tab.key)}
                  style={[
                    styles.statTab,
                    idx < STAT_TABS.length - 1 && styles.statTabDivider,
                    selected && styles.statTabSelected,
                  ]}
                >
                  <Ionicons
                    name={tab.icon}
                    size={21}
                    color={selected ? tab.activeColor : tab.activeColor}
                  />
                  <Text
                    style={[
                      styles.statLabel,
                      selected && { color: COLORS.navy, fontWeight: '700' },
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                  <Text style={styles.statCount}>{counts[tab.key]}</Text>
                  {selected && (
                    <View
                      style={[
                        styles.statActiveBar,
                        { backgroundColor: tab.activeColor },
                      ]}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Search & Filter Row */}
          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <Ionicons name="search-outline" size={19} color={COLORS.muted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search by Booking ID, User, Tanker or Driver..."
                placeholderTextColor={COLORS.muted}
                style={styles.searchInput}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={COLORS.muted} />
                </Pressable>
              )}
            </View>

            <Pressable
              accessibilityLabel="Filter bookings"
              style={[styles.filterBtn, hasExtraFilters && styles.filterBtnActive]}
              onPress={() => setFilterModalOpen(true)}
            >
              <Ionicons
                name="funnel-outline"
                size={19}
                color={hasExtraFilters ? COLORS.surface : COLORS.navy}
              />
              {hasExtraFilters && <View style={styles.filterDot} />}
            </Pressable>
          </View>

          {/* Incoming Live Offers Section */}
          {offers.length > 0 && (
            <View style={styles.offersSection}>
              <View style={styles.sectionHeaderRow}>
                <View style={styles.liveDotWrap}>
                  <View style={styles.liveDot} />
                  <Text style={styles.sectionHeading}>Incoming Booking Alerts</Text>
                </View>
                <View style={styles.offerCountBadge}>
                  <Text style={styles.offerCountText}>{offers.length} New</Text>
                </View>
              </View>

              {offers.map((offer) => {
                const matchingTanker = tankers.find(
                  (t) =>
                    t.status === 'AVAILABLE' &&
                    t.capacityLiters === offer.bookingItemId.capacityLiters &&
                    t.waterEligibility.includes(offer.bookingItemId.waterCategory as never)
                );
                const itemId = offer.bookingItemId._id;
                const chosenDriver =
                  selectedDriverByOffer[itemId] ?? matchingTanker?.assignedDriverId;
                const etaVal = etaMinutesByOffer[itemId] ?? '35';

                return (
                  <View key={offer._id} style={styles.offerCard}>
                    <View style={styles.offerAccent} />
                    <View style={styles.offerContent}>
                      <View style={styles.offerTopRow}>
                        <Text style={styles.offerCode}>
                          #{offer.bookingId?.bookingCode ?? 'NEW-REQ'}
                        </Text>
                        <View style={styles.offerBadge}>
                          <View style={styles.offerBadgeDot} />
                          <Text style={styles.offerBadgeText}>New Request</Text>
                        </View>
                      </View>

                      <Text style={styles.offerMeta}>
                        {offer.bookingItemId.waterCategory} ·{' '}
                        {offer.bookingItemId.capacityLiters.toLocaleString('en-IN')} L
                      </Text>
                      <Text style={styles.offerAddress}>
                        Customer: {offer.bookingId?.deliveryAddress?.contactName ?? 'Customer'} ·{' '}
                        {offer.bookingId?.deliveryAddress?.houseOrFlat ?? 'Address pending'}
                      </Text>

                      {drivers.length > 0 && (
                        <View style={{ marginTop: 10 }}>
                          <Text style={styles.smallLabel}>
                            Assign Driver (1 active booking per driver)
                          </Text>
                          <View style={styles.driverRow}>
                            {drivers.map((d) => {
                              const active = chosenDriver === d.id;
                              return (
                                <Pressable
                                  key={d.id}
                                  onPress={() =>
                                    setSelectedDriverByOffer((p) => ({ ...p, [itemId]: d.id }))
                                  }
                                  style={[styles.driverChip, active && styles.driverChipActive]}
                                >
                                  <Text
                                    style={[
                                      styles.driverChipText,
                                      active && { color: COLORS.surface },
                                    ]}
                                  >
                                    {d.name}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      )}

                      <Text style={styles.smallLabel}>Estimated Arrival Time (mins)</Text>
                      <TextInput
                        value={etaVal}
                        onChangeText={(txt) =>
                          setEtaMinutesByOffer((p) => ({ ...p, [itemId]: txt }))
                        }
                        keyboardType="number-pad"
                        style={styles.etaInput}
                        placeholder="ETA in minutes (e.g. 35)"
                        placeholderTextColor={COLORS.muted}
                      />

                      <View style={styles.offerActions}>
                        <Pressable
                          style={styles.acceptBtn}
                          onPress={() => router.push(`/bookings/accept/${itemId}`)}
                        >
                          <Ionicons name="checkmark-circle-outline" size={17} color={COLORS.surface} />
                          <Text style={styles.acceptBtnText} numberOfLines={1}>
                            {matchingTanker ? 'Accept & Assign' : 'Select Tanker'}
                          </Text>
                        </Pressable>

                        <Pressable
                          style={styles.rejectBtn}
                          onPress={() => router.push(`/bookings/reject/${itemId}`)}
                        >
                          <Ionicons name="close-circle-outline" size={17} color={COLORS.danger} />
                          <Text style={styles.rejectBtnText}>Reject</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Subtle online alert hint when there are no pending offers */}
          {offers.length === 0 && (
            <View style={styles.idleOfferBanner}>
              <View style={styles.idleOfferIcon}>
                <Ionicons name="radio-outline" size={18} color={COLORS.teal} />
              </View>
              <Text style={styles.idleOfferText}>
                No pending ring alerts right now. Stay Online to receive instant booking offers.
              </Text>
            </View>
          )}

          {/* Active Filters Chips Summary */}
          {hasExtraFilters && (
            <View style={styles.activeFiltersRow}>
              {waterFilter !== 'ALL' && (
                <Pressable
                  style={styles.activeFilterChip}
                  onPress={() => setWaterFilter('ALL')}
                >
                  <Text style={styles.activeFilterText}>
                    {WATER_FILTERS.find((w) => w.key === waterFilter)?.label}
                  </Text>
                  <Ionicons name="close" size={13} color={COLORS.primary} />
                </Pressable>
              )}
              {sortBy !== 'NEWEST' && (
                <Pressable
                  style={styles.activeFilterChip}
                  onPress={() => setSortBy('NEWEST')}
                >
                  <Text style={styles.activeFilterText}>
                    {SORT_OPTIONS.find((s) => s.key === sortBy)?.label}
                  </Text>
                  <Ionicons name="close" size={13} color={COLORS.primary} />
                </Pressable>
              )}
            </View>
          )}

          {/* Bookings List */}
          {itemsLoading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator color={COLORS.primary} size="small" />
              <Text style={styles.loadingText}>Loading bookings...</Text>
            </View>
          ) : visibleBookings.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconWrap}>
                <MaterialCommunityIcons
                  name="clipboard-text-search-outline"
                  size={34}
                  color={COLORS.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>No bookings found</Text>
              <Text style={styles.emptySub}>
                {rawItems.length === 0
                  ? 'Accepted bookings and assigned deliveries will appear here.'
                  : 'Try changing the status tab, date range, or search query.'}
              </Text>
              {(activeBucket !== 'ALL' ||
                dateRange !== 'ALL_TIME' ||
                searchQuery.trim().length > 0 ||
                hasExtraFilters) && (
                <Pressable
                  style={styles.resetFilterBtn}
                  onPress={() => {
                    setActiveBucket('ALL');
                    setDateRange('ALL_TIME');
                    setSearchQuery('');
                    setWaterFilter('ALL');
                    setSortBy('NEWEST');
                  }}
                >
                  <Text style={styles.resetFilterBtnText}>Reset Filters</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View style={styles.cardsList}>
              {visibleBookings.map((booking) => (
                <Pressable
                  key={booking.itemId}
                  onPress={() => router.push(`/bookings/${booking.itemId}`)}
                  style={({ pressed }) => [styles.bookingCard, pressed && styles.cardPressed]}
                >
                  <View
                    style={[styles.cardAccentBar, { backgroundColor: booking.accentColor }]}
                  />

                  <View style={styles.cardMain}>
                    <View style={styles.cardTopRow}>
                      <View style={styles.thumbWrap}>
                        <Image
                          source={require('../../assets/tanker.png')}
                          style={styles.tankerThumb}
                          resizeMode="contain"
                        />
                      </View>

                      <View style={styles.cardInfo}>
                        <View style={styles.codeBadgeRow}>
                          <Text style={styles.bookingCode} numberOfLines={1}>
                            {booking.bookingCode}
                          </Text>
                          <View
                            style={[
                              styles.statusPill,
                              { backgroundColor: booking.statusBadgeBg },
                            ]}
                          >
                            <View
                              style={[
                                styles.statusDot,
                                { backgroundColor: booking.statusDotColor },
                              ]}
                            />
                            <Text
                              style={[
                                styles.statusPillText,
                                { color: booking.statusBadgeText },
                              ]}
                            >
                              {booking.statusLabel}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.metaRow}>
                          <Ionicons name="calendar-outline" size={13} color={COLORS.navy} />
                          <Text style={styles.metaText} numberOfLines={1}>
                            {booking.dateTimeLabel}
                          </Text>
                        </View>

                        <View style={styles.metaRow}>
                          <Ionicons name="person-outline" size={13} color={COLORS.navy} />
                          <Text style={styles.metaText} numberOfLines={1}>
                            {booking.customerName}
                            {booking.customerMobile !== '—' ? `  |  ${booking.customerMobile}` : ''}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.amountCol}>
                        <Text style={styles.amountText}>
                          {formatInrCompact(booking.totalMinor)}
                        </Text>
                        <Ionicons name="chevron-forward" size={18} color={COLORS.navy} />
                      </View>
                    </View>

                    {/* Footer Tanker & Driver Strip */}
                    <View style={styles.cardFooterStrip}>
                      <View style={styles.footerItem}>
                        <MaterialCommunityIcons
                          name="tanker-truck"
                          size={15}
                          color={COLORS.teal}
                        />
                        <Text style={styles.footerLabel} numberOfLines={1}>
                          Tanker:{' '}
                          <Text style={styles.footerBold}>{booking.tankerNumber}</Text>
                          {booking.tankerCapacityText !== '—'
                            ? ` (${booking.tankerCapacityText})`
                            : ''}
                        </Text>
                      </View>

                      <View style={styles.footerDivider} />

                      <View style={[styles.footerItem, { flex: 0.85 }]}>
                        <Ionicons name="person-outline" size={14} color={COLORS.teal} />
                        <Text style={styles.footerLabel} numberOfLines={1}>
                          Driver: <Text style={styles.footerBold}>{booking.driverName}</Text>
                        </Text>
                      </View>

                      {booking.bucket !== 'ACTIVE' && (
                        <Pressable
                          hitSlop={8}
                          onPress={(e) => {
                            e.stopPropagation?.();
                            if (Platform.OS === 'web') {
                              const ok = (globalThis as { confirm?: (m: string) => boolean }).confirm?.(
                                `Hide/Delete booking ${booking.bookingCode} from history?`
                              );
                              if (ok !== false) hideBookingMutation.mutate(booking.itemId);
                              return;
                            }
                            Alert.alert(
                              'Hide / Delete Booking?',
                              `Remove ${booking.bookingCode} from your booking history?`,
                              [
                                { text: 'Cancel', style: 'cancel' },
                                {
                                  text: 'Delete',
                                  style: 'destructive',
                                  onPress: () => hideBookingMutation.mutate(booking.itemId),
                                },
                              ]
                            );
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 8,
                            backgroundColor: '#FEF2F2',
                            borderWidth: 1,
                            borderColor: '#FECACA',
                          }}
                        >
                          <Ionicons name="trash-outline" size={13} color="#DC2626" />
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#DC2626' }}>
                            Hide
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Date Range Selector Modal */}
      <Modal
        visible={dateModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDateModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setDateModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select Date Range</Text>
            {DATE_RANGE_OPTIONS.map((opt) => {
              const selected = opt.key === dateRange;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.sheetOption, selected && styles.sheetOptionActive]}
                  onPress={() => {
                    setDateRange(opt.key);
                    setDateModalOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.sheetOptionText,
                      selected && { color: COLORS.primary, fontWeight: '700' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  {selected && (
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  )}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Water Type & Sort Filter Modal */}
      <Modal
        visible={filterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setFilterModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Filter &amp; Sort Bookings</Text>

            <Text style={styles.sheetSectionLabel}>Water Category</Text>
            <View style={styles.chipGrid}>
              {WATER_FILTERS.map((wf) => {
                const selected = wf.key === waterFilter;
                return (
                  <Pressable
                    key={wf.key}
                    style={[styles.modalChip, selected && styles.modalChipActive]}
                    onPress={() => setWaterFilter(wf.key)}
                  >
                    <Text
                      style={[
                        styles.modalChipText,
                        selected && { color: COLORS.surface },
                      ]}
                    >
                      {wf.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.sheetSectionLabel}>Sort By</Text>
            <View style={styles.chipGrid}>
              {SORT_OPTIONS.map((opt) => {
                const selected = opt.key === sortBy;
                return (
                  <Pressable
                    key={opt.key}
                    style={[styles.modalChip, selected && styles.modalChipActive]}
                    onPress={() => setSortBy(opt.key)}
                  >
                    <Text
                      style={[
                        styles.modalChipText,
                        selected && { color: COLORS.surface },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.sheetFooterRow}>
              <Pressable
                style={styles.sheetClearBtn}
                onPress={() => {
                  setWaterFilter('ALL');
                  setSortBy('NEWEST');
                }}
              >
                <Text style={styles.sheetClearText}>Clear</Text>
              </Pressable>
              <Pressable
                style={styles.sheetApplyBtn}
                onPress={() => setFilterModalOpen(false)}
              >
                <Text style={styles.sheetApplyText}>Apply</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <NotificationsSheet visible={notifOpen} onClose={() => setNotifOpen(false)} />
    </View>
  );
}

const CARD_SHADOW = Platform.select({
  ios: {
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  android: {
    elevation: 3,
  },
  default: {
    boxShadow: '0px 3px 12px rgba(18, 52, 86, 0.08)',
  },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 28 },

  /* Header */
  headerOuter: {
    backgroundColor: '#E8C65B',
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
  headerInner: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 38,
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
    backgroundColor: 'rgba(255,255,255,0.58)',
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.navy,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: 12.5,
    color: '#3B3014',
    marginTop: 2,
  },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  datePillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navy,
  },

  /* Body */
  body: {
    paddingHorizontal: 14,
    marginTop: -24,
    gap: 12,
  },

  /* Stat Tabs Card */
  statsCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...CARD_SHADOW,
  },
  statTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 2,
    position: 'relative',
    gap: 3,
  },
  statTabDivider: {
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  statTabSelected: {
    backgroundColor: COLORS.surface,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '600',
  },
  statCount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
  },
  statActiveBar: {
    position: 'absolute',
    bottom: 0,
    left: 6,
    right: 6,
    height: 3,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },

  /* Search Row */
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.navy,
    paddingVertical: 0,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.aqua,
  },

  /* Active Filters */
  activeFiltersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  activeFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.background,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeFilterText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
  },

  /* Incoming Offers */
  offersSection: { gap: 10 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  liveDotWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
  },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  offerCountBadge: {
    backgroundColor: '#FEE2E2',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  offerCountText: { fontSize: 11, fontWeight: '800', color: COLORS.danger },
  offerCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: COLORS.teal,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  offerAccent: { width: 5, backgroundColor: COLORS.teal },
  offerContent: { flex: 1, padding: 13 },
  offerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  offerCode: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  offerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.background,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  offerBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.teal,
  },
  offerBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.teal },
  offerMeta: { fontSize: 13, fontWeight: '600', color: COLORS.primary, marginTop: 4 },
  offerAddress: { fontSize: 12.5, color: COLORS.muted, marginTop: 2 },
  smallLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.navy,
    marginTop: 10,
    marginBottom: 5,
  },
  driverRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  driverChip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: COLORS.background,
  },
  driverChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  driverChipText: { fontSize: 11.5, fontWeight: '700', color: COLORS.navy },
  etaInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    backgroundColor: COLORS.surface,
    fontSize: 13,
    color: COLORS.navy,
  },
  offerActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  acceptBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.teal,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  acceptBtnText: { color: COLORS.surface, fontSize: 13, fontWeight: '700' },
  rejectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  rejectBtnText: { color: COLORS.danger, fontSize: 13, fontWeight: '700' },

  idleOfferBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  idleOfferIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idleOfferText: { flex: 1, fontSize: 12, color: COLORS.navy, lineHeight: 17 },

  /* Booking Cards */
  cardsList: { gap: 11 },
  bookingCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  cardPressed: { opacity: 0.92, transform: [{ scale: 0.992 }] },
  cardAccentBar: { width: 5 },
  cardMain: { flex: 1 },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  thumbWrap: {
    width: 66,
    height: 54,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tankerThumb: { width: 62, height: 48 },
  cardInfo: { flex: 1, gap: 4 },
  codeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  bookingCode: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.navy,
    flexShrink: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusPillText: { fontSize: 10.5, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 11.5, color: COLORS.text, flex: 1 },
  amountCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingLeft: 2,
  },
  amountText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
  },

  cardFooterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: '#DCF1EE',
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 8,
  },
  footerItem: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerDivider: {
    width: 1,
    height: 14,
    backgroundColor: COLORS.border,
  },
  footerLabel: { fontSize: 11, color: COLORS.text, flex: 1 },
  footerBold: { fontWeight: '700', color: COLORS.navy },

  /* Loading & Empty */
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
  },
  loadingText: { fontSize: 13.5, color: COLORS.muted, fontWeight: '600' },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy },
  emptySub: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  resetFilterBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  resetFilterBtnText: { color: COLORS.surface, fontSize: 13, fontWeight: '700' },

  /* Modals */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 10,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 6,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy, marginBottom: 4 },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  sheetOptionActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  sheetOptionText: { fontSize: 14, fontWeight: '600', color: COLORS.navy },
  sheetSectionLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.muted,
    marginTop: 4,
  },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modalChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  modalChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  modalChipText: { fontSize: 13, fontWeight: '600', color: COLORS.navy },
  sheetFooterRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  sheetClearBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  sheetClearText: { fontSize: 14, fontWeight: '700', color: COLORS.navy },
  sheetApplyBtn: {
    flex: 1.5,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  sheetApplyText: { fontSize: 14, fontWeight: '700', color: COLORS.surface },
});
