import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
  Image,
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
import { supplierApi, uploadSupplierImage } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function AddDriverScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [aadhaarPhotoUri, setAadhaarPhotoUri] = useState<string | null>(null);
  const [temporaryPin, setTemporaryPin] = useState('');
  const [selectedTankerId, setSelectedTankerId] = useState<string | undefined>(undefined);

  const { data: tankersRes } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });
  const tankers = tankersRes?.data ?? [];

  const pickAadhaarPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload Aadhaar photo.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.7,
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setAadhaarPhotoUri(res.assets[0].uri);
    }
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const digits = mobile.replace(/\D/g, '');
      const normalizedMobile =
        digits.length === 10
          ? `+91${digits}`
          : digits.length === 12 && digits.startsWith('91')
          ? `+${digits}`
          : mobile.trim();

      const aadhaarPhotoFileKey = aadhaarPhotoUri
        ? await uploadSupplierImage(aadhaarPhotoUri, 'drivers')
        : undefined;

      return supplierApi.suppliers.createDriver({
        name: name.trim(),
        mobile: normalizedMobile,
        licenceNumber: licenceNumber.trim() ? licenceNumber.trim().toUpperCase() : undefined,
        aadhaarPhotoFileKey,
        temporaryPin: temporaryPin.trim() || undefined,
        assignedTankerId: selectedTankerId,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-drivers'] });
      void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] });
      Alert.alert('Driver Added', `${name.trim()} account is active and ready to assign trips.`);
      router.back();
    },
    onError: (err) =>
      Alert.alert(
        'Cannot Add Driver',
        err instanceof ApiClientError ? err.message : (err as Error).message
      ),
  });

  const handleSubmit = () => {
    if (name.trim().length < 2) {
      Alert.alert('Invalid Name', 'Enter the driver full name.');
      return;
    }
    const digits = mobile.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 12) {
      Alert.alert('Invalid Mobile', 'Enter a valid 10-digit mobile number.');
      return;
    }
    const hasLicence = licenceNumber.trim().length >= 5;
    const hasAadhaar = Boolean(aadhaarPhotoUri);
    if (!hasLicence && !hasAadhaar) {
      Alert.alert(
        'KYC Document Required',
        'Please enter Driving Licence Number OR upload Aadhaar Card Photo (at least one is required).'
      );
      return;
    }
    if (temporaryPin.trim() && !/^\d{4}$/.test(temporaryPin.trim())) {
      Alert.alert('Invalid PIN', 'Login PIN must be 4 digits.');
      return;
    }
    createMutation.mutate();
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
          <Text style={styles.headerTitle}>Add New Driver</Text>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Driver Details Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderStrip}>
            <Ionicons name="person-outline" size={18} color={COLORS.teal} />
            <Text style={styles.cardHeaderTitle}>Driver Details</Text>
          </View>
          <View style={styles.cardBody}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                Full Name <Text style={styles.req}>*</Text>
              </Text>
              <View style={styles.inputRow}>
                <Ionicons name="person-outline" size={18} color={COLORS.muted} />
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter driver full name"
                  placeholderTextColor={COLORS.muted}
                  autoCapitalize="words"
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                Mobile Number <Text style={styles.req}>*</Text>
              </Text>
              <View style={styles.inputRow}>
                <Ionicons name="call-outline" size={18} color={COLORS.muted} />
                <TextInput
                  value={mobile}
                  onChangeText={setMobile}
                  keyboardType="phone-pad"
                  placeholder="Enter 10-digit mobile number"
                  placeholderTextColor={COLORS.muted}
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                4-Digit Login PIN
              </Text>
              <View style={styles.inputRow}>
                <Ionicons name="key-outline" size={18} color={COLORS.muted} />
                <TextInput
                  value={temporaryPin}
                  onChangeText={(txt) => setTemporaryPin(txt.replace(/\D/g, '').slice(0, 4))}
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="Enter 4-digit login PIN"
                  placeholderTextColor={COLORS.muted}
                  style={[styles.input, { letterSpacing: 1.5 }]}
                />
              </View>
            </View>
          </View>
        </View>

        {/* Documents (KYC) Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderStrip}>
            <Ionicons name="document-text-outline" size={18} color={COLORS.teal} />
            <Text style={styles.cardHeaderTitle}>Documents (KYC)</Text>
          </View>
          <View style={styles.cardBody}>
            <View
              style={{
                backgroundColor: '#FEF3C7',
                borderRadius: 10,
                padding: 10,
                marginBottom: 4,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#92400E' }}>
                Either Driving Licence Number or Aadhaar Card Photo is required. (ड्राइविंग लाइसेंस नंबर या आधार कार्ड फोटो में से कोई एक जरूरी है।)
              </Text>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                Driving Licence Number (or upload Aadhaar below)
              </Text>
              <View style={styles.inputRow}>
                <Ionicons name="card-outline" size={18} color={COLORS.muted} />
                <TextInput
                  value={licenceNumber}
                  onChangeText={(txt) => setLicenceNumber(txt.toUpperCase())}
                  autoCapitalize="characters"
                  placeholder="e.g. MP0920230012345"
                  placeholderTextColor={COLORS.muted}
                  style={[styles.input, { letterSpacing: 0.4 }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                Driver Aadhaar Card Photo
              </Text>
              <Pressable
                onPress={() => void pickAadhaarPhoto()}
                style={{
                  borderWidth: 1.5,
                  borderStyle: 'dashed',
                  borderColor: aadhaarPhotoUri ? COLORS.teal : COLORS.primary,
                  borderRadius: 12,
                  padding: 14,
                  backgroundColor: aadhaarPhotoUri ? '#ECFDF5' : '#F8FAFC',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Ionicons
                  name={aadhaarPhotoUri ? 'checkmark-circle' : 'cloud-upload-outline'}
                  size={22}
                  color={aadhaarPhotoUri ? COLORS.teal : COLORS.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: aadhaarPhotoUri ? COLORS.teal : COLORS.navy,
                    }}
                  >
                    {aadhaarPhotoUri ? 'Aadhaar Photo Selected (Tap to change)' : 'Upload Aadhaar Card Photo'}
                  </Text>
                  <Text style={{ fontSize: 11.5, color: COLORS.muted, marginTop: 2 }}>
                    Uploaded securely to Admin Panel via ImageKit
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Assign Tanker Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderStrip}>
            <MaterialCommunityIcons name="tanker-truck" size={19} color={COLORS.teal} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardHeaderTitle}>Assign Tanker</Text>
              <Text style={styles.cardHeaderSub}>Select a tanker to assign to this driver (optional)</Text>
            </View>
          </View>
          <View style={styles.cardBody}>
            {tankers.length === 0 ? (
              <Text style={styles.emptyTankerText}>
                No tankers registered yet. You can add tankers later from the Tankers tab.
              </Text>
            ) : (
              tankers.map((t) => {
                const selected = selectedTankerId === t.id;
                return (
                  <Pressable
                    key={t.id}
                    style={[styles.tankerRow, selected && styles.tankerRowActive]}
                    onPress={() => setSelectedTankerId(selected ? undefined : t.id)}
                  >
                    <View style={[styles.checkBox, selected && styles.checkBoxActive]}>
                      {selected && <Ionicons name="checkmark" size={14} color={COLORS.surface} />}
                    </View>
                    <View style={styles.tankerThumbWrap}>
                      <Image
                        source={require('../../assets/tanker.png')}
                        style={styles.tankerThumb}
                        resizeMode="contain"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tankerVeh}>{t.vehicleNumber}</Text>
                      <Text style={styles.tankerMeta}>
                        {t.capacityLiters.toLocaleString('en-IN')} L ·{' '}
                        {t.waterEligibility.join(', ')}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          disabled={createMutation.isPending}
          style={({ pressed }) => [
            styles.submitBtn,
            createMutation.isPending && { opacity: 0.6 },
            pressed && styles.pressed,
          ]}
          onPress={handleSubmit}
        >
          <Text style={styles.submitText}>
            {createMutation.isPending ? 'Creating Driver...' : 'Add Driver'}
          </Text>
          <Ionicons name="checkmark-circle-outline" size={19} color={COLORS.surface} />
        </Pressable>
      </SafeAreaView>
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
  scrollContent: { padding: 16, paddingBottom: 28, gap: 16 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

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
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.navy, letterSpacing: -0.2 },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...SOFT_SHADOW,
  },
  cardHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cardHeaderTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.navy },
  cardHeaderSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  cardBody: { padding: 16, gap: 13 },

  fieldGroup: { gap: 7 },
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.navy },
  req: { color: COLORS.danger },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    height: 50,
  },
  input: { flex: 1, fontSize: 14.5, fontWeight: '600', color: COLORS.navy, paddingVertical: 0 },

  docPlaceholderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.background,
    borderRadius: 11,
    padding: 12,
  },
  docPlaceholderText: { flex: 1, fontSize: 12, color: COLORS.navy, lineHeight: 17 },

  emptyTankerText: { fontSize: 12.5, color: COLORS.muted, lineHeight: 18 },
  tankerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 10,
    backgroundColor: COLORS.background,
  },
  tankerRowActive: { borderColor: COLORS.teal, backgroundColor: COLORS.surface },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: COLORS.muted,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  checkBoxActive: { backgroundColor: COLORS.teal, borderColor: COLORS.teal },
  tankerThumbWrap: {
    width: 50,
    height: 38,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tankerThumb: { width: 46, height: 34 },
  tankerVeh: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  tankerMeta: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },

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
  submitText: { fontSize: 15.5, fontWeight: '800', color: COLORS.surface },
});
