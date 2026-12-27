import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { NotificationsSheet } from '../../src/components/NotificationsSheet';
import { supplierApi, uploadSupplierImage } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';
import {
  WALLET_PERIOD_OPTIONS,
  formatInr,
  inWalletPeriod,
  type WalletPeriodKey,
} from '../../src/utils/walletUi';

interface DriverTripRow {
  _id: string;
  id?: string;
  waterCategory: string;
  capacityLiters: number;
  status: string;
  totalAmountMinor?: number;
  supplierPayoutMinor?: number;
  createdAt?: string;
  completedAt?: string;
  bookingId?: {
    bookingCode?: string;
    bookingType?: string;
    scheduledSlotLabel?: string;
    totalAmountMinor?: number;
    createdAt?: string;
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
    totalAmountMinor?: number;
    createdAt?: string;
    deliveryAddress?: {
      houseOrFlat?: string;
      landmark?: string;
      cityName?: string;
      contactMobile?: string;
    };
  };
}

type DriverTab = 'HOME' | 'DELIVERIES' | 'ID_CARD' | 'EARNINGS' | 'PROFILE';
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
 * Driver Mode: exclusively shows assigned deliveries, navigation, GPS tracking, OTP verification,
 * Digital ID Card, and Driver Profile. Zero access to supplier wallet, commissions, or subscriptions.
 */
