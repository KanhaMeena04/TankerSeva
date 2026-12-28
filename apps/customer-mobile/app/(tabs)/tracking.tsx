import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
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
      <View style={styles.safe}>
        <View style={styles.headerOuter}>
          <View style={styles.headerGlowLeft} />
          <View style={styles.headerGlowRight} />
          <SafeAreaView edges={['top']}>
            <View style={styles.headerTopBar}>
              <Pressable
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
                style={styles.backBtn}
              >
                <Ionicons name="arrow-back" size={19} color={COLORS.navy} />
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <Image
                  source={require('../../assets/logo.png')}
                  style={{ width: 158, height: 42 }}
                  resizeMode="contain"
                />
                <Text style={styles.headerSub}>Live Tanker Tracking</Text>
              </View>
              <View style={{ width: 38 }} />
            </View>
          </SafeAreaView>
        </View>

        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="location-outline" size={38} color={COLORS.primary} />
          </View>
          <Text style={styles.emptyTitle}>No Active Tanker to Track</Text>
          <Text style={styles.emptySub}>
            Book a water tanker and track your driver live on the map in real time.
          </Text>
          <Pressable style={styles.primaryBtn} onPress={() => router.push('/booking/new')}>
            <Text style={styles.primaryBtnText}>Book a Tanker</Text>
          </Pressable>
        </View>
      </View>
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
  safe: { flex: 1, backgroundColor: '#F5F7F6' },
  headerOuter: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 16,
    paddingBottom: 14,
    overflow: 'hidden',
  },
  headerGlowLeft: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.22)',
    top: -40,
    left: -30,
  },
  headerGlowRight: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(212,163,40,0.28)',
    bottom: -30,
    right: -20,
  },
  headerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSub: { fontSize: 10.5, fontWeight: '700', color: '#334155', marginTop: 1 },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    margin: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 14 },
  emptySub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  primaryBtn: {
    marginTop: 20,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
