import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClientError } from '@tankerseva/api-client';
import { USER_ROLES } from '@tankerseva/shared-constants';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function PartnerLoginScreen() {
  const router = useRouter();
  const setSession = useSupplierAuthStore((s) => s.setSession);

  const [mode, setMode] = useState<'SUPPLIER' | 'DRIVER'>('SUPPLIER');
  const [authType, setAuthType] = useState<'OTP' | 'PIN'>('OTP');
  const [mobile, setMobile] = useState('+91');
  const [otpOrPin, setOtpOrPin] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const targetRole = mode === 'DRIVER' ? USER_ROLES.DRIVER : USER_ROLES.SUPPLIER_OWNER;

  const requestOtp = async () => {
    setLoading(true);
    try {
      const res = await supplierApi.auth.requestOtp({ mobile: mobile.trim(), role: targetRole, purpose: 'LOGIN' });
      setDevHint(res.data.devOtp ?? null);
      setOtpSent(true);
    } catch (err) {
      Alert.alert('Error', err instanceof ApiClientError ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    setLoading(true);
    try {
      const res =
        authType === 'OTP'
          ? await supplierApi.auth.verifyOtp({ mobile: mobile.trim(), otp: otpOrPin.trim(), role: targetRole })
          : await supplierApi.auth.passwordLogin({ identifier: mobile.trim(), password: otpOrPin });

      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);

      if (res.data.user.role === USER_ROLES.DRIVER) {
        router.replace('/driver-mode');
      } else {
        router.replace('/(tabs)/dashboard');
      }
    } catch (err) {
      Alert.alert('Login Failed', err instanceof ApiClientError ? err.message : 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.brand}>TankerSeva Partner</Text>
      <Text style={styles.sub}>Supplier Operations & Driver Delivery Mode</Text>

      <View style={styles.modeRow}>
        {(['SUPPLIER', 'DRIVER'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m);
              setOtpSent(false);
            }}
            style={[styles.modeBtn, mode === m && styles.modeBtnActive]}
          >
            <Text style={[styles.modeText, mode === m && { color: '#FFFFFF' }]}>
              {m === 'SUPPLIER' ? 'Supplier Owner' : 'Driver Mode'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Card>
        <View style={styles.modeRow}>
          {(['OTP', 'PIN'] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => setAuthType(t)}
              style={[styles.tabBtn, authType === t && styles.tabBtnActive]}
            >
              <Text style={styles.tabText}>{t === 'OTP' ? 'Mobile OTP' : 'PIN / Password'}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Mobile Number</Text>
        <TextInput
          value={mobile}
          onChangeText={setMobile}
          keyboardType="phone-pad"
          placeholder="+919700000001"
          style={styles.input}
        />

        {authType === 'OTP' && !otpSent ? (
          <ActionButton label={loading ? 'Sending...' : 'Send OTP'} onPress={requestOtp} disabled={loading} />
        ) : (
          <>
            {devHint && <Text style={styles.hint}>Dev OTP: {devHint}</Text>}
            <Text style={styles.label}>{authType === 'OTP' ? 'Enter OTP' : 'Enter PIN / Password'}</Text>
            <TextInput
              value={otpOrPin}
              onChangeText={setOtpOrPin}
              secureTextEntry={authType === 'PIN'}
              placeholder={authType === 'OTP' ? '123456' : '••••••'}
              style={styles.input}
            />
            <ActionButton
              label={loading ? 'Signing in...' : `Sign In (${mode})`}
              onPress={handleLogin}
              disabled={loading}
              variant="secondary"
            />
          </>
        )}
      </Card>

      {mode === 'SUPPLIER' && (
        <ActionButton
          label="New Supplier? Complete Onboarding"
          variant="outline"
          onPress={() => router.push('/(auth)/onboarding')}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, justifyContent: 'center', backgroundColor: COLORS.background },
  brand: { fontSize: 28, fontWeight: '800', color: COLORS.primary, textAlign: 'center' },
  sub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', marginBottom: 20 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  modeBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modeText: { fontWeight: '700', color: COLORS.text, fontSize: 13 },
  tabBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabBtnActive: { borderBottomColor: COLORS.secondary },
  tabText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.muted, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 14, backgroundColor: '#FFF' },
  hint: { backgroundColor: '#E3DCD2', color: '#013328', padding: 10, borderRadius: 8, marginBottom: 10, fontWeight: '700' },
});
