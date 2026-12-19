import { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
  const [mobile, setMobile] = useState('');
  const [otpOrPin, setOtpOrPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const targetRole = mode === 'DRIVER' ? USER_ROLES.DRIVER : USER_ROLES.SUPPLIER_OWNER;

  const formatMobile = (raw: string) => {
    const cleaned = raw.trim();
    if (cleaned.startsWith('+')) return cleaned;
    return `+91${cleaned.replace(/^0+/, '')}`;
  };

  const requestOtp = async () => {
    setLoading(true);
    try {
      const res = await supplierApi.auth.requestOtp({
        mobile: formatMobile(mobile),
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
      const trimmedMobile = formatMobile(mobile);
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
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.heroWrap}>
            <Image
              source={require('../../assets/login-hero.jpg')}
              style={styles.heroImage}
              resizeMode="cover"
            />
            <Image
              source={require('../../assets/logo.png')}
              style={styles.topLogo}
              resizeMode="contain"
            />
          </View>

          <View style={styles.inner}>
            <Text style={styles.brand}>TankerSeva Partner</Text>
            <Text style={styles.sub}>Supplier Operations &amp; Driver Delivery Mode</Text>

            <View style={styles.modePill}>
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
                  <Text style={[styles.modeText, mode === m && { color: COLORS.surface }]}>
                    {m === 'SUPPLIER' ? '🏪  Supplier Owner' : '🛞  Driver Mode'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Card style={styles.card}>
              <View style={styles.tabRow}>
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
                      <Text style={[styles.tabText, authType === t && styles.tabTextActive]}>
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
              <View style={styles.phoneRow}>
                <View style={styles.countryBox}>
                  <Text style={styles.countryText}>+91</Text>
                </View>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  value={mobile}
                  onChangeText={setMobile}
                  keyboardType="phone-pad"
                  placeholder="Enter mobile number"
                  maxLength={13}
                />
              </View>

              {authType === 'OTP' && !otpSent ? (
                <ActionButton
                  label={loading ? 'Sending OTP...' : 'Send Login OTP →'}
                  onPress={requestOtp}
                  disabled={loading}
                />
              ) : (
                <>
                  {devHint ? <Text style={styles.hint}>Dev OTP: {devHint}</Text> : null}
                  <Text style={styles.label}>
                    {authType === 'REGISTER'
                      ? 'Create 4-Digit Login PIN'
                      : authType === 'OTP'
                      ? '6-Digit OTP'
                      : '4-Digit Login PIN (or Password)'}
                  </Text>
                  <View style={styles.pinWrap}>
                    <TextInput
                      style={styles.pinInput}
                      value={otpOrPin}
                      onChangeText={setOtpOrPin}
                      secureTextEntry={!showPin}
                      keyboardType={authType === 'PIN' ? 'default' : 'number-pad'}
                      placeholder={
                        authType === 'REGISTER'
                          ? 'Set 4-digit PIN (e.g. 1234)'
                          : authType === 'OTP'
                          ? 'Enter 6-digit OTP'
                          : 'Enter 4-digit PIN'
                      }
                    />
                    <Pressable onPress={() => setShowPin((v) => !v)} hitSlop={8}>
                      <Text style={styles.eyeText}>{showPin ? '🙈' : '👁️'}</Text>
                    </Pressable>
                  </View>

                  <ActionButton
                    label={
                      loading
                        ? 'Please wait...'
                        : authType === 'REGISTER'
                        ? 'Register & Continue →'
                        : authType === 'OTP'
                        ? 'Verify & Login →'
                        : 'Login with PIN →'
                    }
                    onPress={handleLogin}
                    disabled={loading}
                  />
                </>
              )}

              {authType === 'PIN' && (
                <Pressable
                  style={styles.forgotRow}
                  onPress={() => {
                    setAuthType('OTP');
                    setOtpOrPin('');
                    setOtpSent(false);
                  }}
                >
                  <Text style={styles.forgotText}>
                    Forgot PIN? <Text style={styles.forgotLink}>Reset with OTP</Text>
                  </Text>
                </Pressable>
              )}

              {mode === 'SUPPLIER' && authType !== 'REGISTER' && (
                <Pressable
                  style={styles.newPartnerBox}
                  onPress={() => {
                    setAuthType('REGISTER');
                    setOtpOrPin('');
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.newPartnerTitle}>New to TankerSeva?</Text>
                    <Text style={styles.newPartnerSub}>
                      Register as a supplier partner and start receiving tanker bookings.
                    </Text>
                  </View>
                  <View style={styles.arrowCircle}>
                    <Text style={styles.arrowCircleText}>→</Text>
                  </View>
                </Pressable>
              )}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { flexGrow: 1, backgroundColor: COLORS.background, paddingBottom: 24 },
  heroWrap: { width: '100%', height: 155, position: 'relative', overflow: 'hidden' },
  heroImage: { width: '100%', height: '100%' },
  topLogo: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    width: 150,
    height: 46,
  },
  inner: { paddingHorizontal: 18, paddingTop: 10 },
  brand: { fontSize: 26, fontWeight: '900', color: COLORS.navy, textAlign: 'center' },
  sub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', marginTop: 4, marginBottom: 14 },
  modePill: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 999,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: COLORS.primary },
  modeText: { fontSize: 13, fontWeight: '700', color: COLORS.navy },
  card: { borderRadius: 20, padding: 16 },
  tabRow: { flexDirection: 'row', gap: 6, marginBottom: 16 },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  tabBtnActive: { backgroundColor: COLORS.sand },
  tabText: { fontSize: 12, fontWeight: '700', color: COLORS.muted },
  tabTextActive: { color: COLORS.primary },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.navy, marginBottom: 6 },
  phoneRow: { flexDirection: 'row', gap: 8, marginBottom: 14, alignItems: 'center' },
  countryBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 13,
    backgroundColor: COLORS.surface,
  },
  countryText: { fontSize: 14, fontWeight: '700', color: COLORS.navy },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    fontSize: 15,
    backgroundColor: COLORS.surface,
    color: COLORS.navy,
  },
  pinWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 16,
    backgroundColor: COLORS.surface,
  },
  pinInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: COLORS.navy },
  eyeText: { fontSize: 16, paddingLeft: 8 },
  hint: {
    backgroundColor: COLORS.sand,
    color: COLORS.primary,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
    fontWeight: '700',
  },
  forgotRow: { marginTop: 12, alignItems: 'center' },
  forgotText: { fontSize: 13, color: COLORS.muted },
  forgotLink: { color: COLORS.primary, fontWeight: '700' },
  newPartnerBox: {
    marginTop: 14,
    backgroundColor: COLORS.sand,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  newPartnerTitle: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
  newPartnerSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  arrowCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowCircleText: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
});
