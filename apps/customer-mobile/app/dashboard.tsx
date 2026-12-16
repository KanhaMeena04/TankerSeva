import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { customerHttpClient as api } from '../src/services/api';

export default function MyDashboardScreen() {
  const router = useRouter();
  const [contracts, setContracts] = useState<Record<string, unknown>[]>([]);
  const [invoices, setInvoices] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const [cRes, iRes] = await Promise.all([
        api.get<Record<string, unknown>[]>('/b2b/contracts/me').catch(() => ({ data: [] as Record<string, unknown>[] })),
        api.get<Record<string, unknown>[]>('/b2b/invoices/me').catch(() => ({ data: [] as Record<string, unknown>[] })),
      ]);
      setContracts(cRes?.data ?? []);
      setInvoices(iRes?.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const active = contracts[0];
  const totalPaid = invoices
    .filter((i) => i.status === 'PAID')
    .reduce((sum, i) => sum + Number(i.totalAmountMinor ?? 0), 0);
  const totalDue = invoices
    .filter((i) => i.status !== 'PAID')
    .reduce((sum, i) => sum + Number(i.totalAmountMinor ?? 0), 0);

  const daysLeft = active?.endDate
    ? Math.max(0, Math.ceil((new Date(String(active.endDate)).getTime() - Date.now()) / 86400000))
    : 0;
  const completed = Number(active?.deliveriesCompleted ?? 0);
  const totalPlanned = Number(active?.dailyTankerCount ?? 1) * 30;
  const remaining = Math.max(0, totalPlanned - completed);
  const progressPct = totalPlanned > 0 ? Math.min(100, Math.round((completed / totalPlanned) * 100)) : 0;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>My Contract Dashboard</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#0878C9" style={{ marginTop: 40 }} />
      ) : !active ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>No Active Bulk Contract Yet</Text>
          <Text style={styles.emptySub}>
            Submit a Society, Hospital, Hostel, or Corporate bulk supply request. Once approved by Admin, your live contract, tanker progress, supplier details, and invoices will appear here.
          </Text>
          <TouchableOpacity style={styles.cta} onPress={() => router.push('/societies')}>
            <Text style={styles.ctaText}>Request Society / Bulk Plan →</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Contract Progress Card */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{String(active.contractNumber)}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{String(active.status)}</Text>
              </View>
            </View>
            <Text style={styles.subText}>
              {String(active.businessName)} • {String(active.dailyTankerCount)}x {String(active.tankerCapacityLiters)}L/day
            </Text>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{completed}</Text>
                <Text style={styles.statLbl}>Delivered</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{remaining}</Text>
                <Text style={styles.statLbl}>Remaining</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{daysLeft}d</Text>
                <Text style={styles.statLbl}>Days Left</Text>
              </View>
            </View>
          </View>

          {/* Payment & Dues */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Payments &amp; Dues</Text>
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: '#009F9A' }]}>
                  ₹{(totalPaid / 100).toLocaleString('en-IN')}
                </Text>
                <Text style={styles.statLbl}>Total Paid</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: '#D97706' }]}>
                  ₹{(totalDue / 100).toLocaleString('en-IN')}
                </Text>
                <Text style={styles.statLbl}>Amount Due</Text>
              </View>
            </View>
          </View>

          {/* Agreement & Assigned Supplier */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Contract Agreement &amp; Supplier</Text>
            <Text style={styles.subText}>
              Admin-approved agreement with verified supplier allocation &amp; Gate PIN security.
            </Text>
            <TouchableOpacity
              style={styles.cta}
              onPress={() =>
                void Share.share({
                  message: `TankerSeva Contract ${String(active.contractNumber)} (${String(active.businessName)}) - ${String(active.dailyTankerCount)}x ${String(active.tankerCapacityLiters)}L/day. Status: ${String(active.status)}.`,
                }).catch(() => Alert.alert('Share', 'Unable to share agreement'))
              }
            >
              <Text style={styles.ctaText}>Share Agreement Summary</Text>
            </TouchableOpacity>
          </View>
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
  emptyWrap: { padding: 24, alignItems: 'center', gap: 12, marginTop: 40 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#123456' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 20 },
  content: { padding: 16, gap: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#123456' },
  subText: { fontSize: 13, color: '#64748B' },
  badge: { backgroundColor: '#D8F5F0', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#009F9A' },
  progressTrack: { height: 8, backgroundColor: '#E2E8F0', borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: 8, backgroundColor: '#0878C9', borderRadius: 999 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  statBox: {
    flex: 1,
    backgroundColor: '#F2FAFD',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  statNum: { fontSize: 18, fontWeight: '800', color: '#123456' },
  statLbl: { fontSize: 11, color: '#64748B', marginTop: 2 },
  cta: {
    backgroundColor: '#009F9A',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
