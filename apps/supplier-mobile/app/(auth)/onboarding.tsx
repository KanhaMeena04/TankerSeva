import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiClientError } from '@tankerseva/api-client';
import { ITEM_WATER_CATEGORIES, TANKER_CAPACITY_LITERS } from '@tankerseva/shared-constants';
import { supplierApi } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

type AccountType = 'INDIVIDUAL' | 'MULTIPLE';
type TankerType = 'FULL' | 'HALF';
type FlowStep = 'WELCOME' | 'PERSONAL' | 'KYC' | 'TANKERS' | 'DRIVERS' | 'REVIEW' | 'SUCCESS';

interface DraftTanker {
  id: string;
  vehicleNumber: string;
  capacityLiters: number;
  tankerType: TankerType;
  days: string[];
  startTime: string;
  endTime: string;
  frontAttached: boolean;
  rearAttached: boolean;
}

interface DraftDriver {
  id: string;
  name: string;
  mobile: string;
  licenceNumber: string;
  pin: string;
  assignedTankerTempId: string;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const TIME_SLOTS = ['06:00 AM', '08:00 AM', '09:00 AM', '10:00 AM', '06:00 PM', '08:00 PM', '10:00 PM'] as const;
const DEFAULT_CAPACITIES = TANKER_CAPACITY_LITERS.length > 0 ? TANKER_CAPACITY_LITERS : [3000, 6000, 10000, 12000];

const normalizeMobile = (raw: string) => {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return '+91';
  if (cleaned.startsWith('+')) return cleaned;
  return `+91${cleaned.replace(/^0+/, '')}`;
};

const formatDisplayTime = (date: Date) => {
  const d = date.getDate();
  const m = date.toLocaleString('en-US', { month: 'short' });
  const y = date.getFullYear();
  const t = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${d} ${m} ${y}, ${t}`;
};

export default function SupplierOnboardingScreen() {
  const router = useRouter();
  const user = useSupplierAuthStore((s) => s.user);
  const { width: windowWidth } = useWindowDimensions();
  const pageWidth = Platform.OS === 'web' ? Math.min(windowWidth, 430) : windowWidth;

  const [step, setStep] = useState<FlowStep>('WELCOME');
  const [accountType, setAccountType] = useState<AccountType>('INDIVIDUAL');

  // Step 1: Personal & Business Details
  const [profilePhotoAdded, setProfilePhotoAdded] = useState(false);
  const [personalError, setPersonalError] = useState<string | null>(null);
  const [fetchingLocation, setFetchingLocation] = useState(false);

  const handlePickProfilePhoto = async () => {
    if (Platform.OS === 'web') {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
      });
      if (!res.canceled && res.assets[0]) {
        setProfilePhotoAdded(true);
        setPersonalError(null);
      }
      return;
    }
    Alert.alert('Upload Profile Photo', 'Choose an option', [
      {
        text: 'Take Photo (Camera)',
        onPress: async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            setPersonalError('Camera permission is required to capture a photo.');
            return;
          }
          const res = await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.7,
          });
          if (!res.canceled && res.assets[0]) {
            setProfilePhotoAdded(true);
            setPersonalError(null);
          }
        },
      },
      {
        text: 'Choose from Gallery',
        onPress: async () => {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            setPersonalError('Gallery permission is required to select a photo.');
            return;
          }
          const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.7,
          });
          if (!res.canceled && res.assets[0]) {
            setProfilePhotoAdded(true);
            setPersonalError(null);
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleUseLiveLocation = async () => {
    setFetchingLocation(true);
    setPersonalError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setPersonalError('Location permission is required to fetch your live address.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const geo = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      if (geo.length > 0) {
        const g = geo[0];
        const parts = [g.name, g.street, g.district || g.subregion, g.city, g.postalCode].filter(Boolean);
        setBusinessAddress(parts.join(', '));
        if (g.city && cities.length > 0) {
          const match = cities.find((c) => c.name.toLowerCase().includes(g.city!.toLowerCase()));
          if (match) setCityId(match.id);
        }
      }
    } catch {
      setPersonalError('Could not fetch live location. Please enter address manually.');
    } finally {
      setFetchingLocation(false);
    }
  };
  const [ownerName, setOwnerName] = useState(user?.name ?? '');
  const [mobile, setMobile] = useState(user?.mobile ?? '+91');
  const [email, setEmail] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [cityId, setCityId] = useState('');
  const [selectedZone, setSelectedZone] = useState('');
  const [customZone, setCustomZone] = useState('');
  const [zoneId, setZoneId] = useState('');

  // Step 2: Business / Owner KYC & Bank Details
  const [panNumber, setPanNumber] = useState('');
  const [panDocSource, setPanDocSource] = useState<'NONE' | 'CAMERA' | 'GALLERY'>('NONE');
  const [aadhaarOrDl, setAadhaarOrDl] = useState('');
  const [idDocSource, setIdDocSource] = useState<'NONE' | 'CAMERA' | 'GALLERY'>('NONE');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');

  // Step 3: Tanker Details
  const [tankers, setTankers] = useState<DraftTanker[]>([]);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [capacityLiters, setCapacityLiters] = useState<number>(DEFAULT_CAPACITIES[DEFAULT_CAPACITIES.length - 1] ?? 10000);
  const [tankerType, setTankerType] = useState<TankerType>('FULL');
  const [availableDays, setAvailableDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [startTime, setStartTime] = useState<string>('09:00 AM');
  const [endTime, setEndTime] = useState<string>('08:00 PM');
  const pickTankerPhoto = async (label: string, onSuccess: () => void) => {
    if (Platform.OS === 'web') {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
      });
      if (!res.canceled && res.assets[0]) onSuccess();
      return;
    }
    Alert.alert(`Upload ${label}`, 'Choose an option', [
      {
        text: 'Take Photo (Camera)',
        onPress: async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Permission Required', 'Camera permission is required to capture a photo.');
            return;
          }
          const res = await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.7,
          });
          if (!res.canceled && res.assets[0]) onSuccess();
        },
      },
      {
        text: 'Choose from Gallery',
        onPress: async () => {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Permission Required', 'Gallery permission is required to select a photo.');
            return;
          }
          const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.7,
          });
          if (!res.canceled && res.assets[0]) onSuccess();
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const [frontPhotoAdded, setFrontPhotoAdded] = useState(false);
  const [rearPhotoAdded, setRearPhotoAdded] = useState(false);
  const [showTankerForm, setShowTankerForm] = useState(true);

  // Step 4: Driver Details (Multiple Tanker Owner)
  const [drivers, setDrivers] = useState<DraftDriver[]>([]);
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('+91');
  const [driverLicence, setDriverLicence] = useState('');
  const [driverPin, setDriverPin] = useState('1234');
  const [driverPhotoAdded, setDriverPhotoAdded] = useState(false);
  const [assignedTankerTempId, setAssignedTankerTempId] = useState('');

  // Step 6: Success state
  const [applicationId, setApplicationId] = useState('');
  const [submittedAt, setSubmittedAt] = useState('');
  const [extraNote, setExtraNote] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Real Cities & Zones Queries
  const { data: citiesRes } = useQuery({
    queryKey: ['sup-cities'],
    queryFn: () => supplierApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) setCityId(cities[0].id);
  }, [cities, cityId]);

  const selectedCity = useMemo(
    () => cities.find((c) => c.id === cityId) ?? cities[0],
    [cities, cityId]
  );

  const { data: zonesRes } = useQuery({
    queryKey: ['sup-zones', cityId],
    queryFn: () => supplierApi.cities.listZones(cityId),
    enabled: Boolean(cityId),
  });
  const zones = zonesRes?.data ?? [];

  useEffect(() => {
    if (zones.length > 0 && !zones.some((z) => z.id === zoneId)) {
      setZoneId(zones[0].id);
    }
  }, [zones, zoneId]);

  useEffect(() => {
    if (tankers.length > 0 && !assignedTankerTempId) {
      setAssignedTankerTempId(tankers[0].id);
    }
  }, [tankers, assignedTankerTempId]);

  const stepMeta = useMemo(() => {
    switch (step) {
      case 'PERSONAL':
        return { title: 'Personal Details', label: 'Step 1 of 4', progress: 0.25, dot: 0 };
      case 'KYC':
        return { title: 'Business / Owner KYC', label: 'Step 2 of 4', progress: 0.5, dot: 1 };
      case 'TANKERS':
        return {
          title: accountType === 'MULTIPLE' && !showTankerForm ? 'My Fleet (Tankers)' : 'Tanker Details',
          label: 'Step 3 of 4',
          progress: 0.72,
          dot: 2,
        };
      case 'DRIVERS':
        return { title: 'Add Driver', label: 'Step 3 of 4', progress: 0.82, dot: 2 };
      case 'REVIEW':
        return { title: 'Review & Submit', label: 'Step 4 of 4', progress: 1, dot: 3 };
      default:
        return { title: '', label: '', progress: 0, dot: 0 };
    }
  }, [step, accountType, showTankerForm]);

  const goBack = () => {
    if (step === 'WELCOME') {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)/dashboard');
      }
      return;
    }
    if (step === 'PERSONAL') setStep('WELCOME');
    else if (step === 'KYC') setStep('PERSONAL');
    else if (step === 'TANKERS') {
      if (accountType === 'MULTIPLE' && showTankerForm && tankers.length > 0) {
        setShowTankerForm(false);
      } else {
        setStep('KYC');
      }
    } else if (step === 'DRIVERS') {
      setShowTankerForm(false);
      setStep('TANKERS');
    } else if (step === 'REVIEW') {
      setStep(accountType === 'MULTIPLE' ? 'DRIVERS' : 'TANKERS');
    } else if (step === 'SUCCESS') {
      router.replace('/(tabs)/dashboard');
    }
  };

  const toggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day]
    );
  };

  const cycleTime = (current: string, setter: (v: string) => void) => {
    const idx = TIME_SLOTS.indexOf(current as (typeof TIME_SLOTS)[number]);
    setter(TIME_SLOTS[(idx + 1) % TIME_SLOTS.length]);
  };

  const validatePersonal = () => {
    setPersonalError(null);
    if (ownerName.trim().length < 2) {
      setPersonalError('Please enter your full name.');
      return false;
    }
    const cleanPhone = normalizeMobile(mobile);
    if (cleanPhone.length < 12) {
      setPersonalError('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (businessName.trim().length < 2) {
      setPersonalError('Please enter your business name.');
      return false;
    }
    if (businessAddress.trim().length < 5) {
      setPersonalError('Please enter your business or residential address.');
      return false;
    }
    if (!selectedCity) {
      setPersonalError('Please select your operating city.');
      return false;
    }
    return true;
  };

  const [kycError, setKycError] = useState<string | null>(null);

  const validateKyc = () => {
    setKycError(null);
    const pan = panNumber.trim().toUpperCase();
    if (pan.length > 0 && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan)) {
      setKycError('Enter a valid 10-character PAN number (e.g. ABCDE1234F).');
      return false;
    }
    const aadhaarDigits = aadhaarOrDl.replace(/\D/g, '');
    if (aadhaarDigits.length !== 12) {
      setKycError('Enter a valid 12-digit Aadhaar number (mandatory).');
      return false;
    }
    if (accountNumber.trim().length < 6) {
      setKycError('Enter a valid bank account number for payouts.');
      return false;
    }
    const ifsc = ifscCode.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      setKycError('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return false;
    }
    return true;
  };

  const saveCurrentTankerDraft = (): DraftTanker | null => {
    const veh = vehicleNumber.trim().toUpperCase();
    if (veh.length < 5) {
      Alert.alert('Invalid Vehicle Number', 'Enter a valid registration number (e.g. MP09AB4567).');
      return null;
    }
    const item: DraftTanker = {
      id: `t-${Date.now()}`,
      vehicleNumber: veh,
      capacityLiters,
      tankerType,
      days: [...availableDays],
      startTime,
      endTime,
      frontAttached: frontPhotoAdded,
      rearAttached: rearPhotoAdded,
    };
    setTankers((prev) => [...prev, item]);
    setVehicleNumber('');
    setFrontPhotoAdded(false);
    setRearPhotoAdded(false);
    return item;
  };

  const handleTankerContinue = () => {
    if (showTankerForm && vehicleNumber.trim().length > 0) {
      const saved = saveCurrentTankerDraft();
      if (!saved) return;
      if (accountType === 'MULTIPLE') {
        setShowTankerForm(false);
        return;
      }
      setStep('REVIEW');
      return;
    }
    if (tankers.length === 0) {
      if (!saveCurrentTankerDraft()) return;
      if (accountType === 'MULTIPLE') {
        setShowTankerForm(false);
        return;
      }
      setStep('REVIEW');
      return;
    }
    setStep(accountType === 'MULTIPLE' ? 'DRIVERS' : 'REVIEW');
  };

  const handleAddDriverDraft = (advance: boolean) => {
    if (driverName.trim().length < 2) {
      if (advance && drivers.length > 0) {
        setStep('REVIEW');
        return;
      }
      Alert.alert('Driver Name Required', 'Enter the driver full name.');
      return;
    }
    const cleanPhone = normalizeMobile(driverMobile);
    if (cleanPhone.length < 12) {
      Alert.alert('Invalid Driver Mobile', 'Enter a valid 10-digit driver mobile number.');
      return;
    }
    if (driverLicence.trim().length < 5) {
      Alert.alert('Licence Required', 'Enter the driver licence number.');
      return;
    }
    const next: DraftDriver = {
      id: `d-${Date.now()}`,
      name: driverName.trim(),
      mobile: cleanPhone,
      licenceNumber: driverLicence.trim().toUpperCase(),
      pin: /^\d{4,6}$/.test(driverPin.trim()) ? driverPin.trim() : '1234',
      assignedTankerTempId: assignedTankerTempId || tankers[0]?.id || '',
    };
    setDrivers((prev) => [...prev, next]);
    setDriverName('');
    setDriverMobile('+91');
    setDriverLicence('');
    setDriverPhotoAdded(false);
    if (advance) {
      setStep('REVIEW');
    }
  };

  const registerMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCity) {
        throw new Error('Please select a service city before submitting.');
      }
      const effectiveBusinessName =
        businessName.trim() || `${ownerName.trim()} Water Supply`;
      const effectiveZoneIds = zoneId
        ? [zoneId]
        : zones[0]?.id
        ? [zones[0].id]
        : [];

      const regRes = await supplierApi.suppliers.register({
        supplierType: accountType === 'MULTIPLE' ? 'MULTIPLE_TANKER_OWNER' : 'INDIVIDUAL_OWNER',
        ownerName: ownerName.trim(),
        mobile: normalizeMobile(mobile),
        email: email.trim() || undefined,
        residentialAddress: businessAddress.trim(),
        businessName: effectiveBusinessName,
        businessType: accountType === 'MULTIPLE' ? 'FLEET' : 'PROPRIETORSHIP',
        businessAddress: businessAddress.trim(),
        cityId: selectedCity.id,
        zoneIds: effectiveZoneIds,
        serviceLocation: selectedCity.center,
        panNumber: panNumber.trim().toUpperCase(),
        aadhaarNumber: aadhaarOrDl.trim() || undefined,
        bankDetails: {
          accountHolderName: ownerName.trim(),
          bankName: bankName.trim() || 'Bank',
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
          upiId: upiId.trim() || undefined,
        },
      });

      const createdTankerIds = new Map<string, string>();
      const warnings: string[] = [];

      for (const t of tankers) {
        try {
          const created = await supplierApi.suppliers.createTanker({
            cityId: selectedCity.id,
            vehicleNumber: t.vehicleNumber,
            capacityLiters: t.capacityLiters,
            waterEligibility: [ITEM_WATER_CATEGORIES.STANDARD],
          });
          if (created.data?.id) {
            createdTankerIds.set(t.id, created.data.id);
          }
        } catch {
          warnings.push(`Tanker ${t.vehicleNumber} can be added from Fleet once reviewed.`);
        }
      }

      for (const d of drivers) {
        try {
          await supplierApi.suppliers.createDriver({
            name: d.name,
            mobile: d.mobile,
            licenceNumber: d.licenceNumber,
            temporaryPin: d.pin,
            assignedTankerId: createdTankerIds.get(d.assignedTankerTempId) || undefined,
          });
        } catch {
          warnings.push(`Driver ${d.name} can be added from Drivers after review.`);
        }
      }

      return { profile: regRes.data, warnings };
    },
    onSuccess: ({ profile, warnings }) => {
      const now = new Date();
      const dateCode = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const tail = profile?.id ? profile.id.slice(-4).toUpperCase() : '0043';
      setApplicationId(`TS-SP-${dateCode}-${tail}`);
      setSubmittedAt(formatDisplayTime(now));
      setExtraNote(warnings.length > 0 ? warnings[0] : null);
      setStep('SUCCESS');
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        const details = (err as ApiClientError & { details?: unknown }).details;
        if (Array.isArray(details) && details.length > 0) {
          const lines = details
            .map((d: any) => (d?.path ? `${d.path}: ${d.message}` : d?.message))
            .filter(Boolean);
          if (lines.length > 0) {
            setSubmitError(lines.join('\n'));
            return;
          }
        }
        setSubmitError(err.message || 'Onboarding failed. Please check your details.');
      } else {
        setSubmitError((err as Error)?.message || 'Onboarding failed. Please check your details.');
      }
    },
  });

  const renderHeader = () => (
    <View style={styles.stepHeaderWrap}>
      <View style={styles.stepHeaderRow}>
        <Pressable
          onPress={goBack}
          hitSlop={10}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>
        <Text style={styles.stepHeaderTitle} numberOfLines={1}>
          {stepMeta.title}
        </Text>
        <Text style={styles.stepHeaderCount}>{stepMeta.label}</Text>
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${Math.round(stepMeta.progress * 100)}%` },
          ]}
        />
      </View>
    </View>
  );

  const renderStepDots = () => (
    <View style={styles.dotsRow}>
      {[0, 1, 2, 3].map((i) => (
        <View
          key={i}
          style={[
            styles.dot,
            i === stepMeta.dot && styles.dotActive,
          ]}
        />
      ))}
    </View>
  );

  return (
    <View style={styles.outerShell}>
      <StatusBar style="dark" />
      <View style={[styles.screen, { width: pageWidth }]}>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {step !== 'WELCOME' && step !== 'SUCCESS' && renderHeader()}

            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* STEP 0: WELCOME & ACCOUNT TYPE */}
              {step === 'WELCOME' && (
                <View style={styles.welcomeWrap}>
                  <View style={styles.welcomeBrandRow}>
                    <Image
                      source={require('../../assets/partner-drop-mark.png')}
                      style={styles.logoMark}
                      resizeMode="contain"
                    />
                    <View>
                      <Text style={styles.logoWordmark}>
                        <Text style={styles.logoTanker}>Tanker</Text>
                        <Text style={styles.logoSeva}>Seva</Text>
                      </Text>
                      <View style={styles.partnerPill}>
                        <Text style={styles.partnerPillText}>Partner</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.heroBannerWrap}>
                    <Image
                      source={require('../../assets/login-hero-banner.jpg')}
                      style={styles.heroBannerImg}
                      resizeMode="cover"
                    />
                  </View>

                  <View style={styles.padded}>
                    <Text style={styles.welcomeTitle}>
                      Welcome to{'\n'}Supplier Onboarding
                    </Text>
                    <Text style={styles.welcomeSub}>
                      Join TankerSeva as a supply partner and start receiving water tanker bookings in your area.
                    </Text>

                    <Text style={styles.sectionLabel}>Choose Account Type</Text>

                    {([
                      {
                        key: 'INDIVIDUAL' as const,
                        title: 'Individual Tanker Owner',
                        desc: 'I own a single water tanker and want to get bookings.',
                        icon: 'account-outline' as const,
                      },
                      {
                        key: 'MULTIPLE' as const,
                        title: 'Multiple Tanker Owner',
                        desc: 'I own multiple tankers / a fleet and want to manage them.',
                        icon: 'account-group-outline' as const,
                      },
                    ]).map((opt) => {
                      const active = accountType === opt.key;
                      return (
                        <Pressable
                          key={opt.key}
                          onPress={() => setAccountType(opt.key)}
                          style={[
                            styles.accountCard,
                            active && styles.accountCardActive,
                          ]}
                        >
                          <View
                            style={[
                              styles.accountIconBox,
                              active && styles.accountIconBoxActive,
                            ]}
                          >
                            <MaterialCommunityIcons
                              name={opt.icon}
                              size={26}
                              color={active ? COLORS.primary : COLORS.navy}
                            />
                          </View>
                          <View style={styles.flex}>
                            <Text style={styles.accountTitle}>{opt.title}</Text>
                            <Text style={styles.accountDesc}>{opt.desc}</Text>
                          </View>
                          <View
                            style={[
                              styles.radioOuter,
                              active && styles.radioOuterActive,
                            ]}
                          >
                            {active && <View style={styles.radioInner} />}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* STEP 1: PERSONAL & BUSINESS DETAILS */}
              {step === 'PERSONAL' && (
                <View style={styles.padded}>
                  <Text style={styles.stepSubtitle}>
                    Provide your personal and contact details.
                  </Text>

                  <Pressable
                    style={styles.avatarUploadWrap}
                    onPress={handlePickProfilePhoto}
                  >
                    <View style={styles.avatarCircle}>
                      <Ionicons
                        name={profilePhotoAdded ? 'checkmark-circle' : 'person'}
                        size={42}
                        color={profilePhotoAdded ? COLORS.teal : COLORS.primary}
                      />
                      <View style={styles.cameraMiniBadge}>
                        <Ionicons name="camera" size={13} color={COLORS.surface} />
                      </View>
                    </View>
                    <Text style={styles.uploadLabel}>
                      {profilePhotoAdded ? 'Profile Photo Added' : 'Upload Profile Photo'}
                    </Text>
                    <Text style={styles.uploadHint}>(JPG, PNG · Max 5 MB)</Text>
                  </Pressable>

                  <Text style={styles.fieldLabel}>Owner Name *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="person-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={ownerName}
                      onChangeText={setOwnerName}
                      placeholder="Enter your full name"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>Mobile Number *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="call-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={mobile}
                      onChangeText={setMobile}
                      keyboardType="phone-pad"
                      placeholder="+91 9876543210"
                      placeholderTextColor={COLORS.muted}
                    />
                    <View style={styles.verifiedChip}>
                      <Ionicons name="checkmark-circle" size={13} color={COLORS.teal} />
                      <Text style={styles.verifiedChipText}>Verified</Text>
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>Email (Optional)</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="mail-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={email}
                      onChangeText={setEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      placeholder="Enter your email address"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>Business Name *</Text>
                  <View style={styles.inputBox}>
                    <MaterialCommunityIcons
                      name="storefront-outline"
                      size={18}
                      color={COLORS.muted}
                    />
                    <TextInput
                      style={styles.input}
                      value={businessName}
                      onChangeText={setBusinessName}
                      placeholder="Enter your business name"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.fieldLabel}>Business Address *</Text>
                    <Pressable onPress={handleUseLiveLocation} disabled={fetchingLocation}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary }}>
                        {fetchingLocation ? 'Fetching...' : '📍 Use Live Location'}
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.inputBox}>
                    <Ionicons name="location-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={businessAddress}
                      onChangeText={setBusinessAddress}
                      placeholder="Enter your complete business address"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>Zone (Optional)</Text>
                  <View style={styles.chipsWrap}>
                    {['North Zone', 'South Zone', 'East Zone', 'West Zone', 'Central', 'Other'].map((z) => {
                      const active = selectedZone === z;
                      return (
                        <Pressable
                          key={z}
                          onPress={() => setSelectedZone(z)}
                          style={[styles.selectChip, active && styles.selectChipActive]}
                        >
                          <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                            {z}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {selectedZone === 'Other' && (
                    <View style={[styles.inputBox, { marginTop: 8 }]}>
                      <Ionicons name="map-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={customZone}
                        onChangeText={setCustomZone}
                        placeholder="Enter your zone or area name"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  )}

                  <View style={styles.twoCol}>
                    <View style={styles.flex}>
                      <Text style={styles.fieldLabel}>City *</Text>
                      <View style={styles.chipsWrap}>
                        {cities.length > 0 ? (
                          cities.slice(0, 4).map((c) => {
                            const active = c.id === cityId;
                            return (
                              <Pressable
                                key={c.id}
                                onPress={() => setCityId(c.id)}
                                style={[
                                  styles.selectChip,
                                  active && styles.selectChipActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.selectChipText,
                                    active && styles.selectChipTextActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {c.name}
                                </Text>
                              </Pressable>
                            );
                          })
                        ) : (
                          <Text style={styles.helperText}>Loading cities...</Text>
                        )}
                      </View>
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>Zone (Optional)</Text>
                  <View style={styles.chipsWrap}>
                    {['North Zone', 'South Zone', 'East Zone', 'West Zone', 'Central', 'Other'].map((z) => {
                      const active = selectedZone === z;
                      return (
                        <Pressable
                          key={z}
                          onPress={() => setSelectedZone(z)}
                          style={[styles.selectChip, active && styles.selectChipActive]}
                        >
                          <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                            {z}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {selectedZone === 'Other' && (
                    <View style={[styles.inputBox, { marginTop: 8 }]}>
                      <Ionicons name="map-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={customZone}
                        onChangeText={setCustomZone}
                        placeholder="Enter your zone or area name"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  )}

                  <View style={styles.twoCol}>
                    <View style={styles.flex}>
                      <Text style={styles.fieldLabel}>State</Text>
                      <View style={[styles.inputBox, styles.readOnlyBox]}>
                        <Text style={styles.readOnlyText}>
                          {selectedCity?.state ?? 'Auto-selected'}
                        </Text>
                      </View>
                    </View>
                    {zones.length > 0 && (
                      <View style={styles.flex}>
                        <Text style={styles.fieldLabel}>Service Zone *</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                          <View style={styles.chipsRow}>
                            {zones.map((z) => {
                              const active = z.id === zoneId;
                              return (
                                <Pressable
                                  key={z.id}
                                  onPress={() => setZoneId(z.id)}
                                  style={[
                                    styles.selectChip,
                                    active && styles.selectChipActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.selectChipText,
                                      active && styles.selectChipTextActive,
                                    ]}
                                  >
                                    {z.name}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </ScrollView>
                      </View>
                    )}
                  </View>
                </View>
              )}

              {/* STEP 2: BUSINESS / OWNER KYC & BANK DETAILS */}
              {step === 'KYC' && (
                <View style={styles.padded}>
                  <Text style={styles.stepSubtitle}>
                    Verify your identity and payout bank account details.
                  </Text>

                  {/* PAN Card Section */}
                  {/* Aadhaar Card Section (Mandatory) */}
                  <View style={styles.docCard}>
                    <View style={styles.docHeader}>
                      <View style={[styles.docBadgeIcon, styles.docBadgeTeal]}>
                        <Ionicons name="id-card-outline" size={18} color={COLORS.teal} />
                      </View>
                      <Text style={styles.docTitle}>Aadhaar Card *</Text>
                      <View style={styles.requiredPill}>
                        <Text style={styles.requiredPillText}>
                          {idDocSource !== 'NONE' ? 'Attached' : 'Required'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.inputBox}>
                      <Ionicons name="finger-print-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={aadhaarOrDl}
                        keyboardType="number-pad"
                        maxLength={12}
                        onChangeText={(t) => setAadhaarOrDl(t.replace(/[^0-9]/g, '').slice(0, 12))}
                        placeholder="12-digit Aadhaar Number"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>

                    <View style={styles.uploadBtnRow}>
                      <Pressable
                        style={[
                          styles.uploadActionBtn,
                          idDocSource === 'CAMERA' && styles.uploadActionBtnActive,
                        ]}
                        onPress={() => setIdDocSource('CAMERA')}
                      >
                        <Ionicons name="camera-outline" size={16} color={COLORS.primary} />
                        <Text style={styles.uploadActionText}>Camera</Text>
                      </Pressable>
                      <Pressable
                        style={[
                          styles.uploadActionBtn,
                          idDocSource === 'GALLERY' && styles.uploadActionBtnActive,
                        ]}
                        onPress={() => setIdDocSource('GALLERY')}
                      >
                        <Ionicons name="image-outline" size={16} color={COLORS.primary} />
                        <Text style={styles.uploadActionText}>Gallery</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* PAN Card Section (Optional) */}
                  <View style={styles.docCard}>
                    <View style={styles.docHeader}>
                      <View style={styles.docBadgeIcon}>
                        <Text style={styles.docBadgeLetters}>PAN</Text>
                      </View>
                      <Text style={styles.docTitle}>PAN Card (Optional)</Text>
                      <View style={styles.requiredPill}>
                        <Text style={styles.requiredPillText}>
                          {panDocSource !== 'NONE' ? 'Attached' : 'Optional'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.inputBox}>
                      <Ionicons name="card-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={panNumber}
                        onChangeText={(t) => setPanNumber(t.toUpperCase())}
                        autoCapitalize="characters"
                        maxLength={10}
                        placeholder="PAN Number (e.g. ABCDE1234F)"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>

                    <View style={styles.uploadBtnRow}>
                      <Pressable
                        style={[
                          styles.uploadActionBtn,
                          panDocSource === 'CAMERA' && styles.uploadActionBtnActive,
                        ]}
                        onPress={() => setPanDocSource('CAMERA')}
                      >
                        <Ionicons name="camera-outline" size={16} color={COLORS.primary} />
                        <Text style={styles.uploadActionText}>Camera</Text>
                      </Pressable>
                      <Pressable
                        style={[
                          styles.uploadActionBtn,
                          panDocSource === 'GALLERY' && styles.uploadActionBtnActive,
                        ]}
                        onPress={() => setPanDocSource('GALLERY')}
                      >
                        <Ionicons name="image-outline" size={16} color={COLORS.primary} />
                        <Text style={styles.uploadActionText}>Gallery</Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* Bank Details Section (required by real backend API) */}
                  <View style={styles.docCard}>
                    <View style={styles.docHeader}>
                      <View style={styles.docBadgeIcon}>
                        <MaterialCommunityIcons
                          name="bank-outline"
                          size={18}
                          color={COLORS.primary}
                        />
                      </View>
                      <Text style={styles.docTitle}>Bank Settlement Details *</Text>
                    </View>

                    <Text style={styles.fieldLabel}>Bank Name</Text>
                    <View style={styles.inputBox}>
                      <MaterialCommunityIcons name="bank-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={bankName}
                        onChangeText={setBankName}
                        placeholder="e.g. HDFC Bank / SBI"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>

                    <Text style={styles.fieldLabel}>Account Number *</Text>
                    <View style={styles.inputBox}>
                      <Ionicons name="wallet-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={accountNumber}
                        onChangeText={setAccountNumber}
                        keyboardType="number-pad"
                        placeholder="Enter bank account number"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>

                    <Text style={styles.fieldLabel}>IFSC Code *</Text>
                    <View style={styles.inputBox}>
                      <Ionicons name="business-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={ifscCode}
                        onChangeText={(t) => setIfscCode(t.toUpperCase())}
                        autoCapitalize="characters"
                        maxLength={11}
                        placeholder="HDFC0001234"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>

                    <Text style={styles.fieldLabel}>UPI ID (Optional)</Text>
                    <View style={[styles.inputBox, { marginBottom: 0 }]}>
                      <Ionicons name="qr-code-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={upiId}
                        onChangeText={setUpiId}
                        autoCapitalize="none"
                        placeholder="name@upi"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  </View>

                  <View style={styles.securityNote}>
                    <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.teal} />
                    <Text style={styles.securityNoteText}>
                      Your documents and bank details are securely encrypted.
                    </Text>
                  </View>
                </View>
              )}

              {/* STEP 3: TANKER DETAILS / MY FLEET */}
              {step === 'TANKERS' && (
                <View style={styles.padded}>
                  {accountType === 'MULTIPLE' && !showTankerForm ? (
                    <>
                      <Text style={styles.stepSubtitle}>
                        Add and manage all your water tankers.
                      </Text>

                      {tankers.map((t) => (
                        <View key={t.id} style={styles.fleetItemCard}>
                          <View style={styles.fleetIconBox}>
                            <MaterialCommunityIcons
                              name="tanker-truck"
                              size={26}
                              color={COLORS.primary}
                            />
                          </View>
                          <View style={styles.flex}>
                            <Text style={styles.fleetVeh}>{t.vehicleNumber}</Text>
                            <Text style={styles.fleetMeta}>
                              {t.capacityLiters.toLocaleString('en-IN')} L ·{' '}
                              {t.tankerType === 'FULL' ? 'Full Tanker' : 'Half Tanker'}
                            </Text>
                            <View style={styles.addedPill}>
                              <Text style={styles.addedPillText}>Added</Text>
                            </View>
                          </View>
                          <Pressable
                            onPress={() =>
                              setTankers((prev) => prev.filter((item) => item.id !== t.id))
                            }
                            hitSlop={8}
                          >
                            <Ionicons name="trash-outline" size={19} color={COLORS.danger} />
                          </Pressable>
                        </View>
                      ))}

                      <Pressable
                        style={styles.addAnotherCard}
                        onPress={() => setShowTankerForm(true)}
                      >
                        <View style={styles.addPlusCircle}>
                          <Ionicons name="add" size={24} color={COLORS.primary} />
                        </View>
                        <Text style={styles.addAnotherTitle}>Add Another Tanker</Text>
                        <Text style={styles.addAnotherSub}>
                          Add more tankers to your fleet
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Text style={styles.stepSubtitle}>
                        Add your water tanker vehicle details.
                      </Text>

                      <Text style={styles.fieldLabel}>Vehicle Registration Number *</Text>
                      <View style={styles.inputBox}>
                        <MaterialCommunityIcons
                          name="tanker-truck"
                          size={19}
                          color={COLORS.muted}
                        />
                        <TextInput
                          style={styles.input}
                          value={vehicleNumber}
                          onChangeText={(t) => setVehicleNumber(t.toUpperCase())}
                          autoCapitalize="characters"
                          placeholder="MP09AB4567"
                          placeholderTextColor={COLORS.muted}
                        />
                      </View>

                      <Text style={styles.fieldLabel}>Tanker Capacity (Liters) *</Text>
                      <View style={styles.chipsWrap}>
                        {DEFAULT_CAPACITIES.map((cap) => {
                          const active = capacityLiters === cap;
                          return (
                            <Pressable
                              key={cap}
                              onPress={() => setCapacityLiters(cap)}
                              style={[
                                styles.capChip,
                                active && styles.capChipActive,
                              ]}
                            >
                              <Ionicons
                                name="water-outline"
                                size={14}
                                color={active ? COLORS.surface : COLORS.primary}
                              />
                              <Text
                                style={[
                                  styles.capChipText,
                                  active && styles.capChipTextActive,
                                ]}
                              >
                                {cap.toLocaleString('en-IN')} L
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <Text style={[styles.fieldLabel, { marginTop: 10 }]}>
                        Tanker Type *
                      </Text>
                      <Text style={styles.fieldLabel}>Zone (Optional)</Text>
                  <View style={styles.chipsWrap}>
                    {['North Zone', 'South Zone', 'East Zone', 'West Zone', 'Central', 'Other'].map((z) => {
                      const active = selectedZone === z;
                      return (
                        <Pressable
                          key={z}
                          onPress={() => setSelectedZone(z)}
                          style={[styles.selectChip, active && styles.selectChipActive]}
                        >
                          <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                            {z}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {selectedZone === 'Other' && (
                    <View style={[styles.inputBox, { marginTop: 8 }]}>
                      <Ionicons name="map-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={customZone}
                        onChangeText={setCustomZone}
                        placeholder="Enter your zone or area name"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  )}

                  <View style={styles.twoCol}>
                        {([
                          { key: 'FULL' as const, title: 'Full Tanker', sub: '(Complete)' },
                          { key: 'HALF' as const, title: 'Half Tanker', sub: '(Partial Supply)' },
                        ]).map((opt) => {
                          const active = tankerType === opt.key;
                          return (
                            <Pressable
                              key={opt.key}
                              onPress={() => setTankerType(opt.key)}
                              style={[
                                styles.typeCard,
                                active && styles.typeCardActive,
                              ]}
                            >
                              <View
                                style={[
                                  styles.radioOuterSmall,
                                  active && styles.radioOuterActive,
                                ]}
                              >
                                {active && <View style={styles.radioInnerSmall} />}
                              </View>
                              <View>
                                <Text style={styles.typeTitle}>{opt.title}</Text>
                                <Text style={styles.typeSub}>{opt.sub}</Text>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>

                      <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                        Availability *
                      </Text>
                      <View style={styles.daysRow}>
                        {WEEK_DAYS.map((day) => {
                          const active = availableDays.includes(day);
                          return (
                            <Pressable
                              key={day}
                              onPress={() => toggleDay(day)}
                              style={[styles.dayPill, active && styles.dayPillActive]}
                            >
                              <Text
                                style={[
                                  styles.dayText,
                                  active && styles.dayTextActive,
                                ]}
                              >
                                {day}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
                        Available Hours
                      </Text>
                      <View style={styles.timeRow}>
                        <Pressable
                          style={styles.timeBox}
                          onPress={() => cycleTime(startTime, setStartTime)}
                        >
                          <Ionicons name="time-outline" size={16} color={COLORS.primary} />
                          <Text style={styles.timeText}>{startTime}</Text>
                          <Ionicons name="chevron-down" size={14} color={COLORS.muted} />
                        </Pressable>
                        <Text style={styles.timeDash}>–</Text>
                        <Pressable
                          style={styles.timeBox}
                          onPress={() => cycleTime(endTime, setEndTime)}
                        >
                          <Ionicons name="time-outline" size={16} color={COLORS.primary} />
                          <Text style={styles.timeText}>{endTime}</Text>
                          <Ionicons name="chevron-down" size={14} color={COLORS.muted} />
                        </Pressable>
                      </View>

                      <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                        Tanker Photos (Front &amp; Rear)
                      </Text>
                      <Text style={styles.fieldLabel}>Zone (Optional)</Text>
                  <View style={styles.chipsWrap}>
                    {['North Zone', 'South Zone', 'East Zone', 'West Zone', 'Central', 'Other'].map((z) => {
                      const active = selectedZone === z;
                      return (
                        <Pressable
                          key={z}
                          onPress={() => setSelectedZone(z)}
                          style={[styles.selectChip, active && styles.selectChipActive]}
                        >
                          <Text style={[styles.selectChipText, active && styles.selectChipTextActive]}>
                            {z}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {selectedZone === 'Other' && (
                    <View style={[styles.inputBox, { marginTop: 8 }]}>
                      <Ionicons name="map-outline" size={18} color={COLORS.muted} />
                      <TextInput
                        style={styles.input}
                        value={customZone}
                        onChangeText={setCustomZone}
                        placeholder="Enter your zone or area name"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  )}

                  <View style={styles.twoCol}>
                        <Pressable
                          style={[
                            styles.photoTile,
                            frontPhotoAdded && styles.photoTileActive,
                          ]}
                          onPress={() => pickTankerPhoto('Front View', () => setFrontPhotoAdded(true))}
                        >
                          <MaterialCommunityIcons
                            name="tanker-truck"
                            size={30}
                            color={COLORS.primary}
                          />
                          <Text style={styles.photoTileLabel}>
                            Front View {frontPhotoAdded ? '✓' : ''}
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.photoTile,
                            rearPhotoAdded && styles.photoTileActive,
                          ]}
                          onPress={() => pickTankerPhoto('Rear View', () => setRearPhotoAdded(true))}
                        >
                          <Ionicons name="camera-outline" size={28} color={COLORS.primary} />
                          <Text style={styles.photoTileLabel}>
                            Rear View {rearPhotoAdded ? '✓' : ''}
                          </Text>
                        </Pressable>
                      </View>
                    </>
                  )}
                </View>
              )}

              {/* STEP 4: ADD DRIVER (MULTIPLE TANKER OWNER) */}
              {step === 'DRIVERS' && (
                <View style={styles.padded}>
                  <Text style={styles.stepSubtitle}>
                    Add driver details and assign a tanker.
                  </Text>

                  <Pressable
                    style={styles.avatarUploadWrap}
                    onPress={() => setDriverPhotoAdded(true)}
                  >
                    <View style={styles.avatarCircle}>
                      <Ionicons
                        name={driverPhotoAdded ? 'checkmark-circle' : 'person'}
                        size={42}
                        color={driverPhotoAdded ? COLORS.teal : COLORS.primary}
                      />
                      <View style={styles.cameraMiniBadge}>
                        <Ionicons name="camera" size={13} color={COLORS.surface} />
                      </View>
                    </View>
                    <Text style={styles.uploadLabel}>
                      {driverPhotoAdded ? 'Driver Photo Added' : 'Driver Photo (Optional)'}
                    </Text>
                  </Pressable>

                  <Text style={styles.fieldLabel}>Driver Name *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="person-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={driverName}
                      onChangeText={setDriverName}
                      placeholder="Suresh Meena"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>Mobile Number *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="call-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={driverMobile}
                      onChangeText={setDriverMobile}
                      keyboardType="phone-pad"
                      placeholder="+91 9826734510"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>Driving Licence Number *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="card-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={driverLicence}
                      onChangeText={(t) => setDriverLicence(t.toUpperCase())}
                      autoCapitalize="characters"
                      placeholder="MP09 20230012345"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  <Text style={styles.fieldLabel}>Driver Login PIN (4-6 digits)</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="lock-closed-outline" size={18} color={COLORS.muted} />
                    <TextInput
                      style={styles.input}
                      value={driverPin}
                      onChangeText={setDriverPin}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="1234"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>

                  {tankers.length > 0 && (
                    <>
                      <Text style={styles.fieldLabel}>Assign Tanker</Text>
                      <View style={styles.chipsWrap}>
                        {tankers.map((t) => {
                          const active = assignedTankerTempId === t.id;
                          return (
                            <Pressable
                              key={t.id}
                              onPress={() => setAssignedTankerTempId(t.id)}
                              style={[
                                styles.capChip,
                                active && styles.capChipActive,
                              ]}
                            >
                              <MaterialCommunityIcons
                                name="tanker-truck"
                                size={15}
                                color={active ? COLORS.surface : COLORS.primary}
                              />
                              <Text
                                style={[
                                  styles.capChipText,
                                  active && styles.capChipTextActive,
                                ]}
                              >
                                {t.vehicleNumber} ({t.capacityLiters.toLocaleString('en-IN')} L)
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  )}

                  {drivers.length > 0 && (
                    <View style={styles.addedDriverList}>
                      <Text style={styles.fieldLabel}>Added Drivers ({drivers.length})</Text>
                      {drivers.map((d) => (
                        <View key={d.id} style={styles.addedDriverItem}>
                          <Ionicons name="checkmark-circle" size={18} color={COLORS.teal} />
                          <Text style={styles.addedDriverText}>
                            {d.name} · {d.mobile}
                          </Text>
                          <Pressable
                            onPress={() =>
                              setDrivers((prev) => prev.filter((item) => item.id !== d.id))
                            }
                          >
                            <Ionicons name="close-circle-outline" size={18} color={COLORS.danger} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  )}

                  <Pressable
                    style={styles.skipDriverLink}
                    onPress={() => setStep('REVIEW')}
                  >
                    <Text style={styles.skipDriverText}>Skip driver for now →</Text>
                  </Pressable>
                </View>
              )}

              {/* STEP 5: REVIEW & SUBMIT */}
              {step === 'REVIEW' && (
                <View style={styles.padded}>
                  <Text style={styles.stepSubtitle}>
                    Please review your details before submitting.
                  </Text>

                  {[
                    {
                      title: 'Personal Details',
                      desc: `${ownerName} · ${normalizeMobile(mobile)}`,
                      target: 'PERSONAL' as const,
                    },
                    {
                      title: 'Business KYC & Bank',
                      desc: `PAN: ${panNumber.toUpperCase()} · A/C ••${accountNumber.slice(-4)}`,
                      target: 'KYC' as const,
                    },
                    {
                      title: 'Tanker Details',
                      desc:
                        tankers.length > 0
                          ? `${tankers[0].vehicleNumber} · ${tankers[0].capacityLiters.toLocaleString('en-IN')} L${tankers.length > 1 ? ` (+${tankers.length - 1} more)` : ''}`
                          : 'No tanker attached yet',
                      target: 'TANKERS' as const,
                    },
                    ...(accountType === 'MULTIPLE'
                      ? [
                          {
                            title: 'Driver Details',
                            desc:
                              drivers.length > 0
                                ? `${drivers.length} Driver${drivers.length > 1 ? 's' : ''} Added`
                                : 'Can be added after approval',
                            target: 'DRIVERS' as const,
                          },
                        ]
                      : []),
                  ].map((row) => (
                    <View key={row.title} style={styles.reviewCard}>
                      <Ionicons name="checkmark-circle" size={24} color={COLORS.teal} />
                      <View style={styles.flex}>
                        <Text style={styles.reviewTitle}>{row.title}</Text>
                        <Text style={styles.reviewDesc}>{row.desc}</Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          if (row.target === 'TANKERS' && accountType === 'MULTIPLE') {
                            setShowTankerForm(false);
                          }
                          setStep(row.target);
                        }}
                        style={styles.editBtn}
                      >
                        <Ionicons name="pencil-outline" size={14} color={COLORS.primary} />
                        <Text style={styles.editText}>Edit</Text>
                      </Pressable>
                    </View>
                  ))}

                  <View style={styles.securityNote}>
                    <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.teal} />
                    <Text style={styles.securityNoteText}>
                      By submitting, you agree to the TankerSeva Partner Terms &amp; Conditions.
                    </Text>
                  </View>
                </View>
              )}

              {/* STEP 6: SUBMITTED SUCCESSFULLY / PENDING */}
              {step === 'SUCCESS' && (
                <View style={styles.successWrap}>
                  <View style={styles.successRingOuter}>
                    <View style={styles.successCircle}>
                      <Ionicons name="checkmark" size={44} color={COLORS.surface} />
                    </View>
                  </View>

                  <Text style={styles.successTitle}>Submitted Successfully!</Text>
                  <Text style={styles.successSub}>Awaiting Admin Review</Text>

                  <View style={styles.appIdBox}>
                    <View>
                      <Text style={styles.appIdLabel}>Application ID</Text>
                      <Text style={styles.appIdValue}>{applicationId}</Text>
                    </View>
                    <Ionicons name="copy-outline" size={20} color={COLORS.primary} />
                  </View>

                  <View style={styles.timelineCard}>
                    <View style={styles.timelineRow}>
                      <View style={styles.timelineRailCol}>
                        <Ionicons name="checkmark-circle" size={22} color={COLORS.teal} />
                        <View style={styles.timelineLine} />
                      </View>
                      <View style={styles.timelineCopy}>
                        <Text style={styles.timelineTitle}>Application Submitted</Text>
                        <Text style={styles.timelineMeta}>{submittedAt}</Text>
                      </View>
                    </View>

                    <View style={styles.timelineRow}>
                      <View style={styles.timelineRailCol}>
                        <View style={styles.timelineActiveDot} />
                        <View style={styles.timelineLine} />
                      </View>
                      <View style={styles.timelineCopy}>
                        <Text style={styles.timelineTitle}>Under Admin Review</Text>
                        <Text style={styles.timelineMeta}>
                          Our team is verifying your details (Usually 1–3 business days)
                        </Text>
                      </View>
                    </View>

                    <View style={styles.timelineRow}>
                      <View style={styles.timelineRailCol}>
                        <View style={styles.timelinePendingDot} />
                      </View>
                      <View style={styles.timelineCopy}>
                        <Text style={styles.timelineTitle}>Approval &amp; Activation</Text>
                        <Text style={styles.timelineMeta}>
                          Once approved, you can start receiving bookings on TankerSeva.
                        </Text>
                      </View>
                    </View>
                  </View>

                  {extraNote && (
                    <Text style={styles.extraNote}>{extraNote}</Text>
                  )}

                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => router.replace('/(tabs)/dashboard')}
                    activeOpacity={0.88}
                  >
                    <Text style={styles.primaryBtnText}>Track Application Status</Text>
                    <Ionicons name="arrow-forward" size={20} color={COLORS.surface} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={() => router.replace('/(tabs)/dashboard')}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="home-outline" size={18} color={COLORS.navy} />
                    <Text style={styles.secondaryBtnText}>Go to Home</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>

            {/* Footer CTA & Dots (all steps except Success) */}
            {step !== 'SUCCESS' && (
              <View style={styles.footer}>
                {personalError ? (
                  <View style={{ marginBottom: 10, borderRadius: 12, borderWidth: 1, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2', padding: 12 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#B91C1C' }}>
                      {personalError}
                    </Text>
                  </View>
                ) : null}

                {kycError ? (
                  <View style={{ marginBottom: 10, borderRadius: 12, borderWidth: 1, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2', padding: 12 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#B91C1C' }}>
                      {kycError}
                    </Text>
                  </View>
                ) : null}

                {submitError ? (
                  <View style={{ marginBottom: 10, borderRadius: 12, borderWidth: 1, borderColor: '#FCA5A5', backgroundColor: '#FEF2F2', padding: 12 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#B91C1C' }}>
                      {submitError}
                    </Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (registerMutation.isPending ||
                      (step === 'PERSONAL' &&
                        (!ownerName.trim() ||
                          !businessName.trim() ||
                          !businessAddress.trim() ||
                          !selectedCity))) && { opacity: 0.5 },
                  ]}
                  disabled={
                    registerMutation.isPending ||
                    (step === 'PERSONAL' &&
                      (!ownerName.trim() ||
                        !businessName.trim() ||
                        !businessAddress.trim() ||
                        !selectedCity))
                  }
                  activeOpacity={0.88}
                  onPress={() => {
                    if (step === 'WELCOME') setStep('PERSONAL');
                    else if (step === 'PERSONAL') {
                      if (validatePersonal()) setStep('KYC');
                    } else if (step === 'KYC') {
                      if (validateKyc()) setStep('TANKERS');
                    } else if (step === 'TANKERS') {
                      handleTankerContinue();
                    } else if (step === 'DRIVERS') {
                      handleAddDriverDraft(true);
                    } else if (step === 'REVIEW') {
                      registerMutation.mutate();
                    }
                  }}
                >
                  <Text style={styles.primaryBtnText}>
                    {step === 'WELCOME'
                      ? 'Continue'
                      : step === 'PERSONAL'
                      ? 'Save & Continue'
                      : step === 'KYC'
                      ? 'Verify & Continue'
                      : step === 'TANKERS'
                      ? accountType === 'MULTIPLE' && !showTankerForm
                        ? 'Continue to Add Driver'
                        : 'Save & Continue'
                      : step === 'DRIVERS'
                      ? 'Add Driver & Continue'
                      : registerMutation.isPending
                      ? 'Submitting...'
                      : 'Submit for Admin Approval'}
                  </Text>
                  {!registerMutation.isPending && (
                    <Ionicons name="arrow-forward" size={20} color={COLORS.surface} />
                  )}
                </TouchableOpacity>

                {step !== 'WELCOME' && renderStepDots()}
              </View>
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerShell: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
  },
  screen: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 20,
  },
  padded: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },

  /* Step Header */
  stepHeaderWrap: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: COLORS.surface,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  stepHeaderTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.navy,
    marginLeft: 10,
  },
  stepHeaderCount: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.primary,
  },

  /* Welcome Step */
  welcomeWrap: {
    flex: 1,
  },
  welcomeBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 14,
    paddingBottom: 10,
  },
  logoMark: {
    width: 40,
    height: 44,
  },
  logoWordmark: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  logoTanker: {
    color: COLORS.primary,
  },
  logoSeva: {
    color: COLORS.teal,
  },
  partnerPill: {
    alignSelf: 'flex-start',
    marginTop: 2,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 13,
    paddingVertical: 2,
    borderRadius: 999,
  },
  partnerPillText: {
    color: COLORS.surface,
    fontSize: 11.5,
    fontWeight: '700',
  },
  heroBannerWrap: {
    width: '100%',
    aspectRatio: 1152 / 268,
    overflow: 'hidden',
    backgroundColor: COLORS.background,
  },
  heroBannerImg: {
    width: '100%',
    height: '100%',
  },
  welcomeTitle: {
    fontSize: 27,
    fontWeight: '900',
    color: COLORS.navy,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 33,
    letterSpacing: -0.5,
  },
  welcomeSub: {
    fontSize: 14,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 22,
    lineHeight: 21,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
    marginBottom: 12,
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    marginBottom: 12,
  },
  accountCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.background,
  },
  accountIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountIconBoxActive: {
    backgroundColor: COLORS.sand,
  },
  accountTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
  },
  accountDesc: {
    fontSize: 12.5,
    color: COLORS.muted,
    marginTop: 3,
    lineHeight: 17,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: COLORS.primary,
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
  },
  radioOuterSmall: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInnerSmall: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },

  /* Inputs & Shared Form UI */
  stepSubtitle: {
    fontSize: 13.5,
    color: COLORS.muted,
    marginBottom: 16,
    lineHeight: 19,
  },
  avatarUploadWrap: {
    alignItems: 'center',
    marginBottom: 18,
  },
  avatarCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: COLORS.sand,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cameraMiniBadge: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.navy,
    marginTop: 8,
  },
  uploadHint: {
    fontSize: 11.5,
    color: COLORS.muted,
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
    marginBottom: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    backgroundColor: COLORS.surface,
    marginBottom: 13,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    color: COLORS.navy,
    paddingVertical: 0,
  },
  readOnlyBox: {
    backgroundColor: COLORS.background,
  },
  readOnlyText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.navy,
  },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.sand,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  verifiedChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.teal,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 6,
  },
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  selectChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  selectChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navy,
  },
  selectChipTextActive: {
    color: COLORS.surface,
  },
  helperText: {
    fontSize: 12,
    color: COLORS.muted,
  },

  /* KYC Cards */
  docCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    backgroundColor: COLORS.surface,
    marginBottom: 14,
  },
  docHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  docBadgeIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docBadgeTeal: {
    backgroundColor: COLORS.sand,
  },
  docBadgeLetters: {
    fontSize: 10,
    fontWeight: '900',
    color: COLORS.primary,
  },
  docTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  requiredPill: {
    backgroundColor: COLORS.sand,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  requiredPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.teal,
  },
  panPreviewCard: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  panHeaderText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.6,
  },
  panPreviewValue: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.navy,
    letterSpacing: 1.4,
    marginTop: 6,
  },
  panMiniStripe: {
    height: 4,
    width: 72,
    borderRadius: 999,
    backgroundColor: COLORS.aqua,
    marginTop: 8,
  },
  uploadBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  uploadActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  uploadActionBtnActive: {
    backgroundColor: COLORS.sand,
    borderColor: COLORS.teal,
  },
  uploadActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.sand,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 2,
  },
  securityNoteText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.navy,
    lineHeight: 17,
  },

  /* Tanker / Fleet */
  capChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  capChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  capChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navy,
  },
  capChipTextActive: {
    color: COLORS.surface,
  },
  typeCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    backgroundColor: COLORS.surface,
  },
  typeCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.background,
  },
  typeTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  typeSub: {
    fontSize: 11,
    color: COLORS.muted,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  dayPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dayPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dayText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.navy,
  },
  dayTextActive: {
    color: COLORS.surface,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    paddingHorizontal: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
  },
  timeDash: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.muted,
  },
  photoTile: {
    flex: 1,
    height: 92,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoTileActive: {
    backgroundColor: COLORS.sand,
    borderColor: COLORS.teal,
    borderStyle: 'solid',
  },
  photoTileLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navy,
  },
  fleetItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    backgroundColor: COLORS.surface,
    marginBottom: 12,
  },
  fleetIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fleetVeh: {
    fontSize: 15.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  fleetMeta: {
    fontSize: 12.5,
    color: COLORS.muted,
    marginTop: 2,
  },
  addedPill: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.sand,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 5,
  },
  addedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.teal,
  },
  addAnotherCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    borderRadius: 16,
    backgroundColor: COLORS.background,
    paddingVertical: 22,
    marginTop: 4,
  },
  addPlusCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  addAnotherTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navy,
  },
  addAnotherSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },

  /* Drivers */
  addedDriverList: {
    marginTop: 8,
    marginBottom: 8,
  },
  addedDriverItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.sand,
    padding: 10,
    borderRadius: 10,
    marginBottom: 6,
  },
  addedDriverText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
  },
  skipDriverLink: {
    alignSelf: 'center',
    marginTop: 12,
    padding: 6,
  },
  skipDriverText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primary,
  },

  /* Review */
  reviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    padding: 14,
    backgroundColor: COLORS.surface,
    marginBottom: 11,
  },
  reviewTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  reviewDesc: {
    fontSize: 12.5,
    color: COLORS.muted,
    marginTop: 2,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.background,
  },
  editText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },

  /* Success */
  successWrap: {
    paddingHorizontal: 22,
    paddingTop: 32,
    alignItems: 'center',
  },
  successRingOuter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  successCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: COLORS.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 25,
    fontWeight: '900',
    color: COLORS.navy,
    textAlign: 'center',
  },
  successSub: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 4,
    marginBottom: 20,
  },
  appIdBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.sand,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
  },
  appIdLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.muted,
  },
  appIdValue: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.navy,
    marginTop: 2,
    letterSpacing: 0.4,
  },
  timelineCard: {
    width: '100%',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 16,
    backgroundColor: COLORS.surface,
    marginBottom: 20,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timelineRailCol: {
    width: 24,
    alignItems: 'center',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    minHeight: 28,
    backgroundColor: COLORS.border,
    marginVertical: 3,
  },
  timelineActiveDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    borderWidth: 3,
    borderColor: COLORS.sand,
    marginTop: 2,
  },
  timelinePendingDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.border,
    marginTop: 3,
  },
  timelineCopy: {
    flex: 1,
    paddingBottom: 14,
  },
  timelineTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.navy,
  },
  timelineMeta: {
    fontSize: 12.5,
    color: COLORS.muted,
    marginTop: 2,
    lineHeight: 17,
  },
  extraNote: {
    fontSize: 12,
    color: COLORS.primary,
    textAlign: 'center',
    marginBottom: 12,
    fontWeight: '600',
  },

  /* Footer */
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.background,
  },
  primaryBtn: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 3,
  },
  primaryBtnText: {
    color: COLORS.surface,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  secondaryBtnText: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '700',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 12,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    width: 22,
    backgroundColor: COLORS.primary,
  },
});
