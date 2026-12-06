import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function SubscriptionPlansScreen() {
  const queryClient = useQueryClient();

  const { data: plansRes } = useQuery({
    queryKey: ['sup-sub-plans'],
    queryFn: () => supplierApi.suppliers.listSubscriptionPlans(),
  });

  const { data: dashRes } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });

  const subscribeMutation = useMutation({
    mutationFn: (planId: string) => supplierApi.suppliers.subscribe(planId),
    onSuccess: () => {
      Alert.alert('Subscribed', 'Subscription plan activated.');
      void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
    },
  });

  const activeSub = dashRes?.data.subscription;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Supplier Subscriptions</Text>

      {activeSub && (
        <Card style={{ borderColor: COLORS.accent }}>
          <Text style={styles.planName}>Active: {activeSub.planSnapshotName}</Text>
          <Text style={styles.meta}>
            Zero-Commission Quota: {activeSub.zeroCommissionQuotaUsed} / {activeSub.zeroCommissionQuotaTotal} used
          </Text>
          <Text style={styles.meta}>Expires: {new Date(activeSub.expiresAt).toLocaleDateString()}</Text>
        </Card>
      )}

      {(plansRes?.data ?? []).map((plan) => (
        <Card key={plan.id}>
          <Text style={styles.planName}>
            {plan.name} — {formatCurrencyMinor(plan.priceMinor)} / {plan.duration}
          </Text>
          <Text style={styles.meta}>
            Commission: {plan.commissionPercent}% · Zero-Comm Quota: {plan.zeroCommissionQuota}
          </Text>
          {plan.benefits.map((b, i) => (
            <Text key={i} style={styles.benefit}>• {b}</Text>
          ))}
          <ActionButton
            label="Activate Plan"
            onPress={() => subscribeMutation.mutate(plan.id)}
            variant="secondary"
          />
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  planName: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  meta: { fontSize: 13, color: COLORS.muted, marginVertical: 4 },
  benefit: { fontSize: 12, color: COLORS.text, marginBottom: 3 },
});
