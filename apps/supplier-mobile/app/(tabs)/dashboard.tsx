import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SUPPLIER_AVAILABILITY, SUPPLIER_VERIFICATION_STATUSES } from '@tankerseva/shared-constants';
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
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: COLORS.background }}>
        <Card>
          <Text style={styles.title}>Complete Business &amp; KYC Onboarding</Text>
          <Text style={{ fontSize: 13, color: COLORS.muted, marginBottom: 14 }}>
            Submit your tanker business, PAN, and bank details to activate your partner profile.
          </Text>
          <ActionButton label="Start Onboarding" onPress={() => router.push('/(auth)/onboarding')} />
        </Card>
      </View>
    );
  }

  const dash = data?.data;
  const isApproved = dash?.profile.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
  const isDutyOn = dash?.profile.availability === SUPPLIER_AVAILABILITY.ONLINE;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      {/* Approval Warning Banner for Self-Onboarded Partners */}
      {dash && !isApproved && (
        <Card style={styles.pendingBanner}>
          <Text style={styles.pendingTitle}>
            Verification Status: {dash.profile.verificationStatus.replace(/_/g, ' ')}
          </Text>
          <Text style={styles.pendingDesc}>
            Your business profile is awaiting Admin verification. You will start receiving bookings
            automatically as soon as Admin approves your account.
          </Text>
        </Card>
      )}

      {/* Main Status + Duty ON/OFF Switch Card */}
      <Card style={{ backgroundColor: COLORS.primary }}>
        <Text style={styles.bizName}>{dash?.profile.businessName ?? 'Loading...'}</Text>
        <Text style={styles.sub}>
          {isApproved ? 'Verified Partner' : dash?.profile.verificationStatus} · Duty:{' '}
          {isDutyOn ? 'ON (Receiving Orders)' : 'OFF'}
        </Text>

        <View style={styles.dutyBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.dutyLabel}>
              {isDutyOn ? 'Duty ON — Accepting Orders' : 'Duty OFF — Offline'}
            </Text>
            <Text style={styles.dutyHint}>
              Toggle ON when your tankers are ready for dispatch
            </Text>
          </View>
          <Switch
            value={isDutyOn}
            disabled={availMutation.isPending}
            onValueChange={(nextOn) =>
              availMutation.mutate(
                nextOn ? SUPPLIER_AVAILABILITY.ONLINE : SUPPLIER_AVAILABILITY.OFFLINE
              )
            }
            trackColor={{ false: '#64748B', true: COLORS.secondary }}
            thumbColor="#FFFFFF"
          />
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
          <Text style={styles.kpiLabel}>Today&apos;s Bookings</Text>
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
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  pendingBanner: {
    backgroundColor: COLORS.sand,
    borderColor: COLORS.secondary,
    borderWidth: 1,
    marginBottom: 12,
  },
  pendingTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  pendingDesc: { fontSize: 12, color: COLORS.text, marginTop: 4, lineHeight: 18 },
  bizName: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: COLORS.sand, marginTop: 4 },
  dutyBar: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dutyLabel: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  dutyHint: { fontSize: 11, color: COLORS.sand, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 12 },
  kpi: { width: '48%' },
  kpiLabel: { fontSize: 12, color: COLORS.muted },
  kpiVal: { fontSize: 18, fontWeight: '800', color: COLORS.primary, marginTop: 4 },
});
