import { useState } from 'react';
import { useRouter } from 'expo-router';
import {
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
  const [screenMode, setScreenMode] = useState<'LOGIN' | 'RESET_PIN'>('LOGIN');

  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Reset PIN state
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [devHint, setDevHint] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const pageWidth = Platform.OS === 'web' ? Math.min(windowWidth, 430) : windowWidth;
  const targetRole = mode === 'DRIVER' ? USER_ROLES.DRIVER : USER_ROLES.SUPPLIER_OWNER;

  const cleanDigits = mobile.replace(/\D/g, '').slice(-10);
  const formatMobile = (raw: string) => `+91${raw.replace(/\D/g, '').slice(-10)}`;

  const switchToReset = () => {
    setScreenMode('RESET_PIN');
    setOtpSent(false);
    setOtp('');
    setNewPin('');
    setConfirmNewPin('');
    setDevHint(null);
    setFormError(null);
  };

  const switchToLogin = () => {
    setScreenMode('LOGIN');
    setOtpSent(false);
    setOtp('');
    setNewPin('');
    setConfirmNewPin('');
    setDevHint(null);
    setFormError(null);
  };

  const handlePinLogin = async () => {
    setFormError(null);
    if (cleanDigits.length !== 10) {
      setFormError('Enter a valid 10-digit registered mobile number.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setFormError('Enter your 4-digit numeric login PIN.');
      return;
    }

    setLoading(true);
    try {
      const res = await supplierApi.auth.pinLogin({
        mobile: formatMobile(mobile),
        pin,
        role: targetRole,
      });
      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      if (res.data.user.role === USER_ROLES.DRIVER) {
        router.replace('/driver-mode');
      } else {
        router.replace('/(tabs)/dashboard');
      }
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Invalid mobile number or PIN.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetOtp = async () => {
    setFormError(null);
    if (cleanDigits.length !== 10) {
      setFormError('Enter a valid 10-digit registered mobile number.');
      return;
    }

    setLoading(true);
    try {
      const res = await supplierApi.auth.requestOtp({
        mobile: formatMobile(mobile),
        role: targetRole,
        purpose: 'PASSWORD_RESET',
      });
      setDevHint(res.data.devOtp ?? null);
      setOtpSent(true);
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Failed to send OTP. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPinSubmit = async () => {
    setFormError(null);
    if (!/^\d{6}$/.test(otp)) {
      setFormError('Enter the 6-digit OTP sent to your mobile number.');
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setFormError('New login PIN must be exactly 4 digits.');
      return;
    }
    if (newPin !== confirmNewPin) {
      setFormError('New PIN and confirm PIN do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await supplierApi.auth.resetPinWithOtp({
        mobile: formatMobile(mobile),
        otp,
        role: targetRole,
        newPin,
      });
      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      if (res.data.user.role === USER_ROLES.DRIVER) {
        router.replace('/driver-mode');
      } else {
        router.replace('/(tabs)/dashboard');
      }
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Failed to reset PIN. Check your OTP.'
      );
    } finally {
      setLoading(false);
    }
  };

  const resetPinsMatch =
    /^\d{4}$/.test(newPin) && confirmNewPin.length > 0 && newPin === confirmNewPin;

  return (
    <View style={styles.outerShell}>
      <StatusBar style="dark" />
      <View style={[styles.screen, { width: pageWidth }]}>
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
              {/* Top Brand Logo */}
              <View style={styles.topBrandWrap}>
                <Image
                  source={require('../../assets/logo.png')}
                  style={{ width: 190, height: 64 }}
                  resizeMode="contain"
                />
              </View>

              {/* Hero Banner */}
              <View style={styles.heroWrap}>
                <Image
                  source={require('../../assets/login-hero-banner.jpg')}
                  style={styles.heroImage}
                  resizeMode="cover"
                />
              </View>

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
                          setFormError(null);
                          setOtpSent(false);
                          setOtp('');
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

                {/* Floating Card */}
                <View style={styles.card}>
                  {screenMode === 'LOGIN' ? (
                    <>
                      <Text style={styles.label}>Registered Mobile Number</Text>
                      <View style={styles.phoneRow}>
                        <View style={styles.countryBox}>
                          <Text style={styles.countryText}>+91</Text>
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
                              setMobile(t.replace(/\D/g, '').slice(0, 10));
                              if (formError) setFormError(null);
                            }}
                            keyboardType="number-pad"
                            placeholder="Enter 10-digit mobile number"
                            placeholderTextColor={COLORS.muted}
                            maxLength={10}
                          />
                        </View>
                      </View>

                      <Text style={styles.label}>4-Digit Login PIN</Text>
                      <View style={styles.inputBox}>
                        <Ionicons
                          name="lock-closed-outline"
                          size={18}
                          color={COLORS.muted}
                          style={styles.inputIcon}
                        />
                        <TextInput
                          style={styles.textInput}
                          value={pin}
                          onChangeText={(t) => {
                            setPin(t.replace(/\D/g, '').slice(0, 4));
                            if (formError) setFormError(null);
                          }}
                          secureTextEntry={!showPin}
                          keyboardType="number-pad"
                          maxLength={4}
                          placeholder="Enter 4-digit PIN"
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

                      {formError ? (
                        <View style={styles.errorBox}>
                          <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                          <Text style={styles.errorText}>{formError}</Text>
                        </View>
                      ) : null}

                      <TouchableOpacity
                        style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
                        onPress={handlePinLogin}
                        disabled={loading}
                        activeOpacity={0.88}
                      >
                        <Text style={styles.primaryBtnText}>
                          {loading ? 'Logging in...' : 'Login with PIN'}
                        </Text>
                        {!loading && (
                          <Ionicons name="arrow-forward" size={20} color={COLORS.surface} />
                        )}
                      </TouchableOpacity>

                      <Pressable style={styles.forgotRow} onPress={switchToReset}>
                        <Text style={styles.forgotText}>
                          Forgot PIN? <Text style={styles.forgotLink}>Reset with OTP</Text>
                        </Text>
                      </Pressable>

                      {/* New to TankerSeva -> Role selection & Onboarding */}
                      {mode === 'SUPPLIER' && (
                        <Pressable
                          style={styles.newPartnerBox}
                          onPress={() => router.replace('/(auth)/onboarding')}
                        >
                          <View style={styles.clipboardIconWrap}>
                            <MaterialCommunityIcons
                              name="clipboard-account-outline"
                              size={28}
                              color={COLORS.navy}
                            />
                            <View style={styles.clipboardCheckBadge}>
                              <Ionicons name="checkmark" size={10} color={COLORS.surface} />
                            </View>
                          </View>

                          <View style={styles.newPartnerCopy}>
                            <Text style={styles.newPartnerTitle}>New to TankerSeva?</Text>
                            <Text style={styles.newPartnerSub}>
                              Register as a supplier partner and start receiving tanker bookings.
                            </Text>
                          </View>

                          <View style={styles.arrowCircle}>
                            <Ionicons name="arrow-forward" size={16} color={COLORS.primary} />
                          </View>
                        </Pressable>
                      )}
                    </>
                  ) : (
                    <>
                      <View style={styles.resetHeader}>
                        <View style={styles.resetIconCircle}>
                          <Ionicons name="key-outline" size={22} color={COLORS.primary} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.resetTitle}>Reset 4-Digit PIN</Text>
                          <Text style={styles.resetSub}>
                            {otpSent
                              ? `Enter the 6-digit OTP sent to ${formatMobile(mobile)}`
                              : 'Enter your registered mobile number to receive an OTP.'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.label}>Registered Mobile Number</Text>
                      <View style={styles.phoneRow}>
                        <View style={styles.countryBox}>
                          <Text style={styles.countryText}>+91</Text>
                        </View>
                        <View style={[styles.inputBox, styles.phoneInputBox, otpSent && { backgroundColor: COLORS.background }]}>
                          <Ionicons
                            name="call-outline"
                            size={18}
                            color={COLORS.muted}
                            style={styles.inputIcon}
                          />
                          <TextInput
                            style={styles.textInput}
                            value={mobile}
                            editable={!otpSent}
                            onChangeText={(t) => {
                              setMobile(t.replace(/\D/g, '').slice(0, 10));
                              if (formError) setFormError(null);
                            }}
                            keyboardType="number-pad"
                            placeholder="Enter 10-digit mobile number"
                            placeholderTextColor={COLORS.muted}
                            maxLength={10}
                          />
                          {otpSent ? (
                            <Pressable onPress={() => setOtpSent(false)}>
                              <Text style={styles.changeText}>Change</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>

                      {!otpSent ? (
                        <>
                          {formError ? (
                            <View style={styles.errorBox}>
                              <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                              <Text style={styles.errorText}>{formError}</Text>
                            </View>
                          ) : null}

                          <TouchableOpacity
                            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
                            onPress={handleRequestResetOtp}
                            disabled={loading}
                            activeOpacity={0.88}
                          >
                            <Text style={styles.primaryBtnText}>
                              {loading ? 'Sending OTP...' : 'Send Reset OTP'}
                            </Text>
                            {!loading && (
                              <Ionicons name="arrow-forward" size={20} color={COLORS.surface} />
                            )}
                          </TouchableOpacity>
                        </>
                      ) : (
                        <>
                          {devHint ? (
                            <View style={styles.hintBox}>
                              <Text style={styles.hintText}>Dev OTP: {devHint}</Text>
                            </View>
                          ) : null}

                          <Text style={styles.label}>6-Digit OTP</Text>
                          <View style={styles.inputBox}>
                            <Ionicons
                              name="shield-checkmark-outline"
                              size={18}
                              color={COLORS.muted}
                              style={styles.inputIcon}
                            />
                            <TextInput
                              style={styles.textInput}
                              value={otp}
                              onChangeText={(t) => {
                                setOtp(t.replace(/\D/g, '').slice(0, 6));
                                if (formError) setFormError(null);
                              }}
                              keyboardType="number-pad"
                              maxLength={6}
                              placeholder="Enter 6-digit OTP"
                              placeholderTextColor={COLORS.muted}
                            />
                          </View>

                          <Text style={styles.label}>New 4-Digit PIN</Text>
                          <View style={styles.inputBox}>
                            <Ionicons
                              name="lock-closed-outline"
                              size={18}
                              color={COLORS.muted}
                              style={styles.inputIcon}
                            />
                            <TextInput
                              style={styles.textInput}
                              value={newPin}
                              onChangeText={(t) => {
                                setNewPin(t.replace(/\D/g, '').slice(0, 4));
                                if (formError) setFormError(null);
                              }}
                              secureTextEntry={!showNewPin}
                              keyboardType="number-pad"
                              maxLength={4}
                              placeholder="Enter new 4-digit PIN"
                              placeholderTextColor={COLORS.muted}
                            />
                            <Pressable
                              onPress={() => setShowNewPin((v) => !v)}
                              hitSlop={10}
                              style={styles.eyeBtn}
                            >
                              <Ionicons
                                name={showNewPin ? 'eye-outline' : 'eye-off-outline'}
                                size={20}
                                color={COLORS.muted}
                              />
                            </Pressable>
                          </View>

                          <Text style={styles.label}>Confirm New 4-Digit PIN</Text>
                          <View
                            style={[
                              styles.inputBox,
                              confirmNewPin.length > 0 && {
                                borderColor: resetPinsMatch ? COLORS.teal : COLORS.danger,
                              },
                            ]}
                          >
                            <Ionicons
                              name="lock-closed-outline"
                              size={18}
                              color={COLORS.muted}
                              style={styles.inputIcon}
                            />
                            <TextInput
                              style={styles.textInput}
                              value={confirmNewPin}
                              onChangeText={(t) => {
                                setConfirmNewPin(t.replace(/\D/g, '').slice(0, 4));
                                if (formError) setFormError(null);
                              }}
                              secureTextEntry={!showNewPin}
                              keyboardType="number-pad"
                              maxLength={4}
                              placeholder="Re-enter 4-digit PIN"
                              placeholderTextColor={COLORS.muted}
                            />
                            {confirmNewPin.length > 0 ? (
                              <Ionicons
                                name={resetPinsMatch ? 'checkmark-circle' : 'alert-circle'}
                                size={19}
                                color={resetPinsMatch ? COLORS.teal : COLORS.danger}
                              />
                            ) : null}
                          </View>

                          {formError ? (
                            <View style={styles.errorBox}>
                              <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
                              <Text style={styles.errorText}>{formError}</Text>
                            </View>
                          ) : null}

                          <TouchableOpacity
                            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
                            onPress={handleResetPinSubmit}
                            disabled={loading}
                            activeOpacity={0.88}
                          >
                            <Text style={styles.primaryBtnText}>
                              {loading ? 'Updating PIN...' : 'Reset PIN & Login'}
                            </Text>
                            {!loading && (
                              <Ionicons name="arrow-forward" size={20} color={COLORS.surface} />
                            )}
                          </TouchableOpacity>
                        </>
                      )}

                      <Pressable style={styles.backToLoginRow} onPress={switchToLogin}>
                        <Ionicons name="arrow-back" size={16} color={COLORS.primary} />
                        <Text style={styles.backToLoginText}>Back to Login</Text>
                      </Pressable>
                    </>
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
    backgroundColor: '#F5F7FA',
    alignItems: 'center',
  },
  screen: {
    flex: 1,
    backgroundColor: '#F5F7FA',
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
  topBrandWrap: {
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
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
  inner: {
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  brand: {
    fontSize: 27,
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
  modePill: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C9DFEE',
    overflow: 'hidden',
    marginBottom: 16,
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 18,
    borderWidth: 1,
    borderColor: '#C2DDF0',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 6,
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    alignItems: 'center',
  },
  countryBox: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#C9DFEE',
    borderRadius: 11,
    paddingHorizontal: 13,
    height: 46,
    backgroundColor: '#EDF6FD',
  },
  countryText: {
    fontSize: 14.5,
    fontWeight: '800',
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
    borderColor: '#C9DFEE',
    borderRadius: 11,
    paddingHorizontal: 12,
    height: 46,
    backgroundColor: COLORS.surface,
    marginBottom: 14,
  },
  inputIcon: {
    marginRight: 8,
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
  changeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
    paddingLeft: 8,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#B91C1C',
  },
  hintBox: {
    backgroundColor: '#E6F8F6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#9FE0DA',
  },
  hintText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.teal,
    textAlign: 'center',
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 3,
  },
  primaryBtnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: COLORS.surface,
    fontSize: 15.5,
    fontWeight: '800',
  },
  forgotRow: {
    alignSelf: 'center',
    paddingVertical: 12,
  },
  forgotText: {
    fontSize: 13.5,
    color: COLORS.muted,
    fontWeight: '500',
  },
  forgotLink: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  newPartnerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EDF6FD',
    borderWidth: 1,
    borderColor: '#C9DFEE',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 13,
    marginTop: 4,
  },
  clipboardIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  clipboardCheckBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newPartnerCopy: {
    flex: 1,
  },
  newPartnerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.navy,
  },
  newPartnerSub: {
    fontSize: 11.5,
    color: COLORS.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  arrowCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  resetIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EDF6FD',
    borderWidth: 1,
    borderColor: '#C9DFEE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.navy,
  },
  resetSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  backToLoginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 14,
    paddingBottom: 2,
  },
  backToLoginText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
