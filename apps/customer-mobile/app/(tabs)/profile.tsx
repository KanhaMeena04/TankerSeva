import { useEffect, useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { io } from 'socket.io-client';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { CustomerLoginSheet } from '../../src/components/CustomerLoginSheet';
import { InvoiceViewerModal } from '../../src/components/InvoiceViewerModal';
import {
  customerApi,
  customerHttpClient,
  mobileTokenStorage,
  SOCKET_URL,
} from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

type ProfileSheetType =
  | 'BOOKINGS'
  | 'ADDRESSES'
  | 'PAYMENTS'
  | 'SUPPORT'
  | 'REFER'
  | 'EDIT_PROFILE'
  | 'NOTIFICATIONS'
  | null;

export default function CustomerProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useCustomerAuthStore();
  const [activeSheet, setActiveSheet] = useState<ProfileSheetType>(null);

  // Add Address Form State (inside Saved Locations bottom sheet)
  const [showAddAddrForm, setShowAddAddrForm] = useState(false);
  const [addrHouse, setAddrHouse] = useState('');
  const [addrLocality, setAddrLocality] = useState('');
  const [addrPincode, setAddrPincode] = useState('');
  const [addrName, setAddrName] = useState(user?.name ?? '');
  const [addrMobile, setAddrMobile] = useState((user?.mobile ?? '').replace(/^\+91/, ''));

  // Support Ticket & Live Chat State (inside Help & Support bottom sheet)
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [copiedRefCode, setCopiedRefCode] = useState(false);
  const [applyRefInput, setApplyRefInput] = useState('');
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Edit Profile Form State (inside Settings bottom sheet)
  const [editName, setEditName] = useState(user?.name ?? '');
  const [editEmail, setEditEmail] = useState(user?.email ?? '');

  const {
    data: profileRes,
    isFetching: loadingProfile,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: ['mobile-customer-profile'],
    queryFn: () => customerApi.customers.getProfile(),
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (user && activeSheet === 'REFER') {
      void refetchProfile();
    }
  }, [user, activeSheet, refetchProfile]);

  const { data: bookingsRes } = useQuery({
    queryKey: ['mobile-profile-bookings-stats'],
    queryFn: () => customerApi.bookings.listMine({ page: 1, limit: 50 }),
    enabled: Boolean(user),
  });

  const { data: addressesRes, isLoading: loadingAddresses } = useQuery({
    queryKey: ['mobile-saved-addresses'],
    queryFn: () => customerApi.customers.listAddresses(),
    enabled: Boolean(user && activeSheet === 'ADDRESSES'),
  });

  const { data: citiesRes } = useQuery({
    queryKey: ['mobile-cities'],
    queryFn: () => customerApi.cities.listPublic(),
    enabled: Boolean(activeSheet === 'ADDRESSES'),
  });

  const { data: paymentsRes, isLoading: loadingPayments } = useQuery({
    queryKey: ['mobile-my-payments'],
    queryFn: () => customerApi.payments.listMine(),
    enabled: Boolean(user && activeSheet === 'PAYMENTS'),
  });

  const { data: ticketsRes, isLoading: loadingTickets, refetch: refetchTickets } = useQuery({
    queryKey: ['mobile-my-tickets'],
    queryFn: () => customerApi.support.listMyTickets(),
    enabled: Boolean(user && activeSheet === 'SUPPORT'),
  });

  const { data: notificationsRes, refetch: refetchNotifications } = useQuery({
    queryKey: ['mobile-notifications'],
    queryFn: () => customerApi.notifications.list(),
    enabled: Boolean(user),
  });
  const [inAppInvoiceUrl, setInAppInvoiceUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!user || activeSheet !== 'SUPPORT') return;
    let active = true;
    let sock: ReturnType<typeof io> | null = null;
    void (async () => {
      const token = await mobileTokenStorage.getAccessToken();
      if (!active || !token) return;
      sock = io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      sock.on('support:message', () => {
        void refetchTickets();
      });
      sock.on('support:ticket_updated', () => {
        void refetchTickets();
      });
    })();
    return () => {
      active = false;
      sock?.disconnect();
    };
  }, [user, activeSheet, refetchTickets]);

  const addAddressMutation = useMutation({
    mutationFn: async () => {
      const firstCity = citiesRes?.data?.[0];
      if (!firstCity) throw new Error('City list unavailable');
      if (!addrHouse.trim()) throw new Error('Enter House / Flat / Society');
      const digits = addrMobile.replace(/\D/g, '');
      if (digits.length < 10) throw new Error('Enter valid 10-digit mobile');
      return customerApi.customers.addAddress({
        label: 'Home',
        houseOrFlat: addrHouse.trim(),
        localityName: addrLocality.trim() || firstCity.name,
        pincode: addrPincode.trim() || undefined,
        cityId: firstCity.id,
        location: { type: 'Point', coordinates: firstCity.center.coordinates },
        contactName: addrName.trim() || user?.name || 'Customer',
        contactMobile: digits.length === 10 ? `+91${digits}` : `+${digits}`,
        isDefault: true,
      });
    },
    onSuccess: async () => {
      setShowAddAddrForm(false);
      setAddrHouse('');
      setAddrLocality('');
      setAddrPincode('');
      await queryClient.invalidateQueries({ queryKey: ['mobile-saved-addresses'] });
      Alert.alert('Saved', 'Delivery address saved as default.');
    },
    onError: (err) => Alert.alert('Address Error', (err as Error).message),
  });

  const setDefaultAddrMutation = useMutation({
    mutationFn: (id: string) => customerApi.customers.setDefaultAddress(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mobile-saved-addresses'] }),
  });

  const deleteAddrMutation = useMutation({
    mutationFn: (id: string) => customerApi.customers.deleteAddress(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mobile-saved-addresses'] }),
  });

  const createTicketMutation = useMutation({
    mutationFn: async () => {
      if (ticketSubject.trim().length < 3) throw new Error('Enter issue subject');
      if (ticketDesc.trim().length < 5) throw new Error('Describe your issue');
      return customerApi.support.createTicket({
        category: 'GENERAL',
        subject: ticketSubject.trim(),
        description: ticketDesc.trim(),
      });
    },
    onSuccess: async () => {
      setTicketSubject('');
      setTicketDesc('');
      await queryClient.invalidateQueries({ queryKey: ['mobile-my-tickets'] });
      Alert.alert('Ticket Submitted', 'Support team will respond shortly.');
    },
    onError: (err) => Alert.alert('Support Error', (err as Error).message),
  });

  const sendSupportMsgMutation = useMutation({
    mutationFn: async ({ ticketId, text }: { ticketId: string; text: string }) =>
      customerHttpClient.post(`/engagement/support/tickets/${ticketId}/messages`, { text }),
    onSuccess: async () => {
      setChatText('');
      await queryClient.invalidateQueries({ queryKey: ['mobile-my-tickets'] });
    },
    onError: (err) => Alert.alert('Message Error', (err as Error).message),
  });

  const applyReferralMutation = useMutation({
    mutationFn: async () => {
      if (applyRefInput.trim().length < 3) throw new Error('Enter a valid referral code');
      return customerHttpClient.post<{ welcomeRewardMinor: number; walletBalanceMinor: number }>(
        '/customers/referral/apply',
        { referralCode: applyRefInput.trim().toUpperCase() }
      );
    },
    onSuccess: async (res) => {
      setApplyRefInput('');
      await queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile'] });
      await queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile-wallet'] });
      Alert.alert(
        'Referral Applied!',
        `Bonus ₹${Math.round((res.data?.welcomeRewardMinor ?? 0) / 100)} added to your booking wallet.`
      );
    },
    onError: (err) => Alert.alert('Referral Error', (err as Error).message),
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      customerApi.customers.updateProfile({
        name: editName.trim() || undefined,
        email: editEmail.trim() || undefined,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile'] });
      setActiveSheet(null);
      Alert.alert('Profile Updated', 'Your profile details have been saved.');
    },
    onError: (err) => Alert.alert('Update Error', (err as Error).message),
  });

  const stats = useMemo(() => {
    const items = bookingsRes?.data.items ?? [];
    let active = 0;
    let completed = 0;
    let cancelled = 0;
    for (const b of items) {
      if (b.status === 'DELIVERED' || b.status === 'COMPLETED') completed++;
      else if (b.status === 'CANCELLED') cancelled++;
      else active++;
    }
    return { total: items.length, active, completed, cancelled };
  }, [bookingsRes]);

  const pinDigits = (profileRes?.data.fixedDeliveryPin || '----').slice(0, 4).split('');

  const menuItems: Array<{
    key: Exclude<ProfileSheetType, null>;
    icon: keyof typeof Ionicons.glyphMap;
    rightIcon: keyof typeof Ionicons.glyphMap;
    rightColor: string;
    rightBg: string;
    title: string;
    sub: string;
  }> = [
    {
      key: 'BOOKINGS',
      icon: 'calendar-outline',
      rightIcon: 'calendar',
      rightColor: '#123456',
      rightBg: '#D8F5F0',
      title: 'My Bookings',
      sub: 'View, track and manage all your bookings',
    },
    {
      key: 'ADDRESSES',
      icon: 'location-outline',
      rightIcon: 'location',
      rightColor: '#D97706',
      rightBg: '#FEF3C7',
      title: 'Saved Locations',
      sub: 'Manage your delivery addresses',
    },
    {
      key: 'PAYMENTS',
      icon: 'card-outline',
      rightIcon: 'receipt',
      rightColor: '#0E7490',
      rightBg: '#E0F2FE',
      title: 'Payments & Receipts',
      sub: 'View transactions, invoices and receipts',
    },
    {
      key: 'DASHBOARD' as never,
      icon: 'stats-chart-outline',
      rightIcon: 'stats-chart',
      rightColor: '#009F9A',
      rightBg: '#D8F5F0',
      title: 'My Dashboard',
      sub: 'Contracts, tanker progress, supplier & dues',
    },
    {
      key: 'SUPPORT',
      icon: 'headset-outline',
      rightIcon: 'chatbubbles',
      rightColor: '#123456',
      rightBg: '#D8F5F0',
      title: 'Help & Support',
      sub: 'Get help, raise a ticket or chat with us',
    },
    {
      key: 'REFER',
      icon: 'people-outline',
      rightIcon: 'gift',
      rightColor: '#EA580C',
      rightBg: '#FFEDD5',
      title: 'Refer & Earn',
      sub: 'Invite friends and earn rewards',
    },
    {
      key: 'EDIT_PROFILE',
      icon: 'create-outline',
      rightIcon: 'person-circle',
      rightColor: '#123456',
      rightBg: '#E0F2FE',
      title: 'Edit Profile',
      sub: 'Update your name, email & profile photo',
    },
  ];

  const sheetTitle =
    activeSheet === 'BOOKINGS'
      ? 'My Bookings'
      : activeSheet === 'ADDRESSES'
        ? 'Saved Locations'
        : activeSheet === 'PAYMENTS'
          ? 'Payments & Receipts'
          : activeSheet === 'SUPPORT'
            ? 'Help & Live Support'
            : activeSheet === 'REFER'
              ? 'Refer & Earn'
              : activeSheet === 'NOTIFICATIONS'
                ? 'Notifications'
                : 'Edit Profile';

  const handlePickAvatar = async () => {
    if (!user) {
      setLoginModalOpen(true);
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo library access to upload a profile picture.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.35,
        base64: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const dataUri = asset.base64
        ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
        : asset.uri;
      setUploadingAvatar(true);
      await customerHttpClient.patch('/customers/profile', { avatarUrl: dataUri });
      await queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile'] });
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Unable to update profile photo');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const pProfileExtra = profileRes?.data as
    | { customerCode?: string; avatarUrl?: string | null }
    | undefined;
  const avatarUrl = pProfileExtra?.avatarUrl ?? null;
  const customerCode = pProfileExtra?.customerCode ?? '';

  return (
    <View style={styles.safe}>
      <View style={styles.framedWhiteCard}>
        {/* Fixed Top Curved Gold Header (Compact, Clean) */}
        <View style={[styles.heroHeader, { paddingTop: 2, paddingBottom: 14 }]}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']}>
            <View style={[styles.topBrandRow, { marginBottom: 4 }]}>
              <Pressable
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.7)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="arrow-back" size={19} color={COLORS.navy} />
              </Pressable>
              <Image
                source={require('../../assets/logo.png')}
                style={{ width: 196, height: 52 }}
                resizeMode="contain"
              />
              <View style={{ width: 38 }} />
            </View>

          <View style={[styles.profileRow, { marginTop: 2 }]}>
            <Pressable style={styles.avatarWrap} onPress={() => void handlePickAvatar()}>
              <View style={styles.avatar}>
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : avatarUrl ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={{ width: 64, height: 64, borderRadius: 32 }}
                  />
                ) : (
                  <Ionicons name="person" size={32} color="#FFFFFF" />
                )}
              </View>
              <View style={styles.avatarCheck}>
                <Ionicons name="camera" size={11} color="#FFFFFF" />
              </View>
            </Pressable>

            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>
                {user ? (profileRes?.data.user?.name ?? user.name ?? 'Customer') : 'Guest User'}
              </Text>
              {user ? (
                <>
                  <Text style={styles.mobile} numberOfLines={1}>
                    {user.mobile}
                  </Text>
                  {customerCode ? (
                    <Text style={[styles.mobile, { marginTop: 2, fontWeight: '800' }]} numberOfLines={1}>
                      ID: {customerCode}
                    </Text>
                  ) : null}
                </>
              ) : (
                <>
                  <Text style={styles.mobile}>Tap to sign in &amp; unlock bookings</Text>
                  <Pressable
                    style={styles.verifiedPill}
                    onPress={() => setLoginModalOpen(true)}
                  >
                    <Ionicons name="log-in-outline" size={12} color="#FFFFFF" />
                    <Text style={styles.verifiedText}>Guest Mode · Login</Text>
                  </Pressable>
                </>
              )}
            </View>

            <View style={styles.heroTankerArt}>
              <Image
                source={require('../../assets/spl4.png')}
                style={{ width: 124, height: 124 }}
                resizeMode="contain"
              />
            </View>
          </View>
          </SafeAreaView>
        </View>

        <ScrollView
          style={styles.page}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
        <View style={styles.bodyPad}>
          {/* Gate PIN + 4-Column Booking Stats Card */}
          <View style={styles.summaryCard}>
            <View style={styles.pinRow}>
              <View style={styles.pinLeft}>
                <View style={styles.pinLockIcon}>
                  <Ionicons name="lock-closed-outline" size={15} color={COLORS.primary} />
                </View>
                <Text style={styles.pinLabel}>Permanent Delivery Gate PIN</Text>
              </View>

              <View style={styles.pinDigitsRow}>
                {pinDigits.map((d, idx) => (
                  <View key={idx} style={styles.pinDigitBox}>
                    <Text style={styles.pinDigitTxt}>{d}</Text>
                  </View>
                ))}
                <Pressable
                  style={styles.pinCopyBtn}
                  onPress={() =>
                    Alert.alert(
                      'Delivery Gate PIN',
                      `Your Permanent Delivery Gate PIN is ${profileRes?.data.fixedDeliveryPin ?? '----'}`
                    )
                  }
                >
                  <Ionicons name="copy-outline" size={15} color="#123456" />
                </Pressable>
              </View>
            </View>

            <View style={styles.statsRow}>
              {[
                {
                  label: 'Total\nBookings',
                  value: stats.total,
                  icon: 'layers-outline' as const,
                  color: '#123456',
                  bg: '#D8F5F0',
                },
                {
                  label: 'Active\nBookings',
                  value: stats.active,
                  icon: 'flash' as const,
                  color: '#D97706',
                  bg: '#FEF3C7',
                },
                {
                  label: 'Completed\nBookings',
                  value: stats.completed,
                  icon: 'checkmark-circle-outline' as const,
                  color: '#123456',
                  bg: '#D8F5F0',
                },
                {
                  label: 'Cancelled\nBookings',
                  value: stats.cancelled,
                  icon: 'close-circle-outline' as const,
                  color: '#DC2626',
                  bg: '#FEE2E2',
                },
              ].map((s) => (
                <View key={s.label} style={[styles.statTile, { backgroundColor: s.bg }]}>
                  <View style={styles.statTopRow}>
                    <Ionicons name={s.icon} size={15} color={s.color} />
                    <Text
                      style={[
                        styles.statVal,
                        { color: s.color === '#DC2626' ? '#DC2626' : COLORS.text },
                      ]}
                    >
                      {s.value}
                    </Text>
                  </View>
                  <Text style={styles.statLabel}>{s.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Menu List Card (All open Bottom Sheet Popups) */}
          <View style={styles.menuCard}>
            {menuItems.map((m, idx) => (
              <Pressable
                key={m.title}
                onPress={() => {
                  if ((m.key as string) === 'SUBSCRIPTIONS') {
                    router.push('/subscriptions' as never);
                    return;
                  }
                  if ((m.key as string) === 'DASHBOARD') {
                    router.push('/dashboard' as never);
                    return;
                  }
                  if (m.key === 'SUPPORT') {
                    if (!user) {
                      setLoginModalOpen(true);
                      return;
                    }
                    router.push('/support-chat' as never);
                    return;
                  }
                  setActiveSheet(m.key);
                }}
                style={[styles.menuRow, idx < menuItems.length - 1 && styles.menuBorder]}
              >
                <View style={styles.menuIcon}>
                  <Ionicons name={m.icon} size={19} color="#0F172A" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuTitle}>{m.title}</Text>
                  <Text style={styles.menuSub} numberOfLines={1}>
                    {m.sub}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={COLORS.muted} />
              </Pressable>
            ))}
          </View>

          {/* Logout Button (Icon-only arrow) */}
          <Pressable
            style={styles.logoutBtn}
            onPress={async () => {
              await logout();
              router.replace('/(auth)/welcome?step=2');
            }}
          >
            <Ionicons name="log-out-outline" size={22} color={COLORS.danger} />
          </Pressable>
        </View>
      </ScrollView>
      </View>

      {/* ==================== BOTTOM SHEET POPUP FOR ALL PROFILE TABS ==================== */}
      <Modal
        visible={activeSheet !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveSheet(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetBackdrop}
        >
          <View style={[styles.sheetPanel, { maxHeight: '88%' }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{sheetTitle}</Text>
              <Pressable
                style={styles.closeIconBtn}
                onPress={() => setActiveSheet(null)}
                hitSlop={8}
              >
                <Ionicons name="close" size={20} color={COLORS.text} />
              </Pressable>
            </View>

            <ScrollView
              style={{ flexShrink: 1 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 24 }}
              showsVerticalScrollIndicator={false}
            >
              {/* 1. MY BOOKINGS POPUP */}
              {activeSheet === 'BOOKINGS' && (
                <View style={{ gap: 10 }}>
                  {(bookingsRes?.data.items ?? []).length === 0 ? (
                    <Text style={styles.emptyTxt}>No bookings found yet.</Text>
                  ) : (
                    (bookingsRes?.data.items ?? []).slice(0, 12).map((b) => (
                      <View key={b.id} style={styles.itemCard}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.itemTitle}>#{b.bookingCode}</Text>
                          <View style={styles.statusChip}>
                            <Text style={styles.statusChipTxt}>{b.status.replace(/_/g, ' ')}</Text>
                          </View>
                        </View>
                        <Text style={styles.itemSub}>
                          {b.items[0] ? `${b.items[0].capacityLiters / 1000} KL Water Tanker` : 'Water Tanker'} ·{' '}
                          {formatCurrencyMinor(b.totalAmountMinor)}
                        </Text>
                        <View style={styles.sheetActionRow}>
                          <Pressable
                            style={styles.outlineMiniBtn}
                            onPress={() => {
                              setActiveSheet(null);
                              router.push(`/booking/${b.id}`);
                            }}
                          >
                            <Text style={styles.outlineMiniTxt}>Details</Text>
                          </Pressable>
                          <Pressable
                            style={styles.primaryMiniBtn}
                            onPress={() => {
                              setActiveSheet(null);
                              router.push(`/tracking/${b.id}`);
                            }}
                          >
                            <Text style={styles.primaryMiniTxt}>Track</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* 2. SAVED LOCATIONS POPUP */}
              {activeSheet === 'ADDRESSES' && (
                <View style={{ gap: 10 }}>
                  <Pressable
                    style={styles.addToggleBtn}
                    onPress={() => {
                      setActiveSheet(null);
                      router.push('/booking/new?openAddAddress=1' as never);
                    }}
                  >
                    <Ionicons
                      name="add-circle-outline"
                      size={18}
                      color={COLORS.primary}
                    />
                    <Text style={styles.addToggleTxt}>Add New Address (Map Pin)</Text>
                  </Pressable>

                  {showAddAddrForm && (
                    <View style={styles.formBox}>
                      <TextInput
                        value={addrHouse}
                        onChangeText={setAddrHouse}
                        placeholder="Flat / House / Society *"
                        placeholderTextColor="#94A3B8"
                        style={[styles.input, { color: '#0F172A' }]}
                      />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          value={addrLocality}
                          onChangeText={setAddrLocality}
                          placeholder="Area / Locality"
                          placeholderTextColor="#94A3B8"
                          style={[styles.input, { flex: 1.2, color: '#0F172A' }]}
                        />
                        <TextInput
                          value={addrPincode}
                          onChangeText={setAddrPincode}
                          placeholder="Pincode"
                          placeholderTextColor="#94A3B8"
                          keyboardType="number-pad"
                          maxLength={6}
                          style={[styles.input, { flex: 0.8, color: '#0F172A' }]}
                        />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TextInput
                          value={addrName}
                          onChangeText={setAddrName}
                          placeholder="Contact Name *"
                          placeholderTextColor="#94A3B8"
                          style={[styles.input, { flex: 1, color: '#0F172A' }]}
                        />
                        <TextInput
                          value={addrMobile}
                          onChangeText={setAddrMobile}
                          placeholder="10-digit Mobile *"
                          placeholderTextColor="#94A3B8"
                          keyboardType="phone-pad"
                          maxLength={13}
                          style={[styles.input, { flex: 1, color: '#0F172A' }]}
                        />
                      </View>
                      <Pressable
                        style={styles.sheetPrimaryBtn}
                        disabled={addAddressMutation.isPending}
                        onPress={() => addAddressMutation.mutate()}
                      >
                        <Text style={styles.sheetPrimaryBtnTxt}>
                          {addAddressMutation.isPending ? 'Saving...' : 'Save Address'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  {loadingAddresses ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (addressesRes?.data ?? []).length === 0 ? (
                    <Text style={styles.emptyTxt}>No saved locations yet.</Text>
                  ) : (
                    (addressesRes?.data ?? []).map((a) => (
                      <View key={a.id} style={styles.itemCard}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.itemTitle}>
                            {a.contactName} ({a.label})
                          </Text>
                          {a.isDefault && (
                            <View style={styles.statusChip}>
                              <Text style={styles.statusChipTxt}>Default</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.itemSub}>
                          {[a.houseOrFlat, a.localityName, a.pincode].filter(Boolean).join(', ')}
                        </Text>
                        <Text style={styles.itemSub}>{a.contactMobile}</Text>
                        <View style={styles.sheetActionRow}>
                          {!a.isDefault && (
                            <Pressable
                              style={styles.outlineMiniBtn}
                              onPress={() => setDefaultAddrMutation.mutate(a.id)}
                            >
                              <Text style={styles.outlineMiniTxt}>Set Default</Text>
                            </Pressable>
                          )}
                          <Pressable
                            style={[styles.outlineMiniBtn, { borderColor: '#FCA5A5' }]}
                            onPress={() => deleteAddrMutation.mutate(a.id)}
                          >
                            <Text style={[styles.outlineMiniTxt, { color: COLORS.danger }]}>
                              Delete
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* 3. PAYMENTS & RECEIPTS POPUP */}
              {activeSheet === 'PAYMENTS' && (
                <View style={{ gap: 10 }}>
                  {loadingPayments ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (paymentsRes?.data ?? []).length === 0 ? (
                    <Text style={styles.emptyTxt}>No transactions recorded yet.</Text>
                  ) : (
                    (paymentsRes?.data ?? []).map((tx) => {
                      const txAny = tx as unknown as {
                        id: string;
                        amountMinor: number;
                        status: string;
                        purpose: string;
                        provider: string;
                        gatewayOrderId?: string;
                        createdAt?: string;
                        invoiceNumber?: string;
                        invoiceUrl?: string;
                        booking?: {
                          bookingCode?: string;
                          capacityLiters?: number;
                          totalAmountMinor?: number;
                          addressLine?: string;
                        } | null;
                      };
                      const invNo = txAny.invoiceNumber || `INV-${tx.id.slice(-6).toUpperCase()}`;
                      return (
                        <View key={tx.id} style={styles.itemCard}>
                          <View style={styles.rowBetween}>
                            <Text style={styles.itemTitle}>
                              {formatCurrencyMinor(tx.amountMinor)}
                            </Text>
                            <View style={styles.statusChip}>
                              <Text style={styles.statusChipTxt}>{tx.status}</Text>
                            </View>
                          </View>
                          <Text style={styles.itemSub}>
                            {txAny.booking?.bookingCode ? `#${txAny.booking.bookingCode} · ` : ''}
                            {tx.purpose} · {invNo}
                          </Text>
                          {txAny.booking?.addressLine ? (
                            <Text style={styles.itemSub} numberOfLines={1}>
                              {txAny.booking.addressLine}
                            </Text>
                          ) : null}
                          <View style={[styles.sheetActionRow, { marginTop: 6 }]}>
                            <Pressable
                              style={styles.outlineMiniBtn}
                              onPress={() => {
                                if (txAny.invoiceUrl) {
                                  setInAppInvoiceUrl(txAny.invoiceUrl);
                                }
                              }}
                            >
                              <Text style={styles.outlineMiniTxt}>View A4 Invoice</Text>
                            </Pressable>
                            {txAny.invoiceUrl ? (
                              <Pressable
                                style={[
                                  styles.outlineMiniBtn,
                                  { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
                                ]}
                                onPress={() => setInAppInvoiceUrl(txAny.invoiceUrl!)}
                              >
                                <Text style={[styles.outlineMiniTxt, { color: '#FFFFFF' }]}>
                                  Download PDF
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {/* 4. HELP & SUPPORT POPUP */}
              {activeSheet === 'SUPPORT' && (
                <View style={{ gap: 10 }}>
                  <View style={styles.formBox}>
                    <Text style={styles.formHeading}>Raise a Support Ticket</Text>
                    <TextInput
                      value={ticketSubject}
                      onChangeText={setTicketSubject}
                      placeholder="Issue Subject *"
                      style={styles.input}
                    />
                    <TextInput
                      value={ticketDesc}
                      onChangeText={setTicketDesc}
                      placeholder="Describe your issue..."
                      multiline
                      style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                    />
                    <Pressable
                      style={styles.sheetPrimaryBtn}
                      disabled={createTicketMutation.isPending}
                      onPress={() => createTicketMutation.mutate()}
                    >
                      <Text style={styles.sheetPrimaryBtnTxt}>
                        {createTicketMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
                      </Text>
                    </Pressable>
                  </View>

                  {loadingTickets ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    (ticketsRes?.data ?? []).map((t) => {
                      const tAny = t as unknown as {
                        messages?: Array<{
                          senderRole: string;
                          senderName: string;
                          text: string;
                          createdAt?: string;
                        }>;
                      };
                      const isExpanded = activeTicketId === t.id;
                      const msgs = tAny.messages ?? [];
                      return (
                        <View key={t.id} style={styles.itemCard}>
                          <Pressable
                            onPress={() => setActiveTicketId(isExpanded ? null : t.id)}
                            style={styles.rowBetween}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.itemTitle}>{t.subject}</Text>
                              <Text style={styles.itemSub} numberOfLines={isExpanded ? 10 : 2}>
                                {t.description}
                              </Text>
                            </View>
                            <View style={{ alignItems: 'flex-end', gap: 4 }}>
                              <View style={styles.statusChip}>
                                <Text style={styles.statusChipTxt}>{t.status}</Text>
                              </View>
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#123456' }}>
                                {isExpanded ? 'Hide Chat ▲' : `Live Chat (${msgs.length}) ▼`}
                              </Text>
                            </View>
                          </Pressable>

                          {isExpanded && (
                            <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 10, gap: 8 }}>
                              {msgs.length === 0 ? (
                                <Text style={{ fontSize: 11.5, color: '#64748B' }}>
                                  Connected to TankerSeva Support. Send a message below.
                                </Text>
                              ) : (
                                msgs.map((m, idx) => {
                                  const isMe = m.senderRole === 'CUSTOMER';
                                  return (
                                    <View
                                      key={idx}
                                      style={{
                                        alignSelf: isMe ? 'flex-end' : 'flex-start',
                                        maxWidth: '85%',
                                        backgroundColor: isMe ? '#123456' : '#EAF4FF',
                                        borderRadius: 12,
                                        paddingHorizontal: 11,
                                        paddingVertical: 7,
                                      }}
                                    >
                                      <Text style={{ fontSize: 10, fontWeight: '700', color: isMe ? '#CBD5E1' : '#475569' }}>
                                        {isMe ? 'You' : m.senderName || 'Support Team'}
                                      </Text>
                                      <Text style={{ fontSize: 12.5, color: isMe ? '#FFFFFF' : '#0F172A', marginTop: 1 }}>
                                        {m.text}
                                      </Text>
                                    </View>
                                  );
                                })
                              )}

                              {t.status !== 'CLOSED' && (
                                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 }}>
                                  <TextInput
                                    value={chatText}
                                    onChangeText={setChatText}
                                    placeholder="Type message to support..."
                                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                                  />
                                  <Pressable
                                    style={{
                                      backgroundColor: '#123456',
                                      borderRadius: 10,
                                      paddingHorizontal: 14,
                                      paddingVertical: 11,
                                    }}
                                    disabled={sendSupportMsgMutation.isPending || !chatText.trim()}
                                    onPress={() =>
                                      sendSupportMsgMutation.mutate({
                                        ticketId: t.id,
                                        text: chatText.trim(),
                                      })
                                    }
                                  >
                                    <Ionicons name="send" size={16} color="#FFFFFF" />
                                  </Pressable>
                                </View>
                              )}
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {/* 5. REFER & EARN + NON-WITHDRAWABLE WALLET POPUP */}
              {activeSheet === 'REFER' && (() => {
                const pData = profileRes?.data as
                  | {
                      referralCode?: string;
                      referredByCode?: string | null;
                      walletBalanceMinor?: number;
                      referralCount?: number;
                      referralConfig?: {
                        referrerRewardMinor?: number;
                        welcomeRewardMinor?: number;
                      };
                    }
                  | undefined;
                const myRefCode = pData?.referralCode || '';
                const walletMinor = pData?.walletBalanceMinor ?? 0;
                const refCount = pData?.referralCount ?? 0;
                const rewardRupees = Math.round((pData?.referralConfig?.referrerRewardMinor ?? 5000) / 100);
                const welcomeRupees = Math.round((pData?.referralConfig?.welcomeRewardMinor ?? 5000) / 100);
                const appUrl = 'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.customer';

                return (
                  <View style={styles.referBox}>
                    <View style={{ width: '100%', backgroundColor: '#EAF4FF', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#123456', marginBottom: 12 }}>
                      <View style={styles.rowBetween}>
                        <View>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>
                            TANKERSEVA BOOKING WALLET
                          </Text>
                          <Text style={{ fontSize: 22, fontWeight: '900', color: '#123456', marginTop: 2 }}>
                            {formatCurrencyMinor(walletMinor)}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#059669' }}>
                            {refCount} Friends Referred
                          </Text>
                          <Text style={{ fontSize: 10, color: '#64748B', marginTop: 2 }}>
                            Use on bookings · Non-withdrawable
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Ionicons name="gift" size={40} color="#123456" />
                    <Text style={styles.referTitle}>
                      Invite Friends &amp; Earn ₹{rewardRupees}
                    </Text>
                    <Text style={styles.referSub}>
                      Share your unique code! You earn ₹{rewardRupees} &amp; your friend gets ₹{welcomeRupees} in their TankerSeva booking wallet.
                    </Text>

                    <Pressable
                      onPress={async () => {
                        if (!myRefCode) {
                          void refetchProfile();
                          return;
                        }
                        try {
                          const nav = (globalThis as { navigator?: { clipboard?: { writeText: (s: string) => Promise<void> } } }).navigator;
                          if (Platform.OS === 'web' && nav?.clipboard) {
                            await nav.clipboard.writeText(myRefCode);
                          } else {
                            await Share.share({ message: myRefCode });
                          }
                          setCopiedRefCode(true);
                          setTimeout(() => setCopiedRefCode(false), 1800);
                        } catch {
                          Alert.alert('Referral Code', `Your unique referral code is ${myRefCode}`);
                        }
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        backgroundColor: '#F2FAFD',
                        borderWidth: 1.5,
                        borderColor: '#123456',
                        borderStyle: 'dashed',
                        borderRadius: 12,
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        marginBottom: 12,
                      }}
                    >
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#123456', letterSpacing: 1.2 }}>
                        {myRefCode || (loadingProfile ? 'Generating unique code...' : 'Tap to load code')}
                      </Text>
                      {myRefCode ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: '#123456',
                            borderRadius: 8,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                          }}
                        >
                          <Ionicons
                            name={copiedRefCode ? 'checkmark' : 'copy-outline'}
                            size={13}
                            color="#FFFFFF"
                          />
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>
                            {copiedRefCode ? 'Copied' : 'Copy'}
                          </Text>
                        </View>
                      ) : null}
                    </Pressable>

                    {!pData?.referredByCode && (
                      <View style={{ width: '100%', flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                        <TextInput
                          value={applyRefInput}
                          onChangeText={(t) => setApplyRefInput(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                          placeholder="Have a friend's code?"
                          autoCapitalize="characters"
                          style={[styles.input, { flex: 1, marginBottom: 0 }]}
                        />
                        <Pressable
                          style={{
                            backgroundColor: '#123456',
                            borderRadius: 10,
                            paddingHorizontal: 14,
                            justifyContent: 'center',
                          }}
                          disabled={applyReferralMutation.isPending}
                          onPress={() => applyReferralMutation.mutate()}
                        >
                          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>
                            {applyReferralMutation.isPending ? '...' : 'Apply'}
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    <Pressable
                      style={[
                        styles.sheetPrimaryBtn,
                        { width: '100%', backgroundColor: '#16A34A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 },
                        !myRefCode && { opacity: 0.55 },
                      ]}
                      disabled={!myRefCode}
                      onPress={() => {
                        const cfgAny = pData?.referralConfig as { shareMessage?: string; posterUrl?: string } | undefined;
                        const customTpl = cfgAny?.shareMessage?.trim();
                        const posterUrl = cfgAny?.posterUrl?.trim();
                        const baseMsg = customTpl
                          ? customTpl
                              .replace(/\{code\}/g, myRefCode || '')
                              .replace(/\{reward\}/g, String(welcomeRupees))
                              .replace(/\{url\}/g, appUrl)
                          : `💧 Need a verified water tanker at your doorstep?\n\n` +
                            `Book BIS-verified water tankers with live GPS tracking & instant delivery on TankerSeva!\n\n` +
                            `🎁 Use my Referral Code: *${myRefCode}* & get ₹${welcomeRupees} wallet bonus on signup!\n` +
                            `📲 Download now: ${appUrl}`;
                        const fullMsg = posterUrl ? `${baseMsg}\n\n🖼️ ${posterUrl}` : baseMsg;
                        const waUrl = `https://wa.me/?text=${encodeURIComponent(fullMsg)}`;
                        void Linking.openURL(waUrl).catch(() => void Share.share({ message: fullMsg, url: posterUrl }));
                      }}
                    >
                      <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
                      <Text style={styles.sheetPrimaryBtnTxt}>Share via WhatsApp</Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.sheetPrimaryBtn,
                        { width: '100%' },
                        !myRefCode && { opacity: 0.55 },
                      ]}
                      disabled={!myRefCode}
                      onPress={() => {
                        const cfgAny = pData?.referralConfig as { shareMessage?: string; posterUrl?: string } | undefined;
                        const customTpl = cfgAny?.shareMessage?.trim();
                        const posterUrl = cfgAny?.posterUrl?.trim();
                        const baseMsg = customTpl
                          ? customTpl
                              .replace(/\{code\}/g, myRefCode || '')
                              .replace(/\{reward\}/g, String(welcomeRupees))
                              .replace(/\{url\}/g, appUrl)
                          : `💧 Need a verified water tanker at your doorstep?\n\n` +
                            `Book BIS-verified water tankers with live GPS tracking & instant delivery on TankerSeva!\n\n` +
                            `🎁 Use my Referral Code: *${myRefCode}* & get ₹${welcomeRupees} wallet bonus on signup!\n` +
                            `📲 Download now: ${appUrl}`;
                        const fullMsg = posterUrl ? `${baseMsg}\n\n🖼️ ${posterUrl}` : baseMsg;
                        void Share.share({ message: fullMsg, url: posterUrl });
                      }}
                    >
                      <Text style={styles.sheetPrimaryBtnTxt}>Share Invite Link →</Text>
                    </Pressable>
                  </View>
                );
              })()}

              {/* NOTIFICATIONS BOTTOM POPUP (Consistent with Home) */}
              {activeSheet === 'NOTIFICATIONS' && (
                <View style={{ gap: 10 }}>
                  {(notificationsRes?.data ?? []).length === 0 ? (
                    <Text style={styles.emptyTxt}>No notifications yet.</Text>
                  ) : (
                    (notificationsRes?.data ?? []).map((n) => (
                      <Pressable
                        key={n.id}
                        style={[
                          styles.itemCard,
                          !n.isRead && { backgroundColor: '#EAF4FF', borderColor: '#123456' },
                        ]}
                        onPress={async () => {
                          if (!n.isRead) {
                            await customerApi.notifications.markRead(n.id);
                            void refetchNotifications();
                          }
                        }}
                      >
                        <Text style={styles.itemTitle}>{n.title}</Text>
                        <Text style={styles.itemSub}>{n.body}</Text>
                      </Pressable>
                    ))
                  )}
                </View>
              )}

              {/* 6. EDIT PROFILE POPUP (Settings gear) */}
              {activeSheet === 'EDIT_PROFILE' && (
                <View style={styles.formBox}>
                  <Text style={styles.formHeading}>Update Profile Details</Text>
                  <TextInput
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Full Name"
                    style={styles.input}
                  />
                  <TextInput
                    value={editEmail}
                    onChangeText={setEditEmail}
                    placeholder="Email Address (Optional)"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <Pressable
                    style={styles.sheetPrimaryBtn}
                    disabled={updateProfileMutation.isPending}
                    onPress={() => updateProfileMutation.mutate()}
                  >
                    <Text style={styles.sheetPrimaryBtnTxt}>
                      {updateProfileMutation.isPending ? 'Updating...' : 'Update Profile'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <CustomerLoginSheet
        visible={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onAuthenticated={() => {
          void queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile'] });
        }}
        title="Login to TankerSeva"
        subtitle="Verify your mobile number with OTP to view your profile, wallet & unique User ID."
      />

      <InvoiceViewerModal
        invoicePath={inAppInvoiceUrl}
        onClose={() => setInAppInvoiceUrl(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  framedWhiteCard: { flex: 1, backgroundColor: COLORS.background },
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingBottom: 130 },

  heroHeader: {
    backgroundColor: '#E8C65B',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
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
  topBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brandCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandLogo: { width: 22, height: 22, borderRadius: 6 },
  brandTitle: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  brandCopper: { color: '#123456' },
  topRightIcons: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  notifDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },

  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: { position: 'relative' },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.secondary,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '900' },
  avatarCheck: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#123456',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 19, fontWeight: '900', color: COLORS.navy },
  mobile: { fontSize: 12.5, fontWeight: '700', color: '#1E293B', marginTop: 2 },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(22, 163, 74, 0.85)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 6,
  },
  verifiedText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  heroTankerArt: {
    width: 102,
    height: 102,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },

  bodyPad: { paddingHorizontal: 14, marginTop: 12, gap: 12 },

  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E5EAE7',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F3F6F4',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 12,
    gap: 8,
  },
  pinLeft: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 },
  pinLockIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinLabel: { fontSize: 11, fontWeight: '800', color: COLORS.text, flexShrink: 1 },
  pinDigitsRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pinDigitBox: {
    width: 24,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE3DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDigitTxt: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  pinCopyBtn: {
    width: 26,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#D8F5F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  statsRow: { flexDirection: 'row', gap: 7 },
  statTile: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  statTopRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statVal: { fontSize: 17, fontWeight: '900' },
  statLabel: { fontSize: 10, color: '#475569', fontWeight: '700', marginTop: 4, lineHeight: 13 },

  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5EAE7',
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 10,
  },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F0' },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  menuSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  menuRightThumb: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },

  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  logoutText: { color: COLORS.danger, fontSize: 14, fontWeight: '800' },

  // Bottom Sheet Popups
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
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTxt: { fontSize: 13, color: COLORS.muted, textAlign: 'center', paddingVertical: 18 },
  itemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  itemSub: { fontSize: 12, color: COLORS.muted },
  statusChip: {
    backgroundColor: '#D8F5F0',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusChipTxt: { fontSize: 10, fontWeight: '800', color: COLORS.primary },
  sheetActionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  outlineMiniBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  outlineMiniTxt: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  primaryMiniBtn: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: COLORS.primary,
  },
  primaryMiniTxt: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  addToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D8F5F0',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  addToggleTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  formBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  formHeading: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
    color: COLORS.text,
  },
  sheetPrimaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  sheetPrimaryBtnTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  referBox: { alignItems: 'center', paddingVertical: 16, gap: 10 },
  referTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  referSub: { fontSize: 12, color: COLORS.muted, textAlign: 'center', lineHeight: 18 },
});
