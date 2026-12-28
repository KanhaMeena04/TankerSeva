import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { BottomSheetScreen } from '../src/components/BottomSheetScreen';
import { customerApi, customerHttpClient as api } from '../src/services/api';
import { useCustomerAuthStore } from '../src/store/authStore';
import { COLORS } from '../src/theme/colors';

interface AllocatedSupplierInfo {
  id: string;
  businessName: string;
  ownerName: string;
  mobile: string;
}

type DetailModalItem =
  | { kind: 'REQUEST'; data: Record<string, unknown> }
  | { kind: 'CONTRACT'; data: Record<string, unknown> };

function getContractMetrics(contract: Record<string, unknown>) {
  const startMs = contract.startDate ? new Date(String(contract.startDate)).getTime() : Date.now();
  const endMs = contract.endDate ? new Date(String(contract.endDate)).getTime() : Date.now();
  const totalDays = Math.max(1, Math.ceil((endMs - startMs) / 86400000));
  const daysLeft = Math.max(0, Math.ceil((endMs - Date.now()) / 86400000));
  const elapsedDays = Math.min(totalDays, Math.max(0, totalDays - daysLeft));
  const completed = Number(contract.deliveriesCompleted ?? 0);
  const totalPlanned = Math.max(1, Number(contract.dailyTankerCount ?? 1) * totalDays);
  const remaining = Math.max(0, totalPlanned - completed);
  const progressPct = Math.min(100, Math.round((completed / totalPlanned) * 100));
  return { totalDays, daysLeft, elapsedDays, completed, totalPlanned, remaining, progressPct };
}

