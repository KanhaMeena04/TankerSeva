import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClientError } from '@tankerseva/api-client';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { startActiveTripTracking, stopActiveTripTracking } from '../../src/services/locationTask';
import { COLORS } from '../../src/theme/colors';

export default function DeliveryExecutionScreen() {
  const { bookingItemId } = useLocalSearchParams<{ bookingItemId: string }>();
  const [etaMinutes, setEtaMinutes] = useState('30');
  const [otp, setOtp] = useState('');
  const [cashAmountInr, setCashAmountInr] = useState('');
  const [upiRef, setUpiRef] = useState('');
  const [paymentCollectedLocal, setPaymentCollectedLocal] = useState(false);

  const startMutation = useMutation({
    mutationFn: async () => {
      const res = await supplierApi.suppliers.startTrip(
        bookingItemId!,
        Number(etaMinutes) || undefined
      );
      await startActiveTripTracking(bookingItemId!);
      return res;
    },
    onSuccess: () => Alert.alert('Trip Started', 'Live GPS tracking is now active.'),
    onError: (err) => Alert.alert('Error', err instanceof ApiClientError ? err.message : 'Failed'),
  });

  const statusMutation = useMutation({
    mutationFn: (status: 'APPROACHING' | 'ARRIVED') =>
      supplierApi.suppliers.updateDeliveryStatus(bookingItemId!, status),
    onSuccess: (_d, status) =>
      Alert.alert(
        status === 'ARRIVED' ? 'Reached Location' : 'Approaching',
        status === 'ARRIVED'
          ? 'Collect remaining balance payment first, then verify customer 4-digit delivery PIN/OTP.'
          : 'Customer notified.'
      ),
  });

  const directCollectMutation = useMutation({
    mutationFn: (method: 'DIRECT_CASH' | 'DIRECT_UPI') =>
      supplierApi.suppliers.recordDirectCollection({
        bookingItemId: bookingItemId!,
        method,
        amountMinor: Math.round(Number(cashAmountInr) * 100),
        upiReference: upiRef.trim() || undefined,
      }),
    onSuccess: () => {
      setPaymentCollectedLocal(true);
      Alert.alert('Payment Recorded', 'Remaining balance recorded. Now enter customer 4-digit PIN/OTP to complete delivery.');
    },
    onError: (err) => Alert.alert('Collection Error', err instanceof ApiClientError ? err.message : 'Failed'),
  });

  const verifyOtpMutation = useMutation({
    mutationFn: async () => {
      let coords: [number, number] = [75.7873, 26.9124];
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({});
        coords = [loc.coords.longitude, loc.coords.latitude];
      }
      const res = await supplierApi.suppliers.verifyDeliveryOtp(bookingItemId!, {
        otp: otp.trim(),
        location: { type: 'Point', coordinates: coords },
      });
      await stopActiveTripTracking();
      return res;
    },
    onSuccess: () =>
      Alert.alert('Delivery Completed', '4-digit OTP verified, GPS stopped, and wallet settled.'),
    onError: (err) =>
      Alert.alert('Verification Blocked', err instanceof ApiClientError ? err.message : 'Invalid OTP'),
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>Delivery Execution</Text>

      <Card>
        <Text style={styles.label}>1. Start Trip & Live GPS</Text>
        <TextInput
          value={etaMinutes}
          onChangeText={setEtaMinutes}
          keyboardType="number-pad"
          placeholder="Estimated ETA (minutes)"
          style={styles.input}
        />
        <View style={{ gap: 10 }}>
          <ActionButton label="Start Trip (On The Way) & Activate GPS" onPress={() => startMutation.mutate()} />
          <ActionButton label="Mark Approaching" variant="outline" onPress={() => statusMutation.mutate('APPROACHING')} />
          <ActionButton label="Mark Reached Customer Location" variant="outline" onPress={() => statusMutation.mutate('ARRIVED')} />
        </View>
      </Card>

      <Card>
        <Text style={styles.label}>2. Collect Remaining Balance First (Cash / Direct UPI)</Text>
        <Text style={styles.hint}>
          Note: If customer paid online, skip directly to Step 3. Otherwise record Cash or UPI before entering OTP.
        </Text>
        <TextInput
          value={cashAmountInr}
          onChangeText={setCashAmountInr}
          keyboardType="numeric"
          placeholder="Remaining Amount Collected (INR)"
          style={styles.input}
        />
        <TextInput
          value={upiRef}
          onChangeText={setUpiRef}
          placeholder="UPI Transaction Ref (optional)"
          style={styles.input}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <ActionButton label="Collect Cash" onPress={() => directCollectMutation.mutate('DIRECT_CASH')} />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton label="Collect UPI" variant="outline" onPress={() => directCollectMutation.mutate('DIRECT_UPI')} />
          </View>
        </View>
        {paymentCollectedLocal && (
          <Text style={styles.paidTag}>Balance Collected ✓ — Proceed to OTP</Text>
        )}
      </Card>

      <Card>
        <Text style={styles.label}>3. Enter Customer 4-Digit Fixed PIN / Delivery OTP</Text>
        <TextInput
          value={otp}
          onChangeText={setOtp}
          keyboardType="number-pad"
          maxLength={4}
          placeholder="Customer 4-digit PIN/OTP"
          style={styles.input}
        />
        <ActionButton label="Verify PIN & Complete Delivery" variant="secondary" onPress={() => verifyOtpMutation.mutate()} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 28, marginBottom: 12 },
  label: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  hint: { fontSize: 12, color: COLORS.muted, marginBottom: 8 },
  paidTag: { marginTop: 8, fontSize: 12, fontWeight: '700', color: COLORS.accent },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 10 },
});
