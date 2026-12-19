import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useBidsStore } from '../../src/store/bidsStore';
import { COLORS } from '../../src/theme/colors';
import { formatDateTime, formatInrCompact } from '../../src/utils/bookingUi';

export default function BidDetailsScreen() {
  const router = useRouter();
  const { bidId } = useLocalSearchParams<{ bidId: string }>();
  const bids = useBidsStore((s) => s.bids);
  const hydrate = useBidsStore((s) => s.hydrate);
  const hydrated = useBidsStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  const bid = bids.find((b) => b.id === bidId);

  if (!bid) {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
            </Pressable>
            <Text style={styles.headerTitle}>Bid Details</Text>
            <View style={{ width: 40 }} />
          </SafeAreaView>
        </View>
        <View style={styles.center}>
          <Text style={styles.emptyText}>Bid not found.</Text>
        </View>
      </View>
    );
  }

  const isWon = bid.status === 'WON';
  const bannerBg = isWon ? COLORS.teal : bid.status === 'LOST' ? COLORS.danger : COLORS.primary;
  const bannerTitle = isWon
    ? 'Congratulations!'
    : bid.status === 'LOST'
      ? 'Bid Not Selected'
      : 'Bid Submitted';
  const bannerSub = isWon
    ? 'Your bid has been accepted.'
    : bid.status === 'LOST'
      ? 'Another partner was awarded this requirement.'
      : bid.syncedToApi
        ? 'Your bid is awaiting Admin review.'
        : 'Saved locally in preview mode.';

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
          <Text style={styles.headerTitle}>Bid Details</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Status Banner */}
        <View style={[styles.banner, { backgroundColor: bannerBg }]}>
          <View style={styles.bannerIcon}>
            <Ionicons
              name={isWon ? 'trophy-outline' : bid.status === 'LOST' ? 'close-circle-outline' : 'time-outline'}
              size={28}
              color={COLORS.surface}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle}>{bannerTitle}</Text>
            <Text style={styles.bannerSub}>{bannerSub}</Text>
          </View>
        </View>

        {/* Contract Details Card */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Contract Details</Text>
          <View style={styles.titleRow}>
            <View style={styles.iconBox}>
              <MaterialCommunityIcons name="office-building-outline" size={22} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{bid.opportunityTitle}</Text>
              <Text style={styles.loc}>{bid.location}</Text>
            </View>
          </View>

          <View style={styles.rowsBox}>
            <Row label="Contract ID" value={bid.contractNumber} />
            <Row label="Period" value={bid.periodLabel} />
            <Row
              label="Daily Supply"
              value={`${bid.tankersPerDay} Tankers (${bid.capacityLiters.toLocaleString('en-IN')} L)`}
            />
            <Row label="Delivery Time" value={bid.deliveryTimeLabel} />
            <Row label="Bid Rate" value={`${formatInrCompact(bid.proposedRateMinor)} / Tanker`} />
            <Row
              label="Monthly / Total"
              value={formatInrCompact(bid.estimatedTotalMinor)}
              bold
            />
            <Row label="Placed At" value={formatDateTime(bid.placedAt, true)} isLast />
          </View>
        </View>

        {/* Next Step Box */}
        <View style={styles.nextStepCard}>
          <Ionicons name="document-text-outline" size={22} color={COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.nextTitle}>Next Step</Text>
            <Text style={styles.nextSub}>
              {isWon
                ? 'Review contract details and view the delivery schedule to get started.'
                : 'TankerSeva Admin will notify you as soon as this bid is reviewed.'}
            </Text>
          </View>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.push(`/bids/contract/${bid.id}`)}
        >
          <Text style={styles.primaryBtnText}>View Contract Dashboard</Text>
        </Pressable>
        <Pressable style={styles.outlineBtn} onPress={() => router.replace('/bids/my-bids')}>
          <Text style={styles.outlineBtnText}>Back to My Bids</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

function Row({
  label,
  value,
  bold,
  isLast,
}: {
  label: string;
  value: string;
  bold?: boolean;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.row, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.rLabel}>{label}</Text>
      <Text style={[styles.rVal, bold && { fontWeight: '900', color: COLORS.navy }]}>{value}</Text>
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
  content: { padding: 16, paddingBottom: 28, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 15, color: COLORS.muted },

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

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    padding: 16,
    ...SOFT_SHADOW,
  },
  bannerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: { fontSize: 18, fontWeight: '900', color: COLORS.surface },
  bannerSub: { fontSize: 12.5, color: COLORS.sand, marginTop: 2 },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 12,
    ...SOFT_SHADOW,
  },
  cardHeading: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15.5, fontWeight: '800', color: COLORS.text },
  loc: { fontSize: 12, color: COLORS.muted, marginTop: 1 },

  rowsBox: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  rLabel: { fontSize: 12.5, color: COLORS.muted },
  rVal: { fontSize: 12.5, fontWeight: '700', color: COLORS.text, textAlign: 'right' },

  nextStepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  nextTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  nextSub: { fontSize: 12, color: COLORS.muted, marginTop: 2, lineHeight: 17 },

  bottomBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 9,
  },
  primaryBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 14.5, fontWeight: '800', color: COLORS.surface },
  outlineBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.text },
});
