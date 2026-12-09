import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClientError } from '@tankerseva/api-client';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function CustomerLoginScreen() {
  const router = useRouter();
  const setSession = useCustomerAuthStore((s) => s.setSession);

  const [step, setStep] = useState<'MOBILE' | 'OTP'>('MOBILE');
  const [mobile, setMobile] = useState('+91');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const formatMobile = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, '');
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    return cleaned;
  };

  const requestOtp = async () => {
    setLoading(true);
    try {
      const normalized = formatMobile(mobile);
      setMobile(normalized);
      const res = await customerApi.auth.requestOtp({ mobile: normalized, role: 'CUSTOMER', purpose: 'LOGIN' });
      setDevHint(res.data.devOtp ?? null);
      setStep('OTP');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : (err as Error)?.message || 'Failed to request OTP';
      Alert.alert('OTP Request Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setLoading(true);
    try {
      const res = await customerApi.auth.verifyOtp({
        mobile: formatMobile(mobile),
        otp: otp.trim(),
        role: 'CUSTOMER',
        name: name.trim() || undefined,
      });
      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      router.replace('/(tabs)/home');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : (err as Error)?.message || 'Invalid OTP';
      Alert.alert('Verification Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <Image
          source={require('../../assets/logo.png')}
          style={{ width: 68, height: 68, borderRadius: 16, marginBottom: 10 }}
          resizeMode="contain"
        />
        <Text style={styles.brand}>TankerSeva</Text>
        <Text style={styles.subtitle}>Clean Water Tankers Delivered On Time</Text>
      </View>

      <ScreenCard>
        <Text style={styles.heading}>
          {step === 'MOBILE' ? 'Login or Register with Mobile' : 'Verify Mobile OTP'}
        </Text>
        {step === 'MOBILE' ? (
          <>
            <Text style={styles.label}>Mobile Number</Text>
            <TextInput
              value={mobile}
              onChangeText={setMobile}
              keyboardType="phone-pad"
              placeholder="+919800000001"
              style={styles.input}
            />
            <Text style={styles.label}>Full Name (new users)</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Aarav Sharma"
              style={styles.input}
            />
            <PrimaryButton label={loading ? 'Sending...' : 'Send OTP'} onPress={requestOtp} disabled={loading} />
          </>
        ) : (
          <>
            {devHint && (
              <Text style={styles.hint}>Dev OTP: {devHint}</Text>
            )}
            <Text style={styles.label}>Enter 6-Digit OTP</Text>
            <TextInput
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="123456"
              style={styles.input}
            />
            <PrimaryButton
              label={loading ? 'Verifying...' : 'Verify & Continue'}
              onPress={verifyOtp}
              disabled={loading}
              variant="secondary"
            />
          </>
        )}
      </ScreenCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, justifyContent: 'center', backgroundColor: COLORS.background },
  hero: { marginBottom: 24, alignItems: 'center' },
  brand: { fontSize: 30, fontWeight: '800', color: COLORS.primary },
  subtitle: { fontSize: 14, color: COLORS.muted, marginTop: 4 },
  heading: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.muted, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    marginBottom: 14,
    backgroundColor: '#FFFFFF',
  },
  hint: {
    backgroundColor: '#D9E8EF',
    color: '#0878C9',
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
    fontWeight: '700',
  },
});
