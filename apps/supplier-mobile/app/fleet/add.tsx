import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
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
import { ITEM_WATER_CATEGORIES, TANKER_CAPACITY_LITERS } from '@tankerseva/shared-constants';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

type WaterCat = 'STANDARD' | 'DRINKING' | 'NON_DRINKING';
type PhotoSlot = 'front' | 'rear';

interface PhotoState {
  attached: boolean;
  uri?: string;
  fileName?: string;
}

const WATER_OPTIONS: Array<{ key: WaterCat; label: string }> = [
  { key: ITEM_WATER_CATEGORIES.STANDARD, label: 'Standard' },
  { key: ITEM_WATER_CATEGORIES.DRINKING, label: 'Drinking' },
  { key: ITEM_WATER_CATEGORIES.NON_DRINKING, label: 'Non-Drinking' },
];

const CAPACITY_PRESETS = Array.from(new Set([...TANKER_CAPACITY_LITERS, 8000, 12000, 16000])).sort(
  (a, b) => a - b
);

function pickImageOnWeb(onPick: (uri: string, name: string) => void): boolean {
  if (Platform.OS !== 'web') return false;
  const doc = (
    globalThis as {
      document?: {
        createElement: (tag: string) => {
          type: string;
          accept: string;
          onchange: (() => void) | null;
          files?: ArrayLike<{ name: string }>;
          click: () => void;
        };
      };
    }
  ).document;
  const urlApi = (globalThis as { URL?: { createObjectURL?: (file: unknown) => string } }).URL;
  if (!doc || !urlApi?.createObjectURL) return false;

  const input = doc.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file && urlApi.createObjectURL) {
      const uri = urlApi.createObjectURL(file);
      onPick(uri, file.name);
    }
  };
  input.click();
  return true;
}

