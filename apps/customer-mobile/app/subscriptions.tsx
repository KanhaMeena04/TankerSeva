import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { BottomSheetScreen } from '../src/components/BottomSheetScreen';
import { customerHttpClient as api } from '../src/services/api';
import { CustomerLoginSheet } from '../src/components/CustomerLoginSheet';
import { useCustomerAuthStore } from '../src/store/authStore';

interface Plan {
  id: string;
  name: string;
  tier: string;
  priceMinor: number;
  durationDays: number;
  deliveryDiscountPercent: number;
  benefits: string[];
}

export default function SubscriptionsScreen() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [activeSub, setActiveSub] = useState<Record<string, unknown> | null>(null);
  const [schedules, setSchedules] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<'DAILY' | 'ALTERNATE_DAYS' | 'WEEKLY' | 'MONTHLY'>('DAILY');

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [plansRes, meRes, recRes] = await Promise.all([
        api.get<Plan[]>('/subscriptions/customer-plans').catch(() => ({ data: [] as Plan[] })),
        api.get<Record<string, unknown> | null>('/subscriptions/customer-me').catch(() => ({ data: null })),
        api.get<Record<string, unknown>[]>('/subscriptions/recurring').catch(() => ({ data: [] as Record<string, unknown>[] })),
      ]);
      const fetchedPlans = plansRes?.data ?? [];
      setPlans(fetchedPlans);
      setActiveSub(meRes?.data ?? null);
      setSchedules(recRes?.data ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load subscription plans.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const user = useCustomerAuthStore((s) => s.user);
  const [loginOpen, setLoginOpen] = useState(false);
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);

  const [pendingOrder, setPendingOrder] = useState<{ orderId: string; planId: string } | null>(null);

  const handleSubscribe = async (planId: string, priceMinor = 0) => {
    if (!user && !useCustomerAuthStore.getState().user) {
      setPendingPlanId(planId);
      setLoginOpen(true);
      return;
    }
    try {
      if (priceMinor <= 0) {
        await api.post('/subscriptions/customer-subscribe', { planId, autoRenew: true });
        Alert.alert('Subscribed', 'Your water subscription plan is now active.');
        void loadData();
        return;
      }

      const orderRes = await api.post<{
        orderId: string;
        paymentSessionId: string;
        cashfreeEnv: string;
      }>('/subscriptions/customer-create-payment-order', { planId, autoRenew: true });
      const { orderId, paymentSessionId, cashfreeEnv } = orderRes.data;
      setPendingOrder({ orderId, planId });

      const baseCheckout =
        cashfreeEnv === 'sandbox'
          ? 'https://payments-test.cashfree.com/order/#'
          : 'https://payments.cashfree.com/order/#';
      const { Linking } = await import('react-native');
      await Linking.openURL(`${baseCheckout}${encodeURIComponent(paymentSessionId)}`);
      Alert.alert(
        'Complete Cashfree Payment',
        'Payment complete karne ke baad neeche "Verify Payment & Activate" button dabayein.'
      );
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Subscription failed');
    }
  };

  const handleVerifyPaidSub = async () => {
    if (!pendingOrder) return;
    try {
      await api.post('/subscriptions/customer-verify-payment', {
        orderId: pendingOrder.orderId,
        planId: pendingOrder.planId,
        autoRenew: true,
      });
      setPendingOrder(null);
      Alert.alert('Subscribed', 'Cashfree payment verified & subscription activated!');
      void loadData();
    } catch (err) {
      Alert.alert('Verification Pending', err instanceof Error ? err.message : 'Payment not verified yet');
    }
  };

  return (
    <BottomSheetScreen
      title="Water Subscriptions"
      subtitle="Daily, Weekly & Monthly Water Plans"
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
    >
      {loading ? (
        <ActivityIndicator size="large" color="#123456" style={{ marginVertical: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {activeSub && (
            <View style={styles.activeBanner}>
              <Text style={styles.activeTitle}>Active: {String(activeSub.planSnapshotName)}</Text>
              <Text style={styles.activeSub}>
                Delivery Discount: {String(activeSub.deliveryDiscountPercent)}%
              </Text>
            </View>
          )}

          {errorMsg && (
            <View style={[styles.card, { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }]}>
              <Text style={{ color: '#B91C1C', fontSize: 13 }}>{errorMsg}</Text>
            </View>
          )}

          {plans.length === 0 && !errorMsg && (
            <View style={styles.card}>
              <Text style={styles.planName}>Plans Coming Soon</Text>
              <Text style={styles.benefit}>
                Basic (Free), Smart, and Premium plans are managed by Admin and will appear here once published.
              </Text>
            </View>
          )}

          {plans.map((p) => (
            <View key={p.id} style={styles.card}>
              <Text style={styles.tier}>{p.tier}</Text>
              <Text style={styles.planName}>{p.name}</Text>
              <Text style={styles.price}>
                {p.priceMinor === 0 ? 'Free' : `₹${(p.priceMinor / 100).toLocaleString('en-IN')}`} /{' '}
                {p.durationDays} days
              </Text>
              {(p.benefits ?? []).map((b, i) => (
                <Text key={i} style={styles.benefit}>
                  ✓ {b}
                </Text>
              ))}
              <TouchableOpacity style={styles.cta} onPress={() => void handleSubscribe(p.id, p.priceMinor)}>
                <Text style={styles.ctaText}>Select {p.name}</Text>
              </TouchableOpacity>
              {pendingOrder?.planId === p.id && (
                <TouchableOpacity
                  style={[styles.cta, { backgroundColor: '#059669', marginTop: 8 }]}
                  onPress={() => void handleVerifyPaidSub()}
                >
                  <Text style={styles.ctaText}>Verify Payment & Activate</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}

          <View style={styles.card}>
            <Text style={styles.planName}>Recurring Water Delivery</Text>
            <Text style={styles.benefit}>Automate Daily, Alternate Days, Weekly, or Monthly deliveries.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {(['DAILY', 'ALTERNATE_DAYS', 'WEEKLY', 'MONTHLY'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  onPress={() => setFrequency(f)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: frequency === f ? '#123456' : '#F2FAFD',
                    borderWidth: 1,
                    borderColor: '#D9E8EF',
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: frequency === f ? '#FFFFFF' : '#123456' }}>
                    {f.replace('_', ' ')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {schedules.length === 0 ? (
              <Text style={[styles.benefit, { marginTop: 10 }]}>No active recurring schedules yet.</Text>
            ) : (
              schedules.map((s) => (
                <View key={String(s.id)} style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#D9E8EF' }}>
                  <Text style={{ fontWeight: '700', color: '#123456', fontSize: 13 }}>
                    {String(s.capacityLiters)}L • {String(s.frequency)} • {String(s.status)}
                  </Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}
      <CustomerLoginSheet
        visible={loginOpen}
        onClose={() => {
          setLoginOpen(false);
          setPendingPlanId(null);
        }}
        onAuthenticated={() => {
          if (pendingPlanId) {
            const idToSub = pendingPlanId;
            setPendingPlanId(null);
            void handleSubscribe(idToSub);
          }
        }}
        title="Login to Subscribe"
        subtitle="Verify your mobile number with OTP to activate your water plan."
      />
    </BottomSheetScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2FAFD' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#123456',
  },
  backText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  content: { padding: 16, gap: 14 },
  activeBanner: {
    backgroundColor: '#D8F5F0',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#009F9A',
  },
  activeTitle: { fontSize: 15, fontWeight: '700', color: '#123456' },
  activeSub: { fontSize: 13, color: '#009F9A', marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#D9E8EF',
  },
  tier: { fontSize: 11, fontWeight: '700', color: '#123456' },
  planName: { fontSize: 18, fontWeight: '700', color: '#123456', marginTop: 4 },
  price: { fontSize: 20, fontWeight: '800', color: '#123456', marginVertical: 8 },
  benefit: { fontSize: 13, color: '#64748B', marginBottom: 4 },
  cta: {
    marginTop: 12,
    backgroundColor: '#123456',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
