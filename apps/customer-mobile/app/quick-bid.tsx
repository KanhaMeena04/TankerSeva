import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BottomSheetScreen } from '../src/components/BottomSheetScreen';
import { customerApi, customerHttpClient as api } from '../src/services/api';

const SIZES = [
  { label: '3,000 L', value: 3000, suggested: 950 },
  { label: '6,000 L', value: 6000, suggested: 1450 },
  { label: '10,000 L', value: 10000, suggested: 2150 },
];

export default function QuickBidScreen() {
  const router = useRouter();
  const [address, setAddress] = useState('');
  const [bookFor, setBookFor] = useState<'SELF' | 'OTHER'>('SELF');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [capacity, setCapacity] = useState(6000);
  const [offeredPrice, setOfferedPrice] = useState('1450');
  const [searching, setSearching] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [searchingModal, setSearchingModal] = useState<{
    open: boolean;
    bookingCode: string;
    price: number;
  }>({ open: false, bookingCode: '', price: 0 });

  const { data: addrRes } = useQuery({
    queryKey: ['quick-bid-addresses'],
    queryFn: () => customerApi.customers.listAddresses(),
  });
  const savedAddresses = addrRes?.data ?? [];

  const handleSearchTanker = async () => {
    setFormError(null);
    if (!address.trim()) {
      setFormError('Delivery address is required.');
      return;
    }
    if (bookFor === 'OTHER' && (!recipientName.trim() || recipientPhone.replace(/\D/g, '').length < 10)) {
      setFormError('Enter recipient name and 10-digit mobile number.');
      return;
    }
    const priceRupees = Number(offeredPrice);
    if (!priceRupees || priceRupees < 300) {
      setFormError('Please enter a valid offer price (minimum ₹300).');
      return;
    }
    setSearching(true);
    try {
      const res = await api.post<{ bookingCode: string }>('/bookings/quick-bid', {
        address: address.trim(),
        capacityLiters: capacity,
        offeredPriceMinor: Math.round(priceRupees * 100),
        bookFor,
        recipientName: bookFor === 'OTHER' ? recipientName.trim() : undefined,
        recipientPhone: bookFor === 'OTHER' ? recipientPhone.trim() : undefined,
      });
      setSearchingModal({
        open: true,
        bookingCode: res.data?.bookingCode ?? 'BID-LIVE',
        price: priceRupees,
      });
    } catch (err) {
      Alert.alert('Request Failed', err instanceof Error ? err.message : 'Unable to broadcast request');
    } finally {
      setSearching(false);
    }
  };

  return (
    <BottomSheetScreen
      title="Quick Bid • Offer Your Price"
      subtitle="Set your fare & search nearby verified tankers"
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>
              1. Delivery Location <Text style={styles.reqStar}>*</Text>
            </Text>
              <TouchableOpacity onPress={() => router.push('/profile/addresses')}>
                <Text style={styles.addNewLink}>+ Add New</Text>
              </TouchableOpacity>
            </View>

            {savedAddresses.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {savedAddresses.map((item) => {
                    const addrText = (item as { fullAddress?: string; address?: string }).fullAddress ?? (item as { address?: string }).address ?? '';
                    const full = `${item.label ? `${item.label}: ` : ''}${addrText}`;
                    const selected = address === full;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[styles.addrChip, selected && styles.addrChipActive]}
                        onPress={() => setAddress(full)}
                      >
                        <Text style={[styles.addrChipText, selected && { color: '#FFFFFF' }]}>
                          {item.label || addrText.slice(0, 18)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            )}

            <TextInput
              style={styles.input}
              placeholder="Enter delivery address / landmark"
              value={address}
              onChangeText={setAddress}
              multiline
            />

            <View style={styles.toggleRow}>
              {(['SELF', 'OTHER'] as const).map((mode) => (
                <TouchableOpacity
                  key={mode}
                  style={[styles.toggleBtn, bookFor === mode && styles.toggleBtnActive]}
                  onPress={() => setBookFor(mode)}
                >
                  <Text style={[styles.toggleText, bookFor === mode && { color: '#FFFFFF' }]}>
                    {mode === 'SELF' ? 'Book for Self' : 'Book for Other'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {bookFor === 'OTHER' && (
              <View style={{ gap: 8, marginTop: 10 }}>
                <TextInput
                  style={styles.input}
                  placeholder="Recipient Full Name *"
                  value={recipientName}
                  onChangeText={setRecipientName}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Recipient 10-Digit Mobile *"
                  value={recipientPhone}
                  onChangeText={setRecipientPhone}
                  keyboardType="phone-pad"
                />
              </View>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>2. Select Tanker Size</Text>
            <View style={styles.sizeRow}>
              {SIZES.map((s) => (
                <TouchableOpacity
                  key={s.value}
                  style={[styles.sizeBtn, capacity === s.value && styles.sizeBtnActive]}
                  onPress={() => {
                    setCapacity(s.value);
                    setOfferedPrice(String(s.suggested));
                  }}
                >
                  <Text style={[styles.sizeLabel, capacity === s.value && { color: '#FFF' }]}>
                    {s.label}
                  </Text>
                  <Text style={[styles.sizeSub, capacity === s.value && { color: '#E0F2FE' }]}>
                    Est. ₹{s.suggested}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>
              3. Offer Your Price (₹) <Text style={styles.reqStar}>*</Text>
            </Text>
            <Text style={styles.hint}>
              Set your fare — nearby verified tanker partners can accept immediately.
            </Text>
            <TextInput
              style={[
                styles.priceInput,
                formError && (!Number(offeredPrice) || Number(offeredPrice) < 300) && styles.inputError,
              ]}
              keyboardType="numeric"
              value={offeredPrice}
              onChangeText={(t) => {
                setOfferedPrice(t);
                if (formError) setFormError(null);
              }}
            />
          </View>

          {formError ? (
            <View style={styles.errBanner}>
              <Text style={styles.errBannerTxt}>{formError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.searchBtn}
            onPress={handleSearchTanker}
            disabled={searching}
          >
            {searching ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.searchBtnText}>Search Nearby Tankers →</Text>
            )}
          </TouchableOpacity>
        </ScrollView>

      <Modal visible={searchingModal.open} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ActivityIndicator size="large" color="#123456" />
            <Text style={styles.modalTitle}>Searching Nearby Tankers</Text>
            <Text style={styles.modalSub}>
              Request {searchingModal.bookingCode} ({capacity.toLocaleString()} L) sent to nearby
              verified partners at ₹{searchingModal.price}.
            </Text>
            <TouchableOpacity
              style={styles.modalBtn}
              onPress={() => {
                setSearchingModal({ open: false, bookingCode: '', price: 0 });
                router.replace('/(tabs)/bookings');
              }}
            >
              <Text style={styles.modalBtnText}>Track Request →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </BottomSheetScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2FAFD' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#123456',
    gap: 12,
  },
  backText: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: {
    backgroundColor: '#FFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#D9E8EF',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  addNewLink: { fontSize: 13, fontWeight: '700', color: '#123456' },
  addrChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    backgroundColor: '#F8FAFC',
  },
  addrChipActive: { backgroundColor: '#123456', borderColor: '#123456' },
  addrChipText: { fontSize: 12, fontWeight: '700', color: '#123456' },
  label: { fontSize: 15, fontWeight: '700', color: '#123456' },
  reqStar: { color: '#DC2626', fontWeight: '900' },
  inputError: { borderColor: '#DC2626', borderWidth: 1.5, backgroundColor: '#FEF2F2' },
  errBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 10,
    padding: 10,
  },
  errBannerTxt: { color: '#DC2626', fontSize: 12.5, fontWeight: '700' },
  hint: { fontSize: 12, color: '#64748B', marginBottom: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#D9E8EF',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#123456',
    minHeight: 46,
  },
  toggleRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  toggleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  toggleBtnActive: { backgroundColor: '#123456', borderColor: '#123456' },
  toggleText: { fontSize: 12, fontWeight: '700', color: '#123456' },
  sizeRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  sizeBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  sizeBtnActive: { backgroundColor: '#123456', borderColor: '#123456' },
  sizeLabel: { fontSize: 14, fontWeight: '700', color: '#123456' },
  sizeSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  priceInput: {
    borderWidth: 1.5,
    borderColor: '#123456',
    borderRadius: 10,
    padding: 12,
    fontSize: 22,
    fontWeight: '700',
    color: '#123456',
    textAlign: 'center',
  },
  searchBtn: {
    backgroundColor: '#123456',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  searchBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#123456' },
  modalSub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  modalBtn: {
    backgroundColor: '#123456',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 4,
  },
  modalBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});
