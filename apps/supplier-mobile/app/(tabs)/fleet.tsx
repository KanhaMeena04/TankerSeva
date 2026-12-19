import { useMemo, useState } from 'react';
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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { TANKER_STATUSES } from '@tankerseva/shared-constants';
import type { TankerDTO } from '@tankerseva/shared-types';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

type FleetFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

function isTankerActive(status: string): boolean {
  return (
    status === TANKER_STATUSES.AVAILABLE ||
    status === TANKER_STATUSES.ASSIGNED ||
    status === TANKER_STATUSES.IN_TRANSIT
  );
}

function getTankerStatusMeta(status: string): {
  label: string;
  bg: string;
  text: string;
  dot: string;
} {
  if (status === TANKER_STATUSES.AVAILABLE) {
    return { label: 'Available', bg: COLORS.sand, text: COLORS.teal, dot: COLORS.teal };
  }
  if (status === TANKER_STATUSES.ASSIGNED || status === TANKER_STATUSES.IN_TRANSIT) {
    return {
      label: status === TANKER_STATUSES.IN_TRANSIT ? 'On Route' : 'Assigned',
      bg: COLORS.background,
      text: COLORS.primary,
      dot: COLORS.primary,
    };
  }
  if (status === TANKER_STATUSES.UNDER_MAINTENANCE) {
    return { label: 'Maintenance', bg: COLORS.background, text: COLORS.warning, dot: COLORS.warning };
  }
  return { label: 'Inactive', bg: '#FEE2E2', text: COLORS.danger, dot: COLORS.danger };
}

