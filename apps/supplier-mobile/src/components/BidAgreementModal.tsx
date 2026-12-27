import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supplierApi } from '../services/api';
import type { OpportunityRecord } from '../store/bidsStore';
import { COLORS } from '../theme/colors';
import { formatInrCompact } from '../utils/bookingUi';

interface BidAgreementModalProps {
  visible: boolean;
  opportunity: OpportunityRecord | null;
  agreed: boolean;
  onAgreeChange: (next: boolean) => void;
  onClose: () => void;
}

export function BidAgreementModal({
  visible,
  opportunity,
  agreed,
  onAgreeChange,
  onClose,
}: BidAgreementModalProps) {
  const [localChecked, setLocalChecked] = useState(agreed);

  const { data: tplRes } = useQuery({
    queryKey: ['supplier-agreement-template'],
    queryFn: () => supplierApi.suppliers.getAgreementTemplate(),
    enabled: visible,
    staleTime: 60_000,
  });

  if (!visible || !opportunity) return null;

  const tpl = tplRes?.data;
  const agreementTitle = tpl?.agreementTitle || 'TankerSeva Partner Agreement';
  const agreementSubtitle =
    tpl?.agreementSubtitle || 'B2B / Scheduled Water Tanker Supply Contract';
  const clause1 =
    tpl?.agreementClause1 ||
    `Supplier guarantees clean, uncontaminated water matching the booked tanker capacity (${opportunity.capacityLiters.toLocaleString('en-IN')} L) on every trip.`;
  const clause2 =
    tpl?.agreementClause2 ||
    `Tanker must arrive within the assigned slot (${opportunity.deliveryTimeLabel}) with live GPS tracking enabled and Gate PIN verification at delivery.`;
  const clause3 =
    tpl?.agreementClause3 ||
    "Payouts are settled as per TankerSeva B2B settlement cycles to the partner's verified bank account after delivery confirmation.";
  const clause4 =
    tpl?.agreementClause4 ||
    'Repeated delays, unapproved cancellations, or quality disputes may result in bid cancellation or penalty under Admin review.';
  const hindiNote =
    tpl?.agreementHindiNote ||
    'बोली (Bid) लगाने से पहले इस एग्रीमेंट की सभी शर्तों (समय पर डिलीवरी, सही पानी की गुणवत्ता, और गेट पिन वेरिफिकेशन) को पढ़ना और सहमत होना अनिवार्य है।';

  const checked = agreed || localChecked;
  const rate = formatInrCompact(opportunity.expectedRateMinor);
  const total = formatInrCompact(opportunity.estimatedMonthlyMinor);

  const handleConfirmAgree = () => {
    setLocalChecked(true);
    onAgreeChange(true);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                Supply Agreement (PDF View)
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {opportunity.title} · {opportunity.contractNumber}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.navy} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.docScroll}
            contentContainerStyle={styles.docScrollContent}
            showsVerticalScrollIndicator
          >
            <View style={styles.a4Page}>
              <View style={styles.a4Header}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.brandTitle}>{agreementTitle}</Text>
                  <Text style={styles.brandSub}>{agreementSubtitle}</Text>
                </View>
                <View style={styles.refPill}>
                  <Text style={styles.refPillText}>{opportunity.contractNumber}</Text>
                </View>
              </View>

              <Text style={styles.secHeading}>1. Contract &amp; Supply Summary</Text>
              <View style={styles.tableBox}>
                {[
                  ['Client / Society', opportunity.title],
                  ['Delivery Location', opportunity.location],
                  [
                    'Contract Type',
                    opportunity.kind === 'CONTRACT' ? 'Bulk Monthly Contract' : 'Scheduled Supply',
                  ],
                  ['Supply Period', opportunity.periodLabel],
                  [
                    'Daily Requirement',
                    `${opportunity.tankersPerDay} Tanker(s) · ${opportunity.capacityLiters.toLocaleString('en-IN')} L`,
                  ],
                  ['Delivery Window', opportunity.deliveryTimeLabel],
                  [
                    'Expected Rate',
                    `${rate} / Tanker (${total}${opportunity.kind === 'CONTRACT' ? ' / mo' : ''})`,
                  ],
                ].map(([k, v], idx, arr) => (
                  <View
                    key={k}
                    style={[
                      styles.tableRow,
                      idx === arr.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <Text style={styles.tableKey}>{k}</Text>
                    <Text style={styles.tableVal}>{v}</Text>
                  </View>
                ))}
              </View>

              <Text style={styles.secHeading}>2. Supplier Terms &amp; Commitments</Text>
              <Text style={styles.clause}>
                <Text style={styles.clauseBold}>2.1 Water Quality &amp; Quantity: </Text>
                {clause1}
              </Text>
              <Text style={styles.clause}>
                <Text style={styles.clauseBold}>2.2 Punctuality &amp; GPS Tracking: </Text>
                {clause2}
              </Text>
              <Text style={styles.clause}>
                <Text style={styles.clauseBold}>2.3 Payment &amp; Settlement: </Text>
                {clause3}
              </Text>
              <Text style={styles.clause}>
                <Text style={styles.clauseBold}>2.4 Compliance &amp; Penalty: </Text>
                {clause4}
              </Text>

              <View style={styles.hindiBox}>
                <Text style={styles.hindiText}>
                  <Text style={{ fontWeight: '800' }}>नियम एवं शर्तें (Hindi): </Text>
                  {hindiNote}
                </Text>
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              style={styles.checkRow}
              onPress={() => {
                const next = !checked;
                setLocalChecked(next);
                onAgreeChange(next);
              }}
            >
              <View style={[styles.checkbox, checked && styles.checkboxActive]}>
                {checked && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
              </View>
              <Text style={styles.checkText}>
                I have read and agree to the Terms &amp; Agreement
              </Text>
            </Pressable>

            <Pressable style={styles.agreeBtn} onPress={handleConfirmAgree}>
              <Text style={styles.agreeBtnText}>Agree &amp; Continue</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.5)',
    padding: 12,
    justifyContent: 'center',
  },
  card: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '900', color: COLORS.navy },
  sub: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docScroll: { flex: 1, backgroundColor: '#F1F5F9' },
  docScrollContent: { padding: 12 },
  a4Page: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1.2,
    borderColor: '#123456',
    padding: 14,
    gap: 10,
  },
  a4Header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 2,
    borderBottomColor: COLORS.primary,
    paddingBottom: 10,
    gap: 8,
  },
  brandTitle: { fontSize: 16, fontWeight: '900', color: COLORS.primary },
  brandSub: { fontSize: 11, fontWeight: '700', color: COLORS.muted, marginTop: 2 },
  refPill: {
    backgroundColor: '#EDF2F7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  refPillText: { fontSize: 10.5, fontWeight: '800', color: COLORS.navy },
  secHeading: { fontSize: 13.5, fontWeight: '900', color: COLORS.navy, marginTop: 4 },
  tableBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 10,
  },
  tableKey: { width: '38%', fontSize: 11.5, fontWeight: '700', color: COLORS.navy },
  tableVal: { flex: 1, fontSize: 11.5, fontWeight: '600', color: '#334155', textAlign: 'right' },
  clause: { fontSize: 12, lineHeight: 18, color: '#334155' },
  clauseBold: { fontWeight: '800', color: COLORS.navy },
  hindiBox: {
    backgroundColor: '#F8FAFC',
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
    padding: 10,
    borderRadius: 6,
    marginTop: 4,
  },
  hindiText: { fontSize: 11.5, lineHeight: 17, color: '#1E293B' },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    gap: 10,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: COLORS.primary,
  },
  checkText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
  },
  agreeBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agreeBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
