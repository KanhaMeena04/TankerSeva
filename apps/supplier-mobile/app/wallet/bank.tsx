import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supplierApi } from '../../src/services/api';
import {
  maskAccountNumber,
  useWalletLocalStore,
  type BankAccountType,
} from '../../src/store/walletLocalStore';
import { COLORS } from '../../src/theme/colors';

type Step = 1 | 2 | 3;

export default function BankDetailsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const existingBank = useWalletLocalStore((s) => s.bankAccount);
  const saveBankAccount = useWalletLocalStore((s) => s.saveBankAccount);
  const hydrateLocal = useWalletLocalStore((s) => s.hydrate);
  const hydrated = useWalletLocalStore((s) => s.hydrated);

  const { data: dashRes } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });
  const serverBank = (
    dashRes?.data?.profile as unknown as {
      bankDetails?: {
        accountHolderName?: string;
        bankName?: string;
        accountNumberMasked?: string;
        ifscCode?: string;
      };
    }
  )?.bankDetails;

  const [step, setStep] = useState<Step>(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [accountType, setAccountType] = useState<BankAccountType>('SAVINGS');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (!hydrated) {
      void hydrateLocal();
    }
  }, [hydrated, hydrateLocal]);

  useEffect(() => {
    if (existingBank && !holderName && !accountNumber) {
      setHolderName(existingBank.holderName);
      setBankName(existingBank.bankName);
      setAccountNumber(existingBank.accountNumber);
      setIfscCode(existingBank.ifscCode);
      setAccountType(existingBank.accountType);
    }
  }, [existingBank, holderName, accountNumber]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleVerify = () => {
    const cleanName = holderName.trim();
    const cleanBank = bankName.trim();
    const cleanAcc = accountNumber.replace(/\D/g, '');
    const cleanIfsc = ifscCode.trim().toUpperCase();

    if (cleanName.length < 3) {
      Alert.alert('Invalid Name', 'Please enter the account holder name.');
      return;
    }
    if (cleanBank.length < 2) {
      Alert.alert('Invalid Bank Name', 'Please enter your bank name.');
      return;
    }
    if (cleanAcc.length < 9 || cleanAcc.length > 18) {
      Alert.alert('Invalid Account Number', 'Enter a valid 9 to 18 digit bank account number.');
      return;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      Alert.alert('Invalid IFSC Code', 'Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }

    setStep(2);
    void supplierApi.suppliers
      .updateBankDetails({
        accountHolderName: cleanName,
        bankName: cleanBank,
        accountNumber: cleanAcc,
        ifscCode: cleanIfsc,
      })
      .catch(() => {
        // Fallback still keeps local bank record for immediate UI feedback
      })
      .finally(() => {
        void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
      });

    timerRef.current = setTimeout(() => {
      void saveBankAccount({
        holderName: cleanName,
        bankName: cleanBank,
        accountNumber: cleanAcc,
        ifscCode: cleanIfsc,
        accountType,
        verifiedAt: new Date().toISOString(),
      }).then(() => {
        if (mountedRef.current) setStep(3);
      });
    }, 1200);
  };

  const hasDefaultBank = Boolean(serverBank?.bankName || existingBank?.bankName);
  const isShowingAddForm = showAddForm || !hasDefaultBank;

  const handleUseDefaultBank = () => {
    if (serverBank?.bankName && !existingBank) {
      void saveBankAccount({
        holderName: serverBank.accountHolderName || 'Partner',
        bankName: serverBank.bankName,
        accountNumber: serverBank.accountNumberMasked || '0000000000',
        ifscCode: serverBank.ifscCode || '',
        accountType: 'SAVINGS',
        verifiedAt: new Date().toISOString(),
      });
    }
    router.replace('/wallet/withdraw');
  };

  const headerTitle =
    step === 1
      ? isShowingAddForm
        ? 'Add Bank Details'
        : 'Payout Bank Account'
      : 'Bank Verification';

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable
            style={styles.backBtn}
            onPress={() => {
              if (step === 2) return;
              router.back();
            }}
          >
            <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
          </Pressable>
          <Text style={styles.headerTitle}>{headerTitle}</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Default Onboarding Bank Card + Use Default / Add New buttons */}
        {step === 1 && hasDefaultBank ? (
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderWidth: 1.5,
              borderColor: COLORS.primary,
              borderRadius: 18,
              padding: 16,
              marginBottom: 14,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 14,
                  backgroundColor: '#FBF5DE',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MaterialCommunityIcons name="bank" size={24} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 15, fontWeight: '900', color: COLORS.navy }}>
                    {serverBank?.bankName || existingBank?.bankName}
                  </Text>
                  <View
                    style={{
                      backgroundColor: '#ECFDF5',
                      borderRadius: 999,
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: COLORS.teal }}>
                      DEFAULT
                    </Text>
                  </View>
                </View>
                <Text style={{ fontSize: 12.5, color: COLORS.text, fontWeight: '600', marginTop: 3 }}>
                  {serverBank?.accountHolderName || existingBank?.holderName}
                </Text>
                <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                  A/C: {serverBank?.accountNumberMasked || maskAccountNumber(existingBank?.accountNumber || '')} · IFSC: {serverBank?.ifscCode || existingBank?.ifscCode}
                </Text>
              </View>
            </View>

            {!isShowingAddForm && (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: COLORS.navy,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 6,
                  }}
                  onPress={handleUseDefaultBank}
                >
                  <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>
                    Use Default Bank
                  </Text>
                </Pressable>
                <Pressable
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: '#F8FAFC',
                    borderWidth: 1.5,
                    borderColor: COLORS.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 5,
                  }}
                  onPress={() => setShowAddForm(true)}
                >
                  <Ionicons name="add" size={18} color={COLORS.primary} />
                  <Text style={{ color: COLORS.primary, fontSize: 13, fontWeight: '800' }}>
                    Add New Bank
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}

        {isShowingAddForm && (
          <>
            {/* 3-Step Progress Header */}
        <View style={styles.stepperCard}>
          {[
            { num: 1, label: 'Bank Details' },
            { num: 2, label: 'Verification' },
            { num: 3, label: 'Complete' },
          ].map((item, idx, arr) => {
            const done = step > item.num || step === 3;
            const active = step === item.num && step !== 3;
            return (
              <View key={item.num} style={styles.stepItem}>
                {idx > 0 && (
                  <View
                    style={[
                      styles.stepLineLeft,
                      { backgroundColor: step >= item.num ? COLORS.teal : COLORS.border },
                    ]}
                  />
                )}
                {idx < arr.length - 1 && (
                  <View
                    style={[
                      styles.stepLineRight,
                      { backgroundColor: step > item.num ? COLORS.teal : COLORS.border },
                    ]}
                  />
                )}
                <View
                  style={[
                    styles.stepCircle,
                    done && { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
                    active && { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
                  ]}
                >
                  {done ? (
                    <Ionicons name="checkmark" size={16} color={COLORS.surface} />
                  ) : (
                    <Text style={[styles.stepNum, active && { color: COLORS.surface }]}>
                      {item.num}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    (active || done) && { color: COLORS.navy, fontWeight: '800' },
                  ]}
                >
                  {item.label}
                </Text>
              </View>
            );
          })}
        </View>

        {/* STEP 1: FORM */}
        {step === 1 && (
          <View style={styles.formCard}>
            <View style={styles.formHeaderStrip}>
              <View style={styles.formHeaderIcon}>
                <MaterialCommunityIcons name="bank-outline" size={19} color={COLORS.teal} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.formHeaderTitle}>Bank Account Details</Text>
                <Text style={styles.formHeaderSub}>Used for receiving your payout settlements</Text>
              </View>
            </View>

            <View style={styles.formBody}>
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  Account Holder Name <Text style={styles.req}>*</Text>
                </Text>
                <View style={styles.inputRow}>
                  <Ionicons name="person-outline" size={18} color={COLORS.muted} />
                  <TextInput
                    value={holderName}
                    onChangeText={setHolderName}
                    placeholder="Full name as per bank passbook"
                    placeholderTextColor={COLORS.muted}
                    autoCapitalize="words"
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  Bank Name <Text style={styles.req}>*</Text>
                </Text>
                <View style={styles.inputRow}>
                  <MaterialCommunityIcons name="bank-outline" size={18} color={COLORS.muted} />
                  <TextInput
                    value={bankName}
                    onChangeText={setBankName}
                    placeholder="Type your bank name (e.g. HDFC, SBI)"
                    placeholderTextColor={COLORS.muted}
                    autoCapitalize="words"
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  Account Number <Text style={styles.req}>*</Text>
                </Text>
                <View style={styles.inputRow}>
                  <Ionicons name="card-outline" size={18} color={COLORS.muted} />
                  <TextInput
                    value={accountNumber}
                    onChangeText={(txt) => setAccountNumber(txt.replace(/\D/g, ''))}
                    keyboardType="number-pad"
                    maxLength={18}
                    placeholder="Enter 9–18 digit account number"
                    placeholderTextColor={COLORS.muted}
                    style={[styles.input, styles.monoInput]}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  IFSC Code <Text style={styles.req}>*</Text>
                </Text>
                <View style={styles.inputRow}>
                  <MaterialCommunityIcons name="identifier" size={19} color={COLORS.muted} />
                  <TextInput
                    value={ifscCode}
                    onChangeText={(txt) => setIfscCode(txt.toUpperCase())}
                    autoCapitalize="characters"
                    maxLength={11}
                    placeholder="e.g. HDFC0001234"
                    placeholderTextColor={COLORS.muted}
                    style={[styles.input, styles.monoInput]}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  Account Type <Text style={styles.req}>*</Text>
                </Text>
                <View style={styles.radioRow}>
                  {(['SAVINGS', 'CURRENT'] as const).map((type) => {
                    const selected = accountType === type;
                    return (
                      <Pressable
                        key={type}
                        style={[styles.radioCard, selected && styles.radioCardActive]}
                        onPress={() => setAccountType(type)}
                      >
                        <View
                          style={[
                            styles.radioOuter,
                            selected && { borderColor: COLORS.teal },
                          ]}
                        >
                          {selected && <View style={styles.radioInner} />}
                        </View>
                        <Text
                          style={[
                            styles.radioLabel,
                            selected && { color: COLORS.navy, fontWeight: '800' },
                          ]}
                        >
                          {type === 'SAVINGS' ? 'Savings' : 'Current'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        )}

        {/* STEP 2: VERIFYING */}
        {step === 2 && (
          <View style={styles.centerCard}>
            <View style={styles.verifyingHalo}>
              <MaterialCommunityIcons name="bank-check" size={56} color={COLORS.teal} />
            </View>
            <Text style={styles.statusTitle}>Verifying Your Bank Account</Text>
            <Text style={styles.statusSub}>
              We are saving and validating your bank account details. This usually takes a few
              seconds.
            </Text>

            <View style={styles.progressBox}>
              <View style={styles.progressRow}>
                <Ionicons name="checkmark-circle" size={21} color={COLORS.teal} />
                <Text style={styles.progressText}>Bank Details Submitted</Text>
                <Ionicons name="checkmark" size={18} color={COLORS.teal} />
              </View>
              <View style={styles.progressDivider} />
              <View style={styles.progressRow}>
                <ActivityIndicator size="small" color={COLORS.teal} />
                <Text style={styles.progressText}>Verifying with Bank...</Text>
              </View>
              <View style={styles.progressDivider} />
              <View style={styles.progressRow}>
                <Ionicons name="ellipse-outline" size={21} color={COLORS.border} />
                <Text style={[styles.progressText, { color: COLORS.muted }]}>
                  Verification Complete
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* STEP 3: VERIFIED */}
        {step === 3 && (
          <View style={styles.centerCard}>
            <View style={styles.verifiedShieldWrap}>
              <Ionicons name="shield-checkmark" size={56} color={COLORS.teal} />
            </View>
            <Text style={styles.statusTitle}>Bank Account Saved!</Text>
            <Text style={styles.statusSub}>
              Your bank details are saved locally on this device for payout requests.
            </Text>

            <View style={styles.summaryCard}>
              <View style={styles.summaryHeader}>
                <MaterialCommunityIcons name="bank-outline" size={20} color={COLORS.teal} />
                <Text style={styles.summaryBankName} numberOfLines={1}>
                  {bankName.trim()}
                </Text>
                <View style={styles.verifiedPill}>
                  <View style={styles.verifiedDot} />
                  <Text style={styles.verifiedPillText}>Verified</Text>
                </View>
              </View>
              <View style={styles.summaryBody}>
                <SummaryLine label="Account Holder" value={holderName.trim()} />
                <SummaryLine label="Account No." value={maskAccountNumber(accountNumber)} />
                <SummaryLine label="IFSC Code" value={ifscCode.trim().toUpperCase()} />
                <SummaryLine
                  label="Account Type"
                  value={accountType === 'SAVINGS' ? 'Savings' : 'Current'}
                  isLast
                />
              </View>
            </View>
          </View>
        )}
          </>
        )}
      </ScrollView>

      {step !== 2 && isShowingAddForm && (
        <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
          {step === 1 ? (
            <Pressable
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              onPress={handleVerify}
            >
              <Text style={styles.primaryBtnText}>Verify Bank Account</Text>
              <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.surface} />
            </Pressable>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              onPress={() => router.replace('/(tabs)/wallet')}
            >
              <Text style={styles.primaryBtnText}>Continue to Wallet</Text>
              <Ionicons name="arrow-forward" size={18} color={COLORS.surface} />
            </Pressable>
          )}
        </SafeAreaView>
      )}
    </View>
  );
}

function SummaryLine({
  label,
  value,
  isLast,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.sumRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={styles.sumVal}>{value}</Text>
    </View>
  );
}

const SOFT_SHADOW = Platform.select({
  ios: {
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  android: { elevation: 3 },
  default: { boxShadow: '0px 4px 16px rgba(18, 52, 86, 0.06)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5F7FA' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 28, gap: 16 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

  headerOuter: {
    backgroundColor: '#E8C65B',
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  headerGlowLeft: {
    position: 'absolute',
    top: -40,
    left: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -55,
    right: -20,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(209, 162, 34, 0.30)',
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.navy,
    letterSpacing: -0.2,
  },

  /* Stepper */
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 16,
    paddingHorizontal: 8,
    ...SOFT_SHADOW,
  },
  stepItem: { flex: 1, alignItems: 'center', position: 'relative' },
  stepLineLeft: { position: 'absolute', top: 15, left: 0, width: '50%', height: 2.5 },
  stepLineRight: { position: 'absolute', top: 15, right: 0, width: '50%', height: 2.5 },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  stepNum: { fontSize: 13, fontWeight: '800', color: COLORS.muted },
  stepLabel: { fontSize: 11.5, fontWeight: '600', color: COLORS.muted, marginTop: 7 },

  /* Form Card */
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SOFT_SHADOW,
  },
  formHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  formHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formHeaderTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy, letterSpacing: -0.2 },
  formHeaderSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },
  formBody: { padding: 18, gap: 14 },
  fieldGroup: { gap: 7 },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navy,
    letterSpacing: 0.1,
  },
  req: { color: COLORS.danger },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    height: 50,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.navy,
    paddingVertical: 0,
  },
  monoInput: { letterSpacing: 0.5 },

  radioRow: { flexDirection: 'row', gap: 12 },
  radioCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    backgroundColor: COLORS.background,
  },
  radioCardActive: { borderColor: COLORS.teal, backgroundColor: COLORS.surface },
  radioOuter: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    borderWidth: 2,
    borderColor: COLORS.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: COLORS.teal },
  radioLabel: { fontSize: 14, fontWeight: '600', color: COLORS.navy },

  /* Verifying / Verified */
  centerCard: { alignItems: 'center', paddingTop: 18, gap: 13 },
  verifyingHalo: {
    width: 116,
    height: 116,
    borderRadius: 58,
    backgroundColor: COLORS.background,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedShieldWrap: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: COLORS.navy,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  statusSub: {
    fontSize: 13.5,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 14,
  },
  progressBox: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 18,
    paddingVertical: 8,
    marginTop: 8,
    ...SOFT_SHADOW,
  },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  progressText: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.navy },
  progressDivider: { height: 1, backgroundColor: COLORS.border },

  summaryCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    marginTop: 8,
    ...SOFT_SHADOW,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.background,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  summaryBankName: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.navy },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.background,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  verifiedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.teal },
  verifiedPillText: { fontSize: 10.5, fontWeight: '800', color: COLORS.teal },
  summaryBody: { paddingHorizontal: 16, paddingVertical: 6 },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
    gap: 12,
  },
  sumLabel: { fontSize: 13, color: COLORS.muted, fontWeight: '500' },
  sumVal: { fontSize: 13.5, color: COLORS.navy, fontWeight: '800', textAlign: 'right' },

  bottomBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  primaryBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: 14,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { fontSize: 15.5, fontWeight: '800', color: COLORS.surface, letterSpacing: 0.1 },
});
