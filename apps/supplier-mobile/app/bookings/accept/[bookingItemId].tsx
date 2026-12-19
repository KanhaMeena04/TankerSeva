import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { ApiClientError } from '@tankerseva/api-client';
import { supplierApi } from '../../../src/services/api';
import { COLORS } from '../../../src/theme/colors';
import { formatInrCompact } from '../../../src/utils/bookingUi';

interface OfferRecord {
  _id: string;
  expiresAt?: string;
  bookingItemId: {
    _id: string;
    waterCategory: string;
    capacityLiters: number;
    pricing?: { totalMinor?: number };
  };
  bookingId: {
    bookingCode: string;
    deliveryAddress?: {
      houseOrFlat?: string;
      societyOrBuilding?: string;
      localityName?: string;
      contactName?: string;
      contactMobile?: string;
    };
  };
}

type TankerTab = 'AVAILABLE' | 'ALL';

export default function AcceptBookingScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { bookingItemId } = useLocalSearchParams<{ bookingItemId: string }>();

  const [tab, setTab] = useState<TankerTab>('AVAILABLE');
  const [selectedTankerId, setSelectedTankerId] = useState<string>('');
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [etaMinutes, setEtaMinutes] = useState('35');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data: offersRes, isLoading } = useQuery({
    queryKey: ['sup-offers'],
    queryFn: () => supplierApi.suppliers.listIncomingOffers(),
  });
  const { data: tankersRes } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });
  const { data: driversRes } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });

  const offers = (offersRes?.data as OfferRecord[]) ?? [];
  const tankers = tankersRes?.data ?? [];
  const drivers = driversRes?.data ?? [];

  const offer = offers.find((o) => o.bookingItemId?._id === bookingItemId);

  const availableTankers = useMemo(() => {
    if (!offer) return tankers.filter((t) => t.status === 'AVAILABLE');
    return tankers.filter(
      (t) =>
        t.status === 'AVAILABLE' &&
        t.capacityLiters === offer.bookingItemId.capacityLiters &&
        t.waterEligibility.includes(offer.bookingItemId.waterCategory as never)
    );
  }, [tankers, offer]);

  const listToShow = tab === 'AVAILABLE' ? availableTankers : tankers;
  const activeTankerId = selectedTankerId || availableTankers[0]?.id || '';
  const selectedTanker = tankers.find((t) => t.id === activeTankerId);
  const activeDriverId =
    selectedDriverId ||
    selectedTanker?.assignedDriverId ||
    drivers.find((d) => d.assignedTankerId === selectedTanker?.id)?.id ||
    '';
  const selectedDriver = drivers.find((d) => d.id === activeDriverId);

  const acceptMutation = useMutation({
    mutationFn: () =>
      supplierApi.suppliers.acceptOffer(String(bookingItemId), {
        tankerId: activeTankerId,
        driverId: activeDriverId || undefined,
        estimatedArrivalMinutes: Number(etaMinutes) || 35,
      }),
    onSuccess: () => {
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['sup-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
      void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
      router.replace(`/bookings/${bookingItemId}`);
    },
    onError: (err) => {
      setConfirmOpen(false);
      Alert.alert(
        'Cannot Accept Booking',
        err instanceof ApiClientError ? err.message : (err as Error).message
      );
    },
  });

  const addr = offer?.bookingId?.deliveryAddress;
  const addressLine = [addr?.houseOrFlat, addr?.societyOrBuilding, addr?.localityName]
    .filter(Boolean)
    .join(', ');
  const amountMinor = offer?.bookingItemId?.pricing?.totalMinor ?? 0;

  if (isLoading) {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={21} color={COLORS.surface} />
            </Pressable>
            <Text style={styles.headerTitle}>Accept Booking</Text>
            <View style={{ width: 40 }} />
          </SafeAreaView>
        </View>
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      </View>
    );
  }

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
          <Text style={styles.headerTitle}>Accept Booking</Text>
          <Pressable
            style={styles.rejectIconBtn}
            onPress={() => router.push(`/bookings/reject/${bookingItemId}`)}
          >
            <Ionicons name="close" size={20} color="#FCA5A5" />
          </Pressable>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Booking Summary Banner */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <Text style={styles.bookingCode}>
              #{offer?.bookingId?.bookingCode ?? 'NEW-REQUEST'}
            </Text>
            <View style={styles.newPill}>
              <View style={styles.newDot} />
              <Text style={styles.newText}>New</Text>
            </View>
          </View>

          <View style={styles.summaryLine}>
            <Ionicons name="location-outline" size={15} color={COLORS.navy} />
            <Text style={styles.summaryText} numberOfLines={2}>
              {addressLine || addr?.contactName || 'Customer delivery location'}
            </Text>
          </View>

          <View style={styles.summaryLine}>
            <Ionicons name="water-outline" size={15} color={COLORS.teal} />
            <Text style={styles.summaryText}>
              {offer
                ? `${offer.bookingItemId.capacityLiters.toLocaleString('en-IN')} Liters · ${offer.bookingItemId.waterCategory}`
                : 'Tanker request'}
            </Text>
          </View>

          {amountMinor > 0 && (
            <View style={styles.amountStrip}>
              <Ionicons name="wallet-outline" size={15} color={COLORS.teal} />
              <Text style={styles.amountText}>{formatInrCompact(amountMinor)}</Text>
            </View>
          )}
        </View>

        {/* Assign Available Tanker */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Assign Available Tanker</Text>

          <View style={styles.segmentTrack}>
            <Pressable
              style={[styles.segmentBtn, tab === 'AVAILABLE' && styles.segmentBtnActive]}
              onPress={() => setTab('AVAILABLE')}
            >
              <Text style={[styles.segmentText, tab === 'AVAILABLE' && { color: COLORS.surface }]}>
                Available ({availableTankers.length})
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segmentBtn, tab === 'ALL' && styles.segmentBtnActive]}
              onPress={() => setTab('ALL')}
            >
              <Text style={[styles.segmentText, tab === 'ALL' && { color: COLORS.surface }]}>
                All Tankers ({tankers.length})
              </Text>
            </Pressable>
          </View>

          {listToShow.length === 0 ? (
            <View style={styles.emptyTankerCard}>
              <MaterialCommunityIcons name="tanker-truck" size={32} color={COLORS.muted} />
              <Text style={styles.emptyTankerTitle}>No matching free tanker</Text>
              <Text style={styles.emptyTankerSub}>
                Switch to All Tankers or mark a tanker Available in the Tankers tab.
              </Text>
            </View>
          ) : (
            <View style={styles.tankersList}>
              {listToShow.map((t) => {
                const selected = activeTankerId === t.id;
                const matchesOffer =
                  !offer ||
                  (t.status === 'AVAILABLE' &&
                    t.capacityLiters === offer.bookingItemId.capacityLiters &&
                    t.waterEligibility.includes(offer.bookingItemId.waterCategory as never));
                const d =
                  drivers.find((dr) => dr.id === t.assignedDriverId) ??
                  drivers.find((dr) => dr.assignedTankerId === t.id);

                return (
                  <Pressable
                    key={t.id}
                    disabled={!matchesOffer}
                    style={[
                      styles.tankerCard,
                      selected && styles.tankerCardActive,
                      !matchesOffer && { opacity: 0.55 },
                    ]}
                    onPress={() => {
                      setSelectedTankerId(t.id);
                      if (d) setSelectedDriverId(d.id);
                    }}
                  >
                    <View style={[styles.radioOuter, selected && styles.radioOuterActive]}>
                      {selected && <Ionicons name="checkmark" size={14} color={COLORS.surface} />}
                    </View>

                    <View style={styles.thumbWrap}>
                      <Image
                        source={require('../../../assets/tanker.png')}
                        style={styles.thumbImg}
                        resizeMode="contain"
                      />
                    </View>

                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.vehRow}>
                        <Text style={styles.vehNum}>{t.vehicleNumber}</Text>
                        <View
                          style={[
                            styles.availPill,
                            { backgroundColor: t.status === 'AVAILABLE' ? COLORS.sand : COLORS.background },
                          ]}
                        >
                          <Text
                            style={[
                              styles.availText,
                              { color: t.status === 'AVAILABLE' ? COLORS.teal : COLORS.warning },
                            ]}
                          >
                            {t.status === 'AVAILABLE' ? 'Available' : t.status.replace('_', ' ')}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.tankerMeta}>
                        {t.capacityLiters.toLocaleString('en-IN')} L ·{' '}
                        {t.waterEligibility.join(', ')}
                      </Text>
                      <Text style={styles.tankerDriver}>
                        Driver: {d ? d.name : 'Select below'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Optional Driver Picker */}
        {drivers.length > 0 && (
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>Assign Driver</Text>
            <View style={styles.driverRow}>
              {drivers.map((d) => {
                const active = activeDriverId === d.id;
                return (
                  <Pressable
                    key={d.id}
                    style={[styles.driverChip, active && styles.driverChipActive]}
                    onPress={() => setSelectedDriverId(d.id)}
                  >
                    <Ionicons
                      name="person-outline"
                      size={14}
                      color={active ? COLORS.surface : COLORS.navy}
                    />
                    <Text style={[styles.driverChipText, active && { color: COLORS.surface }]}>
                      {d.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* ETA Input */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Estimated Arrival Time (mins)</Text>
          <View style={styles.etaRow}>
            <Ionicons name="time-outline" size={19} color={COLORS.teal} />
            <TextInput
              value={etaMinutes}
              onChangeText={(txt) => setEtaMinutes(txt.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={3}
              placeholder="e.g. 35"
              placeholderTextColor={COLORS.muted}
              style={styles.etaInput}
            />
            <Text style={styles.etaSuffix}>minutes</Text>
          </View>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          disabled={!selectedTanker}
          style={[styles.confirmBtn, !selectedTanker && { opacity: 0.5 }]}
          onPress={() => setConfirmOpen(true)}
        >
          <Text style={styles.confirmBtnText}>Confirm Assignment</Text>
        </Pressable>
      </SafeAreaView>

      {/* Confirm Assignment Modal (Step 3) */}
      <Modal
        visible={confirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.confirmModal}>
            <View style={styles.confirmIconWrap}>
              <MaterialCommunityIcons name="tanker-truck" size={38} color={COLORS.teal} />
              <View style={styles.confirmCheckBadge}>
                <Ionicons name="checkmark" size={14} color={COLORS.surface} />
              </View>
            </View>

            <Text style={styles.confirmTitle}>Confirm Assignment?</Text>
            <Text style={styles.confirmSub}>
              Assign Tanker {selectedTanker?.vehicleNumber}
              {selectedDriver ? ` with Driver ${selectedDriver.name}` : ''} to Booking #
              {offer?.bookingId?.bookingCode ?? 'NEW'}?
            </Text>

            <View style={styles.confirmSummary}>
              <ConfirmLine label="Tanker" value={selectedTanker?.vehicleNumber ?? '—'} />
              <ConfirmLine label="Driver" value={selectedDriver?.name ?? 'Unassigned'} />
              <ConfirmLine
                label="Capacity"
                value={
                  offer ? `${offer.bookingItemId.capacityLiters.toLocaleString('en-IN')} L` : '—'
                }
              />
              <ConfirmLine label="ETA" value={`${Number(etaMinutes) || 35} mins`} isLast />
            </View>

            <View style={styles.confirmActions}>
              <Pressable
                style={styles.cancelBtn}
                disabled={acceptMutation.isPending}
                onPress={() => setConfirmOpen(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.okBtn}
                disabled={acceptMutation.isPending}
                onPress={() => acceptMutation.mutate()}
              >
                <Text style={styles.okBtnText}>
                  {acceptMutation.isPending ? 'Assigning...' : 'Confirm'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ConfirmLine({
  label,
  value,
  isLast,
}: {
  label: string;
  value: string;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.cRow, isLast && { borderBottomWidth: 0 }]}>
      <Text style={styles.cLabel}>{label}</Text>
      <Text style={styles.cValue}>{value}</Text>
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
  scrollContent: { padding: 16, paddingBottom: 28, gap: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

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
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.surface },

  summaryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 8,
    ...SOFT_SHADOW,
  },
  summaryTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bookingCode: { fontSize: 16, fontWeight: '900', color: COLORS.navy },
  newPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.background,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  newDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.teal },
  newText: { fontSize: 11, fontWeight: '800', color: COLORS.teal },
  summaryLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  summaryText: { flex: 1, fontSize: 13, color: COLORS.text, fontWeight: '600' },
  amountStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 2,
  },
  amountText: { fontSize: 14, fontWeight: '900', color: COLORS.teal },

  sectionBlock: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.teal },
  segmentText: { fontSize: 12.5, fontWeight: '800', color: COLORS.navy },

  emptyTankerCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    gap: 6,
  },
  emptyTankerTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  emptyTankerSub: { fontSize: 12.5, color: COLORS.muted, textAlign: 'center' },

  tankersList: { gap: 10 },
  tankerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    padding: 12,
    ...SOFT_SHADOW,
  },
  tankerCardActive: { borderColor: COLORS.teal, backgroundColor: COLORS.surface },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.8,
    borderColor: COLORS.muted,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  radioOuterActive: { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
  thumbWrap: {
    width: 58,
    height: 44,
    borderRadius: 9,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: { width: 52, height: 38 },
  vehRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  vehNum: { fontSize: 14.5, fontWeight: '800', color: COLORS.navy },
  availPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  availText: { fontSize: 10, fontWeight: '800' },
  tankerMeta: { fontSize: 12, color: COLORS.muted },
  tankerDriver: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600' },

  driverRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  driverChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: COLORS.surface,
  },
  driverChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  driverChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.navy },

  etaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    height: 50,
  },
  etaInput: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.navy },
  etaSuffix: { fontSize: 12.5, fontWeight: '600', color: COLORS.muted },

  bottomBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  confirmBtn: {
    backgroundColor: COLORS.navy,
    borderRadius: 14,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: { fontSize: 15.5, fontWeight: '800', color: COLORS.surface },

  /* Confirm Modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.52)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  confirmModal: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  confirmIconWrap: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  confirmCheckBadge: {
    position: 'absolute',
    bottom: 6,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.teal,
    borderWidth: 2,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmTitle: { fontSize: 20, fontWeight: '900', color: COLORS.navy },
  confirmSub: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 19 },
  confirmSummary: {
    width: '100%',
    backgroundColor: COLORS.background,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  cRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  cLabel: { fontSize: 13, color: COLORS.muted },
  cValue: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
  confirmActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  cancelBtn: {
    flex: 1,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.navy },
  okBtn: {
    flex: 1.2,
    backgroundColor: COLORS.teal,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  okBtnText: { fontSize: 14, fontWeight: '800', color: COLORS.surface },
});
