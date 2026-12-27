import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Image,
  Modal,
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
import { NotificationsSheet } from '../../src/components/NotificationsSheet';
import {
  maskAccountNumber,
  useWalletLocalStore,
} from '../../src/store/walletLocalStore';
import { COLORS } from '../../src/theme/colors';
import {
  WALLET_PERIOD_OPTIONS,
  buildUnifiedWalletEntries,
  formatInr,
  inWalletPeriod,
  type WalletPeriodKey,
} from '../../src/utils/walletUi';

export default function SupplierWalletScreen() {
  const router = useRouter();
  const [period, setPeriod] = useState<WalletPeriodKey>('THIS_MONTH');
  const [customDate, setCustomDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calMonth, setCalMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const bankAccount = useWalletLocalStore((s) => s.bankAccount);
  const localRequests = useWalletLocalStore((s) => s.withdrawalRequests);
  const hydrateLocal = useWalletLocalStore((s) => s.hydrate);
  const hydrated = useWalletLocalStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) {
      void hydrateLocal();
    }
  }, [hydrated, hydrateLocal]);

  const { data: walletRes, refetch: refetchWallet } = useQuery({
    queryKey: ['sup-wallet'],
    queryFn: () => supplierApi.suppliers.getWallet(),
  });

  const { data: settlementsRes, refetch: refetchSettlements } = useQuery({
    queryKey: ['sup-settlements'],
    queryFn: () => supplierApi.suppliers.listSettlements(),
  });

  const { data: dashRes, refetch: refetchDash } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
    retry: 1,
  });

  const account = walletRes?.data.account;
  const transactions = walletRes?.data.transactions ?? [];
  const settlements = settlementsRes?.data ?? [];

  const availableMinor = account?.availableBalanceMinor ?? 0;
  const cashInHandMinor = account?.directCashPendingReconciliationMinor ?? 0;
  const settledMinor = account?.settledTotalMinor ?? 0;
  const pendingSettlementMinor = settlements
    .filter((s) => s.status !== 'PAID')
    .reduce((sum, s) => sum + (s.netPayableMinor ?? 0), 0);
  const localReqMinor = localRequests.reduce((sum, r) => sum + r.amountMinor, 0);
  const withdrawalRequestedMinor = pendingSettlementMinor + localReqMinor;
  const totalEarningsMinor =
    dashRes?.data.metrics.totalEarningsMinor ??
    availableMinor + settledMinor + (account?.pendingBalanceMinor ?? 0);

  const periodStats = useMemo(() => {
    const entries = buildUnifiedWalletEntries(transactions, settlements, localRequests).filter(
      (e) => inWalletPeriod(e.dateIso, period, customDate)
    );
    const earningsMinor = entries
      .filter((e) => e.tab === 'EARNINGS')
      .reduce((sum, e) => sum + e.amountMinor, 0);
    const withdrawnMinor = entries
      .filter((e) => e.tab === 'WITHDRAWALS')
      .reduce((sum, e) => sum + e.amountMinor, 0);
    return {
      earningsMinor,
      withdrawnMinor,
      netMinor: earningsMinor - withdrawnMinor,
    };
  }, [transactions, settlements, localRequests, period, customDate]);

  const activePeriodLabel =
    period === 'CUSTOM'
      ? new Date(`${customDate}T00:00:00`).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : WALLET_PERIOD_OPTIONS.find((o) => o.key === period)?.label ?? 'This Month';

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([refetchWallet(), refetchSettlements(), refetchDash()]);
    } finally {
      setRefreshing(false);
    }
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
        {/* Top Curved Brand Header */}
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <View style={styles.headerTopRow}>
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingLeft: 44 }}><Image source={require('../../assets/logo.png')} style={{ width: 172, height: 50 }} resizeMode="contain" /></View>

              <View style={styles.headerIcons}>
                <Pressable
                  accessibilityLabel="Notifications"
                  style={styles.iconGlass}
                  onPress={() => setNotifOpen(true)}
                >
                  <Ionicons name="notifications" size={20} color={COLORS.navy} />
                  {localRequests.length > 0 && <View style={styles.notifDot} />}
                </Pressable>
              </View>
            </View>

            <View style={styles.titleBlock}>
              <Text style={styles.pageTitle}>Wallet &amp; Earnings</Text>
              <Text style={styles.pageSubtitle}>
                Track payouts, bank details &amp; daily settlements
              </Text>
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          {/* Total Earnings Hero Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroGlowRight} />
            <View style={styles.heroGlowBottom} />

            <View style={styles.heroTopRow}>
              <View style={styles.heroLabelWrap}>
                <View style={styles.coinCircle}>
                  <MaterialCommunityIcons name="cash-multiple" size={24} color={COLORS.aqua} />
                </View>
                <View>
                  <Text style={styles.heroLabel}>Total Earnings</Text>
                  <Text style={styles.heroCaption}>Lifetime trip payouts</Text>
                </View>
              </View>

              <View style={styles.heroBadge}>
                <View style={styles.heroBadgeDot} />
                <Text style={styles.heroBadgeText}>Live</Text>
              </View>
            </View>

            <View style={styles.heroBottomRow}>
              <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
                {formatInr(totalEarningsMinor)}
              </Text>

              <View style={styles.barsWrap}>
                <View style={[styles.bar, { height: 14, opacity: 0.35 }]} />
                <View style={[styles.bar, { height: 22, opacity: 0.5 }]} />
                <View style={[styles.bar, { height: 30, opacity: 0.7 }]} />
                <View style={[styles.bar, { height: 38, opacity: 0.85 }]} />
                <View style={[styles.bar, { height: 46, backgroundColor: COLORS.aqua }]} />
              </View>
            </View>
          </View>

          {/* Unified 2x2 Stat Container (single white card with thin brand border) */}
          <View style={styles.unifiedWalletCard}>
            <View style={styles.gridRowUnified}>
              <View style={styles.statCellUnified}>
                <View style={styles.statTopRow}>
                  <View style={[styles.statIconWrap, { backgroundColor: '#FBF5DE' }]}>
                    <Ionicons name="wallet-outline" size={18} color={COLORS.teal} />
                  </View>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    Available
                  </Text>
                </View>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatInr(availableMinor)}
                </Text>
                <Text style={styles.statHint}>Ready to withdraw</Text>
              </View>

              <View style={styles.walletVDivider} />

              <View style={styles.statCellUnified}>
                <View style={styles.statTopRow}>
                  <View style={[styles.statIconWrap, { backgroundColor: '#FBF5DE' }]}>
                    <Ionicons name="cash-outline" size={18} color={COLORS.teal} />
                  </View>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    Cash in Hand
                  </Text>
                </View>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatInr(cashInHandMinor)}
                </Text>
                <Text style={styles.statHint}>Pending reconciliation</Text>
              </View>
            </View>

            <View style={styles.walletHDivider} />

            <View style={styles.gridRowUnified}>
              <View style={styles.statCellUnified}>
                <View style={styles.statTopRow}>
                  <View style={[styles.statIconWrap, { backgroundColor: '#FBF5DE' }]}>
                    <Ionicons name="hourglass-outline" size={18} color={COLORS.warning} />
                  </View>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    Requested
                  </Text>
                </View>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatInr(withdrawalRequestedMinor)}
                </Text>
                <Text style={styles.statHint}>In processing</Text>
              </View>

              <View style={styles.walletVDivider} />

              <View style={styles.statCellUnified}>
                <View style={styles.statTopRow}>
                  <View style={[styles.statIconWrap, { backgroundColor: '#FBF5DE' }]}>
                    <MaterialCommunityIcons name="bank-outline" size={18} color={COLORS.primary} />
                  </View>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    Withdrawn
                  </Text>
                </View>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>
                  {formatInr(settledMinor)}
                </Text>
                <Text style={styles.statHint}>Paid to bank</Text>
              </View>
            </View>
          </View>

          {/* Primary Withdraw CTA */}
          <Pressable
            style={({ pressed }) => [styles.withdrawCta, pressed && styles.pressed]}
            onPress={() => router.push('/wallet/withdraw')}
          >
            <View style={styles.withdrawCtaLeft}>
              <View style={styles.withdrawIconChip}>
                <Ionicons name="arrow-up-outline" size={18} color={COLORS.navy} />
              </View>
              <Text style={styles.withdrawCtaText}>Withdraw Amount</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.sand} />
          </Pressable>

          {/* Period Overview Section */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{activePeriodLabel} Overview</Text>
              <Pressable
                style={styles.periodPill}
                onPress={() => setPeriodModalOpen(true)}
              >
                <Ionicons name="calendar-outline" size={14} color={COLORS.primary} />
                <Text style={styles.periodPillText}>{activePeriodLabel}</Text>
                <Ionicons name="chevron-down" size={14} color={COLORS.muted} />
              </Pressable>
            </View>

            <View style={styles.overviewCard}>
              <View style={[styles.ovCol, styles.ovDivider]}>
                <View style={[styles.ovDot, { backgroundColor: COLORS.primary }]} />
                <Text style={styles.ovValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatInr(periodStats.earningsMinor)}
                </Text>
                <Text style={styles.ovLabel}>Earnings</Text>
              </View>
              <View style={[styles.ovCol, styles.ovDivider]}>
                <View style={[styles.ovDot, { backgroundColor: COLORS.warning }]} />
                <Text style={styles.ovValue} numberOfLines={1} adjustsFontSizeToFit>
                  {formatInr(periodStats.withdrawnMinor)}
                </Text>
                <Text style={styles.ovLabel}>Withdrawn</Text>
              </View>
              <View style={styles.ovCol}>
                <View
                  style={[
                    styles.ovDot,
                    { backgroundColor: periodStats.netMinor >= 0 ? COLORS.teal : COLORS.danger },
                  ]}
                />
                <Text
                  style={[
                    styles.ovValue,
                    { color: periodStats.netMinor >= 0 ? COLORS.teal : COLORS.danger },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatInr(periodStats.netMinor)}
                </Text>
                <Text style={styles.ovLabel}>Net Earnings</Text>
              </View>
            </View>
          </View>

          {/* Quick Links */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionHeadingLabel}>ACCOUNT &amp; LEDGER</Text>

            <Pressable
              style={({ pressed }) => [styles.navCard, pressed && styles.pressed]}
              onPress={() => router.push('/wallet/bank')}
            >
              <View style={[styles.navIconWrap, { backgroundColor: COLORS.background }]}>
                <MaterialCommunityIcons name="bank-outline" size={22} color={COLORS.primary} />
              </View>
              <View style={styles.navTextCol}>
                <View style={styles.navTitleRow}>
                  <Text style={styles.navTitle} numberOfLines={1}>
                    {bankAccount ? bankAccount.bankName : 'Add Bank Details'}
                  </Text>
                  {bankAccount ? (
                    <View style={styles.verifiedPill}>
                      <View style={styles.verifiedDot} />
                      <Text style={styles.verifiedPillText}>Verified</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.navSub} numberOfLines={1}>
                  {bankAccount
                    ? `A/c ${maskAccountNumber(bankAccount.accountNumber)} · ${bankAccount.ifscCode}`
                    : 'Link your bank account for payouts'}
                </Text>
              </View>
              <View style={styles.chevronWrap}>
                <Ionicons name="chevron-forward" size={16} color={COLORS.navy} />
              </View>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.navCard, pressed && styles.pressed]}
              onPress={() => router.push('/wallet/transactions')}
            >
              <View style={[styles.navIconWrap, { backgroundColor: COLORS.background }]}>
                <Ionicons name="receipt-outline" size={21} color={COLORS.teal} />
              </View>
              <View style={styles.navTextCol}>
                <Text style={styles.navTitle} numberOfLines={1}>
                  Wallet &amp; Transactions
                </Text>
                <Text style={styles.navSub} numberOfLines={1}>
                  {transactions.length} ledger entries · {settlements.length} settlements
                </Text>
              </View>
              <View style={styles.chevronWrap}>
                <Ionicons name="chevron-forward" size={16} color={COLORS.navy} />
              </View>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Period Modal */}
      <Modal
        visible={periodModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPeriodModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setPeriodModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select Overview Period</Text>
            <Text style={styles.sheetSub}>Filter your earnings &amp; withdrawal summary</Text>
            {WALLET_PERIOD_OPTIONS.map((opt) => {
              const selected = opt.key === period;
              return (
                <Pressable
                  key={opt.key}
                  style={[styles.sheetOption, selected && styles.sheetOptionActive]}
                  onPress={() => {
                    if (opt.key === 'CUSTOM') {
                      setPeriodModalOpen(false);
                      setCalendarOpen(true);
                    } else {
                      setPeriod(opt.key);
                      setPeriodModalOpen(false);
                    }
                  }}
                >
                  <Text
                    style={[
                      styles.sheetOptionText,
                      selected && { color: COLORS.primary, fontWeight: '800' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  {selected && (
                    <Ionicons name="checkmark-circle" size={21} color={COLORS.primary} />
                  )}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Past & Present Custom Date Calendar Modal */}
      <Modal
        visible={calendarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setCalendarOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select Date (Past or Today)</Text>
            <Text style={styles.sheetSub}>Future dates are disabled</Text>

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
                <View style={{ marginTop: 10 }}>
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

                  <View style={{ flexDirection: 'row', marginBottom: 6 }}>
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                      <Text
                        key={d}
                        style={{
                          width: '14.28%',
                          textAlign: 'center',
                          fontSize: 11,
                          fontWeight: '700',
                          color: COLORS.muted,
                        }}
                      >
                        {d}
                      </Text>
                    ))}
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {cells.map((day, idx) => {
                      if (!day) {
                        return <View key={`empty-${idx}`} style={{ width: '14.28%', height: 38 }} />;
                      }
                      const cellDate = new Date(calMonth.year, calMonth.month, day);
                      const isFuture = cellDate > todayEnd;
                      const iso = `${calMonth.year}-${String(calMonth.month + 1).padStart(
                        2,
                        '0'
                      )}-${String(day).padStart(2, '0')}`;
                      const selected = period === 'CUSTOM' && customDate === iso;

                      return (
                        <Pressable
                          key={iso}
                          disabled={isFuture}
                          onPress={() => {
                            setCustomDate(iso);
                            setPeriod('CUSTOM');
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

const HERO_SHADOW = Platform.select({
  ios: {
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
  },
  android: { elevation: 6 },
  default: { boxShadow: '0px 8px 24px rgba(8, 120, 201, 0.26)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 36 },
  pressed: { opacity: 0.93, transform: [{ scale: 0.988 }] },

  /* Header */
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
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 52,
    gap: 18,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  logoRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(37, 188, 235, 0.45)',
  },
  logo: { width: 26, height: 26 },
  brandTextBlock: { alignItems: 'flex-start', gap: 3 },
  brandTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.surface,
    letterSpacing: -0.4,
    lineHeight: 22,
  },
  brandTitleAccent: { color: COLORS.aqua },
  partnerBadge: {
    backgroundColor: COLORS.teal,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
  },
  partnerBadgeText: { fontSize: 10, color: COLORS.surface, fontWeight: '800', letterSpacing: 0.3 },
  headerIcons: { flexDirection: 'row', gap: 10 },
  iconGlass: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
    borderWidth: 1.5,
    borderColor: COLORS.navy,
  },
  titleBlock: { gap: 4 },
  pageTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    fontSize: 13,
    color: '#3B3014',
    letterSpacing: 0.1,
  },

  /* Body */
  body: {
    paddingHorizontal: 16,
    marginTop: -36,
    gap: 16,
  },

  /* Total Earnings Hero Card */
  heroCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    position: 'relative',
    gap: 18,
    ...HERO_SHADOW,
  },
  heroGlowRight: {
    position: 'absolute',
    top: -40,
    right: -30,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(0, 159, 154, 0.42)',
  },
  heroGlowBottom: {
    position: 'absolute',
    bottom: -50,
    left: 20,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(37, 188, 235, 0.25)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  coinCircle: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLabel: { fontSize: 15, fontWeight: '800', color: COLORS.surface, letterSpacing: -0.2 },
  heroCaption: { fontSize: 11.5, color: COLORS.sand, marginTop: 1, fontWeight: '500' },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroBadgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.aqua },
  heroBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.surface, letterSpacing: 0.3 },
  heroBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroAmount: {
    flex: 1,
    fontSize: 32,
    fontWeight: '900',
    color: COLORS.surface,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  barsWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    height: 46,
  },
  bar: { width: 8, borderRadius: 4, backgroundColor: COLORS.surface },

  /* 2x2 Stat Grid */
  unifiedWalletCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8D89E',
    overflow: 'hidden',
    ...SOFT_SHADOW,
  },
  gridRowUnified: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  statCellUnified: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  walletVDivider: {
    width: 1,
    backgroundColor: '#F3ECD0',
  },
  walletHDivider: {
    height: 1,
    backgroundColor: '#F3ECD0',
  },
  gridWrap: { gap: 12 },
  gridRow: { flexDirection: 'row', gap: 12 },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 6,
    ...SOFT_SHADOW,
  },
  statTopRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabel: { flex: 1, fontSize: 12.5, fontWeight: '700', color: COLORS.muted },
  statVal: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: -0.4,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  statHint: { fontSize: 11, color: COLORS.muted, fontWeight: '500' },

  /* Withdraw CTA */
  withdrawCta: {
    backgroundColor: COLORS.navy,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...SOFT_SHADOW,
  },
  withdrawCtaLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  withdrawIconChip: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  withdrawCtaText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: COLORS.surface,
    letterSpacing: 0.1,
  },

  /* Sections */
  sectionBlock: { gap: 10 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.navy, letterSpacing: -0.2 },
  sectionHeadingLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.muted,
    letterSpacing: 0.8,
    paddingHorizontal: 2,
  },
  periodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  periodPillText: { fontSize: 12, fontWeight: '700', color: COLORS.navy },

  /* Overview Card */
  overviewCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 18,
    ...SOFT_SHADOW,
  },
  ovCol: { flex: 1, alignItems: 'center', paddingHorizontal: 6, gap: 5 },
  ovDivider: { borderRightWidth: 1, borderRightColor: COLORS.border },
  ovDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 1 },
  ovValue: {
    fontSize: 16.5,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  ovLabel: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600' },

  /* Navigation Cards */
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 15,
    paddingVertical: 15,
    ...SOFT_SHADOW,
  },
  navIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTextCol: { flex: 1, gap: 3 },
  navTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy, letterSpacing: -0.2 },
  navSub: { fontSize: 12.5, color: COLORS.muted, fontWeight: '500' },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  verifiedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.teal },
  verifiedPillText: { fontSize: 10, fontWeight: '800', color: COLORS.teal },
  chevronWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.48)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 10,
  },
  sheetHandle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 8,
  },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: COLORS.navy, letterSpacing: -0.2 },
  sheetSub: { fontSize: 12.5, color: COLORS.muted, marginBottom: 6 },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  sheetOptionActive: { borderColor: COLORS.primary, backgroundColor: COLORS.surface },
  sheetOptionText: { fontSize: 14.5, fontWeight: '700', color: COLORS.navy },
});
