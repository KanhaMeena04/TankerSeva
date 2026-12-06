import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SUPPLIER_AVAILABILITY } from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function SupplierDashboardScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const logout = useSupplierAuthStore((s) => s.logout);

  const { data, isError } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });

  const availMutation = useMutation({
    mutationFn: (availability: string) => supplierApi.suppliers.updateAvailability(availability),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] }),
  });

  if (isError) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
        <Card>
          <Text style={styles.title}>Complete Supplier Onboarding</Text>
          <ActionButton label="Start Onboarding" onPress={() => router.push('/(auth)/onboarding')} />
        </Card>
      </View>
    );
  }

  const dash = data?.data;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Card style={{ backgroundColor: COLORS.primary }}>
        <Text style={styles.bizName}>{dash?.profile.businessName ?? 'Loading...'}</Text>
        <Text style={styles.sub}>
          Verification: {dash?.profile.verificationStatus} · Status: {dash?.profile.availability}
        </Text>
        <View style={styles.availRow}>
          {Object.values(SUPPLIER_AVAILABILITY).map((av) => (
            <Pressable
              key={av}
              onPress={() => availMutation.mutate(av)}
              style={[
                styles.availChip,
                dash?.profile.availability === av && { backgroundColor: COLORS.accent },
              ]}
            >
              <Text style={styles.availText}>{av.replace('_', ' ')}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <View style={styles.grid}>
        <Card style={styles.kpi}>
          <Text style={styles.kpiLabel}>New Requests</Text>
          <Text style={styles.kpiVal}>{dash?.metrics.newRequests ?? 0}</Text>
        </Card>
        <Card style={styles.kpi}>
          <Text style={styles.kpiLabel}>Active Trips</Text>
          <Text style={styles.kpiVal}>{dash?.metrics.activeTrips ?? 0}</Text>
        </Card>
        <Card style={styles.kpi}>
          <Text style={styles.kpiLabel}>Today's Bookings</Text>
          <Text style={styles.kpiVal}>{dash?.metrics.todayBookings ?? 0}</Text>
        </Card>
        <Card style={styles.kpi}>
          <Text style={styles.kpiLabel}>Available Wallet</Text>
          <Text style={styles.kpiVal}>{formatCurrencyMinor(dash?.wallet.availableBalanceMinor ?? 0)}</Text>
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <ActionButton label="Manage Drivers" variant="outline" onPress={() => router.push('/drivers')} />
        <ActionButton label="Subscription Plans" variant="outline" onPress={() => router.push('/subscription')} />
        <ActionButton
          label="Logout"
          variant="danger"
          onPress={async () => {
            await logout();
            router.replace('/(auth)/login');
          }}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  bizName: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: '#BAE6FD', marginTop: 4 },
  availRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  availChip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.2)' },
  availText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { width: '48%' },
  kpiLabel: { fontSize: 12, color: COLORS.muted },
  kpiVal: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 4 },
});