export default function DriverModeTripsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const { user, logout } = useSupplierAuthStore();
  const [activeTab, setActiveTab] = useState<DriverTab>('HOME');
  const [filter, setFilter] = useState<TripFilter>('ALL');
  const [earningsPeriod, setEarningsPeriod] = useState<WalletPeriodKey>('THIS_MONTH');
  const [customDate, setCustomDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  });
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calMonth, setCalMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const { data: profileRes, refetch: refetchProfile } = useQuery({
    queryKey: ['driver-my-profile'],
    queryFn: () => supplierApi.driver.getMyProfile(),
  });

  const { data, isLoading, refetch: refetchTrips } = useQuery({
    queryKey: ['driver-my-trips'],
    queryFn: () => supplierApi.driver.listMyTrips(),
  });

  const driverProf = profileRes?.data?.driver;
  const ownerInfo = profileRes?.data?.owner;
  const driverName = driverProf?.name || user?.name || 'Driver';
  const driverMobile = driverProf?.mobile || user?.mobile || '';
  const driverPhotoUrl = driverProf?.photoUrl || null;
  const driverIdDisplay = driverProf?.id
    ? `DRV-${driverProf.id.slice(-4).toUpperCase()}`
    : user?.id
    ? `DRV-${user.id.slice(-4).toUpperCase()}`
    : 'DRV-0001';
  const kycDisplay =
    driverProf?.licenceNumber && driverProf.licenceNumber !== 'PENDING_LICENCE'
      ? `DL: ${driverProf.licenceNumber}`
      : driverProf?.aadhaarPhotoUrl
      ? 'Aadhaar Verified'
      : 'KYC Pending';
  const assignedTankerLabel = driverProf?.assignedTanker?.vehicleNumber
    ? `${driverProf.assignedTanker.vehicleNumber} (${(
        driverProf.assignedTanker.capacityLiters ?? 0
      ).toLocaleString('en-IN')} L)`
    : 'Not Assigned';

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

  const driverEarnings = useMemo(() => {
    const delivered = trips.filter(
      (t) => t.status === 'DELIVERED' || t.status === 'COMPLETED'
    );
    const filtered = delivered.filter((t) => {
      const bookingInfo = t.booking || t.bookingId;
      const dateIso = t.completedAt || t.createdAt || bookingInfo?.createdAt;
      return inWalletPeriod(dateIso, earningsPeriod, customDate);
    });
    const totalMinor = filtered.reduce((sum, t) => {
      const bookingInfo = t.booking || t.bookingId;
      const amt = t.supplierPayoutMinor ?? t.totalAmountMinor ?? bookingInfo?.totalAmountMinor ?? 0;
      return sum + amt;
    }, 0);
    return { items: filtered, totalMinor };
  }, [trips, earningsPeriod, customDate]);

  const activePeriodLabel =
    earningsPeriod === 'CUSTOM'
      ? new Date(`${customDate}T00:00:00`).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : WALLET_PERIOD_OPTIONS.find((o) => o.key === earningsPeriod)?.label ?? 'This Month';

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([refetchProfile(), refetchTrips()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleUploadPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow gallery access to upload your photo.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploadingPhoto(true);
      const uploadedUrl = await uploadSupplierImage(res.assets[0].uri, 'drivers');
      if (!uploadedUrl) {
        Alert.alert('Upload Failed', 'Unable to upload photo right now.');
        return;
      }
      await supplierApi.driver.updateMyPhoto(uploadedUrl);
      await queryClient.invalidateQueries({ queryKey: ['driver-my-profile'] });
      Alert.alert('Photo Updated', 'Your driver profile & ID card photo has been updated.');
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Unable to upload photo');
    } finally {
      setUploadingPhoto(false);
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
              <Pressable
                style={styles.avatarRing}
                onPress={() => void handleUploadPhoto()}
                disabled={uploadingPhoto}
              >
                <View style={styles.avatar}>
                  {uploadingPhoto ? (
                    <ActivityIndicator size="small" color={COLORS.navy} />
                  ) : driverPhotoUrl ? (
                    <Image
                      source={{ uri: driverPhotoUrl }}
                      style={{ width: '100%', height: '100%', borderRadius: 999 }}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.avatarText}>{getInitials(driverName)}</Text>
                  )}
                </View>
                <View style={styles.camBadge}>
                  <Ionicons name="camera" size={10} color="#FFFFFF" />
                </View>
              </Pressable>

              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.driverName} numberOfLines={1}>
                  {driverName}
                </Text>
                <View style={styles.metaBadgeRow}>
                  <View style={styles.modePill}>
                    <MaterialCommunityIcons name="steering" size={12} color={COLORS.navy} />
                    <Text style={styles.modePillText}>DRIVER</Text>
                  </View>
                  {driverMobile ? (
                    <Text style={styles.mobileText}>{driverMobile}</Text>
                  ) : null}
                </View>
                {ownerInfo ? (
                  <Text style={styles.ownerSubText} numberOfLines={1}>
                    {ownerInfo.businessName} · Owner: {ownerInfo.ownerName}
                  </Text>
                ) : null}
              </View>
            </View>
          </SafeAreaView>
        </View>

        {(activeTab === 'HOME' || activeTab === 'DELIVERIES') && (
          <View style={styles.body}>
            {/* Overlapping 3-Column KPI Card */}
            <View style={styles.statsCard}>
              <View style={[styles.statCol, styles.statDivider]}>
                <MaterialCommunityIcons name="tanker-truck" size={20} color={COLORS.primary} />
                <Text style={styles.statValue}>{counts.total}</Text>
                <Text style={styles.statLabel}>Today / Total</Text>
              </View>
              <View style={[styles.statCol, styles.statDivider]}>
                <Ionicons name="navigate-outline" size={20} color={COLORS.teal} />
                <Text style={styles.statValue}>{counts.active}</Text>
                <Text style={styles.statLabel}>Pending</Text>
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
                  { key: 'ALL', label: `Assigned (${counts.total})` },
                  { key: 'ACTIVE', label: `Pending (${counts.active})` },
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
              <>
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconWrap}>
                    <MaterialCommunityIcons name="tanker-truck" size={34} color={COLORS.primary} />
                  </View>
                  <Text style={styles.emptyTitle}>No Assigned Deliveries</Text>
                  <Text style={styles.emptySub}>
                    New assignments from your tanker owner ({ownerInfo?.ownerName || 'Owner'}) will appear here with customer address, mobile &amp; Gate PIN.
                  </Text>
                </View>

                {/* How It Works 3-Step Card */}
                <View style={styles.howCard}>
                  <View style={styles.howHeader}>
                    <Ionicons name="information-circle-outline" size={17} color={COLORS.navy} />
                    <Text style={styles.howTitle}>How it works?</Text>
                  </View>
                  <View style={styles.howStepsRow}>
                    <View style={styles.howStep}>
                      <View style={styles.howCircle}>
                        <Ionicons name="calendar-outline" size={18} color={COLORS.primary} />
                      </View>
                      <Text style={styles.howStepText}>Booking accepted by Owner</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.muted} />
                    <View style={styles.howStep}>
                      <View style={styles.howCircle}>
                        <Ionicons name="person-outline" size={18} color={COLORS.primary} />
                      </View>
                      <Text style={styles.howStepText}>Owner assigns to you</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={16} color={COLORS.muted} />
                    <View style={styles.howStep}>
                      <View style={styles.howCircle}>
                        <MaterialCommunityIcons name="tanker-truck" size={18} color={COLORS.teal} />
                      </View>
                      <Text style={styles.howStepText}>Deliver &amp; verify Gate PIN</Text>
                    </View>
                  </View>
                </View>
              </>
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
        )}

        {activeTab === 'ID_CARD' && (
          <View style={styles.body}>
            {/* Digital Driver ID Card (Screenshot 2 inspired) */}
            <View style={styles.idCardShell}>
              <View style={styles.idCornerTop} />
              <View style={styles.idCornerBottom} />

              <View style={styles.idBrandHeader}>
                <Image
                  source={require('../../assets/logo.png')}
                  style={{ width: 150, height: 42 }}
                  resizeMode="contain"
                />
                <Text style={styles.idPartnerTag}>PARTNER DRIVER ID CARD</Text>
              </View>

              <Pressable
                onPress={() => void handleUploadPhoto()}
                style={styles.idPhotoFrame}
                disabled={uploadingPhoto}
              >
                {uploadingPhoto ? (
                  <ActivityIndicator color={COLORS.primary} />
                ) : driverPhotoUrl ? (
                  <Image
                    source={{ uri: driverPhotoUrl }}
                    style={{ width: '100%', height: '100%', borderRadius: 12 }}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.idPhotoPlaceholder}>
                    <Ionicons name="person" size={46} color={COLORS.primary} />
                    <Text style={styles.idPhotoHint}>Tap to upload photo</Text>
                  </View>
                )}
              </Pressable>

              <Text style={styles.idDriverName}>{driverName}</Text>
              <View style={styles.idRoleRibbon}>
                <Text style={styles.idRoleText}>WATER TANKER DRIVER</Text>
              </View>

              <View style={styles.idDetailsBox}>
                {[
                  ['Driver ID', driverIdDisplay],
                  ['Mobile', driverMobile || '—'],
                  ['Owner', ownerInfo?.ownerName || '—'],
                  ['Owner No.', ownerInfo?.mobile || '—'],
                  ['Business', ownerInfo?.businessName || '—'],
                  ['KYC / DL', kycDisplay],
                  ['Tanker', assignedTankerLabel],
                ].map(([label, value], idx, arr) => (
                  <View
                    key={label}
                    style={[
                      styles.idDetailRow,
                      idx === arr.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <Text style={styles.idDetailLabel}>{label}</Text>
                    <Text style={styles.idDetailValue} numberOfLines={1}>
                      : {value}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Barcode Strip */}
              <View style={styles.barcodeWrap}>
                <View style={styles.barcodeBars}>
                  {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 2, 1, 3, 1, 2, 3, 1, 2, 4, 1, 2].map(
                    (w, i) => (
                      <View
                        key={i}
                        style={{
                          width: w,
                          height: 32,
                          backgroundColor: COLORS.navy,
                          marginHorizontal: 1.5,
                        }}
                      />
                    )
                  )}
                </View>
                <Text style={styles.barcodeCode}>{driverIdDisplay} · VERIFIED BY TANKERSEVA</Text>
              </View>
            </View>
          </View>
        )}

        {activeTab === 'EARNINGS' && (
          <View style={styles.body}>
            <View style={[styles.infoCard, { backgroundColor: COLORS.navy, borderColor: COLORS.navy }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#CBD5E1' }}>
                  My Assigned Delivery Earnings
                </Text>
                <Pressable
                  onPress={() => setPeriodModalOpen(true)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                  }}
                >
                  <Ionicons name="calendar-outline" size={13} color="#FFFFFF" />
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' }}>
                    {activePeriodLabel}
                  </Text>
                  <Ionicons name="chevron-down" size={13} color="#FFFFFF" />
                </Pressable>
              </View>
              <Text style={{ fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 4 }}>
                {formatInr(driverEarnings.totalMinor)}
              </Text>
              <Text style={{ fontSize: 11.5, color: '#94A3B8' }}>
                {driverEarnings.items.length} completed deliveries assigned to you ({activePeriodLabel})
              </Text>
            </View>

            {driverEarnings.items.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="wallet-outline" size={32} color={COLORS.primary} />
                <Text style={styles.emptyTitle}>No Earnings in {activePeriodLabel}</Text>
                <Text style={styles.emptySub}>
                  Completed deliveries assigned to you by your Owner will appear here.
                </Text>
              </View>
            ) : (
              driverEarnings.items.map((t) => {
                const tripId = t.id || t._id;
                const bookingInfo = t.booking || t.bookingId;
                const amt =
                  t.supplierPayoutMinor ?? t.totalAmountMinor ?? bookingInfo?.totalAmountMinor ?? 0;
                return (
                  <View key={tripId} style={styles.tripCard}>
                    <View style={styles.tripTopRow}>
                      <View style={styles.tripIconBox}>
                        <Ionicons name="cash-outline" size={20} color={COLORS.teal} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.tripCode}>
                          {bookingInfo?.bookingCode ?? `Trip #${tripId.slice(-6).toUpperCase()}`}
                        </Text>
                        <Text style={styles.tripMeta}>
                          {t.capacityLiters.toLocaleString('en-IN')} L · Delivered
                        </Text>
                      </View>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: COLORS.teal }}>
                        {formatInr(amt)}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        {activeTab === 'PROFILE' && (
          <View style={styles.body}>
            <View style={styles.infoCard}>
              <Text style={styles.infoCardTitle}>Driver Profile</Text>
              <DetailLine label="Driver Name" value={driverName} />
              <DetailLine label="Mobile Number" value={driverMobile || '—'} />
              <DetailLine label="Driver ID" value={driverIdDisplay} />
              <DetailLine label="KYC / Licence" value={kycDisplay} />
              <DetailLine label="Assigned Tanker" value={assignedTankerLabel} isLast />

              <Pressable
                onPress={() => void handleUploadPhoto()}
                style={styles.uploadPhotoBtn}
                disabled={uploadingPhoto}
              >
                <Ionicons name="camera-outline" size={18} color={COLORS.primary} />
                <Text style={styles.uploadPhotoBtnText}>
                  {uploadingPhoto
                    ? 'Uploading Photo...'
                    : driverPhotoUrl
                    ? 'Change Profile Photo'
                    : 'Upload Profile Photo'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoCardTitle}>Tanker Owner &amp; Business</Text>
              <DetailLine label="Owner Name" value={ownerInfo?.ownerName || '—'} />
              <DetailLine label="Business Name" value={ownerInfo?.businessName || '—'} />
              <DetailLine label="Owner Mobile" value={ownerInfo?.mobile || '—'} isLast />
              {ownerInfo?.mobile ? (
                <Pressable
                  onPress={() => handleCall(ownerInfo.mobile)}
                  style={styles.callOwnerBtn}
                >
                  <Ionicons name="call-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.callOwnerBtnText}>Call Tanker Owner</Text>
                </Pressable>
              ) : null}
            </View>

            <Pressable style={styles.logoutCardBtn} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={18} color="#DC2626" />
              <Text style={styles.logoutCardText}>Logout Driver Mode</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* 5-Tab Bottom Driver Navigation Bar (ID Card centered) */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(10, insets.bottom) }]}>
        {(
          [
            { key: 'HOME', label: 'Home', icon: 'home' },
            { key: 'DELIVERIES', label: 'Deliveries', icon: 'calendar' },
            { key: 'ID_CARD', label: 'ID Card', icon: 'card', center: true },
            { key: 'EARNINGS', label: 'Earnings', icon: 'wallet' },
            { key: 'PROFILE', label: 'Profile', icon: 'person' },
          ] as Array<{
            key: DriverTab;
            label: string;
            icon: 'home' | 'calendar' | 'card' | 'wallet' | 'person';
            center?: boolean;
          }>
        ).map((tabItem) => {
          const focused = activeTab === tabItem.key;
          if (tabItem.center) {
            return (
              <Pressable
                key={tabItem.key}
                onPress={() => setActiveTab(tabItem.key)}
                style={styles.centerNavSlot}
              >
                <View
                  style={[
                    styles.centerIdBtn,
                    focused && { backgroundColor: '#D4AF37', borderColor: COLORS.navy },
                  ]}
                >
                  <Ionicons
                    name={focused ? 'card' : 'card-outline'}
                    size={22}
                    color={focused ? COLORS.navy : '#FFFFFF'}
                  />
                </View>
                <Text
                  style={[
                    styles.navLabel,
                    { color: COLORS.navy, fontWeight: focused ? '800' : '700' },
                  ]}
                >
                  {tabItem.label}
                </Text>
              </Pressable>
            );
          }
          return (
            <Pressable
              key={tabItem.key}
              onPress={() => setActiveTab(tabItem.key)}
              style={styles.navItem}
            >
              <View
                style={[
                  styles.navIconCircle,
                  focused && styles.navIconCircleActive,
                  { borderRadius: 999, overflow: 'hidden' },
                ]}
              >
                <Ionicons
                  name={focused ? tabItem.icon : (`${tabItem.icon}-outline` as 'home-outline')}
                  size={19}
                  color={focused ? COLORS.navy : '#64748B'}
                />
              </View>
              <Text
                style={[
                  styles.navLabel,
                  { color: focused ? COLORS.navy : '#64748B', fontWeight: focused ? '800' : '600' },
                ]}
                numberOfLines={1}
              >
                {tabItem.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Period Modal */}
      <Modal
        visible={periodModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPeriodModalOpen(false)}
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(18, 52, 86, 0.45)',
            justifyContent: 'flex-end',
          }}
          onPress={() => setPeriodModalOpen(false)}
        >
          <Pressable
            style={{
              backgroundColor: '#FFFFFF',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 18,
              gap: 8,
            }}
            onPress={() => {}}
          >
            <Text style={{ fontSize: 17, fontWeight: '900', color: COLORS.navy }}>
              Select Earnings Period
            </Text>
            {WALLET_PERIOD_OPTIONS.map((opt) => {
              const selected = opt.key === earningsPeriod;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => {
                    if (opt.key === 'CUSTOM') {
                      setPeriodModalOpen(false);
                      setCalendarOpen(true);
                    } else {
                      setEarningsPeriod(opt.key);
                      setPeriodModalOpen(false);
                    }
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 13,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: selected ? COLORS.primary : COLORS.border,
                    backgroundColor: selected ? '#EFF6FF' : '#FFFFFF',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: selected ? '800' : '600',
                      color: selected ? COLORS.primary : COLORS.navy,
                    }}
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

      {/* Past & Present Custom Date Modal */}
      <Modal
        visible={calendarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(18, 52, 86, 0.45)',
            justifyContent: 'flex-end',
          }}
          onPress={() => setCalendarOpen(false)}
        >
          <Pressable
            style={{
              backgroundColor: '#FFFFFF',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 18,
              gap: 10,
            }}
            onPress={() => {}}
          >
            <Text style={{ fontSize: 17, fontWeight: '900', color: COLORS.navy }}>
              Select Date (Past or Today)
            </Text>
            {(() => {
              const today = new Date();
              const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate());
              const isCurrentMonth =
                calMonth.year === today.getFullYear() && calMonth.month === today.getMonth();
              const monthLabel = new Date(calMonth.year, calMonth.month, 1).toLocaleDateString(
                'en-IN',
                { month: 'long', year: 'numeric' }
              );
              const firstDay = new Date(calMonth.year, calMonth.month, 1).getDay();
              const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
              const cells: Array<number | null> = [
                ...Array.from({ length: firstDay }, () => null),
                ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
              ];
              return (
                <View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                    }}
                  >
                    <Pressable
                      onPress={() =>
                        setCalMonth((prev) =>
                          prev.month === 0
                            ? { year: prev.year - 1, month: 11 }
                            : { year: prev.year, month: prev.month - 1 }
                        )
                      }
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: '#F1F5F9',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="chevron-back" size={18} color={COLORS.navy} />
                    </Pressable>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: COLORS.navy }}>
                      {monthLabel}
                    </Text>
                    <Pressable
                      disabled={isCurrentMonth}
                      onPress={() =>
                        setCalMonth((prev) =>
                          prev.month === 11
                            ? { year: prev.year + 1, month: 0 }
                            : { year: prev.year, month: prev.month + 1 }
                        )
                      }
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: '#F1F5F9',
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: isCurrentMonth ? 0.35 : 1,
                      }}
                    >
                      <Ionicons name="chevron-forward" size={18} color={COLORS.navy} />
                    </Pressable>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {cells.map((day, idx) => {
                      if (!day) {
                        return <View key={`e-${idx}`} style={{ width: '14.28%', height: 38 }} />;
                      }
                      const cellDate = new Date(calMonth.year, calMonth.month, day);
                      const isFuture = cellDate > todayEnd;
                      const iso = `${calMonth.year}-${String(calMonth.month + 1).padStart(
                        2,
                        '0'
                      )}-${String(day).padStart(2, '0')}`;
                      const selected = earningsPeriod === 'CUSTOM' && customDate === iso;
                      return (
                        <Pressable
                          key={iso}
                          disabled={isFuture}
                          onPress={() => {
                            setCustomDate(iso);
                            setEarningsPeriod('CUSTOM');
                            setCalendarOpen(false);
                          }}
                          style={{
                            width: '14.28%',
                            height: 38,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 10,
                            backgroundColor: selected ? COLORS.primary : 'transparent',
                            opacity: isFuture ? 0.3 : 1,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: selected ? '900' : '600',
                              color: selected ? '#FFFFFF' : COLORS.navy,
                            }}
                          >
                            {day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })()}
          </Pressable>
        </Pressable>
      </Modal>

      <NotificationsSheet visible={notifOpen} onClose={() => setNotifOpen(false)} />
    </View>
  );
}

function DetailLine({
  label,
  value,
  isLast,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.detailRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailVal} numberOfLines={2}>
        {value}
      </Text>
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
  scrollContent: { paddingBottom: 28 },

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
    gap: 14,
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
    width: 58,
    height: 58,
    borderRadius: 29,
    padding: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  avatar: {
    flex: 1,
    borderRadius: 27,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarText: { fontSize: 19, fontWeight: '900', color: COLORS.navy },
  camBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.navy,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverName: { fontSize: 19, fontWeight: '900', color: COLORS.navy },
  metaBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  modePillText: { fontSize: 10.5, fontWeight: '800', color: COLORS.navy },
  mobileText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  ownerSubText: { fontSize: 11.5, fontWeight: '700', color: '#1E293B' },

  body: { paddingHorizontal: 16, marginTop: -26, gap: 14 },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 15,
    ...SOFT_SHADOW,
  },
  statCol: { flex: 1, alignItems: 'center', gap: 4 },
  statDivider: { borderRightWidth: 1, borderRightColor: '#E2E8F0' },
  statValue: { fontSize: 18, fontWeight: '900', color: COLORS.navy },
  statLabel: { fontSize: 11.5, fontWeight: '600', color: COLORS.muted },

  filterRow: { flexDirection: 'row', gap: 8 },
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
  filterChipActive: { backgroundColor: COLORS.navy, borderColor: COLORS.navy },
  filterText: { fontSize: 12, fontWeight: '800', color: COLORS.navy },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 22,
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
  emptyTitle: { fontSize: 16, fontWeight: '900', color: COLORS.navy },
  emptySub: { fontSize: 12.5, color: COLORS.muted, textAlign: 'center', lineHeight: 18 },

  howCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 12,
    ...SOFT_SHADOW,
  },
  howHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  howTitle: { fontSize: 14, fontWeight: '900', color: COLORS.navy },
  howStepsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  howStep: { flex: 1, alignItems: 'center', gap: 6 },
  howCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FDF4D1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  howStepText: { fontSize: 11, fontWeight: '700', color: COLORS.navy, textAlign: 'center' },

  tripCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 12,
    ...SOFT_SHADOW,
  },
  tripTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tripIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripCode: { fontSize: 15, fontWeight: '900', color: COLORS.navy },
  tripMeta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  addrBox: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 10, gap: 6 },
  addrLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  addrText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: COLORS.navy, lineHeight: 17 },
  tripActions: { flexDirection: 'row', gap: 10 },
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
  callBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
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
  openTripBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },

  // ID Card Tab (Screenshot 2 design)
  idCardShell: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    padding: 20,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...SOFT_SHADOW,
  },
  idCornerTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 68,
    height: 14,
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 14,
  },
  idCornerBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 10,
    backgroundColor: COLORS.navy,
  },
  idBrandHeader: { alignItems: 'center', gap: 3, marginBottom: 14 },
  idPartnerTag: { fontSize: 10, fontWeight: '800', color: COLORS.primary, letterSpacing: 1.2 },
  idPhotoFrame: {
    width: 112,
    height: 124,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 12,
  },
  idPhotoPlaceholder: { alignItems: 'center', gap: 4, padding: 6 },
  idPhotoHint: { fontSize: 10.5, fontWeight: '700', color: COLORS.primary, textAlign: 'center' },
  idDriverName: { fontSize: 21, fontWeight: '900', color: COLORS.navy, textAlign: 'center' },
  idRoleRibbon: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 6,
    marginTop: 6,
    marginBottom: 14,
  },
  idRoleText: { fontSize: 11, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.8 },
  idDetailsBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  idDetailRow: {
    flexDirection: 'row',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 8,
  },
  idDetailLabel: { width: 88, fontSize: 12, fontWeight: '800', color: COLORS.navy },
  idDetailValue: { flex: 1, fontSize: 12, fontWeight: '600', color: '#334155' },
  barcodeWrap: { alignItems: 'center', marginTop: 14, marginBottom: 6, gap: 4 },
  barcodeBars: { flexDirection: 'row', alignItems: 'center' },
  barcodeCode: { fontSize: 9.5, fontWeight: '800', color: COLORS.muted, letterSpacing: 1 },

  // Profile Tab
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 6,
    ...SOFT_SHADOW,
  },
  infoCardTitle: { fontSize: 15, fontWeight: '900', color: COLORS.navy, marginBottom: 4 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  detailLabel: { fontSize: 12.5, color: COLORS.muted, fontWeight: '600' },
  detailVal: { flex: 1, fontSize: 12.5, color: COLORS.navy, fontWeight: '800', textAlign: 'right' },
  uploadPhotoBtn: {
    marginTop: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  uploadPhotoBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  callOwnerBtn: {
    marginTop: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  callOwnerBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  logoutCardBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  logoutCardText: { fontSize: 13.5, fontWeight: '800', color: '#DC2626' },

  // Bottom Bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 8,
    paddingHorizontal: 8,
    overflow: 'visible',
  },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  centerNavSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
  },
  centerIdBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginTop: -22,
    backgroundColor: COLORS.navy,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconCircleActive: { backgroundColor: '#D4AF37' },
  navLabel: { fontSize: 10.5 },
});
