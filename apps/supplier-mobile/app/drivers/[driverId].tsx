import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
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
  const queryClient = useQueryClient();
  const { driverId } = useLocalSearchParams<{ driverId: string }>();
  const [tab, setTab] = useState<DetailTab>('OVERVIEW');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [newPin, setNewPin] = useState('');

  const updatePinMutation = useMutation({
    mutationFn: (pin: string) => supplierApi.suppliers.updateDriverPin(driverId!, pin),
    onSuccess: () => {
      setPinModalOpen(false);
      setNewPin('');
      Alert.alert('PIN Updated', 'Driver 4-digit login PIN has been updated.');
    },
    onError: (err) => {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Unable to update PIN');
    },
  });

  const deleteDriverMutation = useMutation({
    mutationFn: () => supplierApi.suppliers.deleteDriver(driverId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-drivers'] });
      void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] });
      Alert.alert('Driver Deleted', 'Driver has been removed from your fleet.');
      router.back();
    },
    onError: (err) => {
      Alert.alert('Delete Failed', err instanceof Error ? err.message : 'Unable to delete driver');
    },
  });

  const handleDeleteDriver = () => {
    if (Platform.OS === 'web') {
      const confirmFn = (globalThis as { confirm?: (msg: string) => boolean }).confirm;
      if (!confirmFn || confirmFn(`Delete driver ${driver?.name ?? ''}?`)) {
        deleteDriverMutation.mutate();
      }
      return;
    }
    Alert.alert('Delete Driver', `Are you sure you want to remove ${driver?.name ?? 'this driver'}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteDriverMutation.mutate() },
    ]);
  };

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
        <StatusBar style="dark" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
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
        <StatusBar style="dark" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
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
      <StatusBar style="dark" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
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

          <View style={[styles.actionRow, { marginTop: 8 }]}>
            <Pressable
              style={[styles.fleetBtn, { flex: 1 }]}
              onPress={() => {
                setNewPin('');
                setPinModalOpen(true);
              }}
            >
              <Ionicons name="key-outline" size={16} color={COLORS.primary} />
              <Text style={styles.fleetBtnText}>Edit Login PIN</Text>
            </Pressable>
            <Pressable
              disabled={deleteDriverMutation.isPending}
              style={{
                flex: 1,
                height: 42,
                borderRadius: 12,
                backgroundColor: '#FEF2F2',
                borderWidth: 1,
                borderColor: '#FCA5A5',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
              onPress={handleDeleteDriver}
            >
              <Ionicons name="trash-outline" size={16} color="#DC2626" />
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#DC2626' }}>
                {deleteDriverMutation.isPending ? 'Deleting...' : 'Delete Driver'}
              </Text>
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

      <Modal
        visible={pinModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPinModalOpen(false)}
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(18, 52, 86, 0.45)',
            justifyContent: 'center',
            padding: 18,
          }}
          onPress={() => setPinModalOpen(false)}
        >
          <Pressable
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 20,
              padding: 18,
              borderWidth: 1.5,
              borderColor: COLORS.primary,
              gap: 12,
            }}
            onPress={() => {}}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 17, fontWeight: '900', color: COLORS.navy }}>
                Edit Driver Login PIN
              </Text>
              <Pressable onPress={() => setPinModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={COLORS.navy} />
              </Pressable>
            </View>
            <Text style={{ fontSize: 12.5, color: COLORS.muted }}>
              Set a new 4-digit login PIN for {driver.name} ({driver.mobile}).
            </Text>
            <TextInput
              value={newPin}
              onChangeText={(t) => setNewPin(t.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="Enter 4-digit PIN"
              placeholderTextColor={COLORS.muted}
              style={{
                borderWidth: 1.2,
                borderColor: COLORS.border,
                borderRadius: 12,
                paddingHorizontal: 14,
                height: 48,
                fontSize: 16,
                fontWeight: '800',
                letterSpacing: 4,
                color: COLORS.navy,
              }}
            />
            <Pressable
              disabled={updatePinMutation.isPending || newPin.length !== 4}
              onPress={() => updatePinMutation.mutate(newPin)}
              style={{
                height: 46,
                borderRadius: 12,
                backgroundColor: COLORS.navy,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: updatePinMutation.isPending || newPin.length !== 4 ? 0.5 : 1,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
                {updatePinMutation.isPending ? 'Updating...' : 'Save 4-Digit PIN'}
              </Text>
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
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  scrollContent: { padding: 16, paddingBottom: 32, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  missingTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy },
  backBtnPrimary: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  backBtnPrimaryText: { color: COLORS.surface, fontWeight: '800' },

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
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.navy },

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
