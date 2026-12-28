import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { InvoiceViewerModal } from '../../src/components/InvoiceViewerModal';
import { customerApi, customerHttpClient as api } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

type FilterTab = 'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

const DONE_STATUSES = new Set(['DELIVERED', 'COMPLETED']);
const CANCEL_STATUSES = new Set(['CANCELLED', 'REFUNDED']);
const STEPS = ['Confirmed', 'On the Way', 'Arriving', 'Completed'] as const;

function getStepIndex(status: string): number {
  if (DONE_STATUSES.has(status)) return 3;
  if (status === 'ARRIVED') return 2;
  if (status === 'ON_THE_WAY' || status === 'IN_TRANSIT' || status === 'SUPPLIER_ACCEPTED') return 1;
  return 0;
}

export default function CustomerBookingsTabScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useCustomerAuthStore((s) => s.user);
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [invoicePath, setInvoicePath] = useState<string | null>(null);

  const handleOpenInvoice = async (bookingId: string) => {
    try {
      setBusyId(bookingId);
      const res = await api.get<{ invoiceUrl: string }>(`/payments/booking-invoice/${bookingId}`);
      if (res?.data?.invoiceUrl) {
        setInvoicePath(res.data.invoiceUrl);
      }
    } catch (err) {
      Alert.alert('Invoice', err instanceof Error ? err.message : 'Unable to open invoice');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBooking = (bookingId: string, code: string) => {
    Alert.alert('Delete Booking?', `Remove booking #${code} from your history?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              setBusyId(bookingId);
              await api.delete(`/bookings/${bookingId}`);
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['mobile-bookings-list'] }),
                queryClient.invalidateQueries({ queryKey: ['mobile-home-bookings'] }),
                queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile'] }),
              ]);
            } catch (err) {
              Alert.alert('Delete Failed', err instanceof Error ? err.message : 'Unable to delete booking');
            } finally {
              setBusyId(null);
            }
          })();
        },
      },
    ]);
  };

  const { data, refetch, isRefetching } = useQuery({
    queryKey: ['mobile-bookings-list'],
    queryFn: () => customerApi.bookings.listMine({ page: 1, limit: 50 }),
    enabled: Boolean(user),
  });

  const bookings = data?.data.items ?? [];

  const counts = useMemo(() => {
    let active = 0;
    let completed = 0;
    let cancelled = 0;
    for (const b of bookings) {
      if (DONE_STATUSES.has(b.status)) completed++;
      else if (CANCEL_STATUSES.has(b.status)) cancelled++;
      else active++;
    }
    return { all: bookings.length, active, completed, cancelled };
  }, [bookings]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return bookings;
    if (filter === 'COMPLETED') return bookings.filter((b) => DONE_STATUSES.has(b.status));
    if (filter === 'CANCELLED') return bookings.filter((b) => CANCEL_STATUSES.has(b.status));
    return bookings.filter((b) => !DONE_STATUSES.has(b.status) && !CANCEL_STATUSES.has(b.status));
  }, [bookings, filter]);

  const lastBooking = bookings[0];

  return (
    <View style={styles.safe}>
      <View style={styles.framedWhiteCard}>
        {/* Curved Gold Header (Matches Supplier App Bookings) */}
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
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
                <Ionicons name="arrow-back" size={18} color={COLORS.navy} />
              </Pressable>
              <Image
                source={require('../../assets/logo.png')}
                style={{ width: 158, height: 42 }}
                resizeMode="contain"
              />
              <View style={{ width: 38 }} />
            </View>
            <View>
              <Text style={styles.heading}>My Bookings</Text>
              <Text style={styles.sub}>Track, manage and view all your tanker bookings.</Text>
            </View>
          </SafeAreaView>
        </View>

      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      >
        {/* Overlapping 4-Tab Segmented Filter Strip (Matches Supplier Bookings) */}
        <View style={styles.filterStripCard}>
          {(
            [
              { key: 'ALL', label: 'All', count: counts.all, icon: 'layers-outline' as const },
              { key: 'ACTIVE', label: 'Active', count: counts.active, icon: 'play-circle-outline' as const },
              { key: 'COMPLETED', label: 'Done', count: counts.completed, icon: 'checkmark-circle-outline' as const },
              { key: 'CANCELLED', label: 'Cancelled', count: counts.cancelled, icon: 'close-circle-outline' as const },
            ] as const
          ).map((tab, idx) => {
            const active = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setFilter(tab.key)}
                style={[
                  styles.filterSegItem,
                  idx > 0 && { borderLeftWidth: 1, borderLeftColor: '#E2E8F0' },
                  active && styles.filterSegItemActive,
                ]}
              >
                <Ionicons
                  name={tab.icon}
                  size={18}
                  color={tab.key === 'CANCELLED' ? '#DC2626' : COLORS.navy}
                />
                <Text style={styles.filterSegLabel} numberOfLines={1}>
                  {tab.label}
                </Text>
                <Text style={styles.filterSegCount}>{tab.count}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.mainWhiteSheet}>
        {filtered.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="calendar-outline" size={36} color={COLORS.muted} />
            <Text style={styles.emptyText}>No bookings found in this category.</Text>
          </View>
        ) : (
          filtered.map((item) => {
            const isDone = DONE_STATUSES.has(item.status);
            const isCancel = CANCEL_STATUSES.has(item.status);
            const isActive = !isDone && !isCancel;
            const firstTanker = item.items[0];
            const stepIdx = getStepIndex(item.status);

            return (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/booking/${item.id}`)}
                style={styles.card}
              >
                <View style={styles.topRow}>
                  <View
                    style={[
                      styles.statusBadge,
                      isDone
                        ? { backgroundColor: '#D8F5F0' }
                        : isCancel
                        ? { backgroundColor: '#FEE2E2' }
                        : { backgroundColor: COLORS.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        isDone
                          ? { color: '#166534' }
                          : isCancel
                          ? { color: '#991B1B' }
                          : { color: '#FFFFFF' },
                      ]}
                    >
                      {isDone ? 'Completed' : isCancel ? 'Cancelled' : 'Active'}
                    </Text>
                  </View>
                  <Text style={styles.code}>Booking ID: {item.bookingCode}</Text>
                </View>

                <View style={styles.midRow}>
                  <View style={styles.thumbBox}>
                    <Ionicons name="bus" size={28} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tankerTitle}>
                      {firstTanker
                        ? `${firstTanker.capacityLiters / 1000} KL ${firstTanker.waterCategory}`
                        : 'Water Tanker'}
                    </Text>
                    <Text style={styles.capSub}>
                      {firstTanker
                        ? `Capacity: ${firstTanker.capacityLiters.toLocaleString('en-IN')} Liters`
                        : `${item.items.length} Tanker(s)`}
                    </Text>
                    <Text style={styles.price}>{formatCurrencyMinor(item.totalAmountMinor)}</Text>
                  </View>
                  <View style={styles.dateBox}>
                    <Text style={styles.dateLabel}>
                      {isDone ? 'Completed' : isCancel ? 'Cancelled' : 'Status'}
                    </Text>
                    <Text style={styles.dateVal}>
                      {isActive
                        ? item.status.replace(/_/g, ' ')
                        : new Date(item.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                          })}
                    </Text>
                  </View>
                </View>

                {isActive && (
                  <View style={styles.stepperRow}>
                    {STEPS.map((label, idx) => {
                      const done = idx <= stepIdx;
                      return (
                        <View key={label} style={styles.stepItem}>
                          <View style={[styles.stepDot, done && styles.stepDotDone]} />
                          <Text
                            style={[
                              styles.stepText,
                              done && { color: COLORS.primary, fontWeight: '800' },
                            ]}
                          >
                            {label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}

                <View style={styles.cardActionRow}>
                  <Pressable
                    style={styles.invoiceMiniBtn}
                    disabled={busyId === item.id}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      void handleOpenInvoice(item.id);
                    }}
                  >
                    <Ionicons name="document-text-outline" size={14} color={COLORS.primary} />
                    <Text style={styles.invoiceMiniTxt}>View Invoice</Text>
                  </Pressable>
                  <Pressable
                    style={styles.deleteMiniBtn}
                    disabled={busyId === item.id}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      handleDeleteBooking(item.id, item.bookingCode);
                    }}
                  >
                    <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
                    <Text style={styles.deleteMiniTxt}>Delete</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })
        )}

        {/* Book Again in One Tap */}
        {lastBooking && (
          <View style={styles.rebookCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rebookTitle}>Book Again in One Tap!</Text>
              <Text style={styles.rebookSub}>Repeat your last booking with same details.</Text>
            </View>
            <Pressable
              style={styles.rebookBtn}
              onPress={() =>
                router.push(
                  `/booking/new?capacity=${lastBooking.items[0]?.capacityLiters ?? 6000}&type=${lastBooking.bookingType}`
                )
              }
            >
              <Text style={styles.rebookBtnText}>Re-Book →</Text>
            </Pressable>
          </View>
        )}
        </View>
      </ScrollView>
      </View>
      <InvoiceViewerModal invoicePath={invoicePath} onClose={() => setInvoicePath(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  framedWhiteCard: { flex: 1, backgroundColor: COLORS.background },
  headerOuter: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 40,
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
  page: { flex: 1, backgroundColor: COLORS.background, marginTop: -24 },
  content: { padding: 14, paddingTop: 0, paddingBottom: 120 },
  filterStripCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 14,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  filterSegItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    gap: 3,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  filterSegItemActive: {
    borderBottomColor: COLORS.navy,
    backgroundColor: '#F8FAFC',
  },
  filterSegLabel: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  filterSegCount: { fontSize: 15, fontWeight: '900', color: COLORS.navy },
  mainWhiteSheet: {
    backgroundColor: COLORS.background,
    padding: 4,
  },
  cardActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  invoiceMiniBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: '#F8FAFC',
  },
  invoiceMiniTxt: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  deleteMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  deleteMiniTxt: { fontSize: 12, fontWeight: '800', color: COLORS.danger },
  heading: { fontSize: 22, fontWeight: '900', color: COLORS.navy },
  sub: { fontSize: 12, color: '#334155', fontWeight: '600', marginTop: 2 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: { fontSize: 13, color: COLORS.muted, marginTop: 10 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusText: { fontSize: 11, fontWeight: '800' },
  code: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  midRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumbBox: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tankerTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  capSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  price: { fontSize: 16, fontWeight: '900', color: COLORS.secondary, marginTop: 4 },
  dateBox: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
  dateLabel: { fontSize: 10, color: COLORS.muted },
  dateVal: { fontSize: 11, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  stepItem: { alignItems: 'center', flex: 1 },
  stepDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.border },
  stepDotDone: { backgroundColor: COLORS.primary },
  stepText: { fontSize: 10, color: COLORS.muted, marginTop: 4 },
  rebookCard: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.secondary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rebookTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  rebookSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  rebookBtn: {
    backgroundColor: COLORS.secondary,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rebookBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
});
