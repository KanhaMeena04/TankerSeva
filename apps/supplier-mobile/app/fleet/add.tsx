import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ITEM_WATER_CATEGORIES, TANKER_CAPACITY_LITERS } from '@tankerseva/shared-constants';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function AddTankerScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [capacityLiters, setCapacityLiters] = useState(6000);
  const [cityId, setCityId] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['sup-cities'],
    queryFn: () => supplierApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) setCityId(cities[0].id);
  }, [cities, cityId]);

  const createMutation = useMutation({
    mutationFn: () =>
      supplierApi.suppliers.createTanker({
        cityId,
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        capacityLiters,
        waterEligibility: [ITEM_WATER_CATEGORIES.STANDARD],
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] });
      router.back();
    },
    onError: (err) => Alert.alert('Error', (err as Error).message),
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Register Tanker</Text>
      <Card>
        <TextInput
          placeholder="Vehicle Number (RJ14WT9999)"
          value={vehicleNumber}
          onChangeText={setVehicleNumber}
          autoCapitalize="characters"
          style={styles.input}
        />
        <Text style={styles.label}>Tanker Capacity (Liters)</Text>
        <View style={styles.wrapRow}>
          {TANKER_CAPACITY_LITERS.map((cap) => (
            <Pressable
              key={cap}
              onPress={() => setCapacityLiters(cap)}
              style={[styles.capChip, capacityLiters === cap && styles.chipActive]}
            >
              <Text style={[styles.chipText, capacityLiters === cap && { color: '#FFFFFF' }]}>
                {cap.toLocaleString('en-IN')} L
              </Text>
            </Pressable>
          ))}
        </View>
        <ActionButton
          label={createMutation.isPending ? 'Saving...' : 'Register Tanker'}
          onPress={() => vehicleNumber && cityId && createMutation.mutate()}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 12 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  capChip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
});
