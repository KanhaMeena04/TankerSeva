import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function MobileSavedAddressesScreen() {
  const user = useCustomerAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [houseOrFlat, setHouseOrFlat] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['mobile-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const { data: addressesRes } = useQuery({
    queryKey: ['mobile-addresses'],
    queryFn: () => customerApi.customers.listAddresses(),
    enabled: Boolean(user),
  });

  const addMutation = useMutation({
    mutationFn: () => {
      const city = citiesRes?.data[0];
      return customerApi.customers.addAddress({
        label: 'Home',
        houseOrFlat,
        cityId: city!.id,
        location: city!.center,
        contactName: user?.name ?? 'Customer',
        contactMobile: user?.mobile ?? '+919800000001',
        isDefault: false,
      });
    },
    onSuccess: () => {
      setHouseOrFlat('');
      void queryClient.invalidateQueries({ queryKey: ['mobile-addresses'] });
    },
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Saved Addresses</Text>
      <ScreenCard>
        <TextInput
          value={houseOrFlat}
          onChangeText={setHouseOrFlat}
          placeholder="House / Flat / Society"
          style={styles.input}
        />
        <PrimaryButton label="Save Address" onPress={() => houseOrFlat && addMutation.mutate()} />
      </ScreenCard>

      {(addressesRes?.data ?? []).map((a) => (
        <ScreenCard key={a.id}>
          <Text style={{ fontWeight: '700', color: COLORS.text }}>{a.houseOrFlat}</Text>
          <Text style={{ fontSize: 12, color: COLORS.muted }}>{a.contactName} · {a.contactMobile}</Text>
        </ScreenCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 10 },
});
