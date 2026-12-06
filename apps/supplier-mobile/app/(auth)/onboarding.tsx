import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { ApiClientError } from '@tankerseva/api-client';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function SupplierOnboardingScreen() {
  const router = useRouter();
  const user = useSupplierAuthStore((s) => s.user);
  const [ownerName, setOwnerName] = useState(user?.name ?? '');
  const [mobile, setMobile] = useState(user?.mobile ?? '+91');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [cityId, setCityId] = useState('');
  const [zoneId, setZoneId] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['sup-cities'],
    queryFn: () => supplierApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) setCityId(cities[0].id);
  }, [cities, cityId]);

  const { data: zonesRes } = useQuery({
    queryKey: ['sup-zones', cityId],
    queryFn: () => supplierApi.cities.listZones(cityId),
    enabled: Boolean(cityId),
  });
  const zones = zonesRes?.data ?? [];

  useEffect(() => {
    if (!zoneId && zones.length > 0) setZoneId(zones[0].id);
  }, [zones, zoneId]);

  const registerMutation = useMutation({
    mutationFn: () => {
      const city = cities.find((c) => c.id === cityId) ?? cities[0];
      return supplierApi.suppliers.register({
        ownerName,
        mobile,
        businessName,
        businessAddress,
        cityId: city.id,
        zoneIds: zoneId ? [zoneId] : [],
        serviceLocation: city.center,
        panNumber: panNumber.toUpperCase(),
        bankDetails: {
          accountHolderName: ownerName,
          bankName: 'Bank',
          accountNumber,
          ifscCode: ifscCode.toUpperCase(),
        },
      });
    },
    onSuccess: () => {
      Alert.alert('Submitted', 'Supplier onboarding submitted for verification.');
      router.replace('/(tabs)/dashboard');
    },
    onError: (err) => {
      Alert.alert('Error', err instanceof ApiClientError ? err.message : 'Onboarding failed');
    },
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Supplier Business Onboarding</Text>
      <Card>
        <TextInput placeholder="Owner Full Name" value={ownerName} onChangeText={setOwnerName} style={styles.input} />
        <TextInput placeholder="Mobile (+91...)" value={mobile} onChangeText={setMobile} style={styles.input} />
        <TextInput placeholder="Business Name" value={businessName} onChangeText={setBusinessName} style={styles.input} />
        <TextInput placeholder="Business Address" value={businessAddress} onChangeText={setBusinessAddress} style={styles.input} />
        <TextInput placeholder="PAN Number (ABCDE1234F)" value={panNumber} onChangeText={setPanNumber} style={styles.input} />
        <TextInput placeholder="Bank Account Number" value={accountNumber} onChangeText={setAccountNumber} style={styles.input} />
        <TextInput placeholder="IFSC Code (HDFC0001234)" value={ifscCode} onChangeText={setIfscCode} style={styles.input} />
        <ActionButton
          label={registerMutation.isPending ? 'Submitting...' : 'Submit Onboarding'}
          onPress={() => registerMutation.mutate()}
          disabled={registerMutation.isPending}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 10, backgroundColor: '#FFF' },
});
