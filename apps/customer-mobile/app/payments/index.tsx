import { useQuery } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function MobilePaymentsScreen() {
  const user = useCustomerAuthStore((s) => s.user);
  const { data } = useQuery({
    queryKey: ['mobile-payments'],
    queryFn: () => customerApi.payments.listMine(),
    enabled: Boolean(user),
  });

  const list = data?.data ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Payment Receipts</Text>
      {list.map((tx) => (
        <ScreenCard key={tx.id}>
          <Text style={styles.amount}>{formatCurrencyMinor(tx.amountMinor)}</Text>
          <Text style={styles.meta}>
            {tx.purpose} · {tx.status} · {tx.gatewayOrderId}
          </Text>
        </ScreenCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  amount: { fontSize: 17, fontWeight: '700', color: COLORS.primary },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
});
