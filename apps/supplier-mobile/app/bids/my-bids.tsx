import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useBidsStore, type BidStatus } from '../../src/store/bidsStore';
import { COLORS } from '../../src/theme/colors';
import { formatDateTime, formatInrCompact } from '../../src/utils/bookingUi';

type FilterKey = 'ALL' | BidStatus;

export default function MyBidsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const bids = useBidsStore((s) => s.bids);
  const hydrate = useBidsStore((s) => s.hydrate);
  const hydrated = useBidsStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  const counts = useMemo(() => {
    const map: Record<FilterKey, number> = { ALL: bids.length, PENDING: 0, WON: 0, LOST: 0 };
    for (const b of bids) map[b.status] += 1;
    return map;
  }, [bids]);

  const visible = useMemo(
    () => (filter === 'ALL' ? bids : bids.filter((b) => b.status === filter)),
    [bids, filter]
  );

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
          <Text style={styles.headerTitle}>My Bids</Text>
          <Pressable style={styles.backBtn} onPress={() => router.push('/bids/contracts')}>
            <Ionicons name="add" size={22} color={COLORS.surface} />
          </Pressable>
        </SafeAreaView>
      </View>

      <View style={styles.filterRow}>
        {(
          [
            { key: 'ALL', label: `All (${counts.ALL})` },
            { key: 'PENDING', label: `Pending (${counts.PENDING})` },
            { key: 'WON', label: `Won (${counts.WON})` },
            { key: 'LOST', label: `Lost (${counts.LOST})` },
          ] as Array<{ key: FilterKey; label: string }>
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.pill, active && styles.pillActive]}
              onPress={() => setFilter(tab.key)}
            >
              <Text style={[styles.pillText, active && { color: COLORS.surface }]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {visible.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <MaterialCommunityIcons name="gavel" size={32} color={COLORS.primary} />
            </View>
            <Text style={styles.emptyTitle}>No bids submitted yet</Text>
            <Text style={styles.emptySub}>
              Browse available bulk contracts and scheduled bookings to place your first bid.
            </Text>
            <Pressable style={styles.ctaBtn} onPress={() => router.push('/bids/contracts')}>
              <Text style={styles.ctaText}>Browse Opportunities</Text>
            </Pressable>
          </View>
        ) : (
          visible.map((bid) => {
            const statusColor =
              bid.status === 'WON'
                ? COLORS.teal
                : bid.status === 'LOST'
                  ? COLORS.danger
                  : COLORS.primary;
            return (
              <Pressable
                key={bid.id}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                onPress={() => router.push(`/bids/${bid.id}`)}
              >
                <View style={styles.cardTop}>
                  <View style={styles.iconBox}>
                    <MaterialCommunityIcons
                      name={bid.kind === 'CONTRACT' ? 'office-building-outline' : 'water'}
                      size={22}
                      color={statusColor}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {bid.opportunityTitle}
                    </Text>
                    <Text style={styles.cardMeta}>
                      My Bid: {formatInrCompact(bid.proposedRateMinor)} / Tanker
                    </Text>
                    <Text style={styles.cardTotal}>
                      Total: {formatInrCompact(bid.estimatedTotalMinor)}
                      {bid.kind === 'CONTRACT' ? ' / Month' : ''}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { borderColor: statusColor }]}>
                    <Text style={[styles.statusText, { color: statusColor }]}>
                      {bid.status}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.placedText}>
                    Placed: {formatDateTime(bid.placedAt, true)}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
                </View>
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
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  android: { elevation: 3 },
  default: { boxShadow: '0px 4px 16px rgba(18, 52, 86, 0.06)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.surface },

  filterRow: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, gap: 7 },
  pill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  pillActive: { backgroundColor: COLORS.navy, borderColor: COLORS.navy },
  pillText: { fontSize: 11, fontWeight: '800', color: COLORS.text },

  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SOFT_SHADOW,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 11 },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.text },
  cardMeta: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },
  cardTotal: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
  statusPill: {
    borderWidth: 1.2,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    backgroundColor: COLORS.surface,
  },
  statusText: { fontSize: 10.5, fontWeight: '800' },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  placedText: { fontSize: 11.5, color: COLORS.muted, fontWeight: '500' },

  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 24,
    paddingVertical: 36,
    gap: 8,
    marginTop: 8,
    ...SOFT_SHADOW,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 19 },
  ctaBtn: {
    marginTop: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  ctaText: { fontSize: 13.5, fontWeight: '800', color: COLORS.surface },
});
