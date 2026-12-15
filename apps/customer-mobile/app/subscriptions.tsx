import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { api } from '../src/services/api';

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
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const [plansRes, meRes] = await Promise.all([
        api.get<Plan[]>('/subscriptions/customer-plans'),
        api.get<Record<string, unknown> | null>('/subscriptions/customer-me').catch(() => null),
      ]);
      setPlans(plansRes ?? []);
      setActiveSub(meRes ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSubscribe = async (planId: string) => {
    try {
      await api.post('/subscriptions/customer-subscribe', { planId, autoRenew: true });
      Alert.alert('Subscribed', 'Your water subscription plan is now active.');
      void loadData();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Subscription failed');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Water Subscriptions</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#0878C9" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {activeSub && (
            <View style={styles.activeBanner}>
              <Text style={styles.activeTitle}>Active: {String(activeSub.planSnapshotName)}</Text>
              <Text style={styles.activeSub}>
                Delivery Discount: {String(activeSub.deliveryDiscountPercent)}%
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
              <TouchableOpacity style={styles.cta} onPress={() => void handleSubscribe(p.id)}>
                <Text style={styles.ctaText}>Select {p.name}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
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
    backgroundColor: '#0878C9',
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
  tier: { fontSize: 11, fontWeight: '700', color: '#0878C9' },
  planName: { fontSize: 18, fontWeight: '700', color: '#123456', marginTop: 4 },
  price: { fontSize: 20, fontWeight: '800', color: '#0878C9', marginVertical: 8 },
  benefit: { fontSize: 13, color: '#64748B', marginBottom: 4 },
  cta: {
    marginTop: 12,
    backgroundColor: '#009F9A',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
