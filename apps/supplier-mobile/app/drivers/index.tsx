import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function DriversManagementScreen() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('+91');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [temporaryPin, setTemporaryPin] = useState('123456');

  const { data } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      supplierApi.suppliers.createDriver({
        name,
        mobile,
        licenceNumber,
        temporaryPin,
      }),
    onSuccess: () => {
      setName('');
      setLicenceNumber('');
      void queryClient.invalidateQueries({ queryKey: ['sup-drivers'] });
    },
    onError: (err) => Alert.alert('Error', (err as Error).message),
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Driver Accounts</Text>
      <Card>
        <TextInput placeholder="Driver Name" value={name} onChangeText={setName} style={styles.input} />
        <TextInput placeholder="Mobile (+91...)" value={mobile} onChangeText={setMobile} style={styles.input} />
        <TextInput placeholder="Licence Number" value={licenceNumber} onChangeText={setLicenceNumber} style={styles.input} />
        <TextInput placeholder="Temporary Login PIN (6 digits)" value={temporaryPin} onChangeText={setTemporaryPin} style={styles.input} />
        <ActionButton label="Create Driver Account" onPress={() => createMutation.mutate()} />
      </Card>

      {(data?.data ?? []).map((d) => (
        <Card key={d.id}>
          <Text style={styles.name}>{d.name}</Text>
          <Text style={styles.meta}>{d.mobile} · Licence: {d.licenceNumber}</Text>
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 10 },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
});
