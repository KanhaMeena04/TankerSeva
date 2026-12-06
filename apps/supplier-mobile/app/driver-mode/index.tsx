import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

interface DriverTripRow {
  _id: string;
  waterCategory: string;
  capacityLiters: number;
  status: string;
  bookingId?: {
    bookingCode?: string;
    deliveryAddress?: { houseOrFlat?: string; contactMobile?: string };
  };
}

/**
 * Driver Mode: exclusively shows assigned deliveries, navigation, GPS tracking, and OTP verification.
 * Has zero access to supplier wallet, commissions, or subscriptions.
 */
export default function DriverModeTripsScreen() {
  const router = useRouter();
  const { user, logout } = useSupplierAuthStore();

  const { data } = useQuery({
    queryKey: ['driver-my-trips'],
    queryFn: () => supplierApi.driver.listMyTrips(),
  });

  const trips = (data?.data as unknown as DriverTripRow[]) ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Card style={{ marginTop: 28, backgroundColor: COLORS.primary }}>
        <Text style={styles.header}>Driver Mode — {user?.name}</Text>
        <Text style={styles.sub}>Assigned Water Tanker Deliveries</Text>
      </Card>

      {trips.length === 0 ? (
        <Card>
          <Text style={styles.muted}>No deliveries assigned to you yet.</Text>
        </Card>
      ) : (
        trips.map((t) => (
          <Card key={t._id}>
            <Text style={styles.code}>{t.bookingId?.bookingCode ?? 'Trip'}</Text>
            <Text style={styles.muted}>
              {t.waterCategory} · {t.capacityLiters}L · Status: {t.status}
            </Text>
            <Text style={styles.addr}>
              Address: {t.bookingId?.deliveryAddress?.houseOrFlat} · Contact:{' '}
              {t.bookingId?.deliveryAddress?.contactMobile}
            </Text>
            <ActionButton
              label="Open Trip Execution"
              onPress={() => router.push(`/driver-mode/trip/${t._id}`)}
            />
          </Card>
        ))
      )}

      <ActionButton
        label="Logout Driver Mode"
        variant="danger"
        onPress={async () => {
          await logout();
          router.replace('/(auth)/login');
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: '#BAE6FD', marginTop: 4 },
  code: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  muted: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
  addr: { fontSize: 12, color: COLORS.text, marginVertical: 8 },
});
