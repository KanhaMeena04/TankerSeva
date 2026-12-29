import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@tankerseva/api-client';
import { customerApi } from '../services/api';
import { useCustomerAuthStore } from '../store/authStore';

interface CustomerLoginSheetProps {
  visible: boolean;
  onClose: () => void;
  onAuthenticated?: () => void;
  title?: string;
  subtitle?: string;
}

export function CustomerLoginSheet({
  visible,
  onClose,
  onAuthenticated,
  title = 'Login to Continue',
  subtitle = 'Verify your mobile number with OTP to complete bookings & subscriptions.',
}: CustomerLoginSheetProps) {
  const setSession = useCustomerAuthStore((s) => s.setSession);
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && Platform.OS === 'web') {
      const doc = (globalThis as { document?: { activeElement?: { blur?: () => void } } }).document;
      doc?.activeElement?.blur?.();
    }
    if (!visible) {
      setOtp('');
      setOtpSent(false);
      setDevHint(null);
      setError(null);
    }
  }, [visible]);

  const cleanDigits = mobile.replace(/\D/g, '').slice(-10);
  const formattedMobile = `+91${cleanDigits}`;

  const handleRequestOtp = async () => {
    setError(null);
    if (cleanDigits.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setLoading(true);
    try {
      const res = await customerApi.auth.requestOtp({
        mobile: formattedMobile,
        role: 'CUSTOMER',
        purpose: 'LOGIN',
      });
      setDevHint(res.data.devOtp ?? null);
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit OTP sent to your mobile.');
      return;
    }
    setLoading(true);
    try {
      const res = await customerApi.auth.verifyOtp({
        mobile: formattedMobile,
        otp: otp.trim(),
        role: 'CUSTOMER',
        name: name.trim() || undefined,
        ...(referralCode.trim() ? { referralCode: referralCode.trim().toUpperCase() } : {}),
      } as Parameters<typeof customerApi.auth.verifyOtp>[0]);
      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);
      queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile'] });
      queryClient.invalidateQueries({ queryKey: ['mobile-customer-profile-wallet'] });
      onClose();
      onAuthenticated?.();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1, backgroundColor: '#F5F7FA' }}
      >
        {/* Gold Top Header matching App Theme */}
        <View
          style={{
            backgroundColor: '#E8C65B',
            paddingTop: 48,
            paddingBottom: 16,
            paddingHorizontal: 16,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.title}>{title}</Text>
            <Text style={[styles.sub, { color: '#334155' }]}>{subtitle}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color="#123456" />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.overlayScroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.sheet}>
            <View style={[styles.body, { paddingBottom: 24 }]}>
              <Text style={styles.label}>Full Name (for new users)</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Enter your name"
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.label}>Referral Code (Optional)</Text>
              <TextInput
                style={styles.input}
                value={referralCode}
                editable={!otpSent}
                onChangeText={(t) => setReferralCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14))}
                placeholder="Enter friend's referral code (e.g. TSC...)"
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
              />

              <Text style={styles.label}>Mobile Number *</Text>
              <View style={styles.phoneRow}>
                <View style={styles.ccBox}>
                  <Text style={styles.ccText}>+91</Text>
                </View>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  value={mobile}
                  editable={!otpSent}
                  onChangeText={(t) => {
                    setMobile(t.replace(/\D/g, '').slice(0, 10));
                    if (error) setError(null);
                  }}
                  keyboardType="number-pad"
                  maxLength={10}
                  placeholder="Enter 10-digit mobile number"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {otpSent ? (
                <>
                  {devHint ? (
                    <View style={styles.hintBox}>
                      <Text style={styles.hintText}>Dev OTP: {devHint}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.label}>6-Digit OTP *</Text>
                  <TextInput
                    style={styles.input}
                    value={otp}
                    onChangeText={(t) => {
                      setOtp(t.replace(/\D/g, '').slice(0, 6));
                      if (error) setError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    placeholderTextColor="#94A3B8"
                  />
                </>
              ) : null}

              {error ? (
                <View style={styles.errBox}>
                  <Ionicons name="alert-circle" size={16} color="#DC2626" />
                  <Text style={styles.errText}>{error}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.btn, loading && { opacity: 0.6 }]}
                disabled={loading}
                onPress={otpSent ? handleVerifyOtp : handleRequestOtp}
                activeOpacity={0.88}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.btnText}>
                      {otpSent ? 'Verify OTP & Continue' : 'Send OTP'}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlayScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingTop: 6,
    paddingBottom: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: { fontSize: 18, fontWeight: '800', color: '#123456' },
  sub: { fontSize: 12.5, color: '#64748B', marginTop: 2, lineHeight: 17 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: 18, paddingTop: 14 },
  label: { fontSize: 12.5, fontWeight: '700', color: '#123456', marginBottom: 6 },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 13,
    fontSize: 14,
    color: '#123456',
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
  },
  phoneRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  ccBox: {
    height: 46,
    paddingHorizontal: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ccText: { fontSize: 14, fontWeight: '800', color: '#123456' },
  hintBox: {
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
    padding: 9,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  hintText: { fontSize: 12.5, fontWeight: '700', color: '#059669', textAlign: 'center' },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#B91C1C' },
  btn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: '#123456',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
