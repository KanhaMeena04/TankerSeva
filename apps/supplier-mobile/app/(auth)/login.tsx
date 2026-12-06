import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
  const [authType, setAuthType] = useState<'PIN' | 'OTP' | 'REGISTER'>('PIN');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('+91');
  const [otpOrPin, setOtpOrPin] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const targetRole = mode === 'DRIVER' ? USER_ROLES.DRIVER : USER_ROLES.SUPPLIER_OWNER;

  const requestOtp = async () => {
    setLoading(true);
    try {
      const res = await supplierApi.auth.requestOtp({
        mobile: mobile.trim(),
        role: targetRole,
        purpose: 'LOGIN',
      });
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
      const trimmedMobile = mobile.trim();
      const trimmedSecret = otpOrPin.trim();

      if (authType === 'REGISTER') {
        if (!name.trim() || !/^\d{4}$/.test(trimmedSecret)) {
          Alert.alert('Invalid Details', 'Enter your full name and a 4-digit numeric login PIN.');
          setLoading(false);
          return;
        }
        const regRes = await supplierApi.auth.supplierRegister({
          name: name.trim(),
          mobile: trimmedMobile,
          pin: trimmedSecret,
        });
        await setSession(
          regRes.data.user,
          regRes.data.tokens.accessToken,
          regRes.data.tokens.refreshToken
        );
        router.replace('/(auth)/onboarding');
        return;
      }

      const res =
        authType === 'OTP'
          ? await supplierApi.auth.verifyOtp({
              mobile: trimmedMobile,
              otp: trimmedSecret,
              role: targetRole,
            })
          : /^\d{4}$/.test(trimmedSecret)
          ? await supplierApi.auth.pinLogin({
              mobile: trimmedMobile,
              pin: trimmedSecret,
              role: targetRole,
            })
          : await supplierApi.auth.passwordLogin({
              identifier: trimmedMobile,
              password: trimmedSecret,
            });

      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);

      if (res.data.user.role === USER_ROLES.DRIVER) {
        router.replace('/driver-mode');
      } else {
        router.replace('/(tabs)/dashboard');
      }
    } catch (err) {
      Alert.alert('Auth Failed', err instanceof ApiClientError ? err.message : 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Image
        source={require('../../assets/logo.png')}
        style={{ width: 68, height: 68, borderRadius: 16, alignSelf: 'center', marginBottom: 10 }}
        resizeMode="contain"
      />
      <Text style={styles.brand}>TankerSeva Partner</Text>
      <Text style={styles.sub}>Supplier Operations &amp; Driver Delivery Mode</Text>

      <View style={styles.modeRow}>
        {(['SUPPLIER', 'DRIVER'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m);
              if (m === 'DRIVER' && authType === 'REGISTER') setAuthType('PIN');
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
          {(mode === 'SUPPLIER' ? (['PIN', 'REGISTER', 'OTP'] as const) : (['PIN', 'OTP'] as const)).map(
            (t) => (
              <Pressable
                key={t}
                onPress={() => {
                  setAuthType(t);
                  setOtpOrPin('');
                  setOtpSent(false);
                }}
                style={[styles.tabBtn, authType === t && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, authType === t && { color: COLORS.primary }]}>
                  {t === 'PIN' ? '4-Digit PIN' : t === 'REGISTER' ? 'New Register' : 'Mobile OTP'}
                </Text>
              </Pressable>
            )
          )}
        </View>

        {authType === 'REGISTER' && (
          <>
            <Text style={styles.label}>Owner Full Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Rajesh Sharma"
            />
          </>
        )}

        <Text style={styles.label}>Registered Mobile Number</Text>
        <TextInput
          style={styles.input}
          value={mobile}
          onChangeText={setMobile}
          keyboardType="phone-pad"
          placeholder="+919876543210"
        />

        {authType === 'OTP' && !otpSent ? (
          <ActionButton label={loading ? 'Sending...' : 'Send OTP'} onPress={requestOtp} disabled={loading} />
        ) : (
          <>
            {devHint && <Text style={styles.hint}>DEV OTP: {devHint}</Text>}
            <Text style={styles.label}>
              {authType === 'OTP'
                ? '6-Digit OTP'
                : authType === 'REGISTER'
                ? 'Set 4-Digit Login PIN'
                : '4-Digit Login PIN (or Password)'}
            </Text>
            <TextInput
              style={styles.input}
              value={otpOrPin}
              onChangeText={(val) =>
                setOtpOrPin(authType === 'REGISTER' ? val.replace(/\D/g, '').slice(0, 4) : val)
              }
              secureTextEntry={authType !== 'OTP'}
              keyboardType={authType === 'REGISTER' ? 'number-pad' : 'default'}
              maxLength={authType === 'REGISTER' ? 4 : 32}
              placeholder={authType === 'OTP' ? 'Enter 6-digit OTP' : 'Enter 4-digit PIN'}
            />
            <ActionButton
              label={
                loading
                  ? 'Please wait...'
                  : authType === 'REGISTER'
                  ? 'Register & Continue Onboarding'
                  : authType === 'OTP'
                  ? 'Verify & Login'
                  : 'Login with PIN'
              }
              onPress={handleLogin}
              disabled={loading}
            />
          </>
        )}

        {authType === 'REGISTER' && (
          <Text style={styles.note}>
            Self-registered suppliers require Admin verification before receiving bookings.
            Admin-added partners are pre-approved.
          </Text>
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 20, backgroundColor: COLORS.background },
  brand: { fontSize: 28, fontWeight: '900', color: COLORS.primary, textAlign: 'center' },
  sub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', marginBottom: 20, marginTop: 4 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  modeBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modeText: { fontWeight: '700', color: COLORS.text },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  tabBtnActive: { backgroundColor: COLORS.sand },
  tabText: { fontSize: 12, fontWeight: '700', color: COLORS.muted },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    fontSize: 15,
    backgroundColor: '#FFFFFF',
  },
  hint: {
    backgroundColor: COLORS.sand,
    color: COLORS.primary,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
    fontWeight: '700',
  },
  note: {
    marginTop: 12,
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 17,
  },
});
