import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';
import {
  formatDateTime,
  formatInrCompact,
  normalizeBookingItem,
  type SupplierBookingItemRecord,
} from '../../src/utils/bookingUi';

type DetailTab = 'OVERVIEW' | 'TANKERS' | 'TRIPS';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export default function DriverDetailsScreen() {
  const router = useRouter();
  const { driverId } = useLocalSearchParams<{ driverId: string }>();
  const [tab, setTab] = useState<DetailTab>('OVERVIEW');

  const { data: driversRes, isLoading } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });
  const { data: tankersRes } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });
  const { data: itemsRes } = useQuery({
    queryKey: ['sup-items'],
    queryFn: () => supplierApi.suppliers.listSupplierBookings(),
  });

  const drivers = driversRes?.data ?? [];
  const tankers = tankersRes?.data ?? [];
  const rawItems = (itemsRes?.data as SupplierBookingItemRecord[]) ?? [];

  const driver = drivers.find((d) => d.id === driverId);

  const assignedTankers = useMemo(() => {
    if (!driver) return [];
    return tankers.filter(
      (t) => t.id === driver.assignedTankerId || t.assignedDriverId === driver.id
    );
  }, [driver, tankers]);

  const driverTrips = useMemo(() => {
    if (!driver) return [];
    return rawItems
      .filter((i) => String(i.assignedDriverId ?? '') === driver.id)
      .map((i) => normalizeBookingItem(i, tankers, drivers));
  }, [driver, rawItems, tankers, drivers]);

  const completedCount = driverTrips.filter((t) => t.bucket === 'COMPLETED').length;
  const activeCount = driverTrips.filter((t) => t.bucket === 'ACTIVE').length;

  const handleCall = () => {
    if (!driver?.mobile) return;
    void Linking.openURL(`tel:${driver.mobile.replace(/[^\d+]/g, '')}`).catch(() =>
      Alert.alert('Dialer Unavailable', driver.mobile)
    );
  };

  if (isLoading) {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
            </Pressable>
            <Text style={styles.headerTitle}>Driver Details</Text>
            <View style={{ width: 40 }} />
          </SafeAreaView>
        </View>
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      </View>
    );
  }

  if (!driver) {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
            </Pressable>
            <Text style={styles.headerTitle}>Driver Details</Text>
            <View style={{ width: 40 }} />
          </SafeAreaView>
        </View>
        <View style={styles.center}>
          <Text style={styles.missingTitle}>Driver not found</Text>
          <Pressable style={styles.backBtnPrimary} onPress={() => router.back()}>
            <Text style={styles.backBtnPrimaryText}>Back to Drivers</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const driverCode = `DRV-${driver.id.slice(-4).toUpperCase()}`;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
          </Pressable>
          <Text style={styles.headerTitle}>Driver Details</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Profile Header Card */}
        <View style={styles.profileCard}>
          <View style={styles.profileTopRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getInitials(driver.name)}</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {driver.name}
                </Text>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: driver.isActive ? COLORS.sand : '#FEE2E2' },
                  ]}
                >
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: driver.isActive ? COLORS.teal : COLORS.danger },
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      { color: driver.isActive ? COLORS.teal : COLORS.danger },
                    ]}
                  >
                    {driver.isActive ? 'Active' : 'Inactive'}
                  </Text>
                </View>
              </View>
              <Text style={styles.mobile}>{driver.mobile}</Text>
              <Text style={styles.driverId}>Driver ID: {driverCode}</Text>
            </View>
          </View>

          <View style={styles.actionRow}>
            <Pressable style={styles.callBtn} onPress={handleCall}>
              <Ionicons name="call-outline" size={17} color={COLORS.surface} />
              <Text style={styles.callBtnText}>Call Driver</Text>
            </Pressable>
            <Pressable
              style={styles.fleetBtn}
              onPress={() => router.push('/(tabs)/fleet')}
            >
              <MaterialCommunityIcons name="tanker-truck" size={17} color={COLORS.primary} />
              <Text style={styles.fleetBtnText}>Manage Fleet</Text>
            </Pressable>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabsRow}>
          {(
            [
              { key: 'OVERVIEW', label: 'Overview' },
              { key: 'TANKERS', label: `Tankers (${assignedTankers.length})` },
              { key: 'TRIPS', label: `Trips (${driverTrips.length})` },
            ] as Array<{ key: DetailTab; label: string }>
          ).map((t) => {
            const selected = tab === t.key;
            return (
              <Pressable
                key={t.key}
                style={[styles.tabPill, selected && styles.tabPillActive]}
                onPress={() => setTab(t.key)}
              >
                <Text style={[styles.tabText, selected && { color: COLORS.surface }]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'OVERVIEW' && (
          <>
            <View style={styles.kpiRow}>
              <View style={styles.kpiTile}>
                <Ionicons name="calendar-outline" size={20} color={COLORS.teal} />
                <Text style={styles.kpiVal}>{driverTrips.length}</Text>
                <Text style={styles.kpiLabel}>Total Trips</Text>
              </View>
              <View style={styles.kpiTile}>
                <Ionicons name="checkmark-done-outline" size={20} color={COLORS.teal} />
                <Text style={styles.kpiVal}>{completedCount}</Text>
                <Text style={styles.kpiLabel}>Completed</Text>
              </View>
              <View style={styles.kpiTile}>
                <Ionicons name="navigate-outline" size={20} color={COLORS.primary} />
                <Text style={styles.kpiVal}>{activeCount}</Text>
                <Text style={styles.kpiLabel}>Active</Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardHeading}>Licence &amp; Account Info</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Licence Number</Text>
                <Text style={styles.infoValue}>{driver.licenceNumber || '—'}</Text>
              </View>
              {driver.licenceExpiryAt && (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Licence Expiry</Text>
                  <Text style={styles.infoValue}>
                    {formatDateTime(driver.licenceExpiryAt).split(',')[0]}
                  </Text>
                </View>
              )}
              <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.infoLabel}>Assigned Tankers</Text>
                <Text style={styles.infoValue}>{assignedTankers.length}</Text>
              </View>
            </View>
          </>
        )}

        {tab === 'TANKERS' && (
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Assigned Tankers</Text>
            {assignedTankers.length === 0 ? (
              <Text style={styles.emptySub}>No tanker assigned to this driver yet.</Text>
            ) : (
              assignedTankers.map((t) => (
                <View key={t.id} style={styles.tankerRow}>
                  <Image
                    source={require('../../assets/tanker.png')}
                    style={styles.tankerImg}
                    resizeMode="contain"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tankerVeh}>{t.vehicleNumber}</Text>
                    <Text style={styles.tankerMeta}>
                      {t.capacityLiters.toLocaleString('en-IN')} L · {t.waterEligibility.join(', ')}
                    </Text>
                  </View>
                  <View style={styles.activeTag}>
                    <Text style={styles.activeTagText}>{t.status.replace('_', ' ')}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {tab === 'TRIPS' && (
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Assigned Trips</Text>
            {driverTrips.length === 0 ? (
              <Text style={styles.emptySub}>No trips assigned to this driver yet.</Text>
            ) : (
              driverTrips.map((trip) => (
                <Pressable
                  key={trip.itemId}
                  style={styles.tripRow}
                  onPress={() => router.push(`/bookings/${trip.itemId}`)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tripCode}>{trip.bookingCode}</Text>
                    <Text style={styles.tripMeta}>
                      {trip.customerName} · {trip.capacityLabel}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.tripAmt}>{formatInrCompact(trip.totalMinor)}</Text>
                    <Text style={styles.tripStatus}>{trip.statusLabel}</Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        )}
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
  root: { flex: 1, backgroundColor: COLORS.background },
  scrollContent: { padding: 16, paddingBottom: 32, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  missingTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy },
  backBtnPrimary: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  backBtnPrimaryText: { color: COLORS.surface, fontWeight: '800' },

  headerOuter: {
    backgroundColor: COLORS.navy,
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
    backgroundColor: 'rgba(8, 120, 201, 0.26)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -55,
    right: -20,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(0, 159, 154, 0.26)',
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
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.surface },

  profileCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 14,
    ...SOFT_SHADOW,
  },
  profileTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.background,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '900', color: COLORS.primary },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  name: { fontSize: 18, fontWeight: '900', color: COLORS.navy },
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
  mobile: { fontSize: 13, fontWeight: '600', color: COLORS.muted },
  driverId: { fontSize: 11.5, fontWeight: '700', color: COLORS.teal },

  actionRow: { flexDirection: 'row', gap: 10 },
  callBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.teal,
    borderRadius: 12,
    paddingVertical: 11,
  },
  callBtnText: { fontSize: 13.5, fontWeight: '800', color: COLORS.surface },
  fleetBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingVertical: 11,
  },
  fleetBtnText: { fontSize: 13.5, fontWeight: '800', color: COLORS.primary },

  tabsRow: { flexDirection: 'row', gap: 8 },
  tabPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: COLORS.navy, borderColor: COLORS.navy },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.navy },

  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 4,
    ...SOFT_SHADOW,
  },
  kpiVal: { fontSize: 20, fontWeight: '900', color: COLORS.navy, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: COLORS.muted },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
    ...SOFT_SHADOW,
  },
  cardHeading: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  infoLabel: { fontSize: 13, color: COLORS.muted },
  infoValue: { fontSize: 13.5, fontWeight: '800', color: COLORS.navy },
  emptySub: { fontSize: 13, color: COLORS.muted },

  tankerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tankerImg: { width: 54, height: 38 },
  tankerVeh: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  tankerMeta: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },
  activeTag: { backgroundColor: COLORS.background, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  activeTagText: { fontSize: 10, fontWeight: '800', color: COLORS.teal },

  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  tripCode: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  tripMeta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  tripAmt: { fontSize: 14, fontWeight: '900', color: COLORS.navy },
  tripStatus: { fontSize: 11, fontWeight: '700', color: COLORS.teal, marginTop: 2 },
});
