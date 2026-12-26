import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { fetchSupplierOpportunities, useBidsStore } from '../store/bidsStore';
import { COLORS } from '../theme/colors';

interface QuickBidSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function QuickBidSheet({ visible, onClose }: QuickBidSheetProps) {
  const router = useRouter();
  const bids = useBidsStore((s) => s.bids);
  const hydrate = useBidsStore((s) => s.hydrate);
  const hydrated = useBidsStore((s) => s.hydrated);

  useEffect(() => {
    if (visible && !hydrated) void hydrate();
  }, [visible, hydrated, hydrate]);

  const { data } = useQuery({
    queryKey: ['sup-b2b-opportunities'],
    queryFn: fetchSupplierOpportunities,
    enabled: visible,
  });

  const items = data?.items ?? [];
  const contractsCount = items.filter((i) => i.kind === 'CONTRACT').length;
  const scheduledCount = items.filter((i) => i.kind === 'SCHEDULED').length;

  const navigate = (action: () => void) => {
    onClose();
    action();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Quick Bid</Text>
              <Text style={styles.headerSub}>Bid &amp; get more water tanker business</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.navy} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            {/* Hero Summary */}
            <View style={styles.heroCard}>
              <View style={styles.heroIconRing}>
                <MaterialCommunityIcons name="gavel" size={32} color={COLORS.primary} />
              </View>
              <Text style={styles.heroTitle}>Bid &amp; Get More Business</Text>
              <Text style={styles.heroSub}>
                Explore bulk contracts and scheduled bookings, place your competitive bid, and grow your tanker revenue.
              </Text>
            </View>

            {/* Bulk Contracts */}
            <Pressable
              style={({ pressed }) => [styles.optionCard, pressed && styles.pressed]}
              onPress={() =>
                navigate(() =>
                  router.push({ pathname: '/bids/contracts', params: { tab: 'CONTRACT' } })
                )
              }
            >
              <View style={[styles.optIconWrap, { backgroundColor: '#FBF5DE' }]}>
                <MaterialCommunityIcons name="handshake-outline" size={25} color={COLORS.teal} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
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
                <Ionicons name="chevron-forward" size={16} color={COLORS.navy} />
              </View>
            </Pressable>

            {/* Scheduled Bookings */}
            <Pressable
              style={({ pressed }) => [styles.optionCard, pressed && styles.pressed]}
              onPress={() =>
                navigate(() =>
                  router.push({ pathname: '/bids/contracts', params: { tab: 'SCHEDULED' } })
                )
              }
            >
              <View style={[styles.optIconWrap, { backgroundColor: '#FBF5DE' }]}>
                <Ionicons name="calendar-outline" size={24} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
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
                <Ionicons name="chevron-forward" size={16} color={COLORS.navy} />
              </View>
            </Pressable>

            {/* My Bids */}
            <Pressable
              style={({ pressed }) => [styles.myBidsCard, pressed && styles.pressed]}
              onPress={() => navigate(() => router.push('/bids/my-bids'))}
            >
              <View style={styles.myBidsLeft}>
                <View style={styles.myBidsIcon}>
                  <Ionicons name="document-text-outline" size={20} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={styles.myBidsTitle}>My Bids ({bids.length})</Text>
                  <Text style={styles.myBidsSub}>Track pending, won &amp; active contracts</Text>
                </View>
              </View>
              <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.44)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#E8D89E',
    maxHeight: '82%',
    paddingBottom: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3ECD0',
    gap: 10,
  },
  headerTitle: { fontSize: 18, fontWeight: '900', color: COLORS.navy },
  headerSub: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: 16, paddingTop: 14, gap: 12 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },

  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECE1B8',
    paddingHorizontal: 16,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 6,
  },
  heroIconRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  heroTitle: { fontSize: 17, fontWeight: '900', color: COLORS.navy, textAlign: 'center' },
  heroSub: { fontSize: 12, color: COLORS.muted, textAlign: 'center', lineHeight: 17 },

  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECE1B8',
    padding: 14,
  },
  optIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  optTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  countBadge: {
    backgroundColor: '#FBF5DE',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#ECE1B8',
  },
  countBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  optTag: { fontSize: 11.5, fontWeight: '800', color: COLORS.teal },
  optSub: { fontSize: 11.5, color: COLORS.muted, lineHeight: 16 },
  chevronWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  myBidsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.navy,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 15,
    marginTop: 2,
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
  myBidsTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  myBidsSub: { fontSize: 11.5, color: '#DCEBF7', marginTop: 1 },
});
