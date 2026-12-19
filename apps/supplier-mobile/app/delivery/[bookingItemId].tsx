import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiClientError } from '@tankerseva/api-client';
import { ActionButton, Card, ScreenHeader, StatusPill } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { startActiveTripTracking, stopActiveTripTracking } from '../../src/services/locationTask';
import { COLORS, RADIUS, SPACING, TYPE } from '../../src/theme/theme';

export default function DeliveryExecutionScreen() {
  const router = useRouter();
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
      Alert.alert(
        'Payment Recorded',
        'Remaining balance recorded. Now enter customer 4-digit PIN/OTP to complete delivery.'
      );
    },
    onError: (err) =>
      Alert.alert('Collection Error', err instanceof ApiClientError ? err.message : 'Failed'),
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
      Alert.alert(
        'Verification Blocked',
        err instanceof ApiClientError ? err.message : 'Invalid OTP'
      ),
  });

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScreenHeader
        title="Delivery Execution"
        subtitle={bookingItemId ? `Trip #${bookingItemId.slice(-6).toUpperCase()}` : 'Live delivery flow'}
        onBack={() => router.back()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Step 1 */}
        <Card style={styles.stepCard}>
          <View style={styles.stepHeader}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>1</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>Start Trip &amp; Live GPS</Text>
              <Text style={styles.stepHint}>Activate customer tracking &amp; status alerts</Text>
            </View>
            <MaterialCommunityIcons name="tanker-truck" size={22} color={COLORS.primary} />
          </View>

          <View style={styles.inputRow}>
            <Ionicons name="time-outline" size={18} color={COLORS.muted} />
            <TextInput
              value={etaMinutes}
              onChangeText={setEtaMinutes}
              keyboardType="number-pad"
              placeholder="Estimated ETA (minutes)"
              placeholderTextColor={COLORS.muted}
              style={styles.input}
            />
            <Text style={styles.unitLabel}>mins</Text>
          </View>

          <ActionButton
            label={startMutation.isPending ? 'Starting Trip...' : 'Start Trip & Activate GPS'}
            icon="navigate-outline"
            disabled={startMutation.isPending}
            onPress={() => startMutation.mutate()}
          />

          <View style={styles.rowBtns}>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Approaching"
                variant="outline"
                onPress={() => statusMutation.mutate('APPROACHING')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Reached Site"
                variant="outline"
                onPress={() => statusMutation.mutate('ARRIVED')}
              />
            </View>
          </View>
        </Card>

        {/* Step 2 */}
        <Card style={styles.stepCard}>
          <View style={styles.stepHeader}>
            <View style={styles.stepBadge}>
              <Text style={styles.stepBadgeText}>2</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>Collect Remaining Balance</Text>
              <Text style={styles.stepHint}>Skip if customer already paid full amount online</Text>
            </View>
            {paymentCollectedLocal ? <StatusPill label="Collected" tone="success" /> : null}
          </View>

          <View style={styles.inputRow}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              value={cashAmountInr}
              onChangeText={setCashAmountInr}
              keyboardType="numeric"
              placeholder="Remaining Amount (INR)"
              placeholderTextColor={COLORS.muted}
              style={styles.input}
            />
          </View>

          <View style={styles.inputRow}>
            <Ionicons name="receipt-outline" size={18} color={COLORS.muted} />
            <TextInput
              value={upiRef}
              onChangeText={setUpiRef}
              placeholder="UPI Transaction Ref (optional)"
              placeholderTextColor={COLORS.muted}
              style={styles.input}
            />
          </View>

          <View style={styles.rowBtns}>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Collect Cash"
                icon="cash-outline"
                onPress={() => directCollectMutation.mutate('DIRECT_CASH')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton
                label="Collect UPI"
                variant="outline"
                icon="qr-code-outline"
                onPress={() => directCollectMutation.mutate('DIRECT_UPI')}
              />
            </View>
          </View>
        </Card>

        {/* Step 3 */}
        <Card style={styles.stepCard}>
          <View style={styles.stepHeader}>
            <View style={[styles.stepBadge, { backgroundColor: COLORS.teal }]}>
              <Text style={styles.stepBadgeText}>3</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>Verify 4-Digit Delivery PIN</Text>
              <Text style={styles.stepHint}>Ask customer for their fixed PIN / OTP</Text>
            </View>
            <Ionicons name="shield-checkmark-outline" size={22} color={COLORS.teal} />
          </View>

          <View style={styles.inputRow}>
            <Ionicons name="key-outline" size={18} color={COLORS.muted} />
            <TextInput
              value={otp}
              onChangeText={(txt) => setOtp(txt.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="• • • •"
              placeholderTextColor={COLORS.muted}
              style={[styles.input, styles.otpInput]}
            />
          </View>

          <ActionButton
            label={verifyOtpMutation.isPending ? 'Verifying...' : 'Verify PIN & Complete Delivery'}
            variant="secondary"
            icon="checkmark-circle-outline"
            disabled={verifyOtpMutation.isPending || otp.trim().length < 4}
            onPress={() => verifyOtpMutation.mutate()}
          />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl, gap: SPACING.lg },

  stepCard: { gap: SPACING.md },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: { ...TYPE.label, color: COLORS.surface, fontSize: 13 },
  stepTitle: { ...TYPE.title },
  stepHint: { ...TYPE.caption, marginTop: 1 },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    height: 50,
  },
  input: {
    ...TYPE.bodyStrong,
    flex: 1,
    paddingVertical: 0,
  },
  otpInput: {
    ...TYPE.kpiMd,
    letterSpacing: 8,
  },
  rupee: { ...TYPE.h3, color: COLORS.muted },
  unitLabel: { ...TYPE.caption, fontWeight: '700' },

  rowBtns: { flexDirection: 'row', gap: 10 },
});
