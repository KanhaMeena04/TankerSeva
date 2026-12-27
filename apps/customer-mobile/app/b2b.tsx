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
import { useRouter } from 'expo-router';
import { BottomSheetScreen } from '../src/components/BottomSheetScreen';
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
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  const submitEnquiry = async () => {
    setSubmittedOnce(true);
    setFormError(null);
    if (!businessName.trim() || !contactPerson.trim() || mobile.replace(/\D/g, '').length < 10 || !location.trim()) {
      setFormError('Please fill all mandatory fields (*) with a valid 10-digit mobile number.');
      return;
    }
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
    <BottomSheetScreen
      title="Business & B2B Water"
      subtitle="Society, Hospital, Hotel & Corporate Contracts"
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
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
          <Text style={styles.fieldLbl}>
            Tankers Required <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            placeholder="Tankers Required (e.g. 2)"
            keyboardType="numeric"
            style={[styles.input, submittedOnce && !dailyTankerCount.trim() && styles.inputError]}
            value={dailyTankerCount}
            onChangeText={(t) => {
              setDailyTankerCount(t);
              if (formError) setFormError(null);
            }}
          />
          <Text style={styles.fieldLbl}>
            Business / Society Name <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            placeholder="Business / Society Name"
            style={[styles.input, submittedOnce && !businessName.trim() && styles.inputError]}
            value={businessName}
            onChangeText={(t) => {
              setBusinessName(t);
              if (formError) setFormError(null);
            }}
          />
          <Text style={styles.fieldLbl}>
            Contact Person <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            placeholder="Contact Person"
            style={[styles.input, submittedOnce && !contactPerson.trim() && styles.inputError]}
            value={contactPerson}
            onChangeText={(t) => {
              setContactPerson(t);
              if (formError) setFormError(null);
            }}
          />
          <Text style={styles.fieldLbl}>
            Mobile Number <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            placeholder="Mobile (+91...)"
            keyboardType="phone-pad"
            style={[styles.input, submittedOnce && mobile.replace(/\D/g, '').length < 10 && styles.inputError]}
            value={mobile}
            onChangeText={(t) => {
              setMobile(t);
              if (formError) setFormError(null);
            }}
          />
          <Text style={styles.fieldLbl}>
            Primary Delivery Location <Text style={styles.reqStar}>*</Text>
          </Text>
          <TextInput
            placeholder="Primary Delivery Location"
            style={[styles.input, submittedOnce && !location.trim() && styles.inputError]}
            value={location}
            onChangeText={(t) => {
              setLocation(t);
              if (formError) setFormError(null);
            }}
          />
          {formError ? (
            <View style={styles.errBanner}>
              <Text style={styles.errBannerTxt}>{formError}</Text>
            </View>
          ) : null}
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
      <CustomerLoginSheet
        visible={loginOpen}
        onClose={() => setLoginOpen(false)}
        onAuthenticated={() => void submitEnquiry()}
        title="Login to Submit Enquiry"
        subtitle="Verify your mobile number with OTP to submit your B2B enquiry."
      />
    </BottomSheetScreen>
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
  fieldLbl: { fontSize: 12, fontWeight: '700', color: '#123456', marginBottom: -4 },
  reqStar: { color: '#DC2626', fontWeight: '900' },
  inputError: { borderColor: '#DC2626', borderWidth: 1.5, backgroundColor: '#FEF2F2' },
  errBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 10,
    padding: 10,
  },
  errBannerTxt: { color: '#DC2626', fontSize: 12, fontWeight: '700' },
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