export default function MyDashboardScreen() {
  const router = useRouter();
  const user = useCustomerAuthStore((s) => s.user);
  const [contracts, setContracts] = useState<Record<string, unknown>[]>([]);
  const [invoices, setInvoices] = useState<Record<string, unknown>[]>([]);
  const [societyRequests, setSocietyRequests] = useState<Record<string, unknown>[]>([]);
  const [quotations, setQuotations] = useState<Record<string, unknown>[]>([]);
  const [signingId, setSigningId] = useState<string | null>(null);
  const [pendingB2BVerify, setPendingB2BVerify] = useState<{
    contractId: string;
    orderId: string;
    amountMinor: number;
    label: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDetail, setSelectedDetail] = useState<DetailModalItem | null>(null);

  const loadDashboard = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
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
  }, [user]);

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

  const handleSignSocietyAgreement = async (requestId: string) => {
    setSigningId(requestId);
    try {
      await api.post(`/societies/requests/${requestId}/sign-agreement`, {});
      Alert.alert(
        'Agreement Signed!',
        'Thank you! Your agreement is signed. Waiting for Admin to assign a verified supplier.'
      );
      setSelectedDetail(null);
      await loadDashboard();
    } catch (err) {
      Alert.alert('Sign Agreement', err instanceof Error ? err.message : 'Unable to sign agreement');
    } finally {
      setSigningId(null);
    }
  };

  const handleVerifyB2BPayment = async (
    contractId: string,
    orderId: string,
    amountMinor: number,
    label: string
  ) => {
    setSigningId(contractId);
    try {
      await api.post(`/b2b/contracts/${contractId}/verify-payment`, { orderId, amountMinor });
      setPendingB2BVerify(null);
      Alert.alert('Payment Verified!', `${label} completed via Cashfree.`);
      setSelectedDetail(null);
      await loadDashboard();
    } catch (err) {
      Alert.alert('Verification Pending', err instanceof Error ? err.message : 'Complete payment in Cashfree first');
    } finally {
      setSigningId(null);
    }
  };

  const handlePayContractAmount = async (contractId: string, amountMinor: number, label: string) => {
    setSigningId(contractId);
    try {
      const initRes = await api.post<{
        orderId: string;
        paymentSessionId: string;
        cashfreeEnv: 'sandbox' | 'production';
        amountMinor: number;
      }>(`/b2b/contracts/${contractId}/initiate-payment`, { amountMinor });

      const { orderId, paymentSessionId, cashfreeEnv } = initRes.data;
      const g = globalThis as {
        location?: { hostname?: string };
        document?: {
          createElement: (t: string) => { src: string; onload: () => void; onerror: () => void };
          body: { appendChild: (el: unknown) => void };
        };
        Cashfree?: (opts: { mode: string }) => {
          checkout: (opts: {
            paymentSessionId: string;
            redirectTarget: string;
          }) => Promise<{ error?: { message?: string } }>;
        };
      };

      if (g.document) {
        const isLocalhost =
          g.location?.hostname === 'localhost' || g.location?.hostname === '127.0.0.1';
        await new Promise<void>((resolve, reject) => {
          const launch = async () => {
            try {
              const cf = g.Cashfree?.({ mode: cashfreeEnv || 'production' });
              if (!cf) return reject(new Error('Cashfree SDK unavailable'));
              const res = await cf.checkout({
                paymentSessionId,
                redirectTarget: isLocalhost ? '_blank' : '_modal',
              });
              if (res?.error) return reject(new Error(res.error.message || 'Payment cancelled'));
              resolve();
            } catch (e) {
              reject(e);
            }
          };
          if (g.Cashfree) {
            void launch();
            return;
          }
          const script = g.document!.createElement('script');
          script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
          script.onload = () => void launch();
          script.onerror = () => reject(new Error('Failed to load Cashfree SDK'));
          g.document!.body.appendChild(script);
        });
        await handleVerifyB2BPayment(contractId, orderId, amountMinor, label);
        return;
      }

      // Native Android / iOS: open Cashfree hosted checkout in device browser / UPI apps
      setPendingB2BVerify({ contractId, orderId, amountMinor, label });
      const baseCheckout =
        cashfreeEnv === 'sandbox'
          ? 'https://payments-test.cashfree.com/order/#'
          : 'https://payments.cashfree.com/order/#';
      await Linking.openURL(`${baseCheckout}${encodeURIComponent(paymentSessionId)}`);
    } catch (err) {
      Alert.alert('Payment Gateway', err instanceof Error ? err.message : 'Unable to start Cashfree checkout');
    } finally {
      setSigningId(null);
    }
  };

  const totalPaid = invoices
    .filter((i) => i.status === 'PAID')
    .reduce((sum, i) => sum + Number(i.totalAmountMinor ?? 0), 0);
  const totalDue = invoices
    .filter((i) => i.status !== 'PAID')
    .reduce((sum, i) => sum + Number(i.totalAmountMinor ?? 0), 0);

  const totalDeliveredAll = contracts.reduce((s, c) => s + Number(c.deliveriesCompleted ?? 0), 0);
  const pendingReqCount = societyRequests.filter((r) => String(r.status) === 'PENDING_APPROVAL').length;

  const callPhone = (phone?: string) => {
    if (!phone) return;
    void Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`);
  };

  const renderDetailModal = () => {
    if (!selectedDetail) return null;

    if (selectedDetail.kind === 'REQUEST') {
      const req = selectedDetail.data;
      const st = String(req.status ?? 'PENDING_APPROVAL');
      const isPending = st === 'PENDING_APPROVAL';
      const isApproved = st === 'APPROVED';
      const agStatus = String(req.agreementStatus ?? 'NONE');
      const agSent = agStatus === 'PENDING_SIGNATURE' || agStatus === 'SIGNED';
      const agSigned = agStatus === 'SIGNED';
      const hasSupplier = Boolean(req.assignedSupplierName);
      const steps = [
        { label: 'Submitted', done: true },
        { label: 'Admin Review', done: isApproved },
        { label: 'Agreement Signed', done: agSigned },
        { label: 'Supplier Assigned', done: hasSupplier },
      ];

      return (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedDetail(null)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable style={{ flex: 1 }} onPress={() => setSelectedDetail(null)} />
            <View style={styles.detailSheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetCode}>#{String(req.requestCode)}</Text>
                  <Text style={styles.sheetTitle}>{String(req.societyName ?? 'Society Plan')}</Text>
                </View>
                <Pressable style={styles.closeIconBtn} onPress={() => setSelectedDetail(null)}>
                  <Ionicons name="close" size={20} color={COLORS.primary} />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 20 }}>
                {/* Graphical Status Stepper */}
                <View style={styles.visualBox}>
                  <Text style={styles.sectionMiniTitle}>Approval &amp; Activation Flow</Text>
                  <View style={styles.stepperRow}>
                    {steps.map((step, idx) => (
                      <View key={step.label} style={styles.stepItem}>
                        <View style={[styles.stepCircle, step.done && styles.stepCircleDone]}>
                          <Ionicons
                            name={step.done ? 'checkmark' : 'time-outline'}
                            size={13}
                            color={step.done ? '#FFFFFF' : '#64748B'}
                          />
                        </View>
                        <Text style={[styles.stepLbl, step.done && { color: COLORS.primary, fontWeight: '800' }]}>
                          {step.label}
                        </Text>
                        {idx < steps.length - 1 && (
                          <View style={[styles.stepLine, step.done && styles.stepLineDone]} />
                        )}
                      </View>
                    ))}
                  </View>
                  <View
                    style={[
                      styles.statusCallout,
                      isPending
                        ? { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }
                        : isApproved
                          ? { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }
                          : { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
                    ]}
                  >
                    <Ionicons
                      name={isPending ? 'hourglass-outline' : isApproved ? 'checkmark-circle' : 'alert-circle'}
                      size={18}
                      color={isPending ? '#B45309' : isApproved ? '#047857' : '#DC2626'}
                    />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 12,
                        fontWeight: '700',
                        color: isPending ? '#92400E' : isApproved ? '#065F46' : '#991B1B',
                      }}
                    >
                      {isPending
                        ? 'Waiting for TankerSeva Admin approval & agreement. Once sent, you can sign to start supply.'
                        : hasSupplier
                          ? `Supplier Assigned: ${String(req.assignedSupplierName)} (${String(req.assignedSupplierMobile || '')})`
                          : agSigned
                            ? 'Agreement Signed! Waiting for Admin to assign a verified supplier.'
                            : agSent
                              ? 'Agreement received from Admin! Please read and sign below to proceed.'
                              : isApproved
                                ? 'Approved by Admin! Admin will send your custom supply agreement shortly.'
                                : `Request Status: ${st}`}
                    </Text>
                  </View>

                  {agSent && (
                    <View style={{ marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: '#CBEAD9', backgroundColor: '#F4FBF7', padding: 12, gap: 8 }}>
                      <View style={styles.rowBetween}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.primary, flex: 1 }}>
                          {String(req.agreementTitle || 'Bulk Water Supply Agreement')}
                        </Text>
                        <View style={[styles.badge, { backgroundColor: agSigned ? '#DCFCE7' : '#FEF3C7' }]}>
                          <Text style={[styles.badgeText, { color: agSigned ? '#15803D' : '#B45309' }]}>
                            {agSigned ? 'Signed' : 'Pending Sign'}
                          </Text>
                        </View>
                      </View>
                      {req.agreementBody ? (
                        <Text style={{ fontSize: 11, color: '#334155', lineHeight: 16 }}>
                          {String(req.agreementBody)}
                        </Text>
                      ) : null}
                      {req.agreementUrl ? (
                        <TouchableOpacity onPress={() => void Linking.openURL(String(req.agreementUrl))}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#0284C7' }}>
                            View / Download Signed Agreement PDF ↗
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                      {!agSigned && (
                        <TouchableOpacity
                          style={[styles.cta, signingId === String(req.id) && { opacity: 0.6 }]}
                          disabled={signingId === String(req.id)}
                          onPress={() => void handleSignSocietyAgreement(String(req.id))}
                        >
                          <Text style={styles.ctaText}>
                            {signingId === String(req.id)
                              ? 'Signing Agreement...'
                              : 'Agree & Sign Agreement →'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {hasSupplier && (
                    <View style={{ marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#1D4ED8' }}>ASSIGNED SUPPLIER</Text>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: COLORS.primary }}>
                          {String(req.assignedSupplierName)}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#475569' }}>
                          {String(req.assignedSupplierMobile || '')}
                        </Text>
                      </View>
                      {req.assignedSupplierMobile ? (
                        <TouchableOpacity
                          onPress={() => callPhone(String(req.assignedSupplierMobile))}
                          style={{ backgroundColor: '#1D4ED8', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Call</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  )}
                </View>

                {/* Requirement Graphics */}
                <View style={styles.visualBox}>
                  <Text style={styles.sectionMiniTitle}>Water Requirement &amp; Schedule</Text>
                  <View style={styles.metricGrid}>
                    <View style={styles.metricTile}>
                      <Ionicons name="water" size={18} color={COLORS.primary} />
                      <Text style={styles.metricVal}>{(Number(req.capacityLiters ?? 0) / 1000).toFixed(0)} KL</Text>
                      <Text style={styles.metricLbl}>Tanker Size</Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Ionicons name="repeat" size={18} color={COLORS.primary} />
                      <Text style={styles.metricVal}>{String(req.deliveriesPerWeek ?? 1)}x/wk</Text>
                      <Text style={styles.metricLbl}>Frequency</Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Ionicons name="car" size={18} color={COLORS.primary} />
                      <Text style={styles.metricVal}>{String(req.monthlyTrips ?? 0)}</Text>
                      <Text style={styles.metricLbl}>Trips / Mo</Text>
                    </View>
                  </View>
                  <View style={styles.infoRow}>
                    <Ionicons name="time-outline" size={15} color={COLORS.primary} />
                    <Text style={styles.infoText}>
                      Delivery Window: {String(req.preferredTimeWindow ?? 'Flexible')}
                    </Text>
                  </View>
                  <View style={styles.infoRow}>
                    <Ionicons name="location-outline" size={15} color={COLORS.primary} />
                    <Text style={styles.infoText}>
                      {String(req.fullAddress ?? '')} {req.cityName ? `(${String(req.cityName)})` : ''}
                    </Text>
                  </View>
                  {req.gateInstructions ? (
                    <View style={styles.infoRow}>
                      <Ionicons name="shield-checkmark-outline" size={15} color={COLORS.primary} />
                      <Text style={styles.infoText}>Gate Note: {String(req.gateInstructions)}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Authorised & Site Contact */}
                <View style={styles.visualBox}>
                  <Text style={styles.sectionMiniTitle}>Authorised &amp; Site Contacts</Text>
                  <View style={styles.contactCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactRole}>Authorised Signatory</Text>
                      <Text style={styles.contactName}>{String(req.authorisedPersonName ?? '-')}</Text>
                      <Text style={styles.contactMob}>{String(req.authorisedPersonMobile ?? '-')}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactRole}>Site Contact</Text>
                      <Text style={styles.contactName}>{String(req.contactPersonName ?? '-')}</Text>
                      <Text style={styles.contactMob}>{String(req.contactPersonMobile ?? '-')}</Text>
                    </View>
                  </View>
                </View>

                {/* Estimated Billing */}
                <View style={styles.visualBox}>
                  <Text style={styles.sectionMiniTitle}>Estimated Monthly Billing</Text>
                  <Text style={{ fontSize: 22, fontWeight: '900', color: COLORS.primary }}>
                    ₹{(Number(req.estimatedMonthlyMinor ?? 0) / 100).toLocaleString('en-IN')}/mo
                  </Text>
                  {req.adminRemarks ? (
                    <Text style={{ fontSize: 12, color: '#475569' }}>
                      Admin Remarks: {String(req.adminRemarks)}
                    </Text>
                  ) : null}
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      );
    }

    // CONTRACT DETAIL MODAL
    const c = selectedDetail.data;
    const m = getContractMetrics(c);
    const suppliers = (c.allocatedSuppliers as AllocatedSupplierInfo[] | undefined) ?? [];
    const contractInvoices = invoices.filter((inv) => String(inv.contractId) === String(c.id));

    return (
      <Modal
        visible
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDetail(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setSelectedDetail(null)} />
          <View style={styles.detailSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetCode}>#{String(c.contractNumber)}</Text>
                <Text style={styles.sheetTitle}>{String(c.businessName ?? 'Bulk Contract')}</Text>
              </View>
              <Pressable style={styles.closeIconBtn} onPress={() => setSelectedDetail(null)}>
                <Ionicons name="close" size={20} color={COLORS.primary} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
              {/* Graphical Tanker & Duration Progress */}
              <View style={styles.visualBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionMiniTitle}>Tanker Supply Progress</Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{String(c.status)}</Text>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${m.progressPct}%` }]} />
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.primary, textAlign: 'right' }}>
                  {m.progressPct}% Completed
                </Text>

                <View style={styles.metricGrid}>
                  <View style={[styles.metricTile, { backgroundColor: '#ECFDF5' }]}>
                    <Ionicons name="checkmark-done-circle" size={18} color="#047857" />
                    <Text style={[styles.metricVal, { color: '#047857' }]}>{m.completed}</Text>
                    <Text style={styles.metricLbl}>Tankers Done</Text>
                  </View>
                  <View style={[styles.metricTile, { backgroundColor: '#EFF6FF' }]}>
                    <Ionicons name="water-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.metricVal}>{m.remaining}</Text>
                    <Text style={styles.metricLbl}>Remaining</Text>
                  </View>
                  <View style={[styles.metricTile, { backgroundColor: '#FFFBEB' }]}>
                    <Ionicons name="calendar-outline" size={18} color="#B45309" />
                    <Text style={[styles.metricVal, { color: '#B45309' }]}>{m.daysLeft}d</Text>
                    <Text style={styles.metricLbl}>Days Left</Text>
                  </View>
                </View>

                <View style={styles.infoRow}>
                  <Ionicons name="calendar-number-outline" size={15} color={COLORS.primary} />
                  <Text style={styles.infoText}>
                    Duration: {new Date(String(c.startDate)).toLocaleDateString('en-IN')} →{' '}
                    {new Date(String(c.endDate)).toLocaleDateString('en-IN')} ({m.totalDays} days)
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Ionicons name="time-outline" size={15} color={COLORS.primary} />
                  <Text style={styles.infoText}>
                    Delivery Time: {String(c.deliveryTimeWindow ?? 'Scheduled Daily Slot')} •{' '}
                    {String(c.dailyTankerCount ?? 1)}x {(Number(c.tankerCapacityLiters ?? 6000) / 1000).toFixed(0)} KL/day
                  </Text>
                </View>
                {c.trackingStatus ? (
                  <View style={styles.infoRow}>
                    <Ionicons name="navigate-circle-outline" size={15} color="#009F9A" />
                    <Text style={[styles.infoText, { color: '#009F9A', fontWeight: '700' }]}>
                      Live Tracking: {String(c.trackingStatus)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Assigned Supplier Details */}
              <View style={styles.visualBox}>
                <Text style={styles.sectionMiniTitle}>Assigned Verified Supplier</Text>
                {suppliers.length === 0 ? (
                  <Text style={styles.subText}>
                    TankerSeva Operations is assigning a dedicated verified supplier to your contract.
                  </Text>
                ) : (
                  suppliers.map((sup) => (
                    <View key={sup.id} style={styles.personCard}>
                      <View style={styles.personAvatar}>
                        <Ionicons name="business" size={18} color="#FFFFFF" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.contactName}>{sup.businessName}</Text>
                        <Text style={styles.contactRole}>
                          {sup.ownerName} • {sup.mobile || 'Verified Partner'}
                        </Text>
                      </View>
                      {sup.mobile ? (
                        <Pressable style={styles.callBtn} onPress={() => callPhone(sup.mobile)}>
                          <Ionicons name="call" size={15} color="#FFFFFF" />
                          <Text style={styles.callBtnTxt}>Call</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))
                )}
              </View>

              {/* TankerSeva Assigned Manager Details */}
              <View style={styles.visualBox}>
                <Text style={styles.sectionMiniTitle}>TankerSeva Account Manager</Text>
                {c.managerName ? (
                  <View style={styles.personCard}>
                    <View style={[styles.personAvatar, { backgroundColor: '#009F9A' }]}>
                      <Ionicons name="person-circle" size={20} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactName}>{String(c.managerName)}</Text>
                      <Text style={styles.contactRole}>
                        Dedicated Ops Manager {c.managerMobile ? `• ${String(c.managerMobile)}` : ''}
                      </Text>
                    </View>
                    {c.managerMobile ? (
                      <Pressable style={styles.callBtn} onPress={() => callPhone(String(c.managerMobile))}>
                        <Ionicons name="call" size={15} color="#FFFFFF" />
                        <Text style={styles.callBtnTxt}>Call</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : (
                  <Text style={styles.subText}>
                    A dedicated TankerSeva Operations Manager will appear here once assigned by Admin.
                  </Text>
                )}
              </View>

              {/* Billing, Agreement PDF & Invoices */}
              <View style={styles.visualBox}>
                <Text style={styles.sectionMiniTitle}>Agreement PDF &amp; Invoices</Text>
                <View style={styles.statsRow}>
                  <View style={styles.statBox}>
                    <Text style={[styles.statNum, { color: '#047857' }]}>
                      ₹{(Number(c.advancePaidMinor ?? 0) / 100).toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.statLbl}>Paid</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={[styles.statNum, { color: '#D97706' }]}>
                      ₹{(Math.max(0, Number(c.monthlyEstimateMinor ?? 0) - Number(c.advancePaidMinor ?? 0)) / 100).toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.statLbl}>Remaining</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statNum}>
                      ₹{(Number(c.monthlyEstimateMinor ?? 0) / 100).toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.statLbl}>Total Deal</Text>
                  </View>
                </View>

                {(() => {
                  const advReq = Number(
                    c.advanceRequiredMinor ?? Math.round(Number(c.monthlyEstimateMinor ?? 0) * 0.3)
                  );
                  const advPaid = Number(c.advancePaidMinor ?? 0);
                  const remAmt = Math.max(0, Number(c.monthlyEstimateMinor ?? 0) - advPaid);
                  const needsAdvance = advPaid < advReq && advReq > 0;
                  const canPayDue = !needsAdvance && remAmt > 0 && m.daysLeft <= 3;

                  if (needsAdvance) {
                    const toPay = advReq - advPaid;
                    if (pendingB2BVerify && pendingB2BVerify.contractId === String(c.id)) {
                      return (
                        <TouchableOpacity
                          style={[styles.cta, { backgroundColor: '#059669' }, signingId === String(c.id) && { opacity: 0.6 }]}
                          disabled={signingId === String(c.id)}
                          onPress={() =>
                            void handleVerifyB2BPayment(
                              pendingB2BVerify.contractId,
                              pendingB2BVerify.orderId,
                              pendingB2BVerify.amountMinor,
                              pendingB2BVerify.label
                            )
                          }
                        >
                          <Text style={styles.ctaText}>
                            {signingId === String(c.id)
                              ? 'Verifying with Cashfree...'
                              : 'Verify & Confirm Cashfree Payment ✓'}
                          </Text>
                        </TouchableOpacity>
                      );
                    }
                    return (
                      <TouchableOpacity
                        style={[styles.cta, signingId === String(c.id) && { opacity: 0.6 }]}
                        disabled={signingId === String(c.id)}
                        onPress={() =>
                          void handlePayContractAmount(
                            String(c.id),
                            toPay,
                            `30% Advance (₹${(toPay / 100).toLocaleString('en-IN')})`
                          )
                        }
                      >
                        <Text style={styles.ctaText}>
                          {signingId === String(c.id)
                            ? 'Processing...'
                            : `Pay 30% Advance (₹${(toPay / 100).toLocaleString('en-IN')}) to Unlock Supplier →`}
                        </Text>
                      </TouchableOpacity>
                    );
                  }

                  if (remAmt > 0) {
                    return (
                      <View style={{ gap: 6 }}>
                        <TouchableOpacity
                          style={[
                            styles.cta,
                            (!canPayDue || signingId === String(c.id)) && { opacity: 0.45 },
                          ]}
                          disabled={!canPayDue || signingId === String(c.id)}
                          onPress={() =>
                            void handlePayContractAmount(
                              String(c.id),
                              remAmt,
                              `Remaining Balance (₹${(remAmt / 100).toLocaleString('en-IN')})`
                            )
                          }
                        >
                          <Text style={styles.ctaText}>
                            {signingId === String(c.id)
                              ? 'Processing...'
                              : `Pay Remaining / Renew (₹${(remAmt / 100).toLocaleString('en-IN')})`}
                          </Text>
                        </TouchableOpacity>
                        {!canPayDue && (
                          <Text style={{ fontSize: 11, color: '#64748B', textAlign: 'center' }}>
                            Pay / Renew button unlocks 3 days before due date ({m.daysLeft} days left)
                          </Text>
                        )}
                      </View>
                    );
                  }
                  return null;
                })()}

                {c.agreementPdfUrl ? (
                  <Pressable
                    style={styles.pdfBtn}
                    onPress={() => void Linking.openURL(String(c.agreementPdfUrl))}
                  >
                    <Ionicons name="document-text-outline" size={17} color="#FFFFFF" />
                    <Text style={styles.pdfBtnTxt}>
                      View / Download Contract PDF ({String(c.agreementPdfName ?? 'Agreement')})
                    </Text>
                  </Pressable>
                ) : null}

                {contractInvoices.length > 0 ? (
                  <View style={{ gap: 8, marginTop: 4 }}>
                    {contractInvoices.map((inv) => (
                      <View key={String(inv.id)} style={styles.invoiceRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.contactName}>#{String(inv.invoiceNumber)}</Text>
                          <Text style={styles.contactRole}>
                            {String(inv.billingPeriodLabel)} • {String(inv.totalDeliveries)} deliveries
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: COLORS.primary }}>
                            ₹{(Number(inv.totalAmountMinor ?? 0) / 100).toLocaleString('en-IN')}
                          </Text>
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: '800',
                              color: inv.status === 'PAID' ? '#047857' : '#D97706',
                            }}
                          >
                            {String(inv.status)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.subText}>No monthly invoices generated yet for this contract.</Text>
                )}

                <Pressable
                  style={styles.outlineBtn}
                  onPress={() =>
                    void Share.share({
                      message: `TankerSeva Contract #${String(c.contractNumber)} (${String(c.businessName)}) • ${m.completed}/${m.totalPlanned} tankers delivered • ${m.daysLeft} days left.`,
                    }).catch(() => Alert.alert('Share', 'Unable to share summary'))
                  }
                >
                  <Ionicons name="share-social-outline" size={16} color={COLORS.primary} />
                  <Text style={styles.outlineBtnTxt}>Share Contract Summary</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  };

  return (
    <BottomSheetScreen
      title="My Contract Dashboard"
      subtitle="Contracts, society requests, deliveries & invoices"
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
    >
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 48 }} />
      ) : contracts.length === 0 && societyRequests.length === 0 && quotations.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="business-outline" size={32} color={COLORS.primary} />
          </View>
          <Text style={styles.emptyTitle}>No Active Bulk Contract Yet</Text>
          <Text style={styles.emptySub}>
            Submit a Society, Hospital, Hostel, or Corporate bulk supply request. Once approved by Admin, your live contract, tanker progress, supplier details, and invoices will appear here.
          </Text>
          <TouchableOpacity style={styles.cta} onPress={() => router.push('/societies')}>
            <Text style={styles.ctaText}>Request Society / Bulk Plan →</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Graphical Overview Strip */}
          <View style={styles.heroSummary}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatVal}>{contracts.length}</Text>
              <Text style={styles.heroStatLbl}>Contracts</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatVal}>{pendingReqCount}</Text>
              <Text style={styles.heroStatLbl}>Pending</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatVal}>{totalDeliveredAll}</Text>
              <Text style={styles.heroStatLbl}>Tankers Done</Text>
            </View>
            <View style={styles.heroDivider} />
            <View style={styles.heroStat}>
              <Text style={styles.heroStatVal}>₹{Math.round(totalPaid / 100)}</Text>
              <Text style={styles.heroStatLbl}>Paid</Text>
            </View>
          </View>

          {/* Active & Past Contracts */}
          {contracts.length > 0 && (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>My Contracts (Tap for Details)</Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.muted }}>
                  ₹{(totalDue / 100).toLocaleString('en-IN')} due
                </Text>
              </View>
              {contracts.map((c) => {
                const m = getContractMetrics(c);
                const suppliers = (c.allocatedSuppliers as AllocatedSupplierInfo[] | undefined) ?? [];
                return (
                  <Pressable
                    key={String(c.id)}
                    style={styles.itemCard}
                    onPress={() => setSelectedDetail({ kind: 'CONTRACT', data: c })}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.itemCode}>#{String(c.contractNumber)}</Text>
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{String(c.status)}</Text>
                      </View>
                    </View>
                    <Text style={styles.itemName}>{String(c.businessName)}</Text>
                    <Text style={styles.subText}>
                      {String(c.dailyTankerCount)}x {(Number(c.tankerCapacityLiters ?? 6000) / 1000).toFixed(0)} KL/day • {m.daysLeft} days left
                    </Text>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${m.progressPct}%` }]} />
                    </View>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: COLORS.primary }}>
                        {m.completed} / {m.totalPlanned} Tankers Delivered
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#0284C7' }}>
                        {suppliers[0]?.businessName ?? 'View Details →'}
                      </Text>
                    </View>
                  </Pressable>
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
                  <View key={String(q.id)} style={styles.itemCard}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.itemCode}>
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

          {/* Society & Bulk Requests */}
          {societyRequests.length > 0 && (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Society &amp; Bulk Requests</Text>
                <TouchableOpacity onPress={() => router.push('/societies')}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary }}>+ New Request</Text>
                </TouchableOpacity>
              </View>
              {societyRequests.map((req) => {
                const st = String(req.status ?? 'PENDING_APPROVAL');
                const isPending = st === 'PENDING_APPROVAL';
                const isApproved = st === 'APPROVED';
                return (
                  <Pressable
                    key={String(req.id ?? req.requestCode)}
                    style={styles.itemCard}
                    onPress={() => setSelectedDetail({ kind: 'REQUEST', data: req })}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.itemCode}>#{String(req.requestCode)}</Text>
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
                    <Text style={styles.itemName}>{String(req.societyName ?? '')}</Text>
                    <Text style={styles.subText}>
                      {(Number(req.capacityLiters ?? 0) / 1000).toFixed(0)} KL •{' '}
                      {String(req.deliveriesPerWeek ?? 1)}x/week • ₹
                      {(Number(req.estimatedMonthlyMinor ?? 0) / 100).toLocaleString('en-IN')}/mo
                    </Text>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontSize: 11, color: isPending ? '#B45309' : '#047857', fontWeight: '600', flex: 1 }}>
                        {isPending
                          ? 'Waiting for Admin approval & agreement'
                          : req.assignedSupplierName
                            ? `Supplier: ${String(req.assignedSupplierName)} (${String(req.assignedSupplierMobile || '')})`
                            : req.agreementStatus === 'SIGNED'
                              ? 'Agreement Signed • Waiting for Supplier'
                              : req.agreementStatus === 'PENDING_SIGNATURE'
                                ? 'Agreement Ready • Tap to Read & Sign'
                                : 'Approved • Tap to view details'}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: COLORS.primary }}>
                        Details →
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {renderDetailModal()}
    </BottomSheetScreen>
  );
}

const styles = StyleSheet.create({
  emptyWrap: { padding: 24, alignItems: 'center', gap: 12, marginTop: 32 },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EAF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 20 },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  heroSummary: {
    flexDirection: 'row',
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatVal: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  heroStatLbl: { fontSize: 10, fontWeight: '700', color: '#CBD5E1', marginTop: 2 },
  heroDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.2)' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    gap: 10,
  },
  itemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  itemCode: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  itemName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  subText: { fontSize: 12, color: '#64748B' },
  badge: { backgroundColor: '#D8F5F0', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#009F9A' },
  progressTrack: { height: 8, backgroundColor: '#E2E8F0', borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: 8, backgroundColor: COLORS.primary, borderRadius: 999 },
  statsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  statBox: {
    flex: 1,
    backgroundColor: '#F2FAFD',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  statNum: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  statLbl: { fontSize: 10, color: '#64748B', marginTop: 2 },
  cta: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  // Detail Bottom Popup Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 38, 28, 0.55)',
    justifyContent: 'flex-end',
  },
  detailSheet: {
    backgroundColor: '#F8FBFE',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '88%',
  },
  sheetHandle: {
    width: 44,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginBottom: 12,
  },
  sheetCode: { fontSize: 11, fontWeight: '800', color: '#0284C7' },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: COLORS.primary },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EAF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#DCE8F2',
    gap: 8,
  },
  sectionMiniTitle: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  stepperRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginVertical: 6 },
  stepItem: { flex: 1, alignItems: 'center', position: 'relative' },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  stepCircleDone: { backgroundColor: '#009F9A' },
  stepLbl: { fontSize: 10, color: '#64748B', marginTop: 4, textAlign: 'center' },
  stepLine: {
    position: 'absolute',
    top: 12,
    left: '55%',
    right: '-45%',
    height: 2,
    backgroundColor: '#E2E8F0',
    zIndex: 1,
  },
  stepLineDone: { backgroundColor: '#009F9A' },
  statusCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  metricGrid: { flexDirection: 'row', gap: 8 },
  metricTile: {
    flex: 1,
    backgroundColor: '#F2FAFD',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    gap: 2,
  },
  metricVal: { fontSize: 16, fontWeight: '900', color: COLORS.primary },
  metricLbl: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  infoText: { flex: 1, fontSize: 12, color: '#334155', lineHeight: 17 },
  contactCard: { flexDirection: 'row', gap: 10, backgroundColor: '#F8FAFC', padding: 10, borderRadius: 10 },
  contactRole: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  contactName: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  contactMob: { fontSize: 11, fontWeight: '600', color: COLORS.primary },
  personCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  personAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#009F9A',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  callBtnTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: 10,
  },
  pdfBtnTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  invoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: 10,
  },
  outlineBtnTxt: { color: COLORS.primary, fontSize: 12, fontWeight: '800' },
});
