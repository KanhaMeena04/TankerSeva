import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { customerHttpClient as api } from '../src/services/api';

const SIZES = [
  { label: '3,000 L', value: 3000, suggested: 950 },
  { label: '6,000 L', value: 6000, suggested: 1450 },
  { label: '10,000 L', value: 10000, suggested: 2150 },
];

export default function QuickBidScreen() {
  const router = useRouter();
  const [address, setAddress] = useState('');
  const [capacity, setCapacity] = useState(6000);
  const [offeredPrice, setOfferedPrice] = useState('1450');
  const [searching, setSearching] = useState(false);

  const handleSearchTanker = async () => {
    if (!address.trim()) {
      Alert.alert('Address Required', 'Please enter your delivery address.');
      return;
    }
    const priceRupees = Number(offeredPrice);
    if (!priceRupees || priceRupees < 300) {
      Alert.alert('Invalid Price', 'Please enter a valid offer price (min ₹300).');
      return;
    }
    setSearching(true);
    try {
      const res = await api.post<{ bookingCode: string }>('/bookings/quick-bid', {
        address: address.trim(),
        capacityLiters: capacity,
        offeredPriceMinor: Math.round(priceRupees * 100),
      });
      Alert.alert(
        'Searching Nearby Tankers',
        `Request ${res.data?.bookingCode ?? ''} sent to nearby verified suppliers at ₹${priceRupees}. You will be notified as soon as a partner accepts!`,
        [{ text: 'Track Request', onPress: () => router.replace('/(tabs)/bookings') }]
      );
    } catch (err) {
      Alert.alert('Request Failed', err instanceof Error ? err.message : 'Unable to broadcast request');
    } finally {
      setSearching(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Quick Bid • Offer Your Price</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Delivery Location</Text>
          <TextInput
            placeholder="Enter house/flat, street & landmark"
            style={styles.input}
            value={address}
            onChangeText={setAddress}
            multiline
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>2. Select Tanker Size</Text>
          <View style={styles.row}>
            {SIZES.map((s) => (
              <TouchableOpacity
                key={s.value}
                onPress={() => {
                  setCapacity(s.value);
                  setOfferedPrice(String(s.suggested));
                }}
                style={[styles.sizeChip, capacity === s.value && styles.sizeChipActive]}
              >
                <Text style={[styles.sizeText, capacity === s.value && styles.sizeTextActive]}>
                  {s.label}
                </Text>
                <Text style={[styles.sugText, capacity === s.value && styles.sizeTextActive]}>
                  Est. ₹{s.suggested}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>3. Offer Your Price (₹)</Text>
          <Text style={styles.sub}>
            Set your fare — nearby verified tanker partners can accept immediately.
          </Text>
          <TextInput
            keyboardType="numeric"
            style={styles.priceInput}
            value={offeredPrice}
            onChangeText={setOfferedPrice}
          />
        </View>

        <TouchableOpacity
          style={styles.cta}
          disabled={searching}
          onPress={() => void handleSearchTanker()}
        >
          {searching ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaText}>Search Nearby Tankers →</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#123456' },
  sub: { fontSize: 12, color: '#64748B' },
  input: {
    borderWidth: 1,
    borderColor: '#D9E8EF',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', gap: 8 },
  sizeChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#F2FAFD',
  },
  sizeChipActive: { backgroundColor: '#0878C9', borderColor: '#0878C9' },
  sizeText: { fontSize: 13, fontWeight: '800', color: '#123456' },
  sugText: { fontSize: 11, color: '#64748B', marginTop: 2 },
  sizeTextActive: { color: '#FFFFFF' },
  priceInput: {
    borderWidth: 1.5,
    borderColor: '#0878C9',
    borderRadius: 12,
    padding: 12,
    fontSize: 22,
    fontWeight: '800',
    color: '#0878C9',
    textAlign: 'center',
  },
  cta: {
    backgroundColor: '#009F9A',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ctaText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
});
