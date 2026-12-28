import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LiveTrackingView } from '../../src/components/LiveTrackingView';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function TrackingTabScreen() {
  const router = useRouter();
  const user = useCustomerAuthStore((s) => s.user);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: bookingsRes, refetch } = useQuery({
    queryKey: ['mobile-tracking-tab-bookings'],
    queryFn: () => customerApi.bookings.listMine({ page: 1, limit: 25 }),
    enabled: Boolean(user),
    refetchInterval: 8_000,
  });

  const bookings = bookingsRes?.data.items ?? [];
  const UNACCEPTED_STATUSES = new Set([
    'ALLOCATING',
    'SEARCHING_SUPPLIER',
    'ESCALATED',
    'PAYMENT_PENDING',
  ]);
  const activeBookings = bookings.filter((b) => {
    if (['DELIVERED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'REFUNDED'].includes(b.status)) {
      return false;
    }
    const hasSupplier = Boolean(b.items?.[0]?.supplierSnapshot?.businessName);
    if (UNACCEPTED_STATUSES.has(b.status) && !hasSupplier) {
      return false;
    }
    return true;
  });
  const activeBooking =
    activeBookings.find((b) => b.id === selectedId) ?? activeBookings[0];

  if (!activeBooking) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: COLORS.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </Pressable>
        </View>
        <View style={styles.emptyWrap}>
          <Ionicons name="location-outline" size={48} color={COLORS.secondary} />
          <Text style={styles.emptyTitle}>No Active Tanker to Track</Text>
          <Text style={styles.emptySub}>
            Book a water tanker and track your driver live on the map in real time.
          </Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/booking/new')}>
            <Text style={styles.primaryBtnText}>Book a Tanker</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <LiveTrackingView
      booking={activeBooking}
      activeBookings={activeBookings}
      onSelectBooking={(id) => setSelectedId(id)}
      onRefresh={() => {
        void refetch();
      }}
    />
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.gold },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    margin: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 12 },
  emptySub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  primaryBtn: {
    marginTop: 18,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
