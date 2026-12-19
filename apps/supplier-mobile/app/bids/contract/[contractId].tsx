import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useBidsStore } from '../../../src/store/bidsStore';
import { COLORS } from '../../../src/theme/colors';
import { formatInrCompact } from '../../../src/utils/bookingUi';

export default function ContractDashboardScreen() {
  const router = useRouter();
  const { contractId } = useLocalSearchParams<{ contractId: string }>();
  const bids = useBidsStore((s) => s.bids);
  const hydrate = useBidsStore((s) => s.hydrate);
  const hydrated = useBidsStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  const bid = bids.find((b) => b.id === contractId);

  const totalDeliveries = bid ? bid.tankersPerDay * bid.durationMonths * 30 : 0;
  const menuRows = [
    {
      icon: 'calendar-outline' as const,
      title: 'Delivery Schedule',
      sub: 'View daily supply plan & timing',
      onPress: () => router.push('/(tabs)/bookings'),
    },
    {
      icon: 'time-outline' as const,
      title: 'Delivery History',
      sub: 'All completed contract deliveries',
      onPress: () => router.push('/(tabs)/bookings'),
    },
    {
      icon: 'wallet-outline' as const,
      title: 'Payments & Invoices',
      sub: bid ? `${formatInrCompact(bid.estimatedTotalMinor)} / Month` : 'Open wallet ledger',
      onPress: () => router.push('/(tabs)/wallet'),
    },
    {
      icon: 'document-text-outline' as const,
      title: 'Agreement & Documents',
      sub: 'View contract terms & compliance',
      onPress: () =>
        Alert.alert(
          'Contract Agreement',
          `Contract ID: ${bid?.contractNumber ?? 'CTR'}\nStatus: ${bid?.status ?? 'Pending Review'}\nAgreement document is shared once approved by TankerSeva Admin.`
        ),
    },
  ];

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
          <Text style={styles.headerTitle}>Contract Dashboard</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header Summary Card */}
        <View style={styles.card}>
          <View style={styles.topRow}>
            <View style={styles.iconBox}>
              <MaterialCommunityIcons name="office-building-outline" size={26} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{bid?.opportunityTitle ?? 'Bulk Contract'}</Text>
              <Text style={styles.sub}>Contract ID: {bid?.contractNumber ?? '—'}</Text>
            </View>
            <View style={styles.statusPill}>
              <Text style={styles.statusText}>
                {bid?.status === 'WON' ? 'Active' : bid?.status ?? 'Pending'}
              </Text>
            </View>
          </View>

          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <Ionicons name="calendar-outline" size={18} color={COLORS.teal} />
              <Text style={styles.kpiVal}>{bid?.durationMonths ?? 0}</Text>
              <Text style={styles.kpiLabel}>Months</Text>
            </View>
            <View style={styles.kpiBox}>
              <MaterialCommunityIcons name="tanker-truck" size={18} color={COLORS.primary} />
              <Text style={styles.kpiVal}>{bid?.tankersPerDay ?? 0}</Text>
              <Text style={styles.kpiLabel}>Tankers/Day</Text>
            </View>
            <View style={styles.kpiBox}>
              <Ionicons name="wallet-outline" size={18} color={COLORS.navy} />
              <Text style={styles.kpiVal} numberOfLines={1} adjustsFontSizeToFit>
                {formatInrCompact(bid?.estimatedTotalMinor ?? 0)}
              </Text>
              <Text style={styles.kpiLabel}>Per Month</Text>
            </View>
          </View>
        </View>

        {/* Progress Card */}
        <View style={styles.card}>
          <View style={styles.progTop}>
            <Text style={styles.cardHeading}>Contract Progress</Text>
            <Text style={styles.progPct}>{bid?.status === 'WON' ? 'Day 1' : 'Pending Start'}</Text>
          </View>
          <View style={styles.progTrack}>
            <View style={[styles.progFill, { width: bid?.status === 'WON' ? '5%' : '0%' }]} />
          </View>

          <View style={styles.countersGrid}>
            <View style={styles.counterTile}>
              <Text style={styles.cVal}>{totalDeliveries}</Text>
              <Text style={styles.cLabel}>Total Tankers</Text>
            </View>
            <View style={styles.counterTile}>
              <Text style={styles.cVal}>0</Text>
              <Text style={styles.cLabel}>Completed</Text>
            </View>
            <View style={styles.counterTile}>
              <Text style={styles.cVal}>{bid?.tankersPerDay ?? 0}</Text>
              <Text style={styles.cLabel}>Daily Target</Text>
            </View>
            <View style={styles.counterTile}>
              <Text style={styles.cVal}>{totalDeliveries}</Text>
              <Text style={styles.cLabel}>Remaining</Text>
            </View>
          </View>
        </View>

        {/* Menu Rows */}
        <View style={styles.menuCard}>
          {menuRows.map((row, idx) => (
            <Pressable
              key={row.title}
              style={[styles.menuRow, idx < menuRows.length - 1 && styles.menuBorder]}
              onPress={row.onPress}
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name={row.icon} size={20} color={COLORS.teal} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuTitle}>{row.title}</Text>
                <Text style={styles.menuSub}>{row.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
            </Pressable>
          ))}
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
  root: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32, gap: 14 },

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
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.surface },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 14,
    ...SOFT_SHADOW,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconBox: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  statusPill: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.teal,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusText: { fontSize: 11, fontWeight: '800', color: COLORS.teal },

  kpiRow: { flexDirection: 'row', gap: 9 },
  kpiBox: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 3,
  },
  kpiVal: { fontSize: 15, fontWeight: '900', color: COLORS.navy, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontSize: 10.5, fontWeight: '600', color: COLORS.muted },

  progTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardHeading: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  progPct: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  progTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.background,
    overflow: 'hidden',
  },
  progFill: { height: '100%', backgroundColor: COLORS.teal, borderRadius: 4 },

  countersGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  counterTile: {
    width: '48%',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  cVal: { fontSize: 17, fontWeight: '900', color: COLORS.navy, fontVariant: ['tabular-nums'] },
  cLabel: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },

  menuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SOFT_SHADOW,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.text },
  menuSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },
});