export default function AddTankerScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [vehicleNumber, setVehicleNumber] = useState('');
  const [capacityLiters, setCapacityLiters] = useState<number>(10000);
  const [tankerType, setTankerType] = useState<'FULL' | 'HALF'>('FULL');
  const [waterEligibility, setWaterEligibility] = useState<WaterCat[]>([
    ITEM_WATER_CATEGORIES.STANDARD,
  ]);
  const [rcNumber, setRcNumber] = useState('');
  const [cityId, setCityId] = useState('');
  const [capacityModalOpen, setCapacityModalOpen] = useState(false);
  const [frontPhoto, setFrontPhoto] = useState<PhotoState>({ attached: false });
  const [rearPhoto, setRearPhoto] = useState<PhotoState>({ attached: false });

  const { data: citiesRes } = useQuery({
    queryKey: ['sup-cities'],
    queryFn: () => supplierApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) setCityId(cities[0].id);
  }, [cities, cityId]);

  const toggleWaterCategory = (cat: WaterCat) => {
    setWaterEligibility((prev) => {
      if (prev.includes(cat)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== cat);
      }
      return [...prev, cat];
    });
  };

  const handleSelectPhoto = (slot: PhotoSlot) => {
    const label = slot === 'front' ? 'Front View' : 'Rear View';
    const setter = slot === 'front' ? setFrontPhoto : setRearPhoto;

    if (
      pickImageOnWeb((uri, fileName) => {
        setter({ attached: true, uri, fileName });
      })
    ) {
      return;
    }

    Alert.alert(
      `Add ${label} Photo`,
      'Choose how you want to attach this tanker photo.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Attach Sample Photo',
          onPress: () => setter({ attached: true, fileName: `${slot}_view.jpg` }),
        },
        {
          text: 'Remove Photo',
          style: 'destructive',
          onPress: () => setter({ attached: false }),
        },
      ]
    );
  };

  const handleRemovePhoto = (slot: PhotoSlot) => {
    const setter = slot === 'front' ? setFrontPhoto : setRearPhoto;
    setter({ attached: false });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      supplierApi.suppliers.createTanker({
        cityId,
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        vehicleCategory: tankerType === 'FULL' ? 'WATER_TANKER' : 'HALF_TANKER',
        capacityLiters,
        waterEligibility,
        rcNumber: rcNumber.trim() || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] });
      Alert.alert(
        'Tanker Added',
        `${vehicleNumber.trim().toUpperCase()} has been registered to your fleet.`
      );
      router.back();
    },
    onError: (err) =>
      Alert.alert(
        'Unable to Add Tanker',
        err instanceof ApiClientError ? err.message : (err as Error).message
      ),
  });

  const handleSubmit = () => {
    const cleanVeh = vehicleNumber.trim().toUpperCase();
    if (cleanVeh.length < 5) {
      Alert.alert(
        'Invalid Vehicle Number',
        'Please enter a valid registration number (e.g. MP09GH3344).'
      );
      return;
    }
    if (!cityId) {
      Alert.alert('City Missing', 'Could not detect a service city. Please try again.');
      return;
    }
    createMutation.mutate();
  };

  const photoSlots: Array<{ slot: PhotoSlot; label: string; state: PhotoState }> = [
    { slot: 'front', label: 'Front View', state: frontPhoto },
    { slot: 'rear', label: 'Rear View', state: rearPhoto },
  ];

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="close" size={22} color={COLORS.surface} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.headerTitle}>Add New Tanker</Text>
            <Text style={styles.headerSub}>Add a new water tanker to your fleet</Text>
          </View>
          <View style={{ width: 40 }} />
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Main Form Card */}
        <View style={styles.card}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Vehicle Registration Number <Text style={styles.req}>*</Text>
            </Text>
            <View style={styles.inputRow}>
              <MaterialCommunityIcons name="card-text-outline" size={19} color={COLORS.muted} />
              <TextInput
                value={vehicleNumber}
                onChangeText={(txt) => setVehicleNumber(txt.toUpperCase())}
                autoCapitalize="characters"
                placeholder="e.g. MP09GH3344"
                placeholderTextColor={COLORS.muted}
                maxLength={20}
                style={[styles.input, { letterSpacing: 0.6 }]}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Tanker Capacity (Liters) <Text style={styles.req}>*</Text>
            </Text>
            <Pressable style={styles.inputRow} onPress={() => setCapacityModalOpen(true)}>
              <Ionicons name="water-outline" size={19} color={COLORS.teal} />
              <Text style={styles.pickerText}>
                {capacityLiters.toLocaleString('en-IN')} L
              </Text>
              <Ionicons name="chevron-down" size={18} color={COLORS.navy} />
            </Pressable>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Tanker Type <Text style={styles.req}>*</Text>
            </Text>
            <View style={styles.radioRow}>
              {(
                [
                  { key: 'FULL', label: 'Full Tanker' },
                  { key: 'HALF', label: 'Half Tanker' },
                ] as const
              ).map((opt) => {
                const selected = tankerType === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    style={[styles.radioCard, selected && styles.radioCardActive]}
                    onPress={() => setTankerType(opt.key)}
                  >
                    <View style={[styles.radioOuter, selected && { borderColor: COLORS.teal }]}>
                      {selected && <View style={styles.radioInner} />}
                    </View>
                    <Text
                      style={[
                        styles.radioLabel,
                        selected && { color: COLORS.navy, fontWeight: '800' },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>
              Water Eligibility <Text style={styles.req}>*</Text>
            </Text>
            <View style={styles.chipRow}>
              {WATER_OPTIONS.map((w) => {
                const active = waterEligibility.includes(w.key);
                return (
                  <Pressable
                    key={w.key}
                    style={[styles.waterChip, active && styles.waterChipActive]}
                    onPress={() => toggleWaterCategory(w.key)}
                  >
                    <Ionicons
                      name={active ? 'checkmark-circle' : 'ellipse-outline'}
                      size={15}
                      color={active ? COLORS.surface : COLORS.muted}
                    />
                    <Text style={[styles.waterChipText, active && { color: COLORS.surface }]}>
                      {w.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>RC Number (Optional)</Text>
            <View style={styles.inputRow}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.muted} />
              <TextInput
                value={rcNumber}
                onChangeText={(txt) => setRcNumber(txt.toUpperCase())}
                autoCapitalize="characters"
                placeholder="Enter RC number if available"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />
            </View>
          </View>
        </View>

        {/* Clickable Vehicle Photos Card */}
        <View style={styles.card}>
          <View style={styles.previewHeader}>
            <Ionicons name="images-outline" size={18} color={COLORS.teal} />
            <Text style={styles.previewTitle}>Vehicle Photos</Text>
            <Text style={styles.previewOpt}>Front &amp; Rear</Text>
          </View>

          <View style={styles.photosRow}>
            {photoSlots.map(({ slot, label, state }) => (
              <Pressable
                key={slot}
                accessibilityRole="button"
                accessibilityLabel={`Upload ${label} photo`}
                style={({ pressed }) => [
                  styles.photoBox,
                  state.attached && styles.photoBoxAttached,
                  pressed && styles.pressed,
                ]}
                onPress={() => handleSelectPhoto(slot)}
              >
                {state.attached && (
                  <Pressable
                    accessibilityLabel={`Remove ${label} photo`}
                    hitSlop={8}
                    style={styles.removePhotoBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleRemovePhoto(slot);
                    }}
                  >
                    <Ionicons name="trash-outline" size={14} color={COLORS.danger} />
                  </Pressable>
                )}

                {state.uri ? (
                  <Image
                    source={{ uri: state.uri }}
                    style={styles.pickedImg}
                    resizeMode="cover"
                  />
                ) : (
                  <Image
                    source={require('../../assets/tanker.png')}
                    style={[styles.photoImg, !state.attached && { opacity: 0.72 }]}
                    resizeMode="contain"
                  />
                )}

                <View style={[styles.photoBadge, state.attached && styles.photoBadgeAttached]}>
                  <Ionicons
                    name={state.attached ? 'checkmark-circle' : 'camera-outline'}
                    size={13}
                    color={state.attached ? COLORS.teal : COLORS.primary}
                  />
                  <Text
                    style={[
                      styles.photoBadgeText,
                      state.attached && { color: COLORS.teal },
                    ]}
                  >
                    {state.attached ? `${label} ✓` : `Tap to Add ${label}`}
                  </Text>
                </View>

                {state.fileName ? (
                  <Text style={styles.photoFileName} numberOfLines={1}>
                    {state.fileName}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>

          <Text style={styles.photoHint}>
            Tap Front View or Rear View to select an image. Selected photos are previewed locally on this form.
          </Text>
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
            {createMutation.isPending ? 'Adding Tanker...' : 'Add Tanker'}
          </Text>
          <Ionicons name="checkmark-circle-outline" size={19} color={COLORS.surface} />
        </Pressable>
      </SafeAreaView>

      {/* Capacity Picker Modal */}
      <Modal
        visible={capacityModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCapacityModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setCapacityModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select Tanker Capacity</Text>
            {CAPACITY_PRESETS.map((cap) => {
              const selected = cap === capacityLiters;
              return (
                <Pressable
                  key={cap}
                  style={[styles.capOpt, selected && styles.capOptActive]}
                  onPress={() => {
                    setCapacityLiters(cap);
                    setCapacityModalOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.capOptText,
                      selected && { color: COLORS.primary, fontWeight: '800' },
                    ]}
                  >
                    {cap.toLocaleString('en-IN')} Liters
                  </Text>
                  {selected && (
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  )}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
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
  pressed: { opacity: 0.92, transform: [{ scale: 0.988 }] },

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
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '900', color: COLORS.surface, letterSpacing: -0.2 },
  headerSub: { fontSize: 11.5, color: COLORS.sand, marginTop: 1 },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    gap: 15,
    ...SOFT_SHADOW,
  },
  fieldGroup: { gap: 7 },
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.text },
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
  input: { flex: 1, fontSize: 14.5, fontWeight: '600', color: COLORS.text, paddingVertical: 0 },
  pickerText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: COLORS.text },

  radioRow: { flexDirection: 'row', gap: 12 },
  radioCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    backgroundColor: COLORS.background,
  },
  radioCardActive: { borderColor: COLORS.teal, backgroundColor: COLORS.surface },
  radioOuter: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    borderWidth: 2,
    borderColor: COLORS.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: COLORS.teal },
  radioLabel: { fontSize: 13.5, fontWeight: '600', color: COLORS.text },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  waterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  waterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  waterChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.text },

  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  previewTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.text },
  previewOpt: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600' },
  photosRow: { flexDirection: 'row', gap: 12 },
  photoBox: {
    flex: 1,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.aqua,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    padding: 12,
    alignItems: 'center',
    gap: 8,
    position: 'relative',
  },
  photoBoxAttached: {
    borderStyle: 'solid',
    borderColor: COLORS.teal,
    backgroundColor: COLORS.surface,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  photoImg: { width: 90, height: 64 },
  pickedImg: { width: '100%', height: 78, borderRadius: 10 },
  photoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  photoBadgeAttached: {
    borderColor: COLORS.teal,
  },
  photoBadgeText: { fontSize: 10.5, fontWeight: '700', color: COLORS.primary },
  photoFileName: { fontSize: 10, color: COLORS.muted, maxWidth: '100%' },
  photoHint: { fontSize: 11.5, color: COLORS.muted, lineHeight: 16 },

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

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.48)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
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
  sheetTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
  capOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 15,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  capOptActive: { borderColor: COLORS.primary, backgroundColor: COLORS.surface },
  capOptText: { fontSize: 14.5, fontWeight: '700', color: COLORS.text },
});