export default function SupplierFleetScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FleetFilter>('ALL');
  const [menuTanker, setMenuTanker] = useState<TankerDTO | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const {
    data: tankersRes,
    isLoading,
    refetch: refetchTankers,
  } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });

  const { data: driversRes, refetch: refetchDrivers } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });

  const statusMutation = useMutation({
    mutationFn: ({ tankerId, status }: { tankerId: string; status: string }) =>
      supplierApi.suppliers.updateTankerStatus(tankerId, status),
    onSuccess: () => {
      setMenuTanker(null);
      void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] });
    },
    onError: () => Alert.alert('Update Failed', 'Could not update tanker status right now.'),
  });

  const tankers = tankersRes?.data ?? [];
  const drivers = driversRes?.data ?? [];

  const counts = useMemo(() => {
    const active = tankers.filter((t) => isTankerActive(t.status)).length;
    const totalCapacity = tankers.reduce((sum, t) => sum + (t.capacityLiters || 0), 0);
    return {
      total: tankers.length,
      active,
      inactive: tankers.length - active,
      totalCapacity,
    };
  }, [tankers]);

  const visibleTankers = useMemo(() => {
    if (filter === 'ACTIVE') return tankers.filter((t) => isTankerActive(t.status));
    if (filter === 'INACTIVE') return tankers.filter((t) => !isTankerActive(t.status));
    return tankers;
  }, [tankers, filter]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([refetchTankers(), refetchDrivers()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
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
              <View style={styles.brandRow}>
                <View style={styles.logoRing}>
                  <Image
                    source={require('../../assets/partner-drop-mark.png')}
                    style={styles.logo}
                    resizeMode="contain"
                  />
                </View>
                <View style={styles.brandTextBlock}>
                  <Text style={styles.brandTitle}>
                    Tanker<Text style={styles.brandTitleAccent}>Seva</Text>
                  </Text>
                  <View style={styles.partnerBadge}>
                    <Text style={styles.partnerBadgeText}>Supplier Partner</Text>
                  </View>
                </View>
              </View>

              <View style={styles.headerIcons}>
                <Pressable
                  accessibilityLabel="Bookings"
                  style={styles.iconGlass}
                  onPress={() => router.push('/(tabs)/bookings')}
                >
                  <Ionicons name="notifications-outline" size={20} color={COLORS.surface} />
                </Pressable>
                <Pressable
                  accessibilityLabel="Drivers"
                  style={styles.iconGlass}
                  onPress={() => router.push('/drivers')}
                >
                  <Ionicons name="people-outline" size={20} color={COLORS.surface} />
                </Pressable>
              </View>
            </View>

            <View style={styles.titleRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.pageTitle}>My Tankers ({counts.total})</Text>
                <Text style={styles.pageSubtitle}>Manage your tankers and drivers</Text>
              </View>

              <Pressable
                style={({ pressed }) => [styles.addPillBtn, pressed && styles.pressed]}
                onPress={() => router.push('/fleet/add')}
              >
                <Ionicons name="add" size={18} color={COLORS.navy} />
                <Text style={styles.addPillText}>Add Tanker</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {/* 3 Overlapping KPI Tiles */}
          <View style={styles.statsRow}>
            <View style={styles.statTile}>
              <View style={[styles.statIcon, { backgroundColor: COLORS.background }]}>
                <MaterialCommunityIcons name="tanker-truck" size={19} color={COLORS.teal} />
              </View>
              <Text style={styles.statVal}>{counts.total}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Total Tankers
              </Text>
            </View>

            <View style={styles.statTile}>
              <View style={[styles.statIcon, { backgroundColor: COLORS.background }]}>
                <Ionicons name="water-outline" size={19} color={COLORS.primary} />
              </View>
              <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>
                {counts.totalCapacity.toLocaleString('en-IN')} L
              </Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Total Capacity
              </Text>
            </View>

            <View style={styles.statTile}>
              <View style={[styles.statIcon, { backgroundColor: COLORS.background }]}>
                <Ionicons name="checkmark-circle-outline" size={19} color={COLORS.teal} />
              </View>
              <Text style={styles.statVal}>{counts.active}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Active Tankers
              </Text>
            </View>
          </View>

          {/* Filter Pills */}
          <View style={styles.filterRow}>
            {(
              [
                { key: 'ALL', label: `All (${counts.total})` },
                { key: 'ACTIVE', label: `Active (${counts.active})` },
                { key: 'INACTIVE', label: `Inactive (${counts.inactive})` },
              ] as Array<{ key: FleetFilter; label: string }>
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

          {/* Tanker Cards */}
          {isLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.emptySub}>Loading your fleet...</Text>
            </View>
          ) : visibleTankers.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <MaterialCommunityIcons name="tanker-truck" size={34} color={COLORS.primary} />
              </View>
              <Text style={styles.emptyTitle}>No tankers found</Text>
              <Text style={styles.emptySub}>
                {tankers.length === 0
                  ? 'Register your first water tanker to start accepting bookings.'
                  : 'Try switching the status filter above.'}
              </Text>
              <Pressable style={styles.emptyBtn} onPress={() => router.push('/fleet/add')}>
                <Ionicons name="add" size={17} color={COLORS.surface} />
                <Text style={styles.emptyBtnText}>Add New Tanker</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.listWrap}>
              {visibleTankers.map((t) => {
                const statusMeta = getTankerStatusMeta(t.status);
                const driver = t.assignedDriverId
                  ? drivers.find((d) => d.id === t.assignedDriverId)
                  : drivers.find((d) => d.assignedTankerId === t.id);
                const waterLabel =
                  t.waterEligibility.length > 0
                    ? t.waterEligibility
                        .map((w) =>
                          w
                            .replace(/_/g, ' ')
                            .toLowerCase()
                            .replace(/\b\w/g, (c) => c.toUpperCase())
                        )
                        .join(', ')
                    : 'Standard';
                const approxWeightTons = ((t.capacityLiters || 0) / 1000 * 1.27).toFixed(1);

                return (
                  <View key={t.id} style={styles.tankerCard}>
                    <View style={styles.cardTop}>
                      <View style={styles.thumbWrap}>
                        <Image
                          source={require('../../assets/tanker.png')}
                          style={styles.thumbImg}
                          resizeMode="contain"
                        />
                      </View>

                      <View style={styles.cardInfo}>
                        <View style={styles.vehRow}>
                          <Text style={styles.vehNum} numberOfLines={1}>
                            {t.vehicleNumber}
                          </Text>
                          <View style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}>
                            <View style={[styles.statusDot, { backgroundColor: statusMeta.dot }]} />
                            <Text style={[styles.statusText, { color: statusMeta.text }]}>
                              {statusMeta.label}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.metaLine}>
                          <Ionicons name="water-outline" size={14} color={COLORS.teal} />
                          <Text style={styles.metaText} numberOfLines={1}>
                            {t.capacityLiters.toLocaleString('en-IN')} L  |  {waterLabel}
                          </Text>
                        </View>

                        <View style={styles.metaLine}>
                          <Ionicons name="person-outline" size={14} color={COLORS.navy} />
                          <Text style={styles.metaText} numberOfLines={1}>
                            Driver:{' '}
                            <Text
                              style={{
                                fontWeight: '700',
                                color: driver ? COLORS.navy : COLORS.danger,
                              }}
                            >
                              {driver ? driver.name : 'Not Assigned'}
                            </Text>
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        hitSlop={10}
                        style={styles.menuBtn}
                        onPress={() => setMenuTanker(t)}
                      >
                        <Ionicons name="ellipsis-vertical" size={19} color={COLORS.navy} />
                      </Pressable>
                    </View>

                    {/* Footer Spec Strip */}
                    <View style={styles.specStrip}>
                      <View style={styles.specItem}>
                        <MaterialCommunityIcons name="tanker-truck" size={15} color={COLORS.teal} />
                        <View>
                          <Text style={styles.specLabel}>Capacity</Text>
                          <Text style={styles.specVal}>
                            {t.capacityLiters.toLocaleString('en-IN')} L
                          </Text>
                        </View>
                      </View>

                      <View style={styles.specDivider} />

                      <View style={styles.specItem}>
                        <Ionicons
                          name={t.documentsVerified ? 'shield-checkmark-outline' : 'time-outline'}
                          size={15}
                          color={t.documentsVerified ? COLORS.teal : COLORS.warning}
                        />
                        <View>
                          <Text style={styles.specLabel}>Documents</Text>
                          <Text style={styles.specVal}>
                            {t.documentsVerified ? 'Verified' : 'Pending'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.specDivider} />

                      <View style={styles.specItem}>
                        <MaterialCommunityIcons name="weight" size={15} color={COLORS.primary} />
                        <View>
                          <Text style={styles.specLabel}>Est. Load</Text>
                          <Text style={styles.specVal}>{approxWeightTons} Ton</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Tanker Status Action Sheet */}
      <Modal
        visible={!!menuTanker}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuTanker(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setMenuTanker(null)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>{menuTanker?.vehicleNumber}</Text>
            <Text style={styles.sheetSub}>Update tanker availability status</Text>

            {[
              {
                status: TANKER_STATUSES.AVAILABLE,
                label: 'Mark Available',
                icon: 'checkmark-circle-outline' as const,
                color: COLORS.teal,
                bg: COLORS.sand,
              },
              {
                status: TANKER_STATUSES.UNDER_MAINTENANCE,
                label: 'Under Maintenance',
                icon: 'construct-outline' as const,
                color: COLORS.warning,
                bg: COLORS.background,
              },
              {
                status: TANKER_STATUSES.INACTIVE,
                label: 'Mark Inactive',
                icon: 'pause-circle-outline' as const,
                color: COLORS.danger,
                bg: '#FEE2E2',
              },
            ].map((opt) => {
              const selected = menuTanker?.status === opt.status;
              return (
                <Pressable
                  key={opt.status}
                  disabled={statusMutation.isPending}
                  style={[styles.actionRow, selected && styles.actionRowActive]}
                  onPress={() =>
                    menuTanker &&
                    statusMutation.mutate({ tankerId: menuTanker.id, status: opt.status })
                  }
                >
                  <View style={[styles.actionIconWrap, { backgroundColor: opt.bg }]}>
                    <Ionicons name={opt.icon} size={20} color={opt.color} />
                  </View>
                  <Text style={styles.actionLabel}>{opt.label}</Text>
                  {selected && <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />}
                </Pressable>
              );
            })}

            <Pressable
              style={styles.manageDriversLink}
              onPress={() => {
                setMenuTanker(null);
                router.push('/drivers');
              }}
            >
              <Ionicons name="people-outline" size={18} color={COLORS.primary} />
              <Text style={styles.manageDriversText}>Manage Drivers</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

  headerOuter: {
    backgroundColor: COLORS.navy,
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
    backgroundColor: 'rgba(8, 120, 201, 0.26)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -65,
    right: -25,
    width: 210,
    height: 210,
    borderRadius: 105,
    backgroundColor: 'rgba(0, 159, 154, 0.26)',
  },
  headerInner: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 46,
    gap: 18,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  logoRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(37, 188, 235, 0.45)',
  },
  logo: { width: 26, height: 26 },
  brandTextBlock: { alignItems: 'flex-start', gap: 3 },
  brandTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.surface,
    letterSpacing: -0.4,
    lineHeight: 22,
  },
  brandTitleAccent: { color: COLORS.aqua },
  partnerBadge: {
    backgroundColor: COLORS.teal,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
  },
  partnerBadgeText: { fontSize: 10, color: COLORS.surface, fontWeight: '800', letterSpacing: 0.3 },
  headerIcons: { flexDirection: 'row', gap: 10 },
  iconGlass: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pageTitle: { fontSize: 24, fontWeight: '900', color: COLORS.surface, letterSpacing: -0.4 },
  pageSubtitle: { fontSize: 12.5, color: COLORS.sand, marginTop: 2 },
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

  body: { paddingHorizontal: 16, marginTop: -30, gap: 14 },

  statsRow: { flexDirection: 'row', gap: 10 },
  statTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 13,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 4,
    ...SOFT_SHADOW,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statVal: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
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
  filterText: { fontSize: 12.5, fontWeight: '800', color: COLORS.navy },

  listWrap: { gap: 12 },
  tankerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SOFT_SHADOW,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 11,
  },
  thumbWrap: {
    width: 78,
    height: 64,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: 72, height: 56 },
  cardInfo: { flex: 1, gap: 4 },
  vehRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  vehNum: { fontSize: 15.5, fontWeight: '900', color: COLORS.navy, letterSpacing: 0.2 },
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
  metaText: { fontSize: 12, color: COLORS.muted, flex: 1 },
  menuBtn: { padding: 4, alignSelf: 'flex-start' },

  specStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  specItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  specDivider: { width: 1, height: 24, backgroundColor: COLORS.border },
  specLabel: { fontSize: 10, color: COLORS.muted, fontWeight: '600' },
  specVal: { fontSize: 12, color: COLORS.navy, fontWeight: '800' },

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

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.48)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 10,
  },
  sheetHandle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 6,
  },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: COLORS.navy },
  sheetSub: { fontSize: 12.5, color: COLORS.muted, marginBottom: 4 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  actionRowActive: { borderColor: COLORS.primary, backgroundColor: COLORS.surface },
  actionIconWrap: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { flex: 1, fontSize: 14.5, fontWeight: '700', color: COLORS.navy },
  manageDriversLink: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: COLORS.background,
  },
  manageDriversText: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
});
