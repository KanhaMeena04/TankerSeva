import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function CustomerHomeScreen() {
  const router = useRouter();
  const user = useCustomerAuthStore((s) => s.user);
  const [coordsLabel, setCoordsLabel] = useState('Detecting GPS location...');

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setCoordsLabel('Location permission not granted');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({});
      setCoordsLabel(`${loc.coords.latitude.toFixed(4)}, ${loc.coords.longitude.toFixed(4)}`);
    })();
  }, []);

  const { data: profileRes } = useQuery({
    queryKey: ['mobile-customer-profile'],
    queryFn: () => customerApi.customers.getProfile(),
    enabled: Boolean(user),
  });

  const { data: bookingsRes } = useQuery({
    queryKey: ['mobile-home-bookings'],
    queryFn: () => customerApi.bookings.listMine({ page: 1, limit: 5 }),
    enabled: Boolean(user),
  });

  const bookings = bookingsRes?.data.items ?? [];
  const fixedPin = profileRes?.data.fixedDeliveryPin;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <ScreenCard style={{ backgroundColor: COLORS.primary }}>
        <Text style={styles.greeting}>Hello, {user?.name ?? 'Customer'}</Text>
        <Text style={styles.locationText}>GPS: {coordsLabel}</Text>
        {fixedPin && (
          <View style={styles.pinBanner}>
            <Text style={styles.pinBannerText}>Your Delivery PIN (Share at Tanker Arrival): {fixedPin}</Text>
          </View>
        )}
        <View style={styles.ctaRow}>
          <Pressable
            onPress={() => router.push('/booking/new?type=INSTANT')}
            style={[styles.modePill, { backgroundColor: COLORS.accent }]}
          >
            <Text style={styles.modePillText}>Instant Booking</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/booking/new?type=SCHEDULED')}
            style={[styles.modePill, { backgroundColor: '#FFFFFF' }]}
          >
            <Text style={[styles.modePillText, { color: COLORS.primary }]}>Schedule Slot</Text>
          </Pressable>
        </View>
      </ScreenCard>

      <Text style={styles.sectionTitle}>Water Categories</Text>
      <View style={styles.catGrid}>
        {(['DRINKING', 'NON_DRINKING', 'BOTH'] as const).map((cat) => (
          <Pressable
            key={cat}
            onPress={() => router.push(`/booking/new?category=${cat}`)}
            style={styles.catCard}
          >
            <Text style={styles.catTitle}>
              {cat === 'DRINKING' ? 'Drinking' : cat === 'NON_DRINKING' ? 'Non-Drinking' : 'Both'}
            </Text>
            <Text style={styles.catSub}>Book Tanker →</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Recent & Active Bookings</Text>
      {bookings.length === 0 ? (
        <ScreenCard>
          <Text style={styles.muted}>No bookings yet. Tap Instant Booking above to order.</Text>
        </ScreenCard>
      ) : (
        bookings.map((b) => (
          <Pressable key={b.id} onPress={() => router.push(`/booking/${b.id}`)}>
            <ScreenCard>
              <View style={styles.rowBetween}>
                <Text style={styles.code}>{b.bookingCode}</Text>
                <Text style={styles.badge}>{b.status}</Text>
              </View>
              <Text style={styles.muted}>
                {b.bookingType} · {b.waterCategory} · {formatCurrencyMinor(b.totalAmountMinor)}
              </Text>
            </ScreenCard>
          </Pressable>
        ))
      )}

      <PrimaryButton
        label="Help & Support Tickets"
        variant="outline"
        onPress={() => router.push('/profile/support')}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  greeting: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  locationText: { fontSize: 12, color: '#BAE6FD', marginTop: 4 },
  pinBanner: { marginTop: 10, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  pinBannerText: { color: '#FEF3C7', fontWeight: '800', fontSize: 12 },
  ctaRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modePill: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  modePillText: { fontWeight: '700', color: '#FFFFFF', fontSize: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginVertical: 10 },
  catGrid: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  catCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  catTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  catSub: { fontSize: 11, color: COLORS.primary, marginTop: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  code: { fontWeight: '700', fontSize: 15, color: COLORS.text },
  badge: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  muted: { fontSize: 13, color: COLORS.muted },
});
