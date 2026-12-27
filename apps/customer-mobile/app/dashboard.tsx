import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { customerApi, customerHttpClient as api } from '../src/services/api';

export default function MyDashboardScreen() {
  const router = useRouter();
  const [contracts, setContracts] = useState<Record<string, unknown>[]>([]);
  const [invoices, setInvoices] = useState<Record<string, unknown>[]>([]);
  const [societyRequests, setSocietyRequests] = useState<Record<string, unknown>[]>([]);
  const [quotations, setQuotations] = useState<Record<string, unknown>[]>([]);
  const [signingId, setSigningId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const [cRes, iRes, sRes, qRes] = await Promise.all([
        api.get<Record<string, unknown>[]>('/b2b/contracts/me').catch(() => ({ data: [] as Record<string, unknown>[] })),
        api.get<Record<string, unknown>[]>('/b2b/invoices/me').catch(() => ({ data: [] as Record<string, unknown>[] })),
        customerApi.societies.listMine().catch(() => ({ data: [] })),
        api.get<Record<string, unknown>[]>('/b2b/quotations/me').catch(() => ({ data: [] as Record<string, unknown>[] })),
      ]);
      setContracts(cRes?.data ?? []);
      setInvoices(iRes?.data ?? []);
      setSocietyRequests((sRes?.data ?? []) as unknown as Record<string, unknown>[]);
      setQuotations(qRes?.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const handleSignAgreement = async (quotationId: string) => {
    try {
      setSigningId(quotationId);
      await api.post(`/b2b/quotations/${quotationId}/respond`, {
        action: 'ACCEPT',
        remarks: 'Agreement signed by customer from My Dashboard',
      });
      Alert.alert(
        'Agreement Signed!',
        'Your bulk supply agreement is now signed and your contract is active.'
      );
      await loadDashboard();
    } catch (err) {
      Alert.alert('Sign Agreement', err instanceof Error ? err.message : 'Unable to sign agreement');
    } finally {
      setSigningId(null);
    }
  };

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
        <ActivityIndicator size="large" color="#123456" style={{ marginTop: 40 }} />
      ) : !active && societyRequests.length === 0 && quotations.length === 0 ? (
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
          {/* Pending / Submitted Society Plan Requests */}
          {societyRequests.length > 0 && (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Society &amp; Bulk Requests</Text>
                <TouchableOpacity onPress={() => router.push('/societies')}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#123456' }}>+ New Request</Text>
                </TouchableOpacity>
              </View>
              {societyRequests.map((req) => {
                const st = String(req.status ?? 'PENDING_APPROVAL');
                const isPending = st === 'PENDING_APPROVAL';
                const isApproved = st === 'APPROVED';
                return (
                  <View
                    key={String(req.id ?? req.requestCode)}
                    style={{
                      backgroundColor: '#F8FAFC',
                      borderRadius: 12,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      gap: 4,
                    }}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#123456' }}>
                        #{String(req.requestCode)}
                      </Text>
                      <View
                        style={[
                          styles.badge,
                          isPending
                            ? { backgroundColor: '#FEF3C7' }
                            : isApproved
                              ? { backgroundColor: '#D8F5F0' }
                              : { backgroundColor: '#FEE2E2' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            isPending
                              ? { color: '#B45309' }
                              : isApproved
                                ? { color: '#009F9A' }
                                : { color: '#DC2626' },
                          ]}
                        >
                          {isPending ? 'Pending Admin Approval' : st}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>
                      {String(req.societyName ?? '')}
                    </Text>
                    <Text style={styles.subText}>
                      {(Number(req.capacityLiters ?? 0) / 1000).toFixed(0)} KL •{' '}
                      {String(req.deliveriesPerWeek ?? 1)}x/week • ₹
                      {(Number(req.estimatedMonthlyMinor ?? 0) / 100).toLocaleString('en-IN')}/mo
                    </Text>
                    {isPending && (
                      <Text style={{ fontSize: 11, color: '#B45309', fontWeight: '600', marginTop: 2 }}>
                        Waiting for Admin approval &amp; agreement. Once sent, you can sign below to start service.
                      </Text>
                    )}
                    {req.adminRemarks ? (
                      <Text style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                        Admin Note: {String(req.adminRemarks)}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          {/* Agreements Sent by Admin for Customer Signature */}
          {quotations.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Agreements &amp; Quotations</Text>
              {quotations.map((q) => {
                const qStatus = String(q.status ?? 'SENT');
                const canSign = qStatus === 'SENT' || qStatus === 'PENDING';
                return (
                  <View
                    key={String(q.id)}
                    style={{
                      backgroundColor: '#F8FAFC',
                      borderRadius: 12,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: '#CBD5E1',
                      gap: 6,
                    }}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#123456' }}>
                        Agreement #{String(q.quotationNumber ?? String(q.id).slice(-6))}
                      </Text>
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{canSign ? 'Sign Agreement' : qStatus}</Text>
                      </View>
                    </View>
                    <Text style={styles.subText}>
                      {String(q.dailyTankerCount ?? 1)}x {String(q.tankerCapacityLiters ?? 6000)}L/day • ₹
                      {(Number(q.monthlyEstimateMinor ?? 0) / 100).toLocaleString('en-IN')}/mo
                    </Text>
                    {q.agreementPdfUrl ? (
                      <TouchableOpacity
                        onPress={() => void Linking.openURL(String(q.agreementPdfUrl))}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#0284C7' }}>
                          View / Download Agreement PDF ↗
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                    {canSign && (
                      <TouchableOpacity
                        style={[styles.cta, signingId === String(q.id) && { opacity: 0.6 }]}
                        disabled={signingId === String(q.id)}
                        onPress={() => void handleSignAgreement(String(q.id))}
                      >
                        <Text style={styles.ctaText}>
                          {signingId === String(q.id)
                            ? 'Signing Agreement...'
                            : 'Sign Agreement to Start Service →'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          {active && (
            <>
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
            </>
          )}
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
    backgroundColor: '#123456',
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
  progressFill: { height: 8, backgroundColor: '#123456', borderRadius: 999 },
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
    backgroundColor: '#123456',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
