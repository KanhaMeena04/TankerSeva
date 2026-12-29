import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SUPPLIER_VERIFICATION_STATUSES } from '@tankerseva/shared-constants';
import { supplierApi } from '../../src/services/api';
import { fetchSupplierOpportunities, useBidsStore } from '../../src/store/bidsStore';
import { COLORS } from '../../src/theme/colors';

export default function QuickBidHubScreen() {
  const router = useRouter();
  const bids = useBidsStore((s) => s.bids);
  const hydrate = useBidsStore((s) => s.hydrate);
  const hydrated = useBidsStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  const { data: dashRes } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });
  const isApproved =
    dashRes?.data?.profile?.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;

  const { data } = useQuery({
    queryKey: ['sup-b2b-opportunities'],
    queryFn: fetchSupplierOpportunities,
    enabled: isApproved,
  });

  const items = data?.items ?? [];
  const contractsCount = items.filter((i) => i.kind === 'CONTRACT').length;
  const scheduledCount = items.filter((i) => i.kind === 'SCHEDULED').length;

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
          <Text style={styles.headerTitle}>Quick Bid</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Hero Illustration Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroIconRing}>
            <MaterialCommunityIcons name="gavel" size={46} color={COLORS.primary} />
          </View>
          <Text style={styles.heroTitle}>Bid &amp; Get More Business</Text>
          <Text style={styles.heroSub}>
            Explore new bulk contracts and scheduled bookings, place your competitive bid, and grow
            your tanker revenue.
          </Text>
        </View>

        {/* Verification Gate for Unverified Suppliers */}
        {!isApproved ? (
          <View
            style={{
              backgroundColor: '#FEF3C7',
              borderWidth: 1,
              borderColor: '#F59E0B',
              borderRadius: 16,
              padding: 16,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="shield-outline" size={20} color="#B45309" />
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#92400E' }}>
                Admin Verification Pending
              </Text>
            </View>
            <Text style={{ fontSize: 13, color: '#78350F', lineHeight: 19 }}>
              Once your KYC &amp; Tanker onboarding is approved by Admin, Bulk Contracts and
              Scheduled Bookings will unlock here.
            </Text>
          </View>
        ) : (
          <>
        {/* Bulk Contracts Option */}
        <Pressable
          style={({ pressed }) => [styles.optionCard, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/bids/contracts', params: { tab: 'CONTRACT' } })}
        >
          <View style={styles.optIconWrap}>
            <MaterialCommunityIcons name="handshake-outline" size={28} color={COLORS.teal} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={styles.optTitleRow}>
              <Text style={styles.optTitle}>Bulk Contracts</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{contractsCount}</Text>
              </View>
            </View>
            <Text style={styles.optTag}>Long Term</Text>
            <Text style={styles.optSub}>
              Society, Hospital, Industry &amp; Campuses (Weekly / Monthly / Yearly)
            </Text>
          </View>
          <View style={styles.chevronWrap}>
            <Ionicons name="chevron-forward" size={18} color={COLORS.navy} />
          </View>
        </Pressable>

        {/* Scheduled Bookings Option */}
        <Pressable
          style={({ pressed }) => [styles.optionCard, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/bids/contracts', params: { tab: 'SCHEDULED' } })}
        >
          <View style={[styles.optIconWrap, { backgroundColor: COLORS.background }]}>
            <Ionicons name="calendar-outline" size={27} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={styles.optTitleRow}>
              <Text style={styles.optTitle}>Scheduled Bookings</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{scheduledCount}</Text>
              </View>
            </View>
            <Text style={styles.optTag}>On Demand</Text>
            <Text style={styles.optSub}>
              One-time events or short-term water delivery requirements
            </Text>
          </View>
          <View style={styles.chevronWrap}>
            <Ionicons name="chevron-forward" size={18} color={COLORS.navy} />
          </View>
        </Pressable>

        {/* My Bids Quick Link */}
        <Pressable
          style={({ pressed }) => [styles.myBidsCard, pressed && styles.pressed]}
          onPress={() => router.push('/bids/my-bids')}
        >
          <View style={styles.myBidsLeft}>
            <View style={styles.myBidsIcon}>
              <Ionicons name="document-text-outline" size={21} color={COLORS.surface} />
            </View>
            <View>
              <Text style={styles.myBidsTitle}>My Bids ({bids.length})</Text>
              <Text style={styles.myBidsSub}>Track pending, won &amp; active contracts</Text>
            </View>
          </View>
          <Ionicons name="arrow-forward" size={19} color={COLORS.surface} />
        </Pressable>
          </>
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
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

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

  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 22,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
    ...SOFT_SHADOW,
  },
  heroIconRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.background,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroTitle: { fontSize: 21, fontWeight: '900', color: COLORS.text, textAlign: 'center' },
  heroSub: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 19,
  },

  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    ...SOFT_SHADOW,
  },
  optIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  optTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  countBadge: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  optTag: { fontSize: 12, fontWeight: '700', color: COLORS.teal },
  optSub: { fontSize: 12, color: COLORS.muted, lineHeight: 17 },
  chevronWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  myBidsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.navy,
    borderRadius: 16,
    padding: 16,
    marginTop: 4,
    ...SOFT_SHADOW,
  },
  myBidsLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  myBidsIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  myBidsTitle: { fontSize: 15, fontWeight: '800', color: COLORS.surface },
  myBidsSub: { fontSize: 11.5, color: COLORS.sand, marginTop: 1 },
});
