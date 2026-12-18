import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SUPPLIER_AVAILABILITY, SUPPLIER_VERIFICATION_STATUSES } from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function SupplierDashboardScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useSupplierAuthStore((s) => s.user);

  const { data, isError } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });

  const availMutation = useMutation({
    mutationFn: (availability: string) => supplierApi.suppliers.updateAvailability(availability),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] }),
  });

  if (isError) {
    return (
      <SafeAreaView style={styles.errorRoot} edges={['top']}>
        <Card>
          <Text style={styles.title}>Complete Business &amp; KYC Onboarding</Text>
          <Text style={styles.errorDesc}>
            Submit your tanker business, PAN, and bank details to activate your partner profile.
          </Text>
          <ActionButton label="Start Onboarding" onPress={() => router.push('/(auth)/onboarding')} />
        </Card>
      </SafeAreaView>
    );
  }

  const dash = data?.data;
  const isApproved = dash?.profile.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
  const isDutyOn = dash?.profile.availability === SUPPLIER_AVAILABILITY.ONLINE;
  const ownerName = user?.name ?? dash?.profile.businessName ?? 'Partner';
  const initials = ownerName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const quickActions = [
    { label: 'Add Tanker', icon: '🚚', route: '/fleet/add' as const },
    { label: 'Add Driver', icon: '👤', route: '/drivers' as const },
    { label: 'Bookings', icon: '📋', route: '/(tabs)/bookings' as const },
    { label: 'Wallet', icon: '💳', route: '/(tabs)/wallet' as const },
    { label: 'Plans', icon: '⭐', route: '/subscription' as const },
    { label: 'KYC', icon: '🪪', route: '/(auth)/onboarding' as const },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Top Navy-Blue Partner Header */}
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={styles.brandRow}>
              <Image
                source={require('../../assets/logo.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <View>
                <Text style={styles.brandTitle}>TankerSeva</Text>
                <Text style={styles.brandSub}>Supplier Partner</Text>
              </View>
            </View>
            <View style={styles.headerIcons}>
              <Pressable style={styles.iconCircle} onPress={() => router.push('/(tabs)/bookings')}>
                <Text style={styles.iconGlyph}>🔔</Text>
              </Pressable>
              <Pressable style={styles.iconCircle} onPress={() => router.push('/(tabs)/profile')}>
                <Text style={styles.iconGlyph}>🎧</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.partnerRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.partnerName} numberOfLines={1}>
                {ownerName}
              </Text>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>
                  {dash?.profile.businessName ?? (isApproved ? 'Verified Partner' : 'Pending KYC')}
                </Text>
              </View>
            </View>

            <View style={styles.onlinePill}>
              <View style={[styles.statusDot, { backgroundColor: isDutyOn ? '#22C55E' : '#94A3B8' }]} />
              <Text style={styles.onlineText}>{isDutyOn ? 'Online' : 'Offline'}</Text>
              <Switch
                value={isDutyOn}
                disabled={availMutation.isPending}
                onValueChange={(nextOn) =>
                  availMutation.mutate(
                    nextOn ? SUPPLIER_AVAILABILITY.ONLINE : SUPPLIER_AVAILABILITY.OFFLINE
                  )
                }
                trackColor={{ false: '#64748B', true: '#22C55E' }}
                thumbColor={COLORS.surface}
              />
            </View>
          </View>
        </View>

        <View style={styles.body}>
          {/* Pending Verification Banner */}
          {dash && !isApproved && (
            <View style={styles.pendingBanner}>
              <Text style={styles.pendingTitle}>
                Verification Status: {dash.profile.verificationStatus.replace(/_/g, ' ')}
              </Text>
              <Text style={styles.pendingDesc}>
                Your profile is awaiting Admin verification. You will start receiving bookings
                automatically once approved.
              </Text>
            </View>
          )}

          {/* Promo / Opportunity Banner */}
          <View style={styles.promoCard}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.promoTitle}>New Booking Opportunities Daily!</Text>
              <Text style={styles.promoSub}>
                Keep Duty ON to receive instant &amp; scheduled tanker orders nearby.
              </Text>
            </View>
            <Image
              source={require('../../assets/spl1.png')}
              style={styles.promoImage}
              resizeMode="contain"
            />
          </View>

          {/* 4-Card KPI Grid */}
          <View style={styles.kpiGrid}>
            <View style={[styles.kpiCard, { backgroundColor: '#E0F2FE' }]}>
              <Text style={styles.kpiValue}>
                {formatCurrencyMinor(dash?.metrics.totalEarningsMinor ?? 0)}
              </Text>
              <Text style={styles.kpiLabel}>Total Earnings</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: '#D8F5F0' }]}>
              <Text style={styles.kpiValue}>{dash?.metrics.activeTrips ?? 0}</Text>
              <Text style={styles.kpiLabel}>Active Trips</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: '#F1F5F9' }]}>
              <Text style={styles.kpiValue}>{dash?.metrics.completedBookings ?? 0}</Text>
              <Text style={styles.kpiLabel}>Completed Trips</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: '#EEF2FF' }]}>
              <Text style={styles.kpiValue}>{dash?.metrics.todayBookings ?? 0}</Text>
              <Text style={styles.kpiLabel}>Today&apos;s Bookings</Text>
            </View>
          </View>

          {/* Active Bookings & Fleet Summary Row */}
          <View style={styles.splitRow}>
            <Pressable style={styles.splitCard} onPress={() => router.push('/(tabs)/bookings')}>
              <Text style={styles.splitTitle}>Active Trips</Text>
              <Text style={styles.splitValue}>{dash?.metrics.activeTrips ?? 0}</Text>
              <Text style={styles.splitHint}>New Requests: {dash?.metrics.newRequests ?? 0} →</Text>
            </Pressable>
            <Pressable style={styles.splitCard} onPress={() => router.push('/(tabs)/fleet')}>
              <Text style={styles.splitTitle}>Scheduled</Text>
              <Text style={styles.splitValue}>{dash?.metrics.scheduledBookings ?? 0}</Text>
              <Text style={styles.splitHint}>Manage tankers &amp; drivers →</Text>
            </Pressable>
          </View>

          {/* Supplier Wallet Card */}
          <View style={styles.walletCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.walletLabel}>Supplier Wallet</Text>
              <Text style={styles.walletAmount}>
                {formatCurrencyMinor(dash?.wallet.availableBalanceMinor ?? 0)}
              </Text>
              <Text style={styles.walletSub}>Available for Withdrawal</Text>
            </View>
            <Pressable style={styles.withdrawBtn} onPress={() => router.push('/(tabs)/wallet')}>
              <Text style={styles.withdrawText}>Wallet &amp; Payouts →</Text>
            </Pressable>
          </View>

          {/* Quick Actions */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
          </View>
          <View style={styles.quickGrid}>
            {quickActions.map((item) => (
              <Pressable
                key={item.label}
                style={styles.quickItem}
                onPress={() => router.push(item.route)}
              >
                <Text style={styles.quickIcon}>{item.icon}</Text>
                <Text style={styles.quickLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  errorRoot: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: COLORS.background },
  errorDesc: { fontSize: 13, color: COLORS.muted, marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.navy, marginBottom: 6 },
  scrollContent: { paddingBottom: 28 },
  header: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 14,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 8, backgroundColor: COLORS.surface },
  brandTitle: { fontSize: 16, fontWeight: '800', color: COLORS.surface },
  brandSub: { fontSize: 11, color: COLORS.aqua, fontWeight: '600' },
  headerIcons: { flexDirection: 'row', gap: 8 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: { fontSize: 16 },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.aqua,
  },
  avatarText: { fontSize: 16, fontWeight: '800', color: COLORS.surface },
  partnerName: { fontSize: 16, fontWeight: '800', color: COLORS.surface },
  rolePill: {
    alignSelf: 'flex-start',
    marginTop: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  rolePillText: { fontSize: 11, color: COLORS.sand, fontWeight: '600' },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  onlineText: { fontSize: 12, fontWeight: '700', color: COLORS.surface },
  body: { padding: 16, gap: 14 },
  pendingBanner: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  pendingTitle: { fontSize: 14, fontWeight: '800', color: '#92400E', marginBottom: 4 },
  pendingDesc: { fontSize: 12, color: '#92400E', lineHeight: 18 },
  promoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  promoTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  promoSub: { fontSize: 12, color: COLORS.muted, lineHeight: 17 },
  promoImage: { width: 86, height: 64 },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48%',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiValue: { fontSize: 18, fontWeight: '800', color: COLORS.navy },
  kpiLabel: { fontSize: 12, color: COLORS.muted, marginTop: 4, fontWeight: '600' },
  splitRow: { flexDirection: 'row', gap: 10 },
  splitCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  splitTitle: { fontSize: 13, fontWeight: '700', color: COLORS.navy },
  splitValue: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  splitHint: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },
  walletCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  walletLabel: { fontSize: 12, color: COLORS.sand, fontWeight: '700' },
  walletAmount: { fontSize: 22, fontWeight: '800', color: COLORS.surface, marginTop: 2 },
  walletSub: { fontSize: 11, color: COLORS.sand, marginTop: 2 },
  withdrawBtn: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  withdrawText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickItem: {
    width: '31%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  quickIcon: { fontSize: 22 },
  quickLabel: { fontSize: 12, fontWeight: '700', color: COLORS.navy },
});
