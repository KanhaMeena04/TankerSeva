import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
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
import { NotificationsSheet } from '../../src/components/NotificationsSheet';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

interface DriverTripRow {
  _id: string;
  id?: string;
  waterCategory: string;
  capacityLiters: number;
  status: string;
  bookingId?: {
    bookingCode?: string;
    bookingType?: string;
    scheduledSlotLabel?: string;
    deliveryAddress?: {
      houseOrFlat?: string;
      landmark?: string;
      cityName?: string;
      contactMobile?: string;
    };
  };
  booking?: {
    bookingCode?: string;
    bookingType?: string;
    scheduledSlotLabel?: string;
    deliveryAddress?: {
      houseOrFlat?: string;
      landmark?: string;
      cityName?: string;
      contactMobile?: string;
    };
  };
}

type TripFilter = 'ALL' | 'ACTIVE' | 'COMPLETED';

function getInitials(name?: string): string {
  const parts = (name || 'Driver').trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

function formatStatus(status: string): string {
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Driver Mode: exclusively shows assigned deliveries, navigation, GPS tracking, and OTP verification.
 * Has zero access to supplier wallet, commissions, or subscriptions.
 */
export default function DriverModeTripsScreen() {
  const router = useRouter();
  const { user, logout } = useSupplierAuthStore();
  const [filter, setFilter] = useState<TripFilter>('ALL');
  const [notifOpen, setNotifOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['driver-my-trips'],
    queryFn: () => supplierApi.driver.listMyTrips(),
  });

  const trips = (data?.data as unknown as DriverTripRow[]) ?? [];

  const counts = useMemo(() => {
    const completed = trips.filter(
      (t) => t.status === 'DELIVERED' || t.status === 'COMPLETED'
    ).length;
    const active = trips.length - completed;
    return { total: trips.length, active, completed };
  }, [trips]);

  const visibleTrips = useMemo(() => {
    if (filter === 'ALL') return trips;
    if (filter === 'COMPLETED') {
      return trips.filter((t) => t.status === 'DELIVERED' || t.status === 'COMPLETED');
    }
    return trips.filter((t) => t.status !== 'DELIVERED' && t.status !== 'COMPLETED');
  }, [trips, filter]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = () => {
    const doLogout = async () => {
      await logout();
      router.replace('/(auth)/login');
    };
    if (Platform.OS === 'web') {
      const confirmFn = (globalThis as unknown as { confirm?: (msg: string) => boolean }).confirm;
      if (!confirmFn || confirmFn('Logout from Driver Mode?')) void doLogout();
      return;
    }
    Alert.alert('Logout', 'Are you sure you want to logout from Driver Mode?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => void doLogout() },
    ]);
  };

  const handleCall = (mobile?: string) => {
    if (!mobile) return;
    void Linking.openURL(`tel:${mobile.replace(/[^\d+]/g, '')}`).catch(() =>
      Alert.alert('Dialer Unavailable', mobile)
    );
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
        {/* Top Curved TankerSeva Driver Header */}
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <View style={styles.headerTopRow}>
              <Pressable
                accessibilityLabel="Logout"
                onPress={handleLogout}
                style={styles.iconGlass}
              >
                <Ionicons name="log-out-outline" size={20} color={COLORS.navy} />
              </Pressable>

              <Image
                source={require('../../assets/logo.png')}
                style={{ width: 164, height: 46 }}
                resizeMode="contain"
              />

              <Pressable
                accessibilityLabel="Notifications"
                onPress={() => setNotifOpen(true)}
                style={styles.iconGlass}
              >
                <Ionicons name="notifications" size={20} color={COLORS.navy} />
              </Pressable>
            </View>

            <View style={styles.driverRow}>
              <View style={styles.avatarRing}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(user?.name)}</Text>
                </View>
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.driverName} numberOfLines={1}>
                  {user?.name || 'Driver'}
                </Text>
                <View style={styles.metaBadgeRow}>
                  <View style={styles.modePill}>
                    <MaterialCommunityIcons name="steering" size={12} color={COLORS.navy} />
                    <Text style={styles.modePillText}>DRIVER MODE</Text>
                  </View>
                  {user?.mobile ? (
                    <Text style={styles.mobileText}>{user.mobile}</Text>
                  ) : null}
                </View>
              </View>
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {/* Overlapping 3-Column KPI Card */}
          <View style={styles.statsCard}>
            <View style={[styles.statCol, styles.statDivider]}>
              <MaterialCommunityIcons name="tanker-truck" size={20} color={COLORS.primary} />
              <Text style={styles.statValue}>{counts.total}</Text>
              <Text style={styles.statLabel}>Assigned</Text>
            </View>
            <View style={[styles.statCol, styles.statDivider]}>
              <Ionicons name="navigate-outline" size={20} color={COLORS.teal} />
              <Text style={styles.statValue}>{counts.active}</Text>
              <Text style={styles.statLabel}>Active Trips</Text>
            </View>
            <View style={styles.statCol}>
              <Ionicons name="checkmark-done-circle-outline" size={20} color={COLORS.teal} />
              <Text style={styles.statValue}>{counts.completed}</Text>
              <Text style={styles.statLabel}>Completed</Text>
            </View>
          </View>

          {/* Filter Chips */}
          <View style={styles.filterRow}>
            {(
              [
                { key: 'ALL', label: `All (${counts.total})` },
                { key: 'ACTIVE', label: `Active (${counts.active})` },
                { key: 'COMPLETED', label: `Completed (${counts.completed})` },
              ] as Array<{ key: TripFilter; label: string }>
            ).map((item) => {
              const active = filter === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setFilter(item.key)}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                >
                  <Text style={[styles.filterText, active && { color: '#FFFFFF' }]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Trips List */}
          {isLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.emptySub}>Loading assigned trips...</Text>
            </View>
          ) : visibleTrips.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconWrap}>
                <MaterialCommunityIcons name="tanker-truck" size={32} color={COLORS.primary} />
              </View>
              <Text style={styles.emptyTitle}>No deliveries assigned yet</Text>
              <Text style={styles.emptySub}>
                When your Supplier Owner assigns a tanker trip to you, it will appear here with customer location, phone number, and Gate PIN verification.
              </Text>
            </View>
          ) : (
            visibleTrips.map((t) => {
              const tripId = t.id || t._id;
              const bookingInfo = t.booking || t.bookingId;
              const addr = bookingInfo?.deliveryAddress;
              const fullAddress = [addr?.houseOrFlat, addr?.landmark, addr?.cityName]
                .filter(Boolean)
                .join(', ');
              const isDone = t.status === 'DELIVERED' || t.status === 'COMPLETED';

              return (
                <View key={tripId} style={styles.tripCard}>
                  <View style={styles.tripTopRow}>
                    <View style={styles.tripIconBox}>
                      <MaterialCommunityIcons name="water" size={22} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tripCode}>
                        {bookingInfo?.bookingCode ?? `Trip #${tripId.slice(-6).toUpperCase()}`}
                      </Text>
                      <Text style={styles.tripMeta}>
                        {t.capacityLiters.toLocaleString('en-IN')} L · Standard Water
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: isDone ? '#ECFDF5' : '#EFF6FF' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: isDone ? COLORS.teal : COLORS.primary },
                        ]}
                      >
                        {formatStatus(t.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.addrBox}>
                    <View style={styles.addrLine}>
                      <Ionicons name="location-outline" size={15} color={COLORS.primary} />
                      <Text style={styles.addrText} numberOfLines={2}>
                        {fullAddress || 'Delivery address available inside trip'}
                      </Text>
                    </View>
                    {addr?.contactMobile ? (
                      <View style={styles.addrLine}>
                        <Ionicons name="call-outline" size={15} color={COLORS.teal} />
                        <Text style={styles.addrText}>{addr.contactMobile}</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.tripActions}>
                    {addr?.contactMobile ? (
                      <Pressable
                        style={styles.callBtn}
                        onPress={() => handleCall(addr.contactMobile)}
                      >
                        <Ionicons name="call-outline" size={16} color={COLORS.navy} />
                        <Text style={styles.callBtnText}>Call</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      style={styles.openTripBtn}
                      onPress={() => router.push(`/driver-mode/trip/${tripId}`)}
                    >
                      <Text style={styles.openTripBtnText}>
                        {isDone ? 'View Trip Details' : 'Open Trip Execution'}
                      </Text>
                      <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <NotificationsSheet visible={notifOpen} onClose={() => setNotifOpen(false)} />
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
  scrollContent: { paddingBottom: 36 },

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
    paddingBottom: 48,
    gap: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconGlass: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    padding: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
  avatar: {
    flex: 1,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.navy,
  },
  driverName: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.navy,
  },
  metaBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  modePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  mobileText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },

  body: {
    paddingHorizontal: 16,
    marginTop: -28,
    gap: 14,
  },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 15,
    ...SOFT_SHADOW,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statDivider: {
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.navy,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.muted,
  },

  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    flex: 1,
    height: 38,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.navy,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    ...SOFT_SHADOW,
  },
  emptyIconWrap: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.navy,
  },
  emptySub: {
    fontSize: 12.5,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 18,
  },

  tripCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 12,
    ...SOFT_SHADOW,
  },
  tripTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tripIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripCode: {
    fontSize: 15,
    fontWeight: '900',
    color: COLORS.navy,
  },
  tripMeta: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },

  addrBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  addrLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  addrText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.navy,
    lineHeight: 17,
  },

  tripActions: {
    flexDirection: 'row',
    gap: 10,
  },
  callBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  callBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.navy,
  },
  openTripBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  openTripBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
