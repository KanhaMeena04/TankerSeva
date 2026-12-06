import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function CustomerBookingsScreen() {
  const router = useRouter();
  const { data, isLoading } = useQuery({
    queryKey: ['mobile-bookings-list'],
    queryFn: () => customerApi.bookings.listMine({ page: 1, limit: 30 }),
  });

  const items = data?.data.items ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      {isLoading ? (
        <Text style={styles.muted}>Loading bookings...</Text>
      ) : items.length === 0 ? (
        <ScreenCard>
          <Text style={styles.muted}>No bookings found.</Text>
        </ScreenCard>
      ) : (
        items.map((b) => (
          <Pressable key={b.id} onPress={() => router.push(`/booking/${b.id}`)}>
            <ScreenCard>
              <View style={styles.row}>
                <Text style={styles.code}>{b.bookingCode}</Text>
                <Text style={styles.status}>{b.status}</Text>
              </View>
              <Text style={styles.muted}>
                {b.bookingType} · {b.waterCategory} · {formatCurrencyMinor(b.totalAmountMinor)}
              </Text>
              <Text style={styles.addr}>{b.deliveryAddress.houseOrFlat}</Text>
            </ScreenCard>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  code: { fontWeight: '700', fontSize: 15, color: COLORS.text },
  status: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  muted: { fontSize: 13, color: COLORS.muted },
  addr: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
});
