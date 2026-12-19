import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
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
import { supplierApi } from '../../src/services/api';
import { useWalletLocalStore } from '../../src/store/walletLocalStore';
import { COLORS } from '../../src/theme/colors';
import {
  buildUnifiedWalletEntries,
  formatInr,
  formatTxDate,
  type TxTabKey,
  type UnifiedWalletEntry,
} from '../../src/utils/walletUi';

const TABS: Array<{ key: TxTabKey; label: string }> = [
  { key: 'EARNINGS', label: 'Earnings' },
  { key: 'WITHDRAWALS', label: 'Withdrawals' },
  { key: 'REQUESTS', label: 'Requests' },
];

export default function WalletTransactionsScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TxTabKey>('EARNINGS');
  const [refreshing, setRefreshing] = useState(false);

  const localRequests = useWalletLocalStore((s) => s.withdrawalRequests);
  const hydrateLocal = useWalletLocalStore((s) => s.hydrate);
  const hydrated = useWalletLocalStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) void hydrateLocal();
  }, [hydrated, hydrateLocal]);

  const { data: walletRes, refetch: refetchWallet } = useQuery({
    queryKey: ['sup-wallet'],
    queryFn: () => supplierApi.suppliers.getWallet(),
  });

  const { data: settlementsRes, refetch: refetchSettlements } = useQuery({
    queryKey: ['sup-settlements'],
    queryFn: () => supplierApi.suppliers.listSettlements(),
  });

  const allEntries = useMemo(
    () =>
      buildUnifiedWalletEntries(
        walletRes?.data.transactions ?? [],
        settlementsRes?.data ?? [],
        localRequests
      ),
    [walletRes?.data.transactions, settlementsRes?.data, localRequests]
  );

  const counts = useMemo(() => {
    const map: Record<TxTabKey, number> = { EARNINGS: 0, WITHDRAWALS: 0, REQUESTS: 0 };
    for (const e of allEntries) map[e.tab] += 1;
    return map;
  }, [allEntries]);

  const visibleEntries = useMemo(
    () => allEntries.filter((e) => e.tab === activeTab),
    [allEntries, activeTab]
  );

  const activeTotalMinor = useMemo(
    () => visibleEntries.reduce((sum, e) => sum + e.amountMinor, 0),
    [visibleEntries]
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([refetchWallet(), refetchSettlements()]);
    } finally {
      setRefreshing(false);
    }
  };

  const openDetails = (entry: UnifiedWalletEntry) => {
    Alert.alert(
      entry.title,
      `Amount: ${entry.sign}${formatInr(entry.amountMinor)}\nRef: ${entry.reference}\nDate: ${formatTxDate(entry.dateIso)}\nDetails: ${entry.subtitle}${entry.statusLabel ? `\nStatus: ${entry.statusLabel}` : ''}`
    );
  };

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
          <Text style={styles.headerTitle}>Wallet &amp; Transactions</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <View style={styles.controlsWrap}>
        {/* Segmented Control */}
        <View style={styles.segmentTrack}>
          {TABS.map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.segmentBtn, selected && styles.segmentBtnActive]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Text style={[styles.segmentText, selected && { color: COLORS.surface }]}>
                  {tab.label}
                </Text>
                <View style={[styles.countPill, selected && styles.countPillActive]}>
                  <Text style={[styles.countText, selected && { color: COLORS.surface }]}>
                    {counts[tab.key]}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Summary Mini Bar */}
        <View style={styles.summaryStrip}>
          <Text style={styles.summaryLabel}>
            {visibleEntries.length} {visibleEntries.length === 1 ? 'record' : 'records'}
          </Text>
          <Text style={styles.summaryAmount}>
            Total: {formatInr(activeTotalMinor)}
          </Text>
        </View>
      </View>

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
        {visibleEntries.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="receipt-outline" size={30} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyTitle}>No {activeTab.toLowerCase()} yet</Text>
            <Text style={styles.emptySub}>
              {activeTab === 'EARNINGS'
                ? 'Completed booking credits and direct cash entries will appear here.'
                : activeTab === 'WITHDRAWALS'
                  ? 'Paid settlement batches and wallet debits will appear here.'
                  : 'Pending settlements and queued withdrawal requests will appear here.'}
            </Text>
          </View>
        ) : (
          visibleEntries.map((entry) => {
            const isCredit = entry.sign === '+';
            const isDebit = entry.sign === '-';
            const iconBg =
              entry.kind === 'BOOKING' || entry.kind === 'CASH'
                ? COLORS.sand
                : entry.kind === 'WITHDRAWAL'
                  ? '#FEF2F2'
                  : COLORS.background;
            const amountColor = isCredit
              ? COLORS.teal
              : isDebit
                ? COLORS.danger
                : COLORS.warning;

            return (
              <Pressable
                key={entry.id}
                style={({ pressed }) => [styles.txCard, pressed && styles.pressed]}
                onPress={() => openDetails(entry)}
              >
                <View style={[styles.txIconWrap, { backgroundColor: iconBg }]}>
                  {entry.kind === 'BOOKING' ? (
                    <MaterialCommunityIcons name="tanker-truck" size={21} color={COLORS.teal} />
                  ) : entry.kind === 'CASH' ? (
                    <Ionicons name="cash-outline" size={21} color={COLORS.teal} />
                  ) : entry.kind === 'WITHDRAWAL' ? (
                    <Ionicons name="wallet-outline" size={20} color={COLORS.danger} />
                  ) : (
                    <Ionicons name="hourglass-outline" size={20} color={COLORS.warning} />
                  )}
                </View>

                <View style={styles.txMiddle}>
                  <Text style={styles.txTitle} numberOfLines={1}>
                    {entry.title}
                  </Text>
                  <Text style={styles.txSub} numberOfLines={1}>
                    {entry.subtitle}
                  </Text>
                </View>

                <View style={styles.txRight}>
                  <Text style={[styles.txAmount, { color: amountColor }]}>
                    {entry.sign ? `${entry.sign} ` : ''}
                    {formatInr(entry.amountMinor)}
                  </Text>
                  <Text style={styles.txDate} numberOfLines={1}>
                    {formatTxDate(entry.dateIso)}
                  </Text>
                </View>

                <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const SOFT_SHADOW = Platform.select({
  ios: {
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  android: { elevation: 2 },
  default: { boxShadow: '0px 3px 12px rgba(18, 52, 86, 0.05)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 11 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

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
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.surface,
    letterSpacing: -0.2,
  },

  controlsWrap: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
    ...SOFT_SHADOW,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 10,
  },
  segmentBtnActive: { backgroundColor: COLORS.teal },
  segmentText: { fontSize: 12.5, fontWeight: '800', color: COLORS.navy },
  countPill: {
    backgroundColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  countPillActive: { backgroundColor: 'rgba(255,255,255,0.24)' },
  countText: { fontSize: 10.5, fontWeight: '800', color: COLORS.navy },

  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  summaryLabel: { fontSize: 12, fontWeight: '600', color: COLORS.muted },
  summaryAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.navy,
    fontVariant: ['tabular-nums'],
  },

  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
    ...SOFT_SHADOW,
  },
  txIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txMiddle: { flex: 1, gap: 2 },
  txTitle: { fontSize: 14, fontWeight: '800', color: COLORS.navy, letterSpacing: -0.1 },
  txSub: { fontSize: 12, color: COLORS.muted, fontWeight: '500' },
  txRight: { alignItems: 'flex-end', gap: 2, marginLeft: 4 },
  txAmount: { fontSize: 14.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  txDate: { fontSize: 10.5, color: COLORS.muted, fontWeight: '500' },

  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 26,
    paddingVertical: 38,
    marginTop: 6,
    ...SOFT_SHADOW,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy },
  emptySub: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 19,
  },
});
