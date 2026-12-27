import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
  Modal,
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
import {
  fetchSupplierOpportunities,
  submitBidApiIfLive,
  useBidsStore,
} from '../../src/store/bidsStore';
import { BidAgreementModal } from '../../src/components/BidAgreementModal';
import { COLORS } from '../../src/theme/colors';
import { formatInrCompact } from '../../src/utils/bookingUi';

const COMMITMENTS = [
  'Daily (As per schedule)',
  'Alternate Days',
  'Weekdays Only (Mon–Fri)',
  'One-time Delivery',
];

export default function PlaceBidScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const addBid = useBidsStore((s) => s.addBid);
  const hydrate = useBidsStore((s) => s.hydrate);
  const hydrated = useBidsStore((s) => s.hydrated);
  const [agreed, setAgreed] = useState(false);
  const [agreementOpen, setAgreementOpen] = useState(false);

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  const { data } = useQuery({
    queryKey: ['sup-b2b-opportunities'],
    queryFn: fetchSupplierOpportunities,
  });

  const opportunity = (data?.items ?? []).find((o) => o.id === id);

  const [rateInput, setRateInput] = useState('');
  const [availability, setAvailability] = useState('');
  const [commitment, setCommitment] = useState(COMMITMENTS[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commitModalOpen, setCommitModalOpen] = useState(false);

  useEffect(() => {
    if (opportunity && !rateInput) {
      setRateInput(String(Math.round(opportunity.expectedRateMinor / 100)));
      setAvailability(`${opportunity.tankersPerDay} ${opportunity.tankersPerDay === 1 ? 'Tanker' : 'Tankers'}`);
      if (opportunity.kind === 'SCHEDULED') {
        setCommitment('One-time Delivery');
      }
    }
  }, [opportunity, rateInput]);

  if (!opportunity) {
    return (
      <View style={styles.root}>
        <StatusBar style="dark" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
            </Pressable>
            <Text style={styles.headerTitle}>Place Bid</Text>
            <View style={{ width: 40 }} />
          </SafeAreaView>
        </View>
        <View style={styles.center}>
          <Text style={styles.missingText}>Opportunity not found.</Text>
          <Pressable style={styles.backPrimaryBtn} onPress={() => router.back()}>
            <Text style={styles.backPrimaryText}>Go Back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const parsedRateMajor = Number(rateInput.replace(/[^0-9.]/g, ''));
  const rateMinor = Number.isFinite(parsedRateMajor) ? Math.round(parsedRateMajor * 100) : 0;
  const estTotalMinor =
    opportunity.kind === 'CONTRACT'
      ? rateMinor * opportunity.tankersPerDay * 30
      : rateMinor * opportunity.tankersPerDay;

  const handleSubmit = async () => {
    if (rateMinor <= 0) {
      Alert.alert('Invalid Rate', 'Please enter a valid rate per tanker.');
      return;
    }
    setSubmitting(true);
    try {
      const syncedToApi = await submitBidApiIfLive(opportunity, rateMinor, message.trim());
      const created = await addBid({
        opportunityId: opportunity.id,
        opportunityTitle: opportunity.title,
        location: opportunity.location,
        kind: opportunity.kind,
        category: opportunity.category,
        contractNumber: opportunity.contractNumber,
        periodLabel: opportunity.periodLabel,
        durationMonths: opportunity.durationMonths,
        tankersPerDay: opportunity.tankersPerDay,
        capacityLiters: opportunity.capacityLiters,
        deliveryTimeLabel: opportunity.deliveryTimeLabel,
        proposedRateMinor: rateMinor,
        estimatedTotalMinor: estTotalMinor,
        tankerAvailability: availability.trim() || `${opportunity.tankersPerDay} Tankers`,
        deliveryCommitment: commitment,
        message: message.trim(),
        status: 'PENDING',
        syncedToApi,
      });
      Alert.alert(
        'Bid Submitted!',
        syncedToApi
          ? `Your bid ${created.id} has been sent to Admin for review.`
          : `Your bid ${created.id} has been saved in My Bids (preview mode).`,
        [
          { text: 'View Bid Details', onPress: () => router.replace(`/bids/${created.id}`) },
          { text: 'My Bids', onPress: () => router.replace('/bids/my-bids') },
        ]
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color={COLORS.navy} />
          </Pressable>
          <Text style={styles.headerTitle}>Place Bid</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Summary Card */}
        <View style={styles.card}>
          <View style={styles.sumTop}>
            <View style={styles.iconBox}>
              <MaterialCommunityIcons
                name={opportunity.kind === 'CONTRACT' ? 'home-city-outline' : 'water'}
                size={24}
                color={COLORS.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{opportunity.title}</Text>
              <Text style={styles.loc}>{opportunity.location}</Text>
            </View>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>
                {opportunity.kind === 'CONTRACT' ? 'Bulk Contract' : 'Scheduled'}
              </Text>
            </View>
          </View>

          <View style={styles.sumDetails}>
            <DetailRow label="Period" value={opportunity.periodLabel} />
            <DetailRow
              label="Requirement"
              value={`${opportunity.tankersPerDay} Tankers (${opportunity.capacityLiters.toLocaleString('en-IN')} L)`}
            />
            <DetailRow label="Delivery Time" value={opportunity.deliveryTimeLabel} />
            <DetailRow
              label="Expected Rate"
              value={`${formatInrCompact(opportunity.expectedRateMinor)} / Tanker`}
              isLast
            />
          </View>
        </View>

        {/* Your Bid Details Form */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Your Bid Details</Text>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Your Rate (per Tanker) <Text style={styles.req}>*</Text>
            </Text>
            <View style={styles.rateRow}>
              <View style={styles.inputRow}>
                <Text style={styles.rupee}>₹</Text>
                <TextInput
                  value={rateInput}
                  onChangeText={(txt) => setRateInput(txt.replace(/[^0-9.]/g, ''))}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={COLORS.muted}
                  style={styles.input}
                />
              </View>
            </View>
            <View style={styles.calcStrip}>
              <Ionicons name="calculator-outline" size={16} color={COLORS.teal} />
              <Text style={styles.calcText}>
                {opportunity.tankersPerDay} Tankers × {formatInrCompact(rateMinor)}
                {opportunity.kind === 'CONTRACT' ? ' × 30 days' : ''} ={' '}
                <Text style={{ fontWeight: '900', color: COLORS.navy }}>
                  {formatInrCompact(estTotalMinor)}
                  {opportunity.kind === 'CONTRACT' ? ' / Month' : ' Total'}
                </Text>
              </Text>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Tanker Availability <Text style={styles.req}>*</Text>
            </Text>
            <View style={styles.inputRow}>
              <MaterialCommunityIcons name="tanker-truck" size={18} color={COLORS.muted} />
              <TextInput
                value={availability}
                onChangeText={setAvailability}
                placeholder="e.g. 5 Tankers"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Delivery Commitment <Text style={styles.req}>*</Text>
            </Text>
            <Pressable style={styles.inputRow} onPress={() => setCommitModalOpen(true)}>
              <Ionicons name="time-outline" size={18} color={COLORS.muted} />
              <Text style={styles.pickerText}>{commitment}</Text>
              <Ionicons name="chevron-down" size={18} color={COLORS.navy} />
            </Pressable>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Message (Optional)</Text>
            <View style={styles.noteBox}>
              <TextInput
                value={message}
                onChangeText={(txt) => setMessage(txt.slice(0, 200))}
                multiline
                placeholder="Mention water quality, reliability or fleet readiness..."
                placeholderTextColor={COLORS.muted}
                style={styles.noteInput}
                textAlignVertical="top"
              />
              <Text style={styles.charCount}>{message.length}/200</Text>
            </View>
          </View>
        </View>

        {/* Agreement & Mandatory Consent Card */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={styles.sectionTitle}>Supply Agreement</Text>
            <Pressable
              onPress={() => setAgreementOpen(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: '#EDF2F7',
                paddingHorizontal: 11,
                paddingVertical: 7,
                borderRadius: 10,
              }}
            >
              <Ionicons name="document-text-outline" size={15} color={COLORS.primary} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.primary }}>
                View Agreement
              </Text>
            </Pressable>
          </View>

          <Text style={{ fontSize: 11.5, color: '#B45309', fontWeight: '700', backgroundColor: '#FEF3C7', padding: 9, borderRadius: 10 }}>
            Must read and agree to the Agreement before placing a bid. / बोली लगाने से पहले एग्रीमेंट को पढ़ना और सहमत होना अनिवार्य है।
          </Text>

          <Pressable
            onPress={() => setAgreed((prev) => !prev)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: 1.5,
                borderColor: COLORS.primary,
                backgroundColor: agreed ? COLORS.primary : '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {agreed && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
            </View>
            <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.navy }}>
              I have read and agree to the B2B Supply Agreement
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          disabled={submitting || !agreed}
          style={[styles.submitBtn, (submitting || !agreed) && { opacity: 0.5 }]}
          onPress={() => void handleSubmit()}
        >
          <Text style={styles.submitBtnText}>
            {submitting ? 'Submitting...' : 'Submit Bid'}
          </Text>
          <Ionicons name="checkmark-circle-outline" size={19} color={COLORS.surface} />
        </Pressable>
      </SafeAreaView>

      {/* Commitment Modal */}
      <Modal
        visible={commitModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCommitModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setCommitModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Delivery Commitment</Text>
            {COMMITMENTS.map((item) => {
              const selected = item === commitment;
              return (
                <Pressable
                  key={item}
                  style={[styles.optRow, selected && styles.optRowActive]}
                  onPress={() => {
                    setCommitment(item);
                    setCommitModalOpen(false);
                  }}
                >
                  <Text style={[styles.optText, selected && { color: COLORS.primary, fontWeight: '800' }]}>
                    {item}
                  </Text>
                  {selected && <Ionicons name="checkmark-circle" size={19} color={COLORS.primary} />}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      <BidAgreementModal
        visible={agreementOpen}
        opportunity={opportunity}
        agreed={agreed}
        onAgreeChange={setAgreed}
        onClose={() => setAgreementOpen(false)}
      />
    </View>
  );
}

function DetailRow({ label, value, isLast }: { label: string; value: string; isLast?: boolean }) {
  return (
    <View style={[styles.dRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.dLabel}>{label}</Text>
      <Text style={styles.dVal}>{value}</Text>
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
  content: { padding: 16, paddingBottom: 28, gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  missingText: { fontSize: 15, color: COLORS.muted, fontWeight: '600' },
  backPrimaryBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 12 },
  backPrimaryText: { color: COLORS.surface, fontWeight: '800' },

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
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.navy },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 14,
    ...SOFT_SHADOW,
  },
  sumTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15.5, fontWeight: '800', color: COLORS.text },
  loc: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  typeBadge: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  typeBadgeText: { fontSize: 10, fontWeight: '800', color: COLORS.teal },

  sumDetails: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  dRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  dLabel: { fontSize: 12.5, color: COLORS.muted, flexShrink: 0 },
  dVal: { fontSize: 12.5, fontWeight: '700', color: COLORS.text, textAlign: 'right', flex: 1, flexShrink: 1 },

  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  fieldGroup: { gap: 7 },
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.text },
  req: { color: COLORS.danger },
  rateRow: { flexDirection: 'row', alignItems: 'center' },
  inputRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    height: 50,
  },
  rupee: { fontSize: 18, fontWeight: '800', color: COLORS.muted },
  input: { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.text, paddingVertical: 0 },
  pickerText: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.text },
  calcStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  calcText: { flex: 1, fontSize: 12, color: COLORS.muted },

  noteBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 96,
    justifyContent: 'space-between',
  },
  noteInput: { fontSize: 13.5, color: COLORS.text, minHeight: 68, padding: 0 },
  charCount: { fontSize: 11, color: COLORS.muted, textAlign: 'right' },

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
  submitBtnText: { fontSize: 15.5, fontWeight: '800', color: COLORS.surface },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.48)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 8,
  },
  sheetHandle: {
    width: 44,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 8,
  },
  sheetTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  optRowActive: { borderColor: COLORS.primary },
  optText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
});
