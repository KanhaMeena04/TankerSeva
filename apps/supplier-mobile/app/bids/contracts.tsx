import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  fetchSupplierOpportunities,
  useBidsStore,
  type ContractCategory,
  type OpportunityKind,
  type OpportunityRecord,
} from '../../src/store/bidsStore';
import { BidAgreementModal } from '../../src/components/BidAgreementModal';
import { COLORS } from '../../src/theme/colors';
import { formatInrCompact } from '../../src/utils/bookingUi';

const CONTRACT_FILTERS: Array<{ key: 'ALL' | ContractCategory; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'SOCIETY', label: 'Society' },
  { key: 'HOSPITAL', label: 'Hospital' },
  { key: 'INDUSTRY', label: 'Industry' },
  { key: 'OTHER', label: 'Others' },
];

const SCHEDULED_FILTERS: Array<{ key: 'ALL' | 'TODAY' | 'TOMORROW' | 'THIS_WEEK'; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'TODAY', label: 'Today' },
  { key: 'TOMORROW', label: 'Tomorrow' },
  { key: 'THIS_WEEK', label: 'This Week' },
];

export default function AvailableContractsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [kind, setKind] = useState<OpportunityKind>(
    params.tab === 'SCHEDULED' ? 'SCHEDULED' : 'CONTRACT'
  );
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ContractCategory>('ALL');
  const [timeFilter, setTimeFilter] = useState<'ALL' | 'TODAY' | 'TOMORROW' | 'THIS_WEEK'>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [agreedIds, setAgreedIds] = useState<Record<string, boolean>>({});
  const [agreementItem, setAgreementItem] = useState<OpportunityRecord | null>(null);

  const bids = useBidsStore((s) => s.bids);
  const bookmarkedIds = useBidsStore((s) => s.bookmarkedIds);
  const toggleBookmark = useBidsStore((s) => s.toggleBookmark);
  const hydrate = useBidsStore((s) => s.hydrate);
  const hydrated = useBidsStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['sup-b2b-opportunities'],
    queryFn: fetchSupplierOpportunities,
  });

  const allItems = data?.items ?? [];
  const contractsCount = allItems.filter((i) => i.kind === 'CONTRACT').length;
  const scheduledCount = allItems.filter((i) => i.kind === 'SCHEDULED').length;

  const visibleItems = useMemo(() => {
    return allItems.filter((item) => {
      if (item.kind !== kind) return false;
      if (kind === 'CONTRACT' && categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (kind === 'SCHEDULED' && timeFilter !== 'ALL' && item.timeBucket !== timeFilter) {
        return false;
      }
      return true;
    });
  }, [allItems, kind, categoryFilter, timeFilter]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
          </Pressable>
          <Text style={styles.headerTitle}>
            {kind === 'CONTRACT' ? 'Available Contracts' : 'Scheduled Bookings'}
          </Text>
          <Pressable style={styles.backBtn} onPress={() => router.push('/bids/my-bids')}>
            <Ionicons name="document-text-outline" size={19} color={COLORS.surface} />
          </Pressable>
        </SafeAreaView>
      </View>

      <View style={styles.controlsWrap}>
        {/* Primary Segmented Switch */}
        <View style={styles.segmentTrack}>
          <Pressable
            style={[styles.segmentBtn, kind === 'CONTRACT' && styles.segmentBtnActive]}
            onPress={() => setKind('CONTRACT')}
          >
            <MaterialCommunityIcons
              name="office-building-outline"
              size={17}
              color={kind === 'CONTRACT' ? COLORS.surface : COLORS.navy}
            />
            <Text style={[styles.segmentText, kind === 'CONTRACT' && { color: COLORS.surface }]}>
              Contracts ({contractsCount})
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segmentBtn, kind === 'SCHEDULED' && styles.segmentBtnActive]}
            onPress={() => setKind('SCHEDULED')}
          >
            <Ionicons
              name="calendar-outline"
              size={16}
              color={kind === 'SCHEDULED' ? COLORS.surface : COLORS.navy}
            />
            <Text style={[styles.segmentText, kind === 'SCHEDULED' && { color: COLORS.surface }]}>
              Scheduled ({scheduledCount})
            </Text>
          </Pressable>
        </View>

        {/* Secondary Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {kind === 'CONTRACT'
            ? CONTRACT_FILTERS.map((f) => {
                const active = categoryFilter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setCategoryFilter(f.key)}
                  >
                    <Text style={[styles.filterText, active && { color: COLORS.surface }]}>
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })
            : SCHEDULED_FILTERS.map((f) => {
                const active = timeFilter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setTimeFilter(f.key)}
                  >
                    <Text style={[styles.filterText, active && { color: COLORS.surface }]}>
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
        </ScrollView>

        {data?.usingPreview && (
          <View style={styles.previewNotice}>
            <Ionicons name="information-circle-outline" size={16} color={COLORS.primary} />
            <Text style={styles.previewNoticeText}>
              Showing preview opportunities (no active B2B contracts in API yet).
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.listContent}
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
        {isLoading ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator color={COLORS.primary} />
          </View>
        ) : visibleItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="search-outline" size={32} color={COLORS.muted} />
            <Text style={styles.emptyTitle}>No opportunities match</Text>
            <Text style={styles.emptySub}>Try switching the category or time filter.</Text>
          </View>
        ) : (
          visibleItems.map((item) => {
            const bookmarked = bookmarkedIds.includes(item.id);
            const iconName =
              item.category === 'HOSPITAL'
                ? 'hospital-building'
                : item.category === 'INDUSTRY'
                  ? 'factory'
                  : item.kind === 'SCHEDULED'
                    ? 'water'
                    : 'home-city-outline';

            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.thumbBox}>
                    <MaterialCommunityIcons
                      name={iconName}
                      size={28}
                      color={item.kind === 'SCHEDULED' ? COLORS.primary : COLORS.teal}
                    />
                  </View>

                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <View style={styles.locRow}>
                      <Ionicons name="location-outline" size={13} color={COLORS.muted} />
                      <Text style={styles.locText} numberOfLines={1}>
                        {item.location}
                      </Text>
                    </View>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {item.kind === 'CONTRACT' ? 'Bulk Contract' : 'Scheduled'}
                      </Text>
                    </View>
                  </View>

                  <Pressable hitSlop={8} onPress={() => void toggleBookmark(item.id)}>
                    <Ionicons
                      name={bookmarked ? 'bookmark' : 'bookmark-outline'}
                      size={21}
                      color={bookmarked ? COLORS.primary : COLORS.muted}
                    />
                  </Pressable>
                </View>

                <View style={styles.metaGrid}>
                  <View style={styles.metaLine}>
                    <Ionicons name="calendar-outline" size={14} color={COLORS.navy} />
                    <Text style={styles.metaText}>{item.periodLabel}</Text>
                  </View>
                  <View style={styles.metaLine}>
                    <MaterialCommunityIcons name="tanker-truck" size={15} color={COLORS.teal} />
                    <Text style={styles.metaText}>
                      {item.kind === 'CONTRACT' ? 'Daily: ' : ''}
                      {item.tankersPerDay} {item.tankersPerDay === 1 ? 'Tanker' : 'Tankers'} (
                      {item.capacityLiters.toLocaleString('en-IN')} L)
                    </Text>
                  </View>
                  <View style={styles.metaLine}>
                    <Ionicons name="time-outline" size={14} color={COLORS.muted} />
                    <Text style={styles.metaText}>
                      Expected: {formatInrCompact(item.expectedRateMinor)} / Tanker
                    </Text>
                  </View>
                </View>

                {item.kind === 'CONTRACT' && (
                  <View style={{ backgroundColor: '#FEF3C7', borderRadius: 10, padding: 9, gap: 6 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                      Must read and agree to the Agreement before placing a bid. / बोली लगाने से पहले एग्रीमेंट को पढ़ना और सहमत होना अनिवार्य है।
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Pressable
                        onPress={() =>
                          setAgreedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                      >
                        <View
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 5,
                            borderWidth: 1.5,
                            borderColor: COLORS.primary,
                            backgroundColor: agreedIds[item.id] ? COLORS.primary : '#FFFFFF',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {agreedIds[item.id] && (
                            <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                          )}
                        </View>
                        <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.navy }}>
                          I read &amp; agree
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setAgreementItem(item)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: COLORS.primary,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 8,
                        }}
                      >
                        <Ionicons name="document-text-outline" size={14} color={COLORS.primary} />
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: COLORS.primary }}>
                          View Agreement
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {(() => {
                  const hasBid = Boolean(
                    item.alreadyBid || bids.some((b) => b.opportunityId === item.id)
                  );
                  const canBid = !hasBid && (item.kind === 'SCHEDULED' || Boolean(agreedIds[item.id]));
                  return (
                    <View style={styles.cardFooter}>
                      <View>
                        <Text style={styles.estLabel}>
                          {item.kind === 'CONTRACT' ? 'Est. Monthly Value' : 'Expected Price'}
                        </Text>
                        <Text style={styles.estValue}>
                          {formatInrCompact(item.estimatedMonthlyMinor)}
                          {item.kind === 'CONTRACT' ? ' / mo' : ''}
                        </Text>
                      </View>
                      <Pressable
                        disabled={!canBid}
                        style={({ pressed }) => [
                          styles.bidBtn,
                          hasBid && { backgroundColor: '#64748B', opacity: 0.75 },
                          !hasBid && !canBid && { opacity: 0.45 },
                          pressed && canBid && styles.pressed,
                        ]}
                        onPress={() =>
                          router.push({ pathname: '/bids/place', params: { id: item.id } })
                        }
                      >
                        <Text style={styles.bidBtnText}>
                          {hasBid ? 'Bid Requested ✓' : 'Place Bid'}
                        </Text>
                        {!hasBid && <Ionicons name="arrow-forward" size={16} color={COLORS.surface} />}
                      </Pressable>
                    </View>
                  );
                })()}
              </View>
            );
          })
        )}
      </ScrollView>

      <BidAgreementModal
        visible={Boolean(agreementItem)}
        opportunity={agreementItem}
        agreed={agreementItem ? Boolean(agreedIds[agreementItem.id]) : false}
        onAgreeChange={(next) => {
          if (agreementItem) {
            setAgreedIds((prev) => ({ ...prev, [agreementItem.id]: next }));
          }
        }}
        onClose={() => setAgreementItem(null)}
      />
    </View>
  );
}

const SOFT_SHADOW = Platform.select({
  ios: {
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  android: { elevation: 3 },
  default: { boxShadow: '0px 4px 16px rgba(18, 52, 86, 0.06)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  scroll: { flex: 1 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.985 }] },

  headerOuter: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  headerGlowLeft: {
    position: 'absolute',
    top: -40,
    left: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -55,
    right: -20,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(209, 162, 34, 0.30)',
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.navy },

  controlsWrap: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 10 },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  segmentBtnActive: { backgroundColor: COLORS.navy },
  segmentText: { fontSize: 12.5, fontWeight: '800', color: COLORS.navy },

  filterRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: COLORS.text },

  previewNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  previewNoticeText: { flex: 1, fontSize: 11.5, color: COLORS.muted, fontWeight: '500' },

  listContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 13 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 12,
    ...SOFT_SHADOW,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  thumbBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 15.5, fontWeight: '800', color: COLORS.text },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locText: { fontSize: 12, color: COLORS.muted },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 2,
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: COLORS.teal },

  metaGrid: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metaText: { fontSize: 12.5, color: COLORS.text, fontWeight: '600' },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  estLabel: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },
  estValue: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.navy,
    fontVariant: ['tabular-nums'],
  },
  bidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  bidBtnText: { fontSize: 13.5, fontWeight: '800', color: COLORS.surface },

  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 32,
    gap: 6,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12.5, color: COLORS.muted },
});
