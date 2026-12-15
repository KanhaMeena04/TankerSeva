import { useEffect, useState } from 'react';
import {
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

export default function B2BScreen() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [location, setLocation] = useState('');
  const [quotations, setQuotations] = useState<Record<string, unknown>[]>([]);
  const [contracts, setContracts] = useState<Record<string, unknown>[]>([]);

  const loadData = async () => {
    const [qRes, cRes] = await Promise.all([
      api.get<Record<string, unknown>[]>('/b2b/quotations/me').catch(() => []),
      api.get<Record<string, unknown>[]>('/b2b/contracts/me').catch(() => []),
    ]);
    setQuotations((qRes as { data?: Record<string, unknown>[] })?.data ?? []);
    setContracts((cRes as { data?: Record<string, unknown>[] })?.data ?? []);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const submitEnquiry = async () => {
    try {
      await api.post('/b2b/enquiries', {
        businessName,
        businessCategory: 'HOUSING_SOCIETY',
        orderType: 'MONTHLY_CONTRACT',
        contactPerson,
        mobile,
        primaryLocation: location,
        waterCategory: 'POTABLE',
        dailyWaterLiters: 20000,
        monthlyWaterLiters: 600000,
        requiredTankerCapacity: 10000,
        dailyTankerCount: 2,
        preferredDeliveryTime: '06:00 AM - 09:00 AM',
        supplyFrequency: 'DAILY',
        contractDurationMonths: 6,
      });
      Alert.alert('Submitted', 'Your B2B enquiry has been sent to our enterprise team.');
      setBusinessName('');
      setLocation('');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to submit enquiry');
    }
  };

  const acceptQuote = async (id: string) => {
    try {
      await api.post(`/b2b/quotations/${id}/respond`, { action: 'ACCEPT' });
      Alert.alert('Contract Activated', 'Quotation accepted and contract is now active.');
      void loadData();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to accept quotation');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Business & B2B Water</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Request Bulk / Contract Quote</Text>
          <TextInput
            placeholder="Business / Society Name"
            style={styles.input}
            value={businessName}
            onChangeText={setBusinessName}
          />
          <TextInput
            placeholder="Contact Person"
            style={styles.input}
            value={contactPerson}
            onChangeText={setContactPerson}
          />
          <TextInput
            placeholder="Mobile (+91...)"
            style={styles.input}
            value={mobile}
            onChangeText={setMobile}
          />
          <TextInput
            placeholder="Primary Delivery Location"
            style={styles.input}
            value={location}
            onChangeText={setLocation}
          />
          <TouchableOpacity style={styles.cta} onPress={() => void submitEnquiry()}>
            <Text style={styles.ctaText}>Submit B2B Enquiry</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Quotations ({quotations.length})</Text>
          {quotations.map((q) => (
            <View key={String(q.id)} style={styles.itemRow}>
              <Text style={styles.itemTitle}>{String(q.quotationCode)} • {String(q.status)}</Text>
              {q.status === 'SENT' && (
                <TouchableOpacity
                  style={styles.acceptBtn}
                  onPress={() => void acceptQuote(String(q.id))}
                >
                  <Text style={styles.ctaText}>Accept</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Active Contracts ({contracts.length})</Text>
          {contracts.map((c) => (
            <View key={String(c.id)} style={styles.itemRow}>
              <Text style={styles.itemTitle}>
                {String(c.contractNumber)} • {String(c.status)}
              </Text>
            </View>
          ))}
        </View>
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
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#123456' },
  input: {
    borderWidth: 1,
    borderColor: '#D9E8EF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  cta: {
    backgroundColor: '#009F9A',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  acceptBtn: {
    backgroundColor: '#009F9A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  itemTitle: { fontSize: 14, fontWeight: '600', color: '#123456' },
});
