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
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiClientError } from '@tankerseva/api-client';
import { USER_ROLES } from '@tankerseva/shared-constants';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function PartnerLoginScreen() {
  const router = useRouter();
  const setSession = useSupplierAuthStore((s) => s.setSession);
  const { width: windowWidth } = useWindowDimensions();

  const [mode, setMode] = useState<'SUPPLIER' | 'DRIVER'>('SUPPLIER');
  const [authType, setAuthType] = useState<'PIN' | 'OTP' | 'REGISTER'>('PIN');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [otpOrPin, setOtpOrPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    mobile?: string;
    secret?: string;
  }>({});

  const pageWidth = Platform.OS === 'web' ? Math.min(windowWidth, 430) : windowWidth;
  const targetRole = mode === 'DRIVER' ? USER_ROLES.DRIVER : USER_ROLES.SUPPLIER_OWNER;

  const formatMobile = (raw: string) => {
    const cleaned = raw.trim();
    if (cleaned.startsWith('+')) return cleaned;
    return `+91${cleaned.replace(/^0+/, '')}`;
  };

  const requestOtp = async () => {
    const digits = mobile.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      setFieldErrors({ mobile: 'Enter a valid 10-digit mobile number' });
      return;
    }
    setFieldErrors({});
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
    const digits = mobile.replace(/\D/g, '').slice(-10);
    const trimmedSecret = otpOrPin.trim();
    const nextErrors: { name?: string; mobile?: string; secret?: string } = {};

    if (authType === 'REGISTER' && name.trim().length < 2) {
      nextErrors.name = 'Enter owner full name (min 2 characters)';
    }
    if (digits.length !== 10) {
      nextErrors.mobile = 'Enter a valid 10-digit mobile number';
    }
    if (authType === 'REGISTER' && !/^\d{4}$/.test(trimmedSecret)) {
      nextErrors.secret = 'Set a 4-digit numeric PIN';
    } else if (authType === 'OTP' && !/^\d{6}$/.test(trimmedSecret)) {
      nextErrors.secret = 'Enter the 6-digit OTP';
    } else if (authType === 'PIN' && trimmedSecret.length < 4) {
      nextErrors.secret = 'Enter your 4-digit PIN or password';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const trimmedMobile = formatMobile(mobile);

      if (authType === 'REGISTER') {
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

  const authTabs =
    mode === 'SUPPLIER' ? (['PIN', 'REGISTER', 'OTP'] as const) : (['PIN', 'OTP'] as const);

  return (
    <View style={styles.outerShell}>
      <StatusBar style="dark" />
      <View style={[styles.screen, { width: pageWidth }]}>
        {/* Bottom layered decorative wave matching screenshot in COLORS theme */}
        <Image
          source={require('../../assets/login-bottom-wave.png')}
          style={styles.bottomWave}
          resizeMode="cover"
        />

        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {/* Top White Brand Header */}
              <View style={styles.topBrandWrap}>
                <View style={styles.logoRow}>
                  <Image
                    source={require('../../assets/partner-drop-mark.png')}
                    style={styles.logoMark}
                    resizeMode="contain"
                  />
                  <View style={styles.logoTextCol}>
                    <Text style={styles.logoWordmark}>
                      <Text style={styles.logoTanker}>Tanker</Text>
                      <Text style={styles.logoSeva}>Seva</Text>
                    </Text>
                    <View style={styles.partnerPill}>
                      <Text style={styles.partnerPillText}>Partner</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Hero Banner: Water tower + blue water splash + TankerSeva tanker */}
              <View style={styles.heroWrap}>
                <Image
                  source={require('../../assets/login-hero-banner.jpg')}
                  style={styles.heroImage}
                  resizeMode="cover"
                />
              </View>

              {/* Main Content Area */}
              <View style={styles.inner}>
                <Text style={styles.brand}>TankerSeva Partner</Text>
                <Text style={styles.sub}>Supplier Operations &amp; Driver Delivery Mode</Text>

                {/* Role Switcher Pill */}
                <View style={styles.modePill}>
                  {(['SUPPLIER', 'DRIVER'] as const).map((m) => {
                    const active = mode === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => {
                          setMode(m);
                          if (m === 'DRIVER' && authType === 'REGISTER') setAuthType('PIN');
                          setOtpSent(false);
                        }}
                        style={[styles.modeBtn, active && styles.modeBtnActive]}
                      >
                        {m === 'SUPPLIER' ? (
                          <MaterialCommunityIcons
                            name="storefront-outline"
                            size={19}
                            color={active ? COLORS.surface : COLORS.navy}
                          />
                        ) : (
                          <MaterialCommunityIcons
                            name="steering"
                            size={19}
                            color={active ? COLORS.surface : COLORS.navy}
                          />
                        )}
                        <Text style={[styles.modeText, active && styles.modeTextActive]}>
                          {m === 'SUPPLIER' ? 'Supplier Owner' : 'Driver Mode'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Floating Login Card */}
                <View style={styles.card}>
                  {/* Tabs: 4-Digit PIN | New Register | Mobile OTP */}
                  <View style={styles.tabRow}>
                    {authTabs.map((t) => {
                      const active = authType === t;
                      const iconName =
                        t === 'PIN'
                          ? 'lock-closed-outline'
                          : t === 'REGISTER'
                          ? 'person-add-outline'
                          : 'phone-portrait-outline';
                      const label =
                        t === 'PIN'
                          ? '4-Digit PIN'
                          : t === 'REGISTER'
                          ? 'New Register'
                          : 'Mobile OTP';
                      return (
                        <Pressable
                          key={t}
                          onPress={() => {
                            setAuthType(t);
                            setOtpOrPin('');
                            setOtpSent(false);
                          }}
                          style={styles.tabOuter}
                        >
                          <View style={[styles.tabBtn, active && styles.tabBtnActive]}>
                            <Ionicons
                              name={iconName}
                              size={15}
                              color={active ? COLORS.primary : COLORS.navy}
                            />
                            <Text
                              style={[styles.tabText, active && styles.tabTextActive]}
                              numberOfLines={1}
                            >
                              {label}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.tabUnderline,
                              active && styles.tabUnderlineActive,
                            ]}
                          />
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Full Name (New Register only) */}
                  {authType === 'REGISTER' && (
                    <>
                      <Text style={styles.label}>Owner Full Name</Text>
                      <View style={styles.inputBox}>
                        <Ionicons
                          name="person-outline"
                          size={18}
                          color={COLORS.muted}
                          style={styles.inputIcon}
                        />
                        <TextInput
                          style={styles.textInput}
                          value={name}
                          onChangeText={(t) => {
                            setName(t);
                            if (fieldErrors.name) setFieldErrors((e) => ({ ...e, name: undefined }));
                          }}
                          placeholder="Enter your full name"
                          placeholderTextColor={COLORS.muted}
                        />
                      </View>
                      {fieldErrors.name ? <Text style={styles.fieldError}>{fieldErrors.name}</Text> : null}
                    </>
                  )}

                  {/* Registered Mobile Number */}
                  <Text style={styles.label}>Registered Mobile Number</Text>
                  <View style={styles.phoneRow}>
                    <View style={styles.countryBox}>
                      <Text style={styles.countryText}>+91</Text>
                      <Ionicons
                        name="chevron-down"
                        size={15}
                        color={COLORS.navy}
                      />
                    </View>
                    <View style={[styles.inputBox, styles.phoneInputBox]}>
                      <Ionicons
                        name="call-outline"
                        size={18}
                        color={COLORS.muted}
                        style={styles.inputIcon}
                      />
                      <TextInput
                        style={styles.textInput}
                        value={mobile}
                        onChangeText={(t) => {
                          setMobile(t);
                          if (fieldErrors.mobile) setFieldErrors((e) => ({ ...e, mobile: undefined }));
                        }}
                        keyboardType="phone-pad"
                        placeholder="Enter mobile number"
                        placeholderTextColor={COLORS.muted}
                        maxLength={13}
                      />
                    </View>
                  </View>
                  {fieldErrors.mobile ? <Text style={styles.fieldError}>{fieldErrors.mobile}</Text> : null}

                  {/* OTP Request Button vs Secret Input + Submit */}
                  {authType === 'OTP' && !otpSent ? (
                    <TouchableOpacity
                      style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
                      onPress={requestOtp}
                      disabled={loading}
                      activeOpacity={0.88}
                    >
                      <Text style={styles.primaryBtnText}>
                        {loading ? 'Sending OTP...' : 'Send Login OTP'}
                      </Text>
                      {!loading && (
                        <Ionicons
                          name="arrow-forward"
                          size={20}
                          color={COLORS.surface}
                        />
                      )}
                    </TouchableOpacity>
                  ) : (
                    <>
                      {devHint ? (
                        <View style={styles.hintBox}>
                          <Text style={styles.hintText}>Dev OTP: {devHint}</Text>
                        </View>
                      ) : null}

                      <Text style={styles.label}>
                        {authType === 'REGISTER'
                          ? 'Create 4-Digit Login PIN'
                          : authType === 'OTP'
                          ? '6-Digit OTP'
                          : '4-Digit Login PIN (or Password)'}
                      </Text>

                      <View style={[styles.inputBox, styles.secretBox]}>
                        <Ionicons
                          name="lock-closed-outline"
                          size={18}
                          color={COLORS.muted}
                          style={styles.inputIcon}
                        />
                        <TextInput
                          style={styles.textInput}
                          value={otpOrPin}
                          onChangeText={(t) => {
                            setOtpOrPin(t);
                            if (fieldErrors.secret) setFieldErrors((e) => ({ ...e, secret: undefined }));
                          }}
                          secureTextEntry={!showPin}
                          keyboardType={authType === 'PIN' ? 'default' : 'number-pad'}
                          placeholder={
                            authType === 'REGISTER'
                              ? 'Enter 4-digit PIN'
                              : authType === 'OTP'
                              ? 'Enter 6-digit OTP'
                              : 'Enter 4-digit PIN'
                          }
                          placeholderTextColor={COLORS.muted}
                        />
                        <Pressable
                          onPress={() => setShowPin((v) => !v)}
                          hitSlop={10}
                          style={styles.eyeBtn}
                        >
                          <Ionicons
                            name={showPin ? 'eye-outline' : 'eye-off-outline'}
                            size={20}
                            color={COLORS.muted}
                          />
                        </Pressable>
                      </View>
                      {fieldErrors.secret ? <Text style={styles.fieldError}>{fieldErrors.secret}</Text> : null}

                      <TouchableOpacity
                        style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
                        onPress={handleLogin}
                        disabled={loading}
                        activeOpacity={0.88}
                      >
                        <Text style={styles.primaryBtnText}>
                          {loading
                            ? 'Please wait...'
                            : authType === 'REGISTER'
                            ? 'Register & Continue'
                            : authType === 'OTP'
                            ? 'Verify & Login'
                            : 'Login with PIN'}
                        </Text>
                        {!loading && (
                          <Ionicons
                            name="arrow-forward"
                            size={20}
                            color={COLORS.surface}
                          />
                        )}
                      </TouchableOpacity>
                    </>
                  )}

                  {/* Forgot PIN link */}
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

                  {/* New to TankerSeva? Registration Banner */}
                  {mode === 'SUPPLIER' && authType !== 'REGISTER' && (
                    <Pressable
                      style={styles.newPartnerBox}
                      onPress={() => {
                        setAuthType('REGISTER');
                        setOtpOrPin('');
                      }}
                    >
                      <View style={styles.clipboardIconWrap}>
                        <MaterialCommunityIcons
                          name="clipboard-account-outline"
                          size={30}
                          color={COLORS.navy}
                        />
                        <View style={styles.clipboardCheckBadge}>
                          <Ionicons
                            name="checkmark"
                            size={10}
                            color={COLORS.surface}
                          />
                        </View>
                      </View>

                      <View style={styles.newPartnerCopy}>
                        <Text style={styles.newPartnerTitle}>New to TankerSeva?</Text>
                        <Text style={styles.newPartnerSub}>
                          Register as a supplier partner and start receiving tanker bookings.
                        </Text>
                      </View>

                      <View style={styles.arrowCircle}>
                        <Ionicons
                          name="arrow-forward"
                          size={16}
                          color={COLORS.primary}
                        />
                      </View>
                    </Pressable>
                  )}
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerShell: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
  },
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
    position: 'relative',
    overflow: 'hidden',
  },
  bottomWave: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: 76,
  },
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 68,
  },

  /* Header Brand Lockup */
  topBrandWrap: {
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoMark: {
    width: 42,
    height: 46,
  },
  logoTextCol: {
    alignItems: 'center',
  },
  logoWordmark: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
    lineHeight: 25,
  },
  logoTanker: {
    color: COLORS.primary,
  },
  logoSeva: {
    color: COLORS.teal,
  },
  partnerPill: {
    marginTop: 2,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 2,
    borderRadius: 999,
  },
  partnerPillText: {
    color: COLORS.surface,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
    lineHeight: 15,
  },

  /* Hero Banner */
  heroWrap: {
    width: '100%',
    aspectRatio: 1152 / 268,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },

  /* Content */
  inner: {
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  brand: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.navy,
    textAlign: 'center',
    letterSpacing: -0.6,
  },
  sub: {
    fontSize: 13.5,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 18,
    fontWeight: '500',
  },

  /* Mode Switcher */
  modePill: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginBottom: 16,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 13,
  },
  modeBtnActive: {
    backgroundColor: COLORS.primary,
  },
  modeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.navy,
  },
  modeTextActive: {
    color: COLORS.surface,
  },

  /* Floating Card */
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 4,
  },

  /* Auth Tabs */
  tabRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 14,
  },
  tabOuter: {
    flex: 1,
    alignItems: 'center',
  },
  tabBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: COLORS.background,
  },
  tabBtnActive: {
    backgroundColor: COLORS.sand,
  },
  tabText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.navy,
  },
  tabTextActive: {
    color: COLORS.primary,
  },
  tabUnderline: {
    height: 3,
    width: 36,
    borderRadius: 999,
    marginTop: 5,
    backgroundColor: 'transparent',
  },
  tabUnderlineActive: {
    backgroundColor: COLORS.primary,
  },

  /* Inputs */
  label: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 7,
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
    alignItems: 'center',
  },
  countryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 11,
    height: 46,
    backgroundColor: COLORS.surface,
  },
  countryText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.navy,
  },
  phoneInputBox: {
    flex: 1,
    marginBottom: 0,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    height: 46,
    backgroundColor: COLORS.surface,
    marginBottom: 16,
  },
  secretBox: {
    marginBottom: 18,
  },
  inputIcon: {
    marginRight: 8,
  },
  fieldError: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    color: COLORS.navy,
    paddingVertical: 0,
  },
  eyeBtn: {
    paddingLeft: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Dev OTP hint */
  hintBox: {
    backgroundColor: COLORS.sand,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  hintText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 13,
  },

  /* CTA Button */
  primaryBtn: {
    height: 50,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 3,
  },
  primaryBtnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    color: COLORS.surface,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.1,
  },

  /* Forgot PIN */
  forgotRow: {
    marginTop: 14,
    alignItems: 'center',
  },
  forgotText: {
    fontSize: 13.5,
    color: COLORS.navy,
    fontWeight: '500',
  },
  forgotLink: {
    color: COLORS.primary,
    fontWeight: '800',
  },

  /* New Partner Banner */
  newPartnerBox: {
    marginTop: 16,
    backgroundColor: COLORS.sand,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  clipboardIconWrap: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  clipboardCheckBadge: {
    position: 'absolute',
    right: 1,
    bottom: 2,
    width: 15,
    height: 15,
    borderRadius: 999,
    backgroundColor: COLORS.teal,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.sand,
  },
  newPartnerCopy: {
    flex: 1,
  },
  newPartnerTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  newPartnerSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
    lineHeight: 16.5,
  },
  arrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
});
