import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  SUPPLIER_AVAILABILITY,
  SUPPLIER_VERIFICATION_STATUSES,
} from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { supplierApi, uploadSupplierImage } from '../../src/services/api';
import { NotificationsSheet } from '../../src/components/NotificationsSheet';
import { ReferAndEarnSheet } from '../../src/components/ReferAndEarnSheet';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

const LEGAL_URLS = {
  privacy: 'https://www.4oclocktechnologies.in/tankerseva/privacy',
  terms: 'https://www.4oclocktechnologies.in/tankerseva/terms',
  deleteAccount: 'https://www.4oclocktechnologies.in/tankerseva/delete-account',
  support: 'https://www.4oclocktechnologies.in/tankerseva',
};

interface MenuItemConfig {
  label: string;
  sub: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  badge?: string;
  danger?: boolean;
  onPress: () => void;
}

function formatRoleLabel(role?: string): string {
  if (!role) return 'Supplier Owner';
  return role
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatVerificationLabel(status?: string): string {
  if (!status) return 'Pending KYC';
  if (status === 'PENDING' || status === 'PENDING_VERIFICATION' || status === 'SUBMITTED') {
    return 'Pending Verification';
  }
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function maskPan(pan?: string): string {
  if (!pan) return '—';
  const trimmed = pan.trim();
  if (trimmed.length <= 4) return trimmed;
  return `${'•'.repeat(Math.max(0, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

export default function SupplierProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useSupplierAuthStore((s) => s.user);
  const logout = useSupplierAuthStore((s) => s.logout);

  const [copiedId, setCopiedId] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [referOpen, setReferOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editOwnerName, setEditOwnerName] = useState('');
  const [editBusinessName, setEditBusinessName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: dashRes, refetch: refetchDash } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
    retry: 1,
  });

  const { data: tankersRes, refetch: refetchTankers } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
    retry: 1,
  });

  const { data: driversRes, refetch: refetchDrivers } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
    retry: 1,
  });

  const availMutation = useMutation({
    mutationFn: (availability: string) => supplierApi.suppliers.updateAvailability(availability),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] }),
    onError: () => Alert.alert('Update Failed', 'Could not update online status right now.'),
  });

  const dash = dashRes?.data;
  const profile = dash?.profile;
  const tankers = tankersRes?.data ?? [];
  const drivers = driversRes?.data ?? [];
  const subscription = dash?.subscription;

  const displayName = user?.name ?? profile?.ownerName ?? profile?.businessName ?? 'TankerSeva Partner';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isApproved = profile?.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
  const isDutyOn = isApproved && profile?.availability === SUPPLIER_AVAILABILITY.ONLINE;
  const supplierIdDisplay = profile?.id ? `TS-SP-${profile.id.slice(-4).toUpperCase()}` : null;
  const ownerPhotoUrl =
    (profile as unknown as { ownerPhotoUrl?: string; profilePhotoUrl?: string })?.ownerPhotoUrl ||
    (profile as unknown as { ownerPhotoUrl?: string; profilePhotoUrl?: string })?.profilePhotoUrl ||
    null;
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handleUploadAvatar = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access to upload your profile photo.');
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
      const uploadedUrl = await uploadSupplierImage(res.assets[0].uri, 'suppliers');
      if (!uploadedUrl) {
        Alert.alert('Upload Failed', 'Could not upload photo to ImageKit. Please try again.');
        return;
      }
      await supplierApi.suppliers.updateProfilePhoto(uploadedUrl);
      await queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
      Alert.alert('Profile Updated', 'Your profile photo has been updated.');
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Unable to update photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const openUrl = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Unable to open link', url);
    }
  };

  const handleCopyId = async () => {
    if (!supplierIdDisplay) return;
    try {
      const nav = (
        globalThis as {
          navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } };
        }
      ).navigator;
      if (Platform.OS === 'web' && nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(supplierIdDisplay);
      } else {
        Alert.alert('Supplier ID', supplierIdDisplay);
      }
      setCopiedId(true);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopiedId(false), 1800);
    } catch {
      Alert.alert('Supplier ID', supplierIdDisplay);
    }
  };

  const handleToggleDuty = () => {
    if (!isApproved) {
      Alert.alert(
        'Pending Admin Approval',
        'Your profile is currently under Admin review. You can turn On Duty and receive bookings once approved by Admin.'
      );
      return;
    }
    if (!profile || availMutation.isPending) return;
    availMutation.mutate(
      isDutyOn ? SUPPLIER_AVAILABILITY.OFFLINE : SUPPLIER_AVAILABILITY.ONLINE
    );
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([refetchDash(), refetchTankers(), refetchDrivers()]);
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
      const confirmed =
        typeof confirmFn === 'function'
          ? confirmFn('Are you sure you want to logout from TankerSeva Partner?')
          : true;
      if (confirmed) void doLogout();
      return;
    }
    Alert.alert('Logout', 'Are you sure you want to logout from TankerSeva Partner?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () => void doLogout(),
      },
    ]);
  };

  const openEditProfile = () => {
    setEditOwnerName(profile?.ownerName || user?.name || '');
    setEditBusinessName(profile?.businessName || '');
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async () => {
    const cleanOwner = editOwnerName.trim();
    const cleanBiz = editBusinessName.trim();
    if (cleanOwner.length < 2) {
      Alert.alert('Invalid Name', 'Owner name must be at least 2 characters.');
      return;
    }
    if (cleanBiz.length < 2) {
      Alert.alert('Invalid Business Name', 'Business name must be at least 2 characters.');
      return;
    }
    try {
      setSavingProfile(true);
      await supplierApi.suppliers.updateProfile({
        ownerName: cleanOwner,
        businessName: cleanBiz,
      });
      if (user) {
        useSupplierAuthStore.setState({ user: { ...user, name: cleanOwner } });
      }
      await queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
      setEditProfileOpen(false);
      Alert.alert('Profile Updated', 'Your Owner Name & Business Name have been updated.');
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const businessMenuItems: MenuItemConfig[] = [
    {
      label: 'Onboarding & KYC Status',
      sub: 'View verification & documents',
      icon: 'shield-checkmark-outline',
      iconBg: isApproved ? COLORS.sand : COLORS.background,
      iconColor: isApproved ? COLORS.teal : COLORS.warning,
      badge: isApproved ? 'Verified' : formatVerificationLabel(profile?.verificationStatus),
      onPress: () => router.push('/(auth)/onboarding'),
    },
    {
      label: 'Manage Tankers (Fleet)',
      sub: 'Add, edit & check tanker availability',
      icon: 'car-outline',
      iconBg: COLORS.background,
      iconColor: COLORS.primary,
      badge: tankers.length > 0 ? `${tankers.length}` : undefined,
      onPress: () => router.push('/(tabs)/fleet'),
    },
    {
      label: 'Driver Management',
      sub: 'Add drivers & assign tankers',
      icon: 'people-outline',
      iconBg: COLORS.sand,
      iconColor: COLORS.teal,
      badge: drivers.length > 0 ? `${drivers.length}` : undefined,
      onPress: () => router.push('/drivers'),
    },
    {
      label: 'Bookings & History',
      sub: 'Active, scheduled & completed trips',
      icon: 'calendar-outline',
      iconBg: COLORS.background,
      iconColor: COLORS.primary,
      onPress: () => router.push('/(tabs)/bookings'),
    },
  ];

  const financeMenuItems: MenuItemConfig[] = [
    {
      label: 'Earnings & Wallet',
      sub: 'Balance, cash-in-hand & payouts',
      icon: 'wallet-outline',
      iconBg: COLORS.sand,
      iconColor: COLORS.teal,
      badge:
        dash?.wallet.availableBalanceMinor !== undefined
          ? formatCurrencyMinor(dash.wallet.availableBalanceMinor)
          : undefined,
      onPress: () => router.push('/(tabs)/wallet'),
    },
    {
      label: 'Refer & Earn',
      sub: 'Share your unique code & earn wallet cashback',
      icon: 'gift-outline',
      iconBg: '#FDF4D1',
      iconColor: COLORS.navy,
      badge: '₹500',
      onPress: () => setReferOpen(true),
    },
    {
      label: 'Partner Subscription Plan',
      sub: subscription
        ? `${subscription.planSnapshotName} · ${subscription.status.replace('_', ' ')}`
        : 'Basic, Growth & Enterprise plans',
      icon: 'ribbon-outline',
      iconBg: COLORS.background,
      iconColor: COLORS.warning,
      onPress: () => router.push('/subscription'),
    },
  ];

  const supportMenuItems: MenuItemConfig[] = [
    {
      label: 'Help & Support',
      sub: 'Official TankerSeva support portal',
      icon: 'headset-outline',
      iconBg: COLORS.background,
      iconColor: COLORS.primary,
      onPress: () => void openUrl(LEGAL_URLS.support),
    },
    {
      label: 'Privacy Policy',
      sub: '4oclocktechnologies.in/tankerseva/privacy',
      icon: 'lock-closed-outline',
      iconBg: COLORS.background,
      iconColor: COLORS.navy,
      onPress: () => void openUrl(LEGAL_URLS.privacy),
    },
    {
      label: 'Terms & Conditions',
      sub: '4oclocktechnologies.in/tankerseva/terms',
      icon: 'document-text-outline',
      iconBg: COLORS.background,
      iconColor: COLORS.navy,
      onPress: () => void openUrl(LEGAL_URLS.terms),
    },
    {
      label: 'Account & Data Deletion',
      sub: 'Request account removal',
      icon: 'trash-outline',
      iconBg: '#FEE2E2',
      iconColor: COLORS.danger,
      danger: true,
      onPress: () => void openUrl(LEGAL_URLS.deleteAccount),
    },
  ];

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
        {/* Top Curved Brand Header */}
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <View style={styles.headerTopRow}>
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingLeft: 44 }}><Image source={require('../../assets/logo.png')} style={{ width: 172, height: 50 }} resizeMode="contain" /></View>

              <Pressable
                accessibilityLabel="Notifications"
                style={styles.iconGlass}
                onPress={() => setNotifOpen(true)}
              >
                <Ionicons name="notifications" size={20} color={COLORS.navy} />
              </Pressable>
            </View>

            {/* Profile Identity Row */}
            <View style={styles.identityRow}>
              <Pressable
                style={styles.avatarRing}
                onPress={() => void handleUploadAvatar()}
                disabled={uploadingPhoto}
                accessibilityLabel="Upload Profile Photo"
              >
                <View style={styles.avatar}>
                  {uploadingPhoto ? (
                    <ActivityIndicator size="small" color={COLORS.navy} />
                  ) : ownerPhotoUrl ? (
                    <Image
                      source={{ uri: ownerPhotoUrl }}
                      style={{ width: '100%', height: '100%', borderRadius: 999 }}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.avatarText}>{initials || 'P'}</Text>
                  )}
                </View>
                <View
                  style={{
                    position: 'absolute',
                    right: -2,
                    bottom: -2,
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: COLORS.navy,
                    borderWidth: 2,
                    borderColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="camera" size={11} color="#FFFFFF" />
                </View>
              </Pressable>

              <View style={styles.identityMeta}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Pressable onPress={openEditProfile} hitSlop={8}>
                    <Ionicons name="create-outline" size={17} color={COLORS.navy} />
                  </Pressable>
                  {subscription?.status === 'ACTIVE' &&
                  !/standard/i.test(subscription.planSnapshotName || '') ? (
                    <View
                      style={{
                        backgroundColor: '#123456',
                        borderRadius: 999,
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <Ionicons name="ribbon" size={11} color="#E8C65B" />
                      <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#E8C65B' }}>
                        PRIME
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.mobileText} numberOfLines={1}>
                  {user?.mobile ?? profile?.mobile ?? ''}
                  {profile?.businessName ? ` · ${profile.businessName}` : ''}
                </Text>

                <View style={styles.badgesRow}>
                  <View style={styles.rolePill}>
                    <Text style={styles.rolePillText}>{formatRoleLabel(user?.role)}</Text>
                  </View>

                  {supplierIdDisplay && (
                    <Pressable style={styles.idPill} onPress={() => void handleCopyId()}>
                      <Text style={styles.idPillText}>{supplierIdDisplay}</Text>
                      <Ionicons
                        name={copiedId ? 'checkmark' : 'copy-outline'}
                        size={11}
                        color={copiedId ? COLORS.aqua : COLORS.sand}
                      />
                    </Pressable>
                  )}
                </View>
              </View>
            </View>

            {/* Online / Offline Availability Strip inside header */}
            {profile && (
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: isDutyOn, disabled: availMutation.isPending }}
                style={styles.dutyStrip}
                onPress={handleToggleDuty}
              >
                <View style={styles.dutyLeft}>
                  <View
                    style={[
                      styles.dutyDot,
                      { backgroundColor: isDutyOn ? COLORS.teal : COLORS.muted },
                    ]}
                  />
                  <View>
                    <Text style={styles.dutyTitle}>
                      {!isApproved
                        ? 'Under Admin Review (Offline)'
                        : isDutyOn
                        ? 'Online for Bookings'
                        : 'Currently Offline'}
                    </Text>
                    <Text style={styles.dutySub}>
                      {isDutyOn
                        ? 'Receiving instant & scheduled tanker requests'
                        : 'Toggle on to start receiving offers'}
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.toggleTrack,
                    isDutyOn ? styles.toggleTrackOn : styles.toggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.toggleThumb,
                      isDutyOn ? styles.toggleThumbOn : styles.toggleThumbOff,
                    ]}
                  />
                </View>
              </Pressable>
            )}
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {/* Overlapping Quick Stats Card */}
          <View style={styles.statsCard}>
            <Pressable
              style={[styles.statCol, styles.statDivider]}
              onPress={() => router.push('/(tabs)/bookings')}
            >
              <Ionicons name="checkmark-done-circle-outline" size={20} color={COLORS.teal} />
              <Text style={styles.statValue}>{dash?.metrics.completedBookings ?? 0}</Text>
              <Text style={styles.statLabel}>Completed</Text>
            </Pressable>

            <Pressable
              style={[styles.statCol, styles.statDivider]}
              onPress={() => router.push('/(tabs)/fleet')}
            >
              <MaterialCommunityIcons name="tanker-truck" size={20} color={COLORS.primary} />
              <Text style={styles.statValue}>{tankers.length}</Text>
              <Text style={styles.statLabel}>Tankers</Text>
            </Pressable>

            <Pressable style={styles.statCol} onPress={() => router.push('/drivers')}>
              <Ionicons name="people-outline" size={20} color={COLORS.warning} />
              <Text style={styles.statValue}>{drivers.length}</Text>
              <Text style={styles.statLabel}>Drivers</Text>
            </Pressable>
          </View>

          {/* Pending KYC Banner */}
          {profile && !isApproved && (
            <Pressable
              style={({ pressed }) => [styles.kycBanner, pressed && styles.cardPressed]}
              onPress={() => router.push('/(auth)/onboarding')}
            >
              <View style={styles.kycIconWrap}>
                <MaterialCommunityIcons name="shield-account" size={24} color={COLORS.warning} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.kycTitle}>
                  KYC Status: {formatVerificationLabel(profile.verificationStatus)}
                </Text>
                <Text style={styles.kycSub}>
                  Complete verification to unlock automated bookings in your area.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
            </Pressable>
          )}

          {/* Business Details Card (only when profile exists) */}
          {profile && (
            <View style={styles.infoCard}>
              <View style={styles.infoHeaderStrip}>
                <Ionicons name="business-outline" size={17} color={COLORS.teal} />
                <Text style={styles.infoHeaderTitle}>Business Details</Text>
                <Pressable onPress={openEditProfile} hitSlop={8} style={{ marginRight: 6 }}>
                  <Ionicons name="create-outline" size={16} color={COLORS.primary} />
                </Pressable>
                <View
                  style={[
                    styles.verifyPill,
                    { backgroundColor: isApproved ? COLORS.sand : COLORS.background },
                  ]}
                >
                  <Text
                    style={[
                      styles.verifyPillText,
                      { color: isApproved ? COLORS.teal : COLORS.warning },
                    ]}
                  >
                    {isApproved ? 'Approved' : formatVerificationLabel(profile.verificationStatus)}
                  </Text>
                </View>
              </View>

              <View style={styles.infoBody}>
                <DetailRow label="Owner Name" value={profile.ownerName || displayName} />
                <DetailRow label="Business Name" value={profile.businessName} />
                <DetailRow label="Business Type" value={profile.businessType} />
                {(profile as unknown as { panMasked?: string; aadhaarMasked?: string }).panMasked ||
                profile.panNumber ? (
                  <DetailRow
                    label="PAN Number"
                    value={
                      (profile as unknown as { panMasked?: string }).panMasked ||
                      maskPan(profile.panNumber)
                    }
                  />
                ) : (profile as unknown as { aadhaarMasked?: string }).aadhaarMasked ? (
                  <DetailRow
                    label="Aadhaar Number"
                    value={(profile as unknown as { aadhaarMasked?: string }).aadhaarMasked || '—'}
                  />
                ) : (
                  <DetailRow label="KYC Document" value="Submitted" />
                )}
                {profile.gstNumber ? (
                  <DetailRow label="GST Number" value={profile.gstNumber} />
                ) : null}
                <DetailRow
                  label="Address"
                  value={profile.businessAddress || 'Not provided'}
                  isLast
                />
              </View>

              {/* Compact Performance Metrics Footer */}
              <View style={styles.perfStrip}>
                <View style={styles.perfItem}>
                  <Text style={styles.perfValue}>
                    {Math.round(profile.acceptanceRate)}%
                  </Text>
                  <Text style={styles.perfLabel}>Acceptance</Text>
                </View>
                <View style={styles.perfDivider} />
                <View style={styles.perfItem}>
                  <Text style={styles.perfValue}>{Math.round(profile.onTimeRate)}%</Text>
                  <Text style={styles.perfLabel}>On-Time</Text>
                </View>
                <View style={styles.perfDivider} />
                <View style={styles.perfItem}>
                  <Text style={styles.perfValue}>{profile.reliabilityScore.toFixed(1)}</Text>
                  <Text style={styles.perfLabel}>Reliability</Text>
                </View>
              </View>
            </View>
          )}

          {/* Grouped Menu Sections */}
          <MenuSection title="Business & Fleet" items={businessMenuItems} />
          <MenuSection title="Earnings & Subscription" items={financeMenuItems} />
          <MenuSection title="Support & Legal" items={supportMenuItems} />

          {/* Logout Icon Button (Arrow only — works on both Web & Native) */}
          <Pressable
            accessibilityLabel="Logout"
            style={({ pressed }) => [styles.logoutBtn, pressed && styles.cardPressed]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={24} color={COLORS.danger} />
          </Pressable>

          <Text style={styles.versionText}>TankerSeva Supplier Partner · v1.0.0</Text>
        </View>
      </ScrollView>
      <NotificationsSheet visible={notifOpen} onClose={() => setNotifOpen(false)} />
      <ReferAndEarnSheet visible={referOpen} onClose={() => setReferOpen(false)} />

      <Modal
        visible={editProfileOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditProfileOpen(false)}
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(18, 52, 86, 0.45)',
            justifyContent: 'center',
            padding: 18,
          }}
          onPress={() => setEditProfileOpen(false)}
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
                Edit Profile Details
              </Text>
              <Pressable onPress={() => setEditProfileOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={COLORS.navy} />
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.navy }}>
                Owner Name
              </Text>
              <TextInput
                value={editOwnerName}
                onChangeText={setEditOwnerName}
                placeholder="Enter owner name"
                placeholderTextColor={COLORS.muted}
                style={{
                  borderWidth: 1.2,
                  borderColor: COLORS.border,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  height: 46,
                  fontSize: 14,
                  fontWeight: '600',
                  color: COLORS.navy,
                }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: COLORS.navy }}>
                Business Name
              </Text>
              <TextInput
                value={editBusinessName}
                onChangeText={setEditBusinessName}
                placeholder="Enter business name"
                placeholderTextColor={COLORS.muted}
                style={{
                  borderWidth: 1.2,
                  borderColor: COLORS.border,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  height: 46,
                  fontSize: 14,
                  fontWeight: '600',
                  color: COLORS.navy,
                }}
              />
            </View>

            <Pressable
              disabled={savingProfile}
              onPress={() => void handleSaveProfile()}
              style={{
                height: 46,
                borderRadius: 12,
                backgroundColor: COLORS.navy,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 4,
                opacity: savingProfile ? 0.6 : 1,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function DetailRow({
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
      <Text style={styles.detailValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function MenuSection({ title, items }: { title: string; items: MenuItemConfig[] }) {
  return (
    <View style={styles.sectionBlock}>
      <Text style={styles.sectionHeading}>{title}</Text>
      <View style={styles.menuCard}>
        {items.map((item, idx) => (
          <Pressable
            key={item.label}
            style={({ pressed }) => [
              styles.menuRow,
              idx < items.length - 1 && styles.menuBorder,
              pressed && { backgroundColor: COLORS.background },
            ]}
            onPress={item.onPress}
          >
            <View style={[styles.menuIconWrap, { backgroundColor: item.iconBg }]}>
              <Ionicons name={item.icon} size={19} color={item.iconColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.menuLabel, item.danger && { color: COLORS.danger }]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              <Text style={styles.menuSub} numberOfLines={1}>
                {item.sub}
              </Text>
            </View>
            {item.badge ? (
              <View style={styles.menuBadge}>
                <Text style={styles.menuBadgeText} numberOfLines={1}>
                  {item.badge}
                </Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
          </Pressable>
        ))}
      </View>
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
  android: { elevation: 3 },
  default: { boxShadow: '0px 3px 12px rgba(18, 52, 86, 0.08)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  cardPressed: { opacity: 0.92, transform: [{ scale: 0.992 }] },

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
    paddingBottom: 42,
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
  iconGlass: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Identity Row */
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarRing: {
    position: 'relative',
    padding: 3,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: 'rgba(37, 188, 235, 0.55)',
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 21, fontWeight: '900', color: COLORS.navy },
  verifiedDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.teal,
    borderWidth: 2,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityMeta: { flex: 1, gap: 3 },
  name: { fontSize: 19, fontWeight: '800', color: COLORS.navy },
  mobileText: { fontSize: 12.5, color: COLORS.navy, fontWeight: '600' },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  rolePill: {
    backgroundColor: 'rgba(255,255,255,0.68)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  rolePillText: { fontSize: 10.5, fontWeight: '700', color: COLORS.navy },
  idPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.48)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  idPillText: { fontSize: 10.5, fontWeight: '700', color: COLORS.surface },

  /* Duty Strip */
  dutyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  dutyLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 8 },
  dutyDot: { width: 10, height: 10, borderRadius: 5 },
  dutyTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.navy },
  dutySub: { fontSize: 11, color: '#3B3014', marginTop: 1 },
  toggleTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    padding: 2,
    justifyContent: 'center',
  },
  toggleTrackOn: { backgroundColor: COLORS.teal },
  toggleTrackOff: { backgroundColor: '#64748B' },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
  },
  toggleThumbOn: { alignSelf: 'flex-end' },
  toggleThumbOff: { alignSelf: 'flex-start' },

  /* Body */
  body: {
    paddingHorizontal: 14,
    marginTop: -26,
    gap: 14,
  },

  /* Stats Card */
  statsCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    gap: 2,
  },
  statDivider: { borderRightWidth: 1, borderRightColor: COLORS.border },
  statValue: { fontSize: 17, fontWeight: '900', color: COLORS.navy, marginTop: 1 },
  statLabel: { fontSize: 11, fontWeight: '600', color: COLORS.muted },

  /* KYC Banner */
  kycBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  kycIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kycTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.navy },
  kycSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 2, lineHeight: 16 },

  /* Business Details Card */
  infoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  infoHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  infoHeaderTitle: { flex: 1, fontSize: 14.5, fontWeight: '800', color: COLORS.navy },
  verifyPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  verifyPillText: { fontSize: 10.5, fontWeight: '800' },
  infoBody: { paddingHorizontal: 14, paddingVertical: 4 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  detailLabel: { fontSize: 12.5, color: COLORS.muted, fontWeight: '500' },
  detailValue: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navy,
    textAlign: 'right',
  },
  perfStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 10,
  },
  perfItem: { flex: 1, alignItems: 'center' },
  perfDivider: { width: 1, height: 24, backgroundColor: COLORS.border },
  perfValue: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  perfLabel: { fontSize: 10.5, fontWeight: '600', color: COLORS.muted, marginTop: 1 },

  /* Menu Sections */
  sectionBlock: { gap: 7 },
  sectionHeading: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: 4,
  },
  menuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: { fontSize: 14.5, fontWeight: '700', color: COLORS.navy },
  menuSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },
  menuBadge: {
    backgroundColor: COLORS.background,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 112,
  },
  menuBadgeText: { fontSize: 10.5, fontWeight: '700', color: COLORS.primary },

  /* Logout */
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 2,
  },
  logoutText: { fontSize: 15, fontWeight: '800', color: COLORS.danger },
  versionText: {
    textAlign: 'center',
    fontSize: 11.5,
    color: COLORS.muted,
    marginTop: -2,
  },
});
