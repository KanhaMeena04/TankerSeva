import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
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
} from '../../src/store/walletLocalStore';
import { COLORS } from '../../src/theme/colors';
import { formatInr } from '../../src/utils/walletUi';

const PRESETS_INR = [1000, 5000, 10000, 25000];

export default function WithdrawAmountScreen() {
  const router = useRouter();
  const [amountInput, setAmountInput] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const bankAccount = useWalletLocalStore((s) => s.bankAccount);
  const addWithdrawalRequest = useWalletLocalStore((s) => s.addWithdrawalRequest);
  const hydrateLocal = useWalletLocalStore((s) => s.hydrate);
  const hydrated = useWalletLocalStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) void hydrateLocal();
  }, [hydrated, hydrateLocal]);

  const { data: walletRes } = useQuery({
    queryKey: ['sup-wallet'],
    queryFn: () => supplierApi.suppliers.getWallet(),
  });

  const availableMinor = walletRes?.data.account.availableBalanceMinor ?? 0;
  const parsedMajor = Number(amountInput.replace(/[^0-9.]/g, ''));
  const requestedMinor = Number.isFinite(parsedMajor) ? Math.round(parsedMajor * 100) : 0;

  const handleSubmit = async () => {
    if (!bankAccount) {
      Alert.alert(
        'Bank Account Required',
        'Please add and verify your bank account before requesting a withdrawal.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Add Bank', onPress: () => router.push('/wallet/bank') },
        ]
      );
      return;
    }
    if (requestedMinor <= 0) {
      Alert.alert('Invalid Amount', 'Enter a valid withdrawal amount.');
      return;
    }
    if (requestedMinor > availableMinor) {
      Alert.alert(
        'Insufficient Balance',
        `You can withdraw up to ${formatInr(availableMinor)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const req = await addWithdrawalRequest(requestedMinor, bankAccount);
      Alert.alert(
        'Withdrawal Request Queued',
        `Request ${req.id} for ${formatInr(requestedMinor)} to ${bankAccount.bankName} (****${req.accountLast4}) has been saved locally. Daily bank payouts run automatically via TankerSeva settlements.`,
        [
          {
            text: 'View Transactions',
            onPress: () => router.replace('/wallet/transactions'),
          },
          {
            text: 'Back to Wallet',
            onPress: () => router.back(),
          },
        ]
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
          </Pressable>
          <Text style={styles.headerTitle}>Withdraw Amount</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Available Balance Banner */}
        <View style={styles.balanceCard}>
          <View style={styles.balanceIconWrap}>
            <Ionicons name="wallet-outline" size={26} color={COLORS.teal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.balanceLabel}>Available Balance</Text>
            <Text style={styles.balanceAmount} numberOfLines={1} adjustsFontSizeToFit>
              {formatInr(availableMinor)}
            </Text>
            <Text style={styles.balanceHint}>
              Eligible for direct bank payout
            </Text>
          </View>
        </View>

        {/* Enter Withdrawal Amount */}
        <View style={styles.sectionCard}>
          <Text style={styles.fieldLabel}>Enter Withdrawal Amount</Text>
          <View style={[styles.amountInputWrap, inputFocused && styles.amountInputFocused]}>
            <Text style={styles.rupeePrefix}>₹</Text>
            <TextInput
              value={amountInput}
              onChangeText={(txt) => setAmountInput(txt.replace(/[^0-9.]/g, ''))}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={COLORS.muted}
              style={styles.amountInput}
            />
            {amountInput.length > 0 && (
              <Pressable onPress={() => setAmountInput('')} hitSlop={8}>
                <Ionicons name="close-circle" size={20} color={COLORS.muted} />
              </Pressable>
            )}
          </View>

          <View style={styles.presetRow}>
            {PRESETS_INR.map((amt) => {
              const selected = parsedMajor === amt;
              return (
                <Pressable
                  key={amt}
                  style={[styles.presetChip, selected && styles.presetChipActive]}
                  onPress={() => setAmountInput(String(amt))}
                >
                  <Text style={[styles.presetText, selected && { color: COLORS.surface }]}>
                    ₹{amt.toLocaleString('en-IN')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Withdraw To Card */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionHeading}>WITHDRAW TO</Text>
          <Pressable
            style={({ pressed }) => [styles.bankCard, pressed && styles.pressed]}
            onPress={() => router.push('/wallet/bank')}
          >
            <View style={styles.bankLogoBox}>
              <MaterialCommunityIcons name="bank-outline" size={24} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              {bankAccount ? (
                <>
                  <View style={styles.bankTitleRow}>
                    <Text style={styles.bankTitle} numberOfLines={1}>
                      {bankAccount.bankName} ****{bankAccount.accountNumber.slice(-4)}
                    </Text>
                    <View style={styles.verifiedPill}>
                      <View style={styles.verifiedDot} />
                      <Text style={styles.verifiedText}>Verified</Text>
                    </View>
                  </View>
                  <Text style={styles.bankSub}>
                    A/c No: {maskAccountNumber(bankAccount.accountNumber)}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.bankTitle}>Add Bank Account</Text>
                  <Text style={styles.bankSub}>
                    Tap to link &amp; verify your payout bank account
                  </Text>
                </>
              )}
            </View>
            <View style={styles.chevronWrap}>
              <Ionicons name="chevron-forward" size={16} color={COLORS.navy} />
            </View>
          </Pressable>
        </View>

        {/* Processing Info Banner */}
        <View style={styles.infoBox}>
          <View style={styles.infoIconWrap}>
            <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.teal} />
          </View>
          <Text style={styles.infoText}>
            Withdrawal requests are processed within 1–2 business days after verification.
          </Text>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          disabled={submitting}
          style={({ pressed }) => [
            styles.submitBtn,
            submitting && { opacity: 0.6 },
            pressed && styles.pressed,
          ]}
          onPress={() => void handleSubmit()}
        >
          <Text style={styles.submitBtnText}>Request Withdrawal</Text>
          <Ionicons name="arrow-forward" size={18} color={COLORS.surface} />
        </Pressable>
      </SafeAreaView>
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
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 28, gap: 18 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

  headerOuter: {
    backgroundColor: COLORS.navy,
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
    backgroundColor: 'rgba(8, 120, 201, 0.26)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -55,
    right: -20,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(0, 159, 154, 0.26)',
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
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.surface,
    letterSpacing: -0.2,
  },

  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    backgroundColor: COLORS.background,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    ...SOFT_SHADOW,
  },
  balanceIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.muted },
  balanceAmount: {
    fontSize: 30,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: -0.6,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  balanceHint: { fontSize: 11.5, color: COLORS.teal, fontWeight: '600', marginTop: 2 },

  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    gap: 14,
    ...SOFT_SHADOW,
  },
  fieldLabel: { fontSize: 14.5, fontWeight: '800', color: COLORS.navy, letterSpacing: -0.2 },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    height: 62,
    gap: 10,
  },
  amountInputFocused: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  rupeePrefix: { fontSize: 26, fontWeight: '800', color: COLORS.muted },
  amountInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.navy,
    fontVariant: ['tabular-nums'],
    paddingVertical: 0,
  },

  presetRow: { flexDirection: 'row', gap: 9 },
  presetChip: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  presetChipActive: { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
  presetText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.navy,
    fontVariant: ['tabular-nums'],
  },

  sectionBlock: { gap: 9 },
  sectionHeading: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.muted,
    letterSpacing: 0.8,
    paddingHorizontal: 2,
  },
  bankCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    ...SOFT_SHADOW,
  },
  bankLogoBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  bankTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.navy },
  bankSub: { fontSize: 12.5, color: COLORS.muted, fontWeight: '500' },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  verifiedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.teal },
  verifiedText: { fontSize: 10.5, fontWeight: '800', color: COLORS.teal },
  chevronWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  infoIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: { flex: 1, fontSize: 12.5, color: COLORS.navy, lineHeight: 18, fontWeight: '500' },

  bottomBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  submitBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: 14,
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: { fontSize: 15.5, fontWeight: '800', color: COLORS.surface, letterSpacing: 0.1 },
});
