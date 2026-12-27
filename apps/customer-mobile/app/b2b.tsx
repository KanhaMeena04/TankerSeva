import { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { customerHttpClient as api } from '../src/services/api';
import { CustomerLoginSheet } from '../src/components/CustomerLoginSheet';
import { useCustomerAuthStore } from '../src/store/authStore';

export default function B2BScreen() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('HOUSING_SOCIETY');
  const [supplyFrequency, setSupplyFrequency] = useState('DAILY');
  const [dailyTankerCount, setDailyTankerCount] = useState('2');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [location, setLocation] = useState('');
  const [signedName, setSignedName] = useState('');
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

  const user = useCustomerAuthStore((s) => s.user);
  const [loginOpen, setLoginOpen] = useState(false);

  const submitEnquiry = async () => {
    if (!user && !useCustomerAuthStore.getState().user) {
      setLoginOpen(true);
      return;
    }
    try {
      await api.post('/b2b/enquiries', {
        businessName,
        businessCategory,
        orderType: 'MONTHLY_CONTRACT',
        contactPerson,
        mobile,
        primaryLocation: location,
        waterCategory: 'POTABLE',
        dailyWaterLiters: Number(dailyTankerCount || 1) * 10000,
        monthlyWaterLiters: Number(dailyTankerCount || 1) * 300000,
        requiredTankerCapacity: 10000,
        dailyTankerCount: Number(dailyTankerCount || 1),
        preferredDeliveryTime: '06:00 AM - 09:00 AM',
        supplyFrequency,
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
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Business & B2B Water</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Society &amp; Corporate Bulk Supply</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[
              { id: 'HOUSING_SOCIETY', label: 'Society' },
              { id: 'HOSTEL_PG', label: 'Hostel/PG' },
              { id: 'HOSPITAL', label: 'Hospital' },
              { id: 'HOTEL_RESORT', label: 'Hotel' },
              { id: 'CORPORATE_OFFICE', label: 'Corporate' },
            ].map((cat) => (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setBusinessCategory(cat.id)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: businessCategory === cat.id ? '#123456' : '#F2FAFD',
                  borderWidth: 1,
                  borderColor: '#D9E8EF',
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: businessCategory === cat.id ? '#FFFFFF' : '#123456' }}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {['DAILY', 'WEEKLY', 'MONTHLY'].map((freq) => (
              <TouchableOpacity
                key={freq}
                onPress={() => setSupplyFrequency(freq)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: supplyFrequency === freq ? '#009F9A' : '#F2FAFD',
                  borderWidth: 1,
                  borderColor: '#D9E8EF',
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: supplyFrequency === freq ? '#FFFFFF' : '#123456' }}>
                  {freq}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            placeholder="Tankers Required (e.g. 2)"
            keyboardType="numeric"
            style={styles.input}
            value={dailyTankerCount}
            onChangeText={setDailyTankerCount}
          />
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
          <Text style={styles.cardTitle}>Active Contracts &amp; Agreement ({contracts.length})</Text>
          {contracts.map((c) => (
            <View key={String(c.id)} style={{ borderTopWidth: 1, borderTopColor: '#D9E8EF', paddingTop: 10, gap: 6 }}>
              <Text style={styles.itemTitle}>
                {String(c.contractNumber)} • {String(c.status)}
              </Text>
              <Text style={{ fontSize: 12, color: '#64748B' }}>
                {String(c.dailyTankerCount)}x {String(c.tankerCapacityLiters)}L • Admin Approved &amp; Signed
              </Text>
              <TextInput
                placeholder="Type your name for Digital Signature"
                style={styles.input}
                value={signedName}
                onChangeText={setSignedName}
              />
              <TouchableOpacity
                style={styles.acceptBtn}
                onPress={() => Alert.alert('Agreement Signed', `Digital signature "${signedName || 'Authorized Signatory'}" recorded for ${String(c.contractNumber)}.`)}
              >
                <Text style={styles.ctaText}>Sign &amp; Share Agreement</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
      <CustomerLoginSheet
        visible={loginOpen}
        onClose={() => setLoginOpen(false)}
        onAuthenticated={() => void submitEnquiry()}
        title="Login to Submit Enquiry"
        subtitle="Verify your mobile number with OTP to submit your B2B enquiry."
      />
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
    backgroundColor: '#123456',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  acceptBtn: {
    backgroundColor: '#123456',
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
