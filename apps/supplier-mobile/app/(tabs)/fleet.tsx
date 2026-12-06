import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TANKER_STATUSES } from '@tankerseva/shared-constants';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function SupplierFleetScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });

  const statusMutation = useMutation({
    mutationFn: ({ tankerId, status }: { tankerId: string; status: string }) =>
      supplierApi.suppliers.updateTankerStatus(tankerId, status),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] }),
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <ActionButton label="+ Register New Tanker" onPress={() => router.push('/fleet/add')} />
      <View style={{ height: 12 }} />

      {(data?.data ?? []).map((t) => (
        <Card key={t.id}>
          <Text style={styles.veh}>{t.vehicleNumber}</Text>
          <Text style={styles.meta}>
            {t.capacityLiters.toLocaleString()}L · {t.waterEligibility.join(', ')} · Verified:{' '}
            {t.documentsVerified ? 'Yes' : 'Pending'}
          </Text>
          <View style={styles.row}>
            {[TANKER_STATUSES.AVAILABLE, TANKER_STATUSES.UNDER_MAINTENANCE, TANKER_STATUSES.INACTIVE].map((st) => (
              <Pressable
                key={st}
                onPress={() => statusMutation.mutate({ tankerId: t.id, status: st })}
                style={[styles.chip, t.status === st && styles.chipActive]}
              >
                <Text style={[styles.chipText, t.status === st && { color: '#FFFFFF' }]}>
                  {st.replace('_', ' ')}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  veh: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
});
