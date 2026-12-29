import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Image,
  Linking,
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
import { COLORS } from '../../src/theme/colors';
import type { SupplierBookingItemRecord } from '../../src/utils/bookingUi';

type DriverFilter = 'ALL' | 'ASSIGNED' | 'UNASSIGNED';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export default function DriversManagementScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<DriverFilter>('ALL');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const {
    data: driversRes,
    isLoading,
    refetch: refetchDrivers,
  } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });

  const { data: tankersRes, refetch: refetchTankers } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });

  const { data: itemsRes, refetch: refetchItems } = useQuery({
    queryKey: ['sup-items'],
    queryFn: () => supplierApi.suppliers.listSupplierBookings(),
  });

  const { data: ledgerRes } = useQuery({
    queryKey: ['sup-driver-cash-ledger'],
    queryFn: () =>
      supplierHttpClient.get<{
        totalCodMinor: number;
        totalOnlineMinor: number;
        drivers: Array<{
          driverId: string;
          name: string;
          codCollectedMinor: number;
          onlineCollectedMinor: number;
          onTimeDeliveries: number;
          totalDeliveriesCompleted: number;
          onTimeBonusMinor: number;
        }>;
      }>('/suppliers/drivers/cash-ledger'),
  });
  const ledgerByDriver = useMemo(() => {
    const map = new Map<
      string,
      {
        codCollectedMinor: number;
        onlineCollectedMinor: number;
        onTimeDeliveries: number;
        totalDeliveriesCompleted: number;
        onTimeBonusMinor: number;
      }
    >();
    for (const row of ledgerRes?.data?.drivers ?? []) {
      map.set(row.driverId, row);
    }
    return map;
  }, [ledgerRes]);

  const drivers = driversRes?.data ?? [];
  const tankers = tankersRes?.data ?? [];
  const bookings = (itemsRes?.data as SupplierBookingItemRecord[]) ?? [];

  const enriched = useMemo(() => {
    return drivers.map((d) => {
      const assignedTanker =
        (d.assignedTankerId ? tankers.find((t) => t.id === d.assignedTankerId) : undefined) ??
        tankers.find((t) => t.assignedDriverId === d.id);
      const driverTrips = bookings.filter((b) => String(b.assignedDriverId ?? '') === d.id);
      const completedTrips = driverTrips.filter(
        (b) => b.status === 'DELIVERED' || b.status === 'COMPLETED'
      ).length;
      return {
        driver: d,
        tanker: assignedTanker,
        isAssigned: !!assignedTanker,
        totalTrips: driverTrips.length,
        completedTrips,
      };
    });
  }, [drivers, tankers, bookings]);

  const counts = useMemo(() => {
    const assigned = enriched.filter((e) => e.isAssigned).length;
    return {
      total: enriched.length,
      assigned,
      unassigned: enriched.length - assigned,
    };
  }, [enriched]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((e) => {
      if (filter === 'ASSIGNED' && !e.isAssigned) return false;
      if (filter === 'UNASSIGNED' && e.isAssigned) return false;
      if (!q) return true;
      return (
        e.driver.name.toLowerCase().includes(q) ||
        e.driver.mobile.toLowerCase().includes(q) ||
        (e.driver.licenceNumber ?? '').toLowerCase().includes(q) ||
        (e.tanker?.vehicleNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [enriched, filter, search]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([refetchDrivers(), refetchTankers(), refetchItems()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView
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
        {/* Top Curved Header */}
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <View style={styles.headerTopRow}>
              <Pressable style={styles.backBtn} onPress={() => router.back()}>
                <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
              </Pressable>
              <Image
                source={require('../../assets/logo.png')}
                style={{ width: 154, height: 42 }}
                resizeMode="contain"
              />
              <Pressable
                style={styles.backBtn}
                onPress={() => router.push('/(tabs)/fleet')}
              >
                <MaterialCommunityIcons name="tanker-truck" size={20} color={COLORS.navy} />
              </Pressable>
            </View>

            <View style={styles.titleRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.pageTitle}>My Drivers ({counts.total})</Text>
                <Text style={styles.pageSubtitle}>Manage drivers and assign tankers</Text>
              </View>

              <Pressable
                style={({ pressed }) => [styles.addPillBtn, pressed && styles.pressed]}
                onPress={() => router.push('/drivers/add')}
              >
                <Ionicons name="add" size={18} color={COLORS.navy} />
                <Text style={styles.addPillText}>Add Driver</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {/* 3 Overlapping Stat Tiles */}
          <View style={styles.statsRow}>
            <View style={styles.statTile}>
              <View style={[styles.statIcon, { backgroundColor: COLORS.background }]}>
                <Ionicons name="people-outline" size={19} color={COLORS.teal} />
              </View>
              <Text style={styles.statVal}>{counts.total}</Text>
              <Text style={styles.statLabel}>Total Drivers</Text>
            </View>

            <View style={styles.statTile}>
              <View style={[styles.statIcon, { backgroundColor: COLORS.background }]}>
                <MaterialCommunityIcons name="tanker-truck" size={19} color={COLORS.teal} />
              </View>
              <Text style={styles.statVal}>{counts.assigned}</Text>
              <Text style={styles.statLabel}>Assigned</Text>
            </View>

            <View style={styles.statTile}>
              <View style={[styles.statIcon, { backgroundColor: COLORS.background }]}>
                <Ionicons name="person-outline" size={19} color={COLORS.warning} />
              </View>
              <Text style={styles.statVal}>{counts.unassigned}</Text>
              <Text style={styles.statLabel}>Unassigned</Text>
            </View>
          </View>

          {/* Filter Pills */}
          <View style={styles.filterRow}>
            {(
              [
                { key: 'ALL', label: `All (${counts.total})` },
                { key: 'ASSIGNED', label: `Assigned (${counts.assigned})` },
                { key: 'UNASSIGNED', label: `Unassigned (${counts.unassigned})` },
              ] as Array<{ key: DriverFilter; label: string }>
            ).map((tab) => {
              const selected = filter === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  style={[styles.filterPill, selected && styles.filterPillActive]}
                  onPress={() => setFilter(tab.key)}
                >
                  <Text style={[styles.filterText, selected && { color: COLORS.surface }]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Search Bar */}
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={19} color={COLORS.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search driver by name, mobile or tanker..."
              placeholderTextColor={COLORS.muted}
              style={styles.searchInput}
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={COLORS.muted} />
              </Pressable>
            )}
          </View>

          {/* Driver Cash / UPI Settlement Ledger Summary */}
          {ledgerRes?.data && (
            <View
              style={{
                backgroundColor: '#FEF9E7',
                borderWidth: 1,
                borderColor: '#E5DDA9',
                borderRadius: 16,
                padding: 14,
                marginBottom: 12,
                gap: 6,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.navy }}>
                Driver Cash &amp; UPI Settlement Ledger
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
                <View>
                  <Text style={{ fontSize: 11, color: '#64748B' }}>COD Cash with Drivers</Text>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#B45309' }}>
                    ₹{Math.round((ledgerRes.data.totalCodMinor ?? 0) / 100).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 11, color: '#64748B' }}>Online UPI Settled</Text>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#059669' }}>
                    ₹{Math.round((ledgerRes.data.totalOnlineMinor ?? 0) / 100).toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Driver Cards */}
          {isLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.emptySub}>Loading drivers...</Text>
            </View>
          ) : visible.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons name="people-outline" size={32} color={COLORS.primary} />
              </View>
              <Text style={styles.emptyTitle}>No drivers found</Text>
              <Text style={styles.emptySub}>
                {drivers.length === 0
                  ? 'Create driver accounts to assign tankers and execute deliveries.'
                  : 'Try clearing your search or changing the filter.'}
              </Text>
              <Pressable style={styles.emptyBtn} onPress={() => router.push('/drivers/add')}>
                <Ionicons name="add" size={17} color={COLORS.surface} />
                <Text style={styles.emptyBtnText}>Add New Driver</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.listWrap}>
              {visible.map(({ driver, tanker, isAssigned, totalTrips, completedTrips }) => {
                const lRow = ledgerByDriver.get(driver.id);
                return (
                <View key={driver.id}>
                  {lRow && (lRow.codCollectedMinor > 0 || lRow.onTimeDeliveries > 0) && (
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        backgroundColor: '#F8FAFC',
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderTopLeftRadius: 12,
                        borderTopRightRadius: 12,
                        borderWidth: 1,
                        borderBottomWidth: 0,
                        borderColor: '#E2E8F0',
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                        Cash Due: ₹{Math.round(lRow.codCollectedMinor / 100)}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#059669' }}>
                        On-Time: {lRow.onTimeDeliveries}/{lRow.totalDeliveriesCompleted} (Bonus ₹
                        {Math.round(lRow.onTimeBonusMinor / 100)})
                      </Text>
                    </View>
                  )}
                <Pressable
                  key={driver.id}
                  style={({ pressed }) => [styles.driverCard, pressed && styles.pressed]}
                  onPress={() => router.push(`/drivers/${driver.id}`)}
                >
                  <View style={styles.cardTop}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{getInitials(driver.name)}</Text>
                    </View>

                    <View style={styles.cardInfo}>
                      <View style={styles.nameRow}>
                        <Text style={styles.driverName} numberOfLines={1}>
                          {driver.name}
                        </Text>
                        <View
                          style={[
                            styles.statusPill,
                            { backgroundColor: isAssigned ? COLORS.sand : COLORS.background },
                          ]}
                        >
                          <View
                            style={[
                              styles.statusDot,
                              { backgroundColor: isAssigned ? COLORS.teal : COLORS.warning },
                            ]}
                          />
                          <Text
                            style={[
                              styles.statusText,
                              { color: isAssigned ? COLORS.teal : COLORS.warning },
                            ]}
                          >
                            {isAssigned ? 'Assigned' : 'Unassigned'}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        style={styles.metaLine}
                        onPress={() =>
                          void Linking.openURL(`tel:${driver.mobile.replace(/[^\d+]/g, '')}`).catch(
                            () => undefined
                          )
                        }
                      >
                        <Ionicons name="call-outline" size={13} color={COLORS.primary} />
                        <Text style={[styles.metaText, { color: COLORS.primary, fontWeight: '600' }]}>
                          {driver.mobile}
                        </Text>
                      </Pressable>

                      <View style={styles.metaLine}>
                        <MaterialCommunityIcons name="tanker-truck" size={14} color={COLORS.teal} />
                        <Text style={styles.metaText} numberOfLines={1}>
                          {tanker
                            ? `${tanker.vehicleNumber} (${tanker.capacityLiters.toLocaleString('en-IN')} L)`
                            : 'No tanker assigned'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.viewChip}>
                      <Text style={styles.viewChipText}>View</Text>
                      <Ionicons name="chevron-forward" size={14} color={COLORS.primary} />
                    </View>
                  </View>

                  <View style={styles.footerStrip}>
                    <View style={styles.footerStat}>
                      <Ionicons name="calendar-outline" size={14} color={COLORS.navy} />
                      <Text style={styles.footerText}>
                        Trips: <Text style={styles.footerBold}>{totalTrips}</Text>
                      </Text>
                    </View>
                    <View style={styles.footerDivider} />
                    <View style={styles.footerStat}>
                      <Ionicons name="checkmark-done-outline" size={14} color={COLORS.teal} />
                      <Text style={styles.footerText}>
                        Done: <Text style={styles.footerBold}>{completedTrips}</Text>
                      </Text>
                    </View>
                    <View style={styles.footerDivider} />
                    <View style={styles.footerStat}>
                      <Ionicons name="card-outline" size={14} color={COLORS.teal} />
                      <Text style={styles.footerText} numberOfLines={1}>
                        {driver.licenceNumber ? driver.licenceNumber.slice(-6) : '—'}
                      </Text>
                    </View>
                  </View>
                </Pressable>
                </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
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
  scrollContent: { paddingBottom: 32 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

  headerOuter: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
    position: 'relative',
  },
  headerGlowLeft: {
    position: 'absolute',
    top: -45,
    left: -35,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -65,
    right: -25,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(209, 162, 34, 0.30)',
  },
  headerInner: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 46,
    gap: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandCenter: { fontSize: 16, fontWeight: '800', color: COLORS.navy },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pageTitle: { fontSize: 24, fontWeight: '900', color: COLORS.navy, letterSpacing: -0.4 },
  pageSubtitle: { fontSize: 12.5, color: '#334155', fontWeight: '600', marginTop: 2 },
  addPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  addPillText: { fontSize: 13, fontWeight: '800', color: COLORS.navy },

  body: { paddingHorizontal: 16, marginTop: -30, gap: 13 },

  statsRow: { flexDirection: 'row', gap: 10 },
  statTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
    ...SOFT_SHADOW,
  },
  statIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statVal: { fontSize: 17, fontWeight: '900', color: COLORS.navy, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11, fontWeight: '600', color: COLORS.muted },

  filterRow: { flexDirection: 'row', gap: 9 },
  filterPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  filterPillActive: { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
  filterText: { fontSize: 12, fontWeight: '800', color: COLORS.navy },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    height: 48,
    gap: 9,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: COLORS.navy, paddingVertical: 0 },

  listWrap: { gap: 12 },
  driverCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SOFT_SHADOW,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.background,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '900', color: COLORS.primary },
  cardInfo: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  driverName: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 10.5, fontWeight: '800' },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12, color: COLORS.muted },
  viewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.background,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  viewChipText: { fontSize: 11.5, fontWeight: '800', color: COLORS.primary },

  footerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  footerStat: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  footerDivider: { width: 1, height: 14, backgroundColor: COLORS.border },
  footerText: { fontSize: 11.5, color: COLORS.muted },
  footerBold: { fontWeight: '800', color: COLORS.navy },

  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 24,
    paddingVertical: 36,
    gap: 8,
    ...SOFT_SHADOW,
  },
  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.navy },
  emptySub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 19 },
  emptyBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  emptyBtnText: { fontSize: 13.5, fontWeight: '800', color: COLORS.surface },
});
