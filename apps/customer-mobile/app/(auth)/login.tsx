import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiClientError } from '@tankerseva/api-client';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function CustomerLoginScreen() {
  const router = useRouter();
  const setSession = useCustomerAuthStore((s) => s.setSession);

  const [step, setStep] = useState<'MOBILE' | 'OTP'>('MOBILE');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const autoVerifyTriggeredRef = useRef(false);

  const formatMobile = (raw: string) => {
    const cleaned = raw.replace(/[\s-]/g, '');
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    return cleaned;
  };

  const requestOtp = async () => {
    const digits = mobile.replace(/\D/g, '');
    if (digits.length < 10) {
      Alert.alert('Mobile Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setLoading(true);
    autoVerifyTriggeredRef.current = false;
    try {
      const normalized = formatMobile(mobile);
      const res = await customerApi.auth.requestOtp({
        mobile: normalized,
        role: 'CUSTOMER',
        purpose: 'LOGIN',
      });
      setDevHint(res.data.devOtp ?? null);
      setOtp('');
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

  const verifyOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? otp).trim();
    if (code.length < 4 || loading) return;
    setLoading(true);
    try {
      const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
      const res = await customerApi.auth.verifyOtp({
        mobile: formatMobile(mobile),
        otp: code,
        role: 'CUSTOMER',
        name: fullName || undefined,
      });
      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      router.replace('/(tabs)/home');
    } catch (err) {
      autoVerifyTriggeredRef.current = false;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : (err as Error)?.message || 'Invalid OTP';
      Alert.alert('Verification Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  // Auto-verify as soon as 6-digit OTP is entered
  useEffect(() => {
    const cleanOtp = otp.replace(/\D/g, '');
    if (step === 'OTP' && cleanOtp.length === 6 && !autoVerifyTriggeredRef.current && !loading) {
      autoVerifyTriggeredRef.current = true;
      void verifyOtp(cleanOtp);
    }
  }, [otp, step, loading]);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.page}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top Gradient-Style Ocean Blue Header with Centered Logo (Screenshot 2 layout) */}
          <View style={styles.topHeader}>
            <View style={styles.logoPill}>
              <Image
                source={require('../../assets/logo.png')}
                style={styles.logoImg}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.headerHeading}>
              {step === 'MOBILE' ? 'Get Started' : 'Verify Mobile'}
            </Text>
            <Text style={styles.headerSub}>
              {step === 'MOBILE'
                ? 'Verify your mobile number to book verified water tankers'
                : `Enter the 6-digit OTP sent to ${formatMobile(mobile)}`}
            </Text>
          </View>

          {/* Bottom Rounded White Card */}
          <View style={styles.bottomCard}>
            {step === 'MOBILE' ? (
              <>
                <View style={styles.nameRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>First Name</Text>
                    <TextInput
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="First Name"
                      placeholderTextColor="#94A3B8"
                      style={styles.input}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>Last Name</Text>
                    <TextInput
                      value={lastName}
                      onChangeText={setLastName}
                      placeholder="Last Name"
                      placeholderTextColor="#94A3B8"
                      style={styles.input}
                    />
                  </View>
                </View>

                <Text style={styles.fieldLabel}>
                  Mobile Number <Text style={{ color: '#DC2626' }}>*</Text>
                </Text>
                <View style={styles.mobileWrap}>
                  <Text style={styles.countryPrefix}>+91</Text>
                  <TextInput
                    value={mobile}
                    onChangeText={setMobile}
                    keyboardType="phone-pad"
                    maxLength={14}
                    placeholder="Enter 10-digit mobile number"
                    placeholderTextColor="#94A3B8"
                    style={styles.mobileInput}
                  />
                </View>

                <Pressable
                  style={[styles.primaryCta, loading && { opacity: 0.65 }]}
                  disabled={loading}
                  onPress={requestOtp}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryCtaTxt}>Send OTP &amp; Continue →</Text>
                  )}
                </Pressable>
              </>
            ) : (
              <>
                {devHint && (
                  <Pressable
                    style={styles.devBanner}
                    onPress={() => setOtp(devHint)}
                  >
                    <Ionicons name="key-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.devText}>
                      Test OTP: {devHint} (Tap to auto-fill &amp; verify)
                    </Text>
                  </Pressable>
                )}

                <Text style={styles.fieldLabel}>6-Digit OTP *</Text>
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus
                  placeholder="Enter 6-digit OTP"
                  placeholderTextColor="#94A3B8"
                  style={styles.otpInput}
                />
                <Text style={styles.autoHint}>
                  Auto-verifies as soon as you enter 6 digits
                </Text>

                <Pressable
                  style={[styles.primaryCta, loading && { opacity: 0.65 }]}
                  disabled={loading}
                  onPress={() => void verifyOtp()}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryCtaTxt}>Verify &amp; Get Started</Text>
                  )}
                </Pressable>

                <View style={styles.otpFooterLinks}>
                  <Pressable onPress={() => setStep('MOBILE')}>
                    <Text style={styles.linkTxt}>← Change Mobile</Text>
                  </Pressable>
                  <Pressable onPress={requestOtp} disabled={loading}>
                    <Text style={styles.linkTxt}>Resend OTP</Text>
                  </Pressable>
                </View>
              </>
            )}

            <Text style={styles.termsNote}>
              By continuing, you agree to TankerSeva Terms of Service &amp; Privacy Policy.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  page: { flex: 1, backgroundColor: '#F2FAFD' },
  scrollContent: { flexGrow: 1, justifyContent: 'space-between', padding: 16, paddingBottom: 28 },
  topHeader: {
    backgroundColor: COLORS.primary,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 46,
    alignItems: 'center',
  },
  logoPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 8,
    marginBottom: 14,
  },
  logoImg: { width: 140, height: 38 },
  headerHeading: { fontSize: 26, fontWeight: '900', color: '#FFFFFF', textAlign: 'center' },
  headerSub: {
    fontSize: 13,
    color: '#D8F5F0',
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 19,
  },
  bottomCard: {
    marginTop: -24,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 20,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    shadowColor: '#123456',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
    marginBottom: 12,
  },
  nameRow: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: '#123456', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#D9E8EF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#123456',
    backgroundColor: '#F8FAFC',
    marginBottom: 12,
  },
  mobileWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D9E8EF',
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  countryPrefix: {
    fontSize: 15,
    fontWeight: '800',
    color: '#123456',
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: '#D9E8EF',
  },
  mobileInput: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '700',
    color: '#123456',
  },
  primaryCta: {
    backgroundColor: COLORS.teal,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCtaTxt: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  devBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#D8F5F0',
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
  },
  devText: { fontSize: 12, fontWeight: '800', color: '#123456', flex: 1 },
  otpInput: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 8,
    textAlign: 'center',
    color: '#123456',
    backgroundColor: '#F2FAFD',
  },
  autoHint: { fontSize: 11, color: '#64748B', textAlign: 'center', marginTop: 6, marginBottom: 14 },
  otpFooterLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  linkTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  termsNote: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 18,
    lineHeight: 16,
  },
});
