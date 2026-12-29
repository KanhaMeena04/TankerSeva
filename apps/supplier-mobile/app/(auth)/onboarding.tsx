import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
import { supplierApi, supplierTokenStorage, uploadSupplierImage } from '../../src/services/api';
import { useSupplierAuthStore } from '../../src/store/authStore';
import {
  BottomPopupSheet,
  DashedUploadBox,
  GradientBackdrop,
  HeroStatusCard,
  SelectDropdown,
  SHEET_COLORS,
  SheetSectionHeading,
} from '../../src/components/OnboardingSheet';

type AccountType = 'INDIVIDUAL' | 'MULTIPLE';
type TankerType = 'FULL' | 'HALF';
type FlowStep = 'WELCOME' | 'PERSONAL' | 'KYC' | 'TANKERS' | 'DRIVERS' | 'REVIEW' | 'SUCCESS';

interface DraftTanker {
  id: string;
  vehicleNumber: string;
  capacityLiters: number;
  tankerTypes: TankerType[];
  days: string[];
  startTime: string;
  endTime: string;
  frontAttached: boolean;
  rearAttached: boolean;
  frontUri?: string;
  rearUri?: string;
}

interface DraftDriver {
  id: string;
  name: string;
  mobile: string;
  licenceNumber: string;
  pin: string;
  assignedTankerTempId: string;
  licencePhotoAttached: boolean;
  licencePhotoUri?: string;
  driverPhotoUri?: string;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const TIME_SLOTS = ['06:00 AM', '08:00 AM', '09:00 AM', '10:00 AM', '06:00 PM', '08:00 PM', '10:00 PM'] as const;
const DEFAULT_CAPACITIES = TANKER_CAPACITY_LITERS.length > 0 ? TANKER_CAPACITY_LITERS : [3000, 6000, 10000, 12000];

const DOC_TYPE_OPTIONS = [
  { label: 'National ID Card (Aadhaar)', value: 'AADHAAR', subtitle: '12-digit UIDAI Aadhaar number' },
  { label: 'PAN Card', value: 'PAN', subtitle: '10-character permanent account number' },
  { label: 'Driving Licence', value: 'DL', subtitle: 'Commercial / LMV driving licence' },
];

const INDIAN_DL_REGEX = /^[A-Z]{2}[0-9]{2}(19|20)[0-9]{2}[0-9]{7}$/;

const normalizeLicence = (raw: string) =>
  raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);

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

const splitName = (full: string) => {
  const trimmed = full.trim();
  if (!trimmed) return { first: '', last: '' };
  const idx = trimmed.indexOf(' ');
  if (idx === -1) return { first: trimmed, last: '' };
  return { first: trimmed.slice(0, idx), last: trimmed.slice(idx + 1).trim() };
};

export default function SupplierOnboardingScreen() {
  const router = useRouter();
  const user = useSupplierAuthStore((s) => s.user);
  const { width: windowWidth } = useWindowDimensions();
  const pageWidth = Platform.OS === 'web' ? Math.min(windowWidth, 430) : windowWidth;

  const [step, setStep] = useState<FlowStep>('WELCOME');
  const [accountType, setAccountType] = useState<AccountType>('INDIVIDUAL');

  // Step 1: Create Profile (Screenshot 2 design)
  const initialName = useMemo(() => splitName(user?.name ?? ''), [user?.name]);
  const [profilePhotoUri, setProfilePhotoUri] = useState<string | null>(null);
  const [firstName, setFirstName] = useState(initialName.first);
  const [lastName, setLastName] = useState(initialName.last);
  const [mobile, setMobile] = useState(
    user?.mobile ? user.mobile.replace(/\D/g, '').slice(-10) : ''
  );
  const [email, setEmail] = useState('');
  const [useWhatsapp, setUseWhatsapp] = useState(true);
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [cityId, setCityId] = useState('');
  const [selectedZone, setSelectedZone] = useState('');
  const [customZone, setCustomZone] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [pincode, setPincode] = useState('');
  const [personalError, setPersonalError] = useState<string | null>(null);
  const [ownerPhotoUri, setOwnerPhotoUri] = useState<string | null>(null);
  const [mobileAlreadyRegistered, setMobileAlreadyRegistered] = useState(false);
  const [checkingMobile, setCheckingMobile] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);

  const ownerName = useMemo(
    () => [firstName.trim(), lastName.trim()].filter(Boolean).join(' '),
    [firstName, lastName]
  );

  // Step 2: Verify Your Identity (Screenshot 3 design)
  const [docType, setDocType] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [docFrontAdded, setDocFrontAdded] = useState(false);
  const [docBackAdded, setDocBackAdded] = useState(false);
  const [docFrontUri, setDocFrontUri] = useState<string | null>(null);
  const [docBackUri, setDocBackUri] = useState<string | null>(null);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [kycError, setKycError] = useState<string | null>(null);

  // Step 3: Tanker Details
  const [tankers, setTankers] = useState<DraftTanker[]>([]);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [capacityLiters, setCapacityLiters] = useState<number>(DEFAULT_CAPACITIES[DEFAULT_CAPACITIES.length - 1] ?? 10000);
  const [tankerTypes, setTankerTypes] = useState<TankerType[]>(['FULL']);
  const [availableDays, setAvailableDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [startTime, setStartTime] = useState<string>('09:00 AM');
  const [endTime, setEndTime] = useState<string>('08:00 PM');
  const [frontPhotoAdded, setFrontPhotoAdded] = useState(false);
  const [rearPhotoAdded, setRearPhotoAdded] = useState(false);
  const [frontPhotoUri, setFrontPhotoUri] = useState<string | null>(null);
  const [rearPhotoUri, setRearPhotoUri] = useState<string | null>(null);
  const [showTankerForm, setShowTankerForm] = useState(true);

  // Step 4: Driver Details (Multiple Tanker Owner)
  const [drivers, setDrivers] = useState<DraftDriver[]>([]);
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('+91');
  const [driverLicence, setDriverLicence] = useState('');
  const [driverPin, setDriverPin] = useState('1234');
  const [driverPhotoAdded, setDriverPhotoAdded] = useState(false);
  const [driverPhotoUri, setDriverPhotoUri] = useState<string | null>(null);
  const [driverLicencePhotoAdded, setDriverLicencePhotoAdded] = useState(false);
  const [driverLicencePhotoUri, setDriverLicencePhotoUri] = useState<string | null>(null);
  const [assignedTankerTempId, setAssignedTankerTempId] = useState('');

  // Step 6: Success state
  const [applicationId, setApplicationId] = useState('');
  const [submittedAt, setSubmittedAt] = useState('');
  const [extraNote, setExtraNote] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const pickImage = async (label: string, onSuccess: (uri: string) => void) => {
    if (Platform.OS === 'web') {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
      });
      if (!res.canceled && res.assets[0]) onSuccess(res.assets[0].uri);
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
          if (!res.canceled && res.assets[0]) onSuccess(res.assets[0].uri);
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
          if (!res.canceled && res.assets[0]) onSuccess(res.assets[0].uri);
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
        const parts = [g.name, g.street, g.district || g.subregion, g.city].filter(Boolean);
        setBusinessAddress(parts.join(', '));
        if (g.postalCode) setPincode(g.postalCode.replace(/\D/g, '').slice(0, 6));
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
    if (zones.length > 0) {
      if (selectedZone !== 'OTHER' && !zones.some((z) => z.id === zoneId)) {
        setZoneId(zones[0].id);
        setSelectedZone(zones[0].id);
      }
    } else if (selectedZone !== 'OTHER') {
      setZoneId('');
    }
  }, [zones, zoneId, selectedZone]);

  useEffect(() => {
    if (tankers.length > 0 && !assignedTankerTempId) {
      setAssignedTankerTempId(tankers[0].id);
    }
  }, [tankers, assignedTankerTempId]);

  const cityOptions = useMemo(
    () => cities.map((c) => ({ label: c.name, value: c.id, subtitle: c.state })),
    [cities]
  );

  const zoneOptions = useMemo(
    () => [
      ...zones.map((z) => ({ label: z.name, value: z.id })),
      { label: 'Other', value: 'OTHER', subtitle: 'Enter zone manually' },
    ],
    [zones]
  );

  const stateOptions = useMemo(() => {
    const unique = Array.from(new Set(cities.map((c) => c.state).filter(Boolean)));
    return unique.map((st) => ({ label: st, value: st }));
  }, [cities]);

  const stepMeta = useMemo(() => {
    switch (step) {
      case 'PERSONAL':
        return { title: 'Create Profile', stepBadge: 'Step 1 of 4' };
      case 'KYC':
        return { title: 'Identity Verification', stepBadge: 'Step 2 of 4' };
      case 'TANKERS':
        return {
          title: accountType === 'MULTIPLE' && !showTankerForm ? 'My Fleet' : 'Tanker Details',
          stepBadge: 'Step 3 of 4',
        };
      case 'DRIVERS':
        return { title: 'Add Driver', stepBadge: 'Step 3 of 4' };
      case 'REVIEW':
        return { title: 'Review & Submit', stepBadge: 'Step 4 of 4' };
      case 'SUCCESS':
        return { title: 'Application', stepBadge: 'Under Review' };
      default:
        return { title: '', stepBadge: '' };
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

  const toggleTankerType = (type: TankerType) => {
    setTankerTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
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

  const isZoneValid =
    selectedZone === 'OTHER'
      ? customZone.trim().length >= 2
      : Boolean(selectedZone && zoneId);

  const isMobileValid = mobile.replace(/\D/g, '').slice(-10).length === 10;
  const isLoginPinValid = /^\d{4}$/.test(loginPin.trim());

  const isPersonalComplete =
    firstName.trim().length >= 2 &&
    isMobileValid &&
    !mobileAlreadyRegistered &&
    !checkingMobile &&
    isLoginPinValid &&
    businessName.trim().length >= 2 &&
    businessAddress.trim().length >= 5 &&
    Boolean(selectedCity) &&
    isZoneValid &&
    Boolean(selectedCity?.state) &&
    pincode.replace(/\D/g, '').length === 6;

  const isDocNumberValid = useMemo(() => {
    const docVal = documentNumber.trim().toUpperCase();
    if (docType === 'AADHAAR') return docVal.replace(/\D/g, '').length === 12;
    if (docType === 'PAN') return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(docVal);
    if (docType === 'DL') return docVal.length >= 5;
    return false;
  }, [docType, documentNumber]);

  const isDocImagesValid =
    docType === 'AADHAAR'
      ? docFrontAdded && docBackAdded
      : docType === 'PAN' || docType === 'DL'
      ? docFrontAdded
      : false;

  const accountsMatch =
    accountNumber.trim().length >= 6 &&
    confirmAccountNumber.trim().length > 0 &&
    accountNumber.trim() === confirmAccountNumber.trim();

  const isIfscValid = /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.trim().toUpperCase());

  const isKycComplete =
    Boolean(docType) &&
    isDocNumberValid &&
    isDocImagesValid &&
    bankName.trim().length >= 2 &&
    accountsMatch &&
    isIfscValid;

  const validatePersonal = () => {
    setPersonalError(null);
    if (firstName.trim().length < 2) {
      setPersonalError('Please enter your first name.');
      return false;
    }
    if (!isMobileValid) {
      setPersonalError('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (mobileAlreadyRegistered) {
      setPersonalError('Mobile number already registered. Please try to login.');
      return false;
    }
    if (!isLoginPinValid) {
      setPersonalError('Please create a 4-digit login PIN.');
      return false;
    }
    if (businessName.trim().length < 2) {
      setPersonalError('Please enter your business name.');
      return false;
    }
    if (businessAddress.trim().length < 5) {
      setPersonalError('Please enter your full business address.');
      return false;
    }
    if (!selectedCity) {
      setPersonalError('Please select your operating city.');
      return false;
    }
    if (!isZoneValid) {
      setPersonalError('Please select or enter your service zone.');
      return false;
    }
    if (pincode.replace(/\D/g, '').length !== 6) {
      setPersonalError('Please enter a valid 6-digit pincode.');
      return false;
    }
    return true;
  };

  const validateKyc = () => {
    setKycError(null);
    if (!docType) {
      setKycError('Please select a document type.');
      return false;
    }
    if (!isDocNumberValid) {
      setKycError(
        docType === 'AADHAAR'
          ? 'Enter a valid 12-digit Aadhaar number.'
          : docType === 'PAN'
          ? 'Enter a valid 10-character PAN number (e.g. ABCDE1234F).'
          : 'Enter a valid driving licence number.'
      );
      return false;
    }
    if (!isDocImagesValid) {
      setKycError(
        docType === 'AADHAAR'
          ? 'Please upload both Front and Back images of your Aadhaar card.'
          : 'Please upload the document image.'
      );
      return false;
    }
    if (bankName.trim().length < 2) {
      setKycError('Please enter your bank name.');
      return false;
    }
    if (accountNumber.trim().length < 6) {
      setKycError('Enter a valid bank account number.');
      return false;
    }
    if (!accountsMatch) {
      setKycError('Account number and confirmation must match.');
      return false;
    }
    if (!isIfscValid) {
      setKycError('Enter a valid 11-character IFSC code.');
      return false;
    }
    return true;
  };

  const isTankerFormComplete =
    vehicleNumber.trim().length >= 5 &&
    tankerTypes.length >= 1 &&
    availableDays.length >= 1 &&
    (frontPhotoAdded || rearPhotoAdded);

  const saveCurrentTankerDraft = (): DraftTanker | null => {
    const veh = vehicleNumber.trim().toUpperCase();
    if (veh.length < 5) {
      Alert.alert('Invalid Vehicle Number', 'Enter a valid registration number (e.g. MP09AB4567).');
      return null;
    }
    if (tankerTypes.length === 0) {
      Alert.alert('Select Tanker Type', 'Please select Full Tanker, Half Tanker, or both.');
      return null;
    }
    if (!frontPhotoAdded && !rearPhotoAdded) {
      Alert.alert('Photo Required', 'Please upload at least one tanker photo (Front or Rear).');
      return null;
    }
    const item: DraftTanker = {
      id: `t-${Date.now()}`,
      vehicleNumber: veh,
      capacityLiters,
      tankerTypes: [...tankerTypes],
      days: [...availableDays],
      startTime,
      endTime,
      frontAttached: frontPhotoAdded,
      rearAttached: rearPhotoAdded,
      frontUri: frontPhotoUri ?? undefined,
      rearUri: rearPhotoUri ?? undefined,
    };
    setTankers((prev) => [...prev, item]);
    setVehicleNumber('');
    setFrontPhotoAdded(false);
    setRearPhotoAdded(false);
    setFrontPhotoUri(null);
    setRearPhotoUri(null);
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

  const isDriverMobileValid =
    driverMobile.replace(/\D/g, '').slice(-10).length === 10;

  const isDriverLicenceValid = INDIAN_DL_REGEX.test(
    normalizeLicence(driverLicence)
  );

  const isDriverFormComplete =
    driverName.trim().length >= 2 &&
    isDriverMobileValid &&
    isDriverLicenceValid &&
    driverLicencePhotoAdded;

  const handleAddDriverDraft = (advance: boolean) => {
    if (driverName.trim().length < 2) {
      if (advance && drivers.length > 0) {
        setStep('REVIEW');
        return;
      }
      Alert.alert('Driver Name Required', 'Enter the driver full name.');
      return;
    }
    if (!isDriverMobileValid) {
      Alert.alert('Invalid Driver Mobile', 'Enter a valid 10-digit driver mobile number.');
      return;
    }
    if (!isDriverLicenceValid) {
      Alert.alert(
        'Invalid Licence Number',
        'Enter a valid Indian driving licence number (e.g. MP09 20230012345).'
      );
      return;
    }
    if (!driverLicencePhotoAdded) {
      Alert.alert(
        'Licence Photo Required',
        'Please upload the driver driving licence photo.'
      );
      return;
    }
    const next: DraftDriver = {
      id: `d-${Date.now()}`,
      name: driverName.trim(),
      mobile: normalizeMobile(driverMobile),
      licenceNumber: normalizeLicence(driverLicence),
      pin: /^\d{4,6}$/.test(driverPin.trim()) ? driverPin.trim() : '1234',
      assignedTankerTempId: assignedTankerTempId || tankers[0]?.id || '',
      licencePhotoAttached: driverLicencePhotoAdded,
      licencePhotoUri: driverLicencePhotoUri || undefined,
      driverPhotoUri: driverPhotoUri || undefined,
    };
    setDrivers((prev) => [...prev, next]);
    setDriverName('');
    setDriverMobile('+91');
    setDriverLicence('');
    setDriverPhotoAdded(false);
    setDriverPhotoUri(null);
    setDriverLicencePhotoAdded(false);
    setDriverLicencePhotoUri(null);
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
        businessName.trim() || `${ownerName} Water Supply`;
      const isObjectId = (v: string) => /^[a-f\d]{24}$/i.test(v);
      const effectiveZoneIds = isObjectId(zoneId)
        ? [zoneId]
        : zones.length > 0 && isObjectId(zones[0].id)
        ? [zones[0].id]
        : [];

      const effectiveServiceLocation =
        selectedCity.center &&
        Array.isArray(selectedCity.center.coordinates) &&
        selectedCity.center.coordinates.length === 2
          ? selectedCity.center
          : { type: 'Point' as const, coordinates: [75.8577, 22.7196] as [number, number] };

      const effectivePan =
        docType === 'PAN' ? documentNumber.trim().toUpperCase() : '';
      const effectiveAddress = [
        businessAddress.trim(),
        selectedZone === 'OTHER' && customZone.trim() ? customZone.trim() : '',
        pincode.trim(),
      ]
        .filter(Boolean)
        .join(', ');

      const normalizedMobile = normalizeMobile(mobile);
      const authState = useSupplierAuthStore.getState();

      // If coming from "New to TankerSeva?" without an active session, create/login account first.
      const existingToken = await supplierTokenStorage.getAccessToken();
      if (!existingToken) {
        try {
          const authRes = await supplierApi.auth.supplierRegister({
            name: ownerName.trim(),
            mobile: normalizedMobile,
            pin: loginPin.trim(),
            email: email.trim() || undefined,
          });
          await authState.setSession(
            authRes.data.user,
            authRes.data.tokens.accessToken,
            authRes.data.tokens.refreshToken
          );
        } catch (authErr) {
          if (authErr instanceof ApiClientError && authErr.statusCode === 409) {
            const loginRes = await supplierApi.auth.pinLogin({
              mobile: normalizedMobile,
              pin: loginPin.trim(),
              role: 'SUPPLIER_OWNER',
            });
            await authState.setSession(
              loginRes.data.user,
              loginRes.data.tokens.accessToken,
              loginRes.data.tokens.refreshToken
            );
          } else {
            throw authErr;
          }
        }
      }

      const effectiveOwnerPhotoUri = ownerPhotoUri || profilePhotoUri;
      const [uploadedOwnerPhoto, uploadedProfilePhoto, uploadedDocFront, uploadedDocBack] = await Promise.all([
        effectiveOwnerPhotoUri ? uploadSupplierImage(effectiveOwnerPhotoUri, 'suppliers') : Promise.resolve(undefined),
        profilePhotoUri && ownerPhotoUri && profilePhotoUri !== ownerPhotoUri
          ? uploadSupplierImage(profilePhotoUri, 'suppliers')
          : Promise.resolve(undefined),
        docFrontUri ? uploadSupplierImage(docFrontUri, 'kyc') : Promise.resolve(undefined),
        docBackUri ? uploadSupplierImage(docBackUri, 'kyc') : Promise.resolve(undefined),
      ]);

      const regRes = await supplierApi.suppliers.register({
        supplierType: accountType === 'MULTIPLE' ? 'MULTIPLE_TANKER_OWNER' : 'INDIVIDUAL_OWNER',
        ownerName: ownerName.trim(),
        mobile: normalizedMobile,
        email: email.trim() || undefined,
        residentialAddress: businessAddress.trim(),
        businessName: effectiveBusinessName,
        businessType: accountType === 'MULTIPLE' ? 'FLEET' : 'PROPRIETORSHIP',
        businessAddress: effectiveAddress,
        cityId: selectedCity.id,
        zoneIds: effectiveZoneIds,
        customZoneName: selectedZone === 'OTHER' && customZone.trim() ? customZone.trim() : undefined,
        serviceLocation: effectiveServiceLocation,
        panNumber: effectivePan || undefined,
        aadhaarNumber: docType === 'AADHAAR' ? documentNumber.trim() : undefined,
        ownerPhotoFileKey: uploadedOwnerPhoto,
        aadhaarPhotoFileKey: docType === 'AADHAAR' ? uploadedDocFront : undefined,
        panPhotoFileKey: docType === 'PAN' ? uploadedDocFront : undefined,
        loginPin: loginPin.trim() || undefined,
        referralCode: referralCode.trim().toUpperCase() || undefined,
        bankDetails: {
          accountHolderName: ownerName,
          bankName: bankName.trim() || 'Bank',
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
          upiId: upiId.trim() || undefined,
        },
      });

      if (uploadedProfilePhoto) {
        await supplierApi.suppliers.updateProfilePhoto(uploadedProfilePhoto).catch(() => {});
      }

      if (uploadedDocFront) {
        await supplierApi.suppliers
          .uploadDocument({
            documentType:
              docType === 'AADHAAR'
                ? 'AADHAAR_FRONT'
                : docType === 'DL'
                ? 'DRIVING_LICENCE'
                : docType || 'KYC_DOC',
            documentNumber: documentNumber.trim() || undefined,
            fileKey: uploadedDocFront,
          })
          .catch(() => {});
      }
      if (uploadedDocBack) {
        await supplierApi.suppliers
          .uploadDocument({
            documentType: docType === 'DL' ? 'DRIVING_LICENCE_BACK' : 'AADHAAR_BACK',
            documentNumber: documentNumber.trim() || undefined,
            fileKey: uploadedDocBack,
          })
          .catch(() => {});
      }

      const createdTankerIds = new Map<string, string>();
      const warnings: string[] = [];

      for (const t of tankers) {
        try {
          const photoUrls = (
            await Promise.all([
              t.frontUri ? uploadSupplierImage(t.frontUri, 'tankers') : Promise.resolve(undefined),
              t.rearUri ? uploadSupplierImage(t.rearUri, 'tankers') : Promise.resolve(undefined),
            ])
          ).filter((u): u is string => Boolean(u));

          const created = await supplierApi.suppliers.createTanker({
            cityId: selectedCity.id,
            vehicleNumber: t.vehicleNumber,
            capacityLiters: t.capacityLiters,
            waterEligibility: [ITEM_WATER_CATEGORIES.STANDARD],
            photoKeys: photoUrls.length > 0 ? photoUrls : undefined,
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
          const [uploadedDriverLicence, uploadedDriverPhoto] = await Promise.all([
            d.licencePhotoUri ? uploadSupplierImage(d.licencePhotoUri, 'drivers') : Promise.resolve(undefined),
            d.driverPhotoUri ? uploadSupplierImage(d.driverPhotoUri, 'drivers') : Promise.resolve(undefined),
          ]);
          const createdDriver = await supplierApi.suppliers.createDriver({
            name: d.name,
            mobile: d.mobile,
            licenceNumber: d.licenceNumber,
            temporaryPin: d.pin,
            assignedTankerId: createdTankerIds.get(d.assignedTankerTempId) || undefined,
          });
          const driverId = createdDriver.data?.id;
          if (uploadedDriverLicence) {
            await supplierApi.suppliers
              .uploadDocument({
                documentType: 'DRIVER_LICENCE',
                documentNumber: d.licenceNumber,
                fileKey: uploadedDriverLicence,
                driverId,
              })
              .catch(() => {});
          }
          if (uploadedDriverPhoto) {
            await supplierApi.suppliers
              .uploadDocument({
                documentType: 'DRIVER_PHOTO',
                fileKey: uploadedDriverPhoto,
                driverId,
              })
              .catch(() => {});
          }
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
        if (err.statusCode === 401) {
          setSubmitError('Session expired. Please login again and retry submitting.');
          return;
        }
        const details = (err as ApiClientError & { details?: unknown }).details;
        if (Array.isArray(details) && details.length > 0) {
          const lines = details
            .map((d: any) => {
              const pathStr = Array.isArray(d?.path) ? d.path.join('.') : d?.path;
              return pathStr ? `${pathStr}: ${d.message}` : d?.message;
            })
            .filter(Boolean);
          if (lines.length > 0) {
            setSubmitError(lines.join('\n'));
            return;
          }
        } else if (details && typeof details === 'object') {
          const fieldErrors = (details as { fieldErrors?: Record<string, string[]> }).fieldErrors;
          if (fieldErrors) {
            const lines = Object.entries(fieldErrors)
              .flatMap(([k, msgs]) => (Array.isArray(msgs) ? msgs.map((m) => `${k}: ${m}`) : []))
              .filter(Boolean);
            if (lines.length > 0) {
              setSubmitError(lines.join('\n'));
              return;
            }
          }
        }
        if (err.statusCode === 409 && /already exists/i.test(err.message || '')) {
          const now = new Date();
          setApplicationId('SUBMITTED');
          setSubmittedAt(formatDisplayTime(now));
          setExtraNote('Your supplier application is already submitted and under admin review.');
          setStep('SUCCESS');
          return;
        }
        setSubmitError(err.message || 'Onboarding failed. Please check your details.');
      } else {
        setSubmitError((err as Error)?.message || 'Onboarding failed. Please check your details.');
      }
    },
  });

  useEffect(() => {
    if (user?.mobile || !isMobileValid) {
      setMobileAlreadyRegistered(false);
      setCheckingMobile(false);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        setCheckingMobile(true);
        const res = await supplierApi.auth.checkMobile({
          mobile: normalizeMobile(mobile),
          role: 'SUPPLIER_OWNER',
        });
        if (!active) return;
        const registered = Boolean(res.data?.registered);
        setMobileAlreadyRegistered(registered);
        if (registered) {
          setPersonalError('Mobile number already registered. Please try to login.');
        } else {
          setPersonalError((prev) =>
            prev && prev.includes('already registered') ? null : prev
          );
        }
      } catch {
        // Ignore transient network errors during live check; submit will still validate
      } finally {
        if (active) setCheckingMobile(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [mobile, isMobileValid, user?.mobile]);

  const handleFooterSubmit = async () => {
    setSubmitError(null);
    if (step === 'PERSONAL') {
      if (!validatePersonal()) return;
      if (!user?.mobile) {
        try {
          setCheckingMobile(true);
          const res = await supplierApi.auth.checkMobile({
            mobile: normalizeMobile(mobile),
            role: 'SUPPLIER_OWNER',
          });
          if (res.data?.registered) {
            setMobileAlreadyRegistered(true);
            setPersonalError('Mobile number already registered. Please try to login.');
            return;
          }
        } catch {
          // Proceed if check endpoint is temporarily unreachable
        } finally {
          setCheckingMobile(false);
        }
      }
      setStep('KYC');
    } else if (step === 'KYC') {
      if (validateKyc()) setStep('TANKERS');
    } else if (step === 'TANKERS') {
      handleTankerContinue();
    } else if (step === 'DRIVERS') {
      handleAddDriverDraft(true);
    } else if (step === 'REVIEW') {
      registerMutation.mutate();
    }
  };

  const footerCtaLabel =
    step === 'PERSONAL'
      ? 'Save and Continue'
      : step === 'KYC'
      ? 'Submit for Verification'
      : step === 'TANKERS'
      ? accountType === 'MULTIPLE' && !showTankerForm
        ? 'Continue to Add Driver'
        : 'Save and Continue'
      : step === 'DRIVERS'
      ? 'Add Driver and Continue'
      : registerMutation.isPending
      ? 'Submitting...'
      : 'Submit for Verification';

  const isFooterDisabled =
    registerMutation.isPending ||
    (step === 'PERSONAL' && !isPersonalComplete) ||
    (step === 'KYC' && !isKycComplete) ||
    (step === 'TANKERS' &&
      (accountType === 'MULTIPLE' && !showTankerForm
        ? tankers.length === 0
        : !isTankerFormComplete)) ||
    (step === 'DRIVERS' && !isDriverFormComplete && drivers.length === 0);

  // STEP 0: WELCOME (Role selection with brand colors & off-white background)
  if (step === 'WELCOME') {
    return (
      <View style={styles.outerShell}>
        <StatusBar style="dark" />
        <View
          style={[
            styles.screenWelcome,
            { width: pageWidth, backgroundColor: '#FFFFFF' },
          ]}
        >
          <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
            <ScrollView
              style={styles.flex}
              contentContainerStyle={{ flexGrow: 1, paddingBottom: 16 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Top TankerSeva Partner App Logo */}
              <View style={styles.welcomeBrandRow}>
                <Image
                  source={require('../../assets/logo.png')}
                  style={styles.partnerAppLogo}
                  resizeMode="contain"
                />
              </View>

              {/* Hero Section: Heading left + Tanker illustration right */}
              <View style={styles.welcomeHeroRow}>
                <View style={styles.welcomeHeroCopy}>
                  <Text style={styles.welcomeTitle}>Welcome to</Text>
                  <View style={styles.welcomeTitleAccentRow}>
                    <Text style={styles.welcomeTitle}>Supplier </Text>
                    <View>
                      <Text style={styles.welcomeTitleGreen}>Onboarding</Text>
                      <View style={styles.greenUnderlineBar} />
                    </View>
                  </View>
                  <Text style={styles.welcomeSub}>
                    Join TankerSeva as a supply partner and start receiving water tanker bookings in your area.
                  </Text>
                </View>
                <Image
                  source={require('../../assets/tanker.png')}
                  style={styles.welcomeTankerHero}
                  resizeMode="contain"
                />
              </View>

              {/* Rounded White Account Type Card */}
              <View style={styles.welcomeCardSheet}>
                <View style={styles.chooseHeaderRow}>
                  <View style={styles.chooseIconCircle}>
                    <MaterialCommunityIcons
                      name="account-group-outline"
                      size={22}
                      color="#D4AF37"
                    />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.welcomeSectionLabel}>Choose Account Type</Text>
                    <Text style={styles.chooseSubText}>
                      Select the type of account you want to register as
                    </Text>
                  </View>
                </View>

                {([
                  {
                    key: 'INDIVIDUAL' as const,
                    title: 'Individual Tanker Owner',
                    desc: 'I own a single water tanker and want to get bookings.',
                  },
                  {
                    key: 'MULTIPLE' as const,
                    title: 'Multiple Tanker Owner',
                    desc: 'I own multiple tankers / a fleet and want to manage them.',
                  },
                ]).map((opt) => {
                  const active = accountType === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setAccountType(opt.key)}
                      style={[styles.accountCard, active && styles.accountCardActive]}
                    >
                      <View style={styles.accountVisualBox}>
                        {opt.key === 'INDIVIDUAL' ? (
                          <View style={styles.driverAvatarBadge}>
                            <Ionicons name="person" size={30} color="#D4AF37" />
                            <View style={styles.driverCapDot}>
                              <Ionicons name="water" size={10} color="#FFFFFF" />
                            </View>
                          </View>
                        ) : (
                          <View style={styles.fleetVisualStack}>
                            <Image
                              source={require('../../assets/tanker.png')}
                              style={styles.fleetTruckBack}
                              resizeMode="contain"
                            />
                            <Image
                              source={require('../../assets/tanker.png')}
                              style={styles.fleetTruckFront}
                              resizeMode="contain"
                            />
                          </View>
                        )}
                      </View>

                      <View
                        style={[
                          styles.accountVerticalDivider,
                          active && { backgroundColor: '#E9D99B' },
                        ]}
                      />

                      <View style={styles.flex}>
                        <Text style={styles.accountTitle}>{opt.title}</Text>
                        <Text style={styles.accountDesc}>{opt.desc}</Text>
                      </View>

                      <View style={[styles.radioOuter, active && styles.radioOuterActiveGreen]}>
                        {active && <View style={styles.radioInnerGreen} />}
                      </View>
                    </Pressable>
                  );
                })}

                <Pressable
                  style={styles.alreadyAccountBtn}
                  onPress={() => router.replace('/(auth)/login')}
                >
                  <Text style={styles.alreadyAccountText}>
                    Already have an account?{' '}
                    <Text style={styles.alreadyAccountLink}>Login</Text>
                  </Text>
                </Pressable>
              </View>
            </ScrollView>

            {/* Bottom Water Wave + Forest Green Pill Continue Button */}
            <View style={styles.welcomeFooterWrap}>
              <Image
                source={require('../../assets/login-bottom-wave.png')}
                style={styles.welcomeBottomWave}
                resizeMode="cover"
              />
              <TouchableOpacity
                style={styles.welcomeContinueBtn}
                activeOpacity={0.88}
                onPress={() => setStep('PERSONAL')}
              >
                <Text style={styles.welcomeContinueBtnText}>Continue</Text>
                <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </View>
    );
  }

  // STEPS 1-6: GRADIENT BACKDROP + BOTTOM-POPUP SHEET DESIGN (Screenshots 2 & 3)
  return (
    <View style={styles.outerShell}>
      <StatusBar style="dark" />
      <View style={[styles.screenSheetShell, { width: pageWidth }]}>
        <GradientBackdrop>
          <SafeAreaView style={styles.flex} edges={['top']}>
            {/* Top Bar over gradient backdrop */}
            <View style={styles.gradientHeaderBar}>
              <Pressable onPress={goBack} hitSlop={10} style={styles.headerBackBtn}>
                <Ionicons name="arrow-back" size={21} color={SHEET_COLORS.title} />
              </Pressable>
              <Text style={styles.gradientHeaderTitle} numberOfLines={1}>
                {stepMeta.title}
              </Text>
              <View style={styles.headerStepPill}>
                <Text style={styles.headerStepPillText}>{stepMeta.stepBadge}</Text>
              </View>
            </View>

            {/* Bottom Popup Sheet */}
            <BottomPopupSheet stepKey={`${step}-${showTankerForm ? 'form' : 'list'}`}>
              <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              >
                <ScrollView
                  style={styles.flex}
                  contentContainerStyle={styles.sheetScrollContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {/* STEP 1: CREATE PROFILE (Screenshot 2 exact fields & design) */}
                  {step === 'PERSONAL' && (
                    <>
                      <View style={styles.avatarSection}>
                        <Pressable
                          onPress={() =>
                            pickImage('Profile Photo', (uri) => {
                              setProfilePhotoUri(uri);
                              setPersonalError(null);
                            })
                          }
                          style={styles.dashedAvatarWrap}
                        >
                          {profilePhotoUri ? (
                            <Image source={{ uri: profilePhotoUri }} style={styles.avatarPreviewImg} />
                          ) : (
                            <View style={styles.avatarPlaceholderInner}>
                              <Ionicons name="camera-outline" size={26} color="#94A3B8" />
                              <Text style={styles.avatarUploadText}>UPLOAD</Text>
                            </View>
                          )}
                          <View style={styles.avatarPlusBadge}>
                            <Ionicons
                              name={profilePhotoUri ? 'checkmark' : 'add'}
                              size={16}
                              color="#FFFFFF"
                            />
                          </View>
                        </Pressable>
                        <Text style={styles.avatarCaption}>
                          Add a professional photo for your ID
                        </Text>
                      </View>

                      <SheetSectionHeading title="Personal Details" />

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <Text style={styles.label}>
                            First Name <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <TextInput
                            style={styles.input}
                            value={firstName}
                            onChangeText={setFirstName}
                            placeholder="Enter first name"
                            placeholderTextColor={SHEET_COLORS.placeholder}
                          />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.label}>
                            Last Name <Text style={styles.optLabel}>(Optional)</Text>
                          </Text>
                          <TextInput
                            style={styles.input}
                            value={lastName}
                            onChangeText={setLastName}
                            placeholder="Enter last name"
                            placeholderTextColor={SHEET_COLORS.placeholder}
                          />
                        </View>
                      </View>

                      <Text style={styles.label}>
                        Email Address <Text style={styles.optLabel}>(Optional)</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        placeholder="Enter email address"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />

                      <Text style={styles.label}>
                        Mobile Number <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <View
                        style={[
                          styles.inputWithIcon,
                          mobile.length > 0 &&
                            (mobileAlreadyRegistered || !isMobileValid
                              ? styles.inputBorderError
                              : styles.inputBorderSuccess),
                          { marginBottom: mobileAlreadyRegistered ? 8 : 14 },
                        ]}
                      >
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: SHEET_COLORS.title }}>
                          +91
                        </Text>
                        <TextInput
                          style={styles.inputInnerFlex}
                          value={mobile}
                          editable={!user?.mobile}
                          onChangeText={(t) => {
                            setMobileAlreadyRegistered(false);
                            setMobile(t.replace(/\D/g, '').slice(0, 10));
                          }}
                          keyboardType="number-pad"
                          maxLength={10}
                          placeholder="Enter 10-digit mobile number"
                          placeholderTextColor={SHEET_COLORS.placeholder}
                        />
                        {checkingMobile ? (
                          <ActivityIndicator size="small" color={SHEET_COLORS.indigo} />
                        ) : isMobileValid && !mobileAlreadyRegistered ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={19}
                            color={SHEET_COLORS.success}
                          />
                        ) : mobileAlreadyRegistered ? (
                          <Ionicons
                            name="alert-circle"
                            size={19}
                            color="#DC2626"
                          />
                        ) : null}
                      </View>

                      {mobileAlreadyRegistered ? (
                        <View
                          style={{
                            backgroundColor: '#FEF2F2',
                            borderWidth: 1,
                            borderColor: '#FCA5A5',
                            borderRadius: 10,
                            padding: 10,
                            marginBottom: 14,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <Text
                            style={{
                              flex: 1,
                              color: '#B91C1C',
                              fontSize: 12.5,
                              fontWeight: '600',
                            }}
                          >
                            Mobile number already registered. Please try to login.
                          </Text>
                          <Pressable
                            onPress={() => router.replace('/(auth)/login')}
                            style={{
                              backgroundColor: '#0C2D57',
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderRadius: 8,
                            }}
                          >
                            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                              Login →
                            </Text>
                          </Pressable>
                        </View>
                      ) : null}

                      <View style={styles.whatsappCard}>
                        <View style={styles.flex}>
                          <Text style={styles.whatsappTitle}>Use as WhatsApp Number</Text>
                          <Text style={styles.whatsappSub}>
                            Get important alerts via WhatsApp
                            {isMobileValid ? ` (+91${mobile})` : ''}
                          </Text>
                        </View>
                        <Switch
                          value={useWhatsapp}
                          onValueChange={setUseWhatsapp}
                          trackColor={{ false: '#CBD5E1', true: SHEET_COLORS.indigo }}
                          thumbColor="#FFFFFF"
                          ios_backgroundColor="#CBD5E1"
                        />
                      </View>

                      <Text style={styles.label}>Profile Photo (Optional)</Text>
                      <DashedUploadBox
                        label="Upload Owner Profile Photo"
                        icon="person-circle-outline"
                        uploaded={Boolean(ownerPhotoUri)}
                        uploadedText="Profile Photo Added"
                        onPress={() => pickImage('Owner Profile Photo', (uri) => setOwnerPhotoUri(uri))}
                      />

                      <Text style={styles.label}>
                        Create Login PIN (4 digits) <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <View
                        style={[
                          styles.inputWithIcon,
                          loginPin.length > 0 &&
                            (isLoginPinValid
                              ? styles.inputBorderSuccess
                              : styles.inputBorderError),
                          loginPin.length === 0 && { marginBottom: 6 },
                        ]}
                      >
                        <Ionicons
                          name="lock-closed-outline"
                          size={18}
                          color={SHEET_COLORS.muted}
                        />
                        <TextInput
                          style={styles.inputInnerFlex}
                          value={loginPin}
                          onChangeText={(t) =>
                            setLoginPin(t.replace(/\D/g, '').slice(0, 4))
                          }
                          keyboardType="number-pad"
                          maxLength={4}
                          secureTextEntry={!showLoginPin}
                          placeholder="Enter 4-digit login PIN"
                          placeholderTextColor={SHEET_COLORS.placeholder}
                        />
                        <Pressable
                          onPress={() => setShowLoginPin((v) => !v)}
                          hitSlop={8}
                        >
                          <Ionicons
                            name={showLoginPin ? 'eye-outline' : 'eye-off-outline'}
                            size={19}
                            color={SHEET_COLORS.muted}
                          />
                        </Pressable>
                        {loginPin.length > 0 ? (
                          <Ionicons
                            name={isLoginPinValid ? 'checkmark-circle' : 'alert-circle'}
                            size={19}
                            color={
                              isLoginPinValid
                                ? SHEET_COLORS.success
                                : SHEET_COLORS.required
                            }
                          />
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.matchHintText,
                          {
                            color:
                              loginPin.length === 0
                                ? SHEET_COLORS.muted
                                : isLoginPinValid
                                ? SHEET_COLORS.success
                                : SHEET_COLORS.required,
                          },
                        ]}
                      >
                        {loginPin.length === 0
                          ? 'Use this 4-digit PIN with your mobile number to login next time.'
                          : isLoginPinValid
                          ? '4-digit login PIN set'
                          : 'Enter exactly 4 numeric digits'}
                      </Text>

                      <SheetSectionHeading title="Business & Location" />

                      <Text style={styles.label}>
                        Business Name <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={businessName}
                        onChangeText={setBusinessName}
                        placeholder="Enter business name"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />

                      <View style={styles.labelRow}>
                        <Text style={styles.label}>
                          Full Address <Text style={styles.reqStar}>*</Text>
                        </Text>
                        <Pressable onPress={handleUseLiveLocation} disabled={fetchingLocation}>
                          <Text style={styles.liveLocLink}>
                            {fetchingLocation ? 'Fetching...' : 'Use Live Location'}
                          </Text>
                        </Pressable>
                      </View>
                      <TextInput
                        style={styles.input}
                        value={businessAddress}
                        onChangeText={setBusinessAddress}
                        placeholder="Enter full address"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <SelectDropdown
                            label="City"
                            required
                            placeholder="Select city"
                            value={cityId}
                            options={cityOptions}
                            onSelect={(val) => {
                              setCityId(val);
                              setSelectedZone('');
                              setCustomZone('');
                              setZoneId('');
                            }}
                          />
                        </View>
                        <View style={styles.flex}>
                          <SelectDropdown
                            label="Zone"
                            required
                            searchable
                            allowCustom
                            searchPlaceholder="Search or type zone..."
                            placeholder="Select or type zone"
                            value={selectedZone}
                            customDisplayValue={selectedZone === 'OTHER' ? customZone : ''}
                            options={zoneOptions}
                            onSelect={(val) => {
                              setSelectedZone(val);
                              if (val !== 'OTHER') {
                                setZoneId(val);
                                setCustomZone('');
                              } else {
                                setZoneId('');
                              }
                            }}
                            onSelectCustom={(typed) => {
                              setSelectedZone('OTHER');
                              setZoneId('');
                              setCustomZone(typed);
                            }}
                          />
                        </View>
                      </View>

                      {selectedZone === 'OTHER' && (
                        <>
                          <Text style={styles.label}>
                            Custom Zone Name <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <TextInput
                            style={styles.input}
                            value={customZone}
                            onChangeText={setCustomZone}
                            placeholder="Enter zone or area name"
                            placeholderTextColor={SHEET_COLORS.placeholder}
                          />
                        </>
                      )}

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <SelectDropdown
                            label="State"
                            required
                            placeholder="Select state"
                            value={selectedCity?.state ?? ''}
                            options={stateOptions}
                            onSelect={(st) => {
                              const match = cities.find((c) => c.state === st);
                              if (match) {
                                setCityId(match.id);
                                setSelectedZone('');
                                setCustomZone('');
                                setZoneId('');
                              }
                            }}
                          />
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.label}>
                            Pincode / ZIP <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <TextInput
                            style={styles.input}
                            value={pincode}
                            onChangeText={(t) => setPincode(t.replace(/\D/g, '').slice(0, 6))}
                            keyboardType="number-pad"
                            maxLength={6}
                            placeholder="Enter pincode"
                            placeholderTextColor={SHEET_COLORS.placeholder}
                          />
                        </View>
                      </View>

                      <Text style={styles.label}>
                        Referral Code <Text style={styles.optLabel}>(Optional)</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={referralCode}
                        onChangeText={(t) =>
                          setReferralCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))
                        }
                        autoCapitalize="characters"
                        maxLength={12}
                        placeholder="Enter friend's referral code"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />
                    </>
                  )}

                  {/* STEP 2: VERIFY YOUR IDENTITY (Screenshot 3 exact design) */}
                  {step === 'KYC' && (
                    <>
                      <HeroStatusCard
                        icon="shield-checkmark-outline"
                        title="Verify Your Identity"
                        subtitle="Please provide your official identification document to complete your partner profile."
                        badgeText="Pending Verification"
                        badgeIcon="time-outline"
                      />

                      <SheetSectionHeading title="DOCUMENT INFO" uppercase />

                      <SelectDropdown
                        label="Document Type"
                        required
                        placeholder="Select document type"
                        value={docType}
                        options={DOC_TYPE_OPTIONS}
                        onSelect={(val) => {
                          setDocType(val);
                          setDocumentNumber('');
                          setDocFrontAdded(false);
                          setDocBackAdded(false);
                          setDocFrontUri(null);
                          setDocBackUri(null);
                          setKycError(null);
                        }}
                      />

                      {docType ? (
                        <>
                          <Text style={styles.label}>
                            Document Number <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <View
                            style={[
                              styles.inputWithIcon,
                              documentNumber.trim().length > 0 &&
                                (isDocNumberValid
                                  ? styles.inputBorderSuccess
                                  : styles.inputBorderError),
                              documentNumber.trim().length === 0 && { marginBottom: 14 },
                            ]}
                          >
                            <TextInput
                              style={styles.inputInnerFlex}
                              value={documentNumber}
                              onChangeText={(t) =>
                                setDocumentNumber(
                                  docType === 'AADHAAR'
                                    ? t.replace(/\D/g, '').slice(0, 12)
                                    : docType === 'PAN'
                                    ? t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
                                    : t.toUpperCase()
                                )
                              }
                              keyboardType={docType === 'AADHAAR' ? 'number-pad' : 'default'}
                              autoCapitalize="characters"
                              maxLength={docType === 'AADHAAR' ? 12 : docType === 'PAN' ? 10 : 20}
                              placeholder={
                                docType === 'AADHAAR'
                                  ? 'Enter 12-digit Aadhaar number'
                                  : docType === 'PAN'
                                  ? 'Enter 10-character PAN number'
                                  : 'Enter driving licence number'
                              }
                              placeholderTextColor={SHEET_COLORS.placeholder}
                            />
                            {documentNumber.trim().length > 0 ? (
                              <Ionicons
                                name={isDocNumberValid ? 'checkmark-circle' : 'alert-circle'}
                                size={20}
                                color={
                                  isDocNumberValid
                                    ? SHEET_COLORS.success
                                    : SHEET_COLORS.required
                                }
                              />
                            ) : null}
                          </View>
                          {documentNumber.trim().length > 0 ? (
                            <Text
                              style={[
                                styles.matchHintText,
                                {
                                  color: isDocNumberValid
                                    ? SHEET_COLORS.success
                                    : SHEET_COLORS.required,
                                },
                              ]}
                            >
                              {isDocNumberValid
                                ? docType === 'AADHAAR'
                                  ? 'Valid Aadhaar number'
                                  : docType === 'PAN'
                                  ? 'Valid PAN number'
                                  : 'Valid licence number'
                                : docType === 'AADHAAR'
                                ? 'Enter a valid 12-digit Aadhaar number'
                                : docType === 'PAN'
                                ? 'PAN must be 10 characters (5 letters, 4 digits, 1 letter)'
                                : 'Enter at least 5 characters'}
                            </Text>
                          ) : null}

                          <SheetSectionHeading
                            title="DOCUMENT IMAGES"
                            uppercase
                            subtitle="Ensure all text is clearly visible and there is no glare."
                          />

                          {docType === 'AADHAAR' ? (
                            <>
                              <DashedUploadBox
                                label="Front Side *"
                                uploaded={docFrontAdded}
                                uploadedText="Front Side Uploaded"
                                onPress={() =>
                                  pickImage('Aadhaar Front Side', (uri) => {
                                    setDocFrontAdded(true);
                                    setDocFrontUri(uri);
                                  })
                                }
                              />
                              <DashedUploadBox
                                label="Back Side *"
                                uploaded={docBackAdded}
                                uploadedText="Back Side Uploaded"
                                onPress={() =>
                                  pickImage('Aadhaar Back Side', (uri) => {
                                    setDocBackAdded(true);
                                    setDocBackUri(uri);
                                  })
                                }
                              />
                            </>
                          ) : (
                            <DashedUploadBox
                              label={docType === 'PAN' ? 'PAN Card Photo *' : 'Licence Photo *'}
                              uploaded={docFrontAdded}
                              uploadedText="Document Uploaded"
                              onPress={() =>
                                pickImage(
                                  docType === 'PAN' ? 'PAN Card' : 'Driving Licence',
                                  (uri) => {
                                    setDocFrontAdded(true);
                                    setDocFrontUri(uri);
                                  }
                                )
                              }
                            />
                          )}
                        </>
                      ) : null}

                      <SheetSectionHeading
                        title="BANK SETTLEMENT DETAILS"
                        uppercase
                        subtitle="Required for receiving automated trip payouts."
                      />

                      <Text style={styles.label}>
                        Bank Name <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={bankName}
                        onChangeText={setBankName}
                        placeholder="Enter bank name"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />

                      <Text style={styles.label}>
                        Account Number <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={accountNumber}
                        onChangeText={(t) => setAccountNumber(t.replace(/\D/g, ''))}
                        keyboardType="number-pad"
                        placeholder="Enter account number"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />

                      <Text style={styles.label}>
                        Confirm Account Number <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <View
                        style={[
                          styles.inputWithIcon,
                          confirmAccountNumber.length > 0 &&
                            (accountsMatch
                              ? styles.inputBorderSuccess
                              : styles.inputBorderError),
                        ]}
                      >
                        <TextInput
                          style={styles.inputInnerFlex}
                          value={confirmAccountNumber}
                          onChangeText={(t) => setConfirmAccountNumber(t.replace(/\D/g, ''))}
                          keyboardType="number-pad"
                          placeholder="Re-enter account number"
                          placeholderTextColor={SHEET_COLORS.placeholder}
                        />
                        {confirmAccountNumber.length > 0 ? (
                          <Ionicons
                            name={accountsMatch ? 'checkmark-circle' : 'alert-circle'}
                            size={20}
                            color={
                              accountsMatch
                                ? SHEET_COLORS.success
                                : SHEET_COLORS.required
                            }
                          />
                        ) : null}
                      </View>
                      {confirmAccountNumber.length > 0 ? (
                        <Text
                          style={[
                            styles.matchHintText,
                            {
                              color: accountsMatch
                                ? SHEET_COLORS.success
                                : SHEET_COLORS.required,
                            },
                          ]}
                        >
                          {accountsMatch
                            ? 'Account numbers match'
                            : 'Account numbers do not match'}
                        </Text>
                      ) : null}

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <Text style={styles.label}>
                            IFSC Code <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <View
                            style={[
                              styles.inputWithIcon,
                              ifscCode.trim().length > 0 &&
                                (isIfscValid
                                  ? styles.inputBorderSuccess
                                  : styles.inputBorderError),
                              ifscCode.trim().length === 0 && { marginBottom: 14 },
                            ]}
                          >
                            <TextInput
                              style={styles.inputInnerFlex}
                              value={ifscCode}
                              onChangeText={(t) =>
                                setIfscCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))
                              }
                              autoCapitalize="characters"
                              maxLength={11}
                              placeholder="Enter IFSC code"
                              placeholderTextColor={SHEET_COLORS.placeholder}
                            />
                            {ifscCode.trim().length > 0 ? (
                              <Ionicons
                                name={isIfscValid ? 'checkmark-circle' : 'alert-circle'}
                                size={18}
                                color={
                                  isIfscValid
                                    ? SHEET_COLORS.success
                                    : SHEET_COLORS.required
                                }
                              />
                            ) : null}
                          </View>
                          {ifscCode.trim().length > 0 && !isIfscValid ? (
                            <Text
                              style={[
                                styles.matchHintText,
                                { color: SHEET_COLORS.required },
                              ]}
                            >
                              Invalid IFSC (11 chars)
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.label}>
                            UPI ID <Text style={styles.optLabel}>(Optional)</Text>
                          </Text>
                          <TextInput
                            style={styles.input}
                            value={upiId}
                            onChangeText={setUpiId}
                            autoCapitalize="none"
                            placeholder="Enter UPI ID"
                            placeholderTextColor={SHEET_COLORS.placeholder}
                          />
                        </View>
                      </View>
                    </>
                  )}

                  {/* STEP 3: TANKER DETAILS (Same Screenshot 3 popup style) */}
                  {step === 'TANKERS' && (
                    <>
                      <HeroStatusCard
                        icon="bus-outline"
                        title={
                          accountType === 'MULTIPLE' && !showTankerForm
                            ? 'Manage Your Fleet'
                            : 'Add Tanker Details'
                        }
                        subtitle="Provide your water tanker registration, capacity, availability, and clear vehicle photos."
                        badgeText={
                          tankers.length > 0
                            ? `${tankers.length} Tanker${tankers.length > 1 ? 's' : ''} Added`
                            : 'Fleet Verification'
                        }
                        badgeIcon={tankers.length > 0 ? 'checkmark-circle-outline' : 'time-outline'}
                        tone={tankers.length > 0 ? 'success' : 'pending'}
                      />

                      {accountType === 'MULTIPLE' && !showTankerForm ? (
                        <>
                          <SheetSectionHeading title="ADDED TANKERS" uppercase />
                          {tankers.map((t) => (
                            <View key={t.id} style={styles.summaryCard}>
                              <View style={styles.summaryIconBox}>
                                <MaterialCommunityIcons
                                  name="tanker-truck"
                                  size={22}
                                  color={SHEET_COLORS.indigo}
                                />
                              </View>
                              <View style={styles.flex}>
                                <Text style={styles.summaryTitle}>{t.vehicleNumber}</Text>
                                <Text style={styles.summarySub}>
                                  {t.capacityLiters.toLocaleString('en-IN')} L ·{' '}
                                  {t.tankerTypes.length === 2
                                    ? 'Full & Half Tanker'
                                    : t.tankerTypes[0] === 'FULL'
                                    ? 'Full Tanker'
                                    : 'Half Tanker'}
                                </Text>
                              </View>
                              <Pressable
                                onPress={() =>
                                  setTankers((prev) => prev.filter((item) => item.id !== t.id))
                                }
                                hitSlop={8}
                              >
                                <Ionicons name="trash-outline" size={19} color={SHEET_COLORS.required} />
                              </Pressable>
                            </View>
                          ))}

                          <Pressable
                            style={styles.addDashedBtn}
                            onPress={() => setShowTankerForm(true)}
                          >
                            <Ionicons name="add-circle-outline" size={22} color={SHEET_COLORS.indigo} />
                            <Text style={styles.addDashedBtnText}>Add Another Tanker</Text>
                          </Pressable>
                        </>
                      ) : (
                        <>
                          <SheetSectionHeading title="VEHICLE INFO" uppercase />

                          <Text style={styles.label}>
                            Vehicle Registration Number <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <TextInput
                            style={styles.input}
                            value={vehicleNumber}
                            onChangeText={(t) => setVehicleNumber(t.toUpperCase())}
                            autoCapitalize="characters"
                            placeholder="Enter vehicle number"
                            placeholderTextColor={SHEET_COLORS.placeholder}
                          />

                          <Text style={styles.label}>
                            Tanker Capacity (Liters) <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <View style={styles.chipsWrap}>
                            {DEFAULT_CAPACITIES.map((cap) => {
                              const active = capacityLiters === cap;
                              return (
                                <Pressable
                                  key={cap}
                                  onPress={() => setCapacityLiters(cap)}
                                  style={[styles.capChip, active && styles.capChipActive]}
                                >
                                  <Ionicons
                                    name="water-outline"
                                    size={14}
                                    color={active ? '#FFFFFF' : SHEET_COLORS.indigo}
                                  />
                                  <Text style={[styles.capChipText, active && styles.capChipTextActive]}>
                                    {cap.toLocaleString('en-IN')} L
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>

                          <Text style={styles.label}>
                            Tanker Type <Text style={styles.reqStar}>*</Text>{' '}
                            <Text style={styles.optLabel}>(Select one or both)</Text>
                          </Text>
                          <View style={[styles.twoCol, { marginBottom: 14 }]}>
                            {([
                              { key: 'FULL' as const, title: 'Full Tanker', sub: 'Complete load' },
                              { key: 'HALF' as const, title: 'Half Tanker', sub: 'Partial supply' },
                            ]).map((opt) => {
                              const active = tankerTypes.includes(opt.key);
                              return (
                                <Pressable
                                  key={opt.key}
                                  onPress={() => toggleTankerType(opt.key)}
                                  style={[styles.typeCard, active && styles.typeCardActive]}
                                >
                                  <View
                                    style={[
                                      styles.checkboxBox,
                                      active && styles.checkboxBoxActive,
                                    ]}
                                  >
                                    {active && (
                                      <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                                    )}
                                  </View>
                                  <View style={styles.flex}>
                                    <Text style={styles.typeTitle}>{opt.title}</Text>
                                    <Text style={styles.typeSub}>{opt.sub}</Text>
                                  </View>
                                </Pressable>
                              );
                            })}
                          </View>

                          <SheetSectionHeading title="AVAILABILITY" uppercase />

                          <View style={styles.daysRow}>
                            {WEEK_DAYS.map((day) => {
                              const active = availableDays.includes(day);
                              return (
                                <Pressable
                                  key={day}
                                  onPress={() => toggleDay(day)}
                                  style={[styles.dayPill, active && styles.dayPillActive]}
                                >
                                  <Text style={[styles.dayText, active && styles.dayTextActive]}>
                                    {day}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>

                          <View style={[styles.twoCol, { marginTop: 12, marginBottom: 14 }]}>
                            <Pressable
                              style={styles.timeBox}
                              onPress={() => cycleTime(startTime, setStartTime)}
                            >
                              <Ionicons name="time-outline" size={16} color={SHEET_COLORS.indigo} />
                              <Text style={styles.timeText}>{startTime}</Text>
                              <Ionicons name="chevron-down" size={14} color={SHEET_COLORS.muted} />
                            </Pressable>
                            <Pressable
                              style={styles.timeBox}
                              onPress={() => cycleTime(endTime, setEndTime)}
                            >
                              <Ionicons name="time-outline" size={16} color={SHEET_COLORS.indigo} />
                              <Text style={styles.timeText}>{endTime}</Text>
                              <Ionicons name="chevron-down" size={14} color={SHEET_COLORS.muted} />
                            </Pressable>
                          </View>

                          <SheetSectionHeading
                            title="TANKER PHOTOS *"
                            uppercase
                            subtitle="Upload at least one photo (Front or Rear). Ensure registration plate is clearly visible."
                          />

                          <DashedUploadBox
                            label="Front Side"
                            icon="camera-outline"
                            uploaded={frontPhotoAdded}
                            uploadedText="Front Photo Added"
                            onPress={() =>
                              pickImage('Tanker Front View', (uri) => {
                                setFrontPhotoAdded(true);
                                setFrontPhotoUri(uri);
                              })
                            }
                          />
                          <DashedUploadBox
                            label="Rear Side"
                            icon="camera-outline"
                            uploaded={rearPhotoAdded}
                            uploadedText="Rear Photo Added"
                            onPress={() =>
                              pickImage('Tanker Rear View', (uri) => {
                                setRearPhotoAdded(true);
                                setRearPhotoUri(uri);
                              })
                            }
                          />
                        </>
                      )}
                    </>
                  )}

                  {/* STEP 4: ADD DRIVER (Same Screenshot 3 popup style) */}
                  {step === 'DRIVERS' && (
                    <>
                      <HeroStatusCard
                        icon="people-outline"
                        title="Add Fleet Driver"
                        subtitle="Assign drivers to your registered tankers so they can accept and deliver trips."
                        badgeText={
                          drivers.length > 0
                            ? `${drivers.length} Driver${drivers.length > 1 ? 's' : ''} Added`
                            : 'Optional Step'
                        }
                        badgeIcon={drivers.length > 0 ? 'checkmark-circle-outline' : 'time-outline'}
                        tone={drivers.length > 0 ? 'success' : 'pending'}
                      />

                      <SheetSectionHeading title="DRIVER INFO" uppercase />

                      <Text style={styles.label}>
                        Driver Name <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={driverName}
                        onChangeText={setDriverName}
                        placeholder="Enter driver name"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />

                      <Text style={styles.label}>
                        Mobile Number <Text style={styles.reqStar}>*</Text>
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={driverMobile}
                        onChangeText={(t) => {
                          const cleaned = t.startsWith('+')
                            ? '+' + t.slice(1).replace(/\D/g, '').slice(0, 12)
                            : t.replace(/\D/g, '').slice(0, 10);
                          setDriverMobile(cleaned);
                        }}
                        keyboardType="phone-pad"
                        maxLength={13}
                        placeholder="Enter 10-digit mobile number"
                        placeholderTextColor={SHEET_COLORS.placeholder}
                      />

                      <View style={styles.twoCol}>
                        <View style={styles.flex}>
                          <Text style={styles.label}>
                            Licence Number <Text style={styles.reqStar}>*</Text>
                          </Text>
                          <View
                            style={[
                              styles.inputWithIcon,
                              driverLicence.trim().length > 0 &&
                                (isDriverLicenceValid
                                  ? styles.inputBorderSuccess
                                  : styles.inputBorderError),
                              driverLicence.trim().length === 0 && { marginBottom: 14 },
                            ]}
                          >
                            <TextInput
                              style={styles.inputInnerFlex}
                              value={driverLicence}
                              onChangeText={(t) =>
                                setDriverLicence(t.toUpperCase().replace(/[^A-Z0-9\s-]/g, '').slice(0, 17))
                              }
                              autoCapitalize="characters"
                              maxLength={17}
                              placeholder="MP09 20230012345"
                              placeholderTextColor={SHEET_COLORS.placeholder}
                            />
                            {driverLicence.trim().length > 0 ? (
                              <Ionicons
                                name={isDriverLicenceValid ? 'checkmark-circle' : 'alert-circle'}
                                size={18}
                                color={
                                  isDriverLicenceValid
                                    ? SHEET_COLORS.success
                                    : SHEET_COLORS.required
                                }
                              />
                            ) : null}
                          </View>
                          {driverLicence.trim().length > 0 ? (
                            <Text
                              style={[
                                styles.matchHintText,
                                {
                                  color: isDriverLicenceValid
                                    ? SHEET_COLORS.success
                                    : SHEET_COLORS.required,
                                },
                              ]}
                            >
                              {isDriverLicenceValid
                                ? 'Valid Indian DL format'
                                : 'Format: MP09 20230012345'}
                            </Text>
                          ) : null}
                        </View>
                        <View style={{ width: 110 }}>
                          <Text style={styles.label}>Login PIN</Text>
                          <TextInput
                            style={styles.input}
                            value={driverPin}
                            onChangeText={(t) => setDriverPin(t.replace(/\D/g, '').slice(0, 6))}
                            keyboardType="number-pad"
                            maxLength={6}
                            placeholder="Enter PIN"
                            placeholderTextColor={SHEET_COLORS.placeholder}
                          />
                        </View>
                      </View>

                      {tankers.length > 0 && (
                        <SelectDropdown
                          label="Assign Tanker"
                          placeholder="Select Tanker"
                          value={assignedTankerTempId}
                          options={tankers.map((t) => ({
                            label: t.vehicleNumber,
                            value: t.id,
                            subtitle: `${t.capacityLiters.toLocaleString('en-IN')} L`,
                          }))}
                          onSelect={setAssignedTankerTempId}
                        />
                      )}

                      <DashedUploadBox
                        label="Driving Licence Photo *"
                        icon="card-outline"
                        uploaded={driverLicencePhotoAdded}
                        uploadedText="Licence Photo Uploaded"
                        onPress={() =>
                          pickImage('Driving Licence', (uri) => {
                            setDriverLicencePhotoAdded(true);
                            setDriverLicencePhotoUri(uri);
                          })
                        }
                      />

                      <DashedUploadBox
                        label="Driver Photo (Optional)"
                        icon="person-outline"
                        uploaded={driverPhotoAdded}
                        uploadedText="Driver Photo Added"
                        onPress={() =>
                          pickImage('Driver Photo', (uri) => {
                            setDriverPhotoAdded(true);
                            setDriverPhotoUri(uri);
                          })
                        }
                      />

                      {drivers.length > 0 && (
                        <>
                          <SheetSectionHeading title="ADDED DRIVERS" uppercase />
                          {drivers.map((d) => (
                            <View key={d.id} style={styles.summaryCard}>
                              <View style={styles.summaryIconBox}>
                                <Ionicons name="person-outline" size={20} color={SHEET_COLORS.indigo} />
                              </View>
                              <View style={styles.flex}>
                                <Text style={styles.summaryTitle}>{d.name}</Text>
                                <Text style={styles.summarySub}>
                                  {d.mobile} · {d.licenceNumber}
                                </Text>
                              </View>
                              <Pressable
                                onPress={() =>
                                  setDrivers((prev) => prev.filter((item) => item.id !== d.id))
                                }
                              >
                                <Ionicons name="close-circle-outline" size={20} color={SHEET_COLORS.required} />
                              </Pressable>
                            </View>
                          ))}
                        </>
                      )}

                      <Pressable style={styles.skipLink} onPress={() => setStep('REVIEW')}>
                        <Text style={styles.skipLinkText}>Skip driver for now →</Text>
                      </Pressable>
                    </>
                  )}

                  {/* STEP 5: REVIEW & SUBMIT (Same Screenshot 3 popup style) */}
                  {step === 'REVIEW' && (
                    <>
                      <HeroStatusCard
                        icon="document-text-outline"
                        title="Review & Submit"
                        subtitle="Please verify all details below before submitting your partner application."
                        badgeText="Ready to Submit"
                        badgeIcon="checkmark-circle-outline"
                        tone="success"
                      />

                      <SheetSectionHeading title="APPLICATION SUMMARY" uppercase />

                      {[
                        {
                          title: 'Profile & Business',
                          desc: `${ownerName || 'Owner'} · ${businessName || 'Business'}`,
                          target: 'PERSONAL' as const,
                        },
                        {
                          title: 'Identity & Bank KYC',
                          desc: `${docType}: ${documentNumber || '—'} · A/C ••${accountNumber.slice(-4)}`,
                          target: 'KYC' as const,
                        },
                        {
                          title: 'Tanker Details',
                          desc:
                            tankers.length > 0
                              ? `${tankers[0].vehicleNumber} · ${tankers[0].capacityLiters.toLocaleString('en-IN')} L${tankers.length > 1 ? ` (+${tankers.length - 1})` : ''}`
                              : 'No tanker added yet',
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
                        <View key={row.title} style={styles.summaryCard}>
                          <View style={[styles.summaryIconBox, { backgroundColor: SHEET_COLORS.successBg }]}>
                            <Ionicons name="checkmark-circle" size={20} color={SHEET_COLORS.success} />
                          </View>
                          <View style={styles.flex}>
                            <Text style={styles.summaryTitle}>{row.title}</Text>
                            <Text style={styles.summarySub}>{row.desc}</Text>
                          </View>
                          <Pressable
                            style={styles.editPill}
                            onPress={() => {
                              if (row.target === 'TANKERS' && accountType === 'MULTIPLE') {
                                setShowTankerForm(false);
                              }
                              setStep(row.target);
                            }}
                          >
                            <Text style={styles.editPillText}>Edit</Text>
                          </Pressable>
                        </View>
                      ))}
                    </>
                  )}

                  {/* STEP 6: APPLICATION UNDER REVIEW (Screenshot 2 design) */}
                  {step === 'SUCCESS' && (
                    <>
                      {/* Deep Brand Hero Banner with 3-step horizontal stepper */}
                      <View style={styles.reviewHeroCard}>
                        <View style={styles.reviewHeroIconCircle}>
                          <Ionicons name="time-outline" size={26} color="#FFFFFF" />
                        </View>
                        <Text style={styles.reviewHeroTitle}>Application Under Review</Text>
                        <Text style={styles.reviewHeroSub}>
                          We have received your details and documents. Our team is currently reviewing your application.
                        </Text>

                        <View style={styles.stepperRow}>
                          <View style={styles.stepperItem}>
                            <View style={styles.stepperDotDone}>
                              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                            </View>
                            <Text style={styles.stepperLabelDone}>SUBMITTED</Text>
                          </View>

                          <View style={styles.stepperLineDone} />

                          <View style={styles.stepperItem}>
                            <View style={styles.stepperDotActive}>
                              <View style={styles.stepperDotActiveCore} />
                            </View>
                            <Text style={styles.stepperLabelActive}>REVIEWING</Text>
                          </View>

                          <View style={styles.stepperLinePending} />

                          <View style={styles.stepperItem}>
                            <View style={styles.stepperDotPending}>
                              <View style={styles.stepperDotPendingCore} />
                            </View>
                            <Text style={styles.stepperLabelPending}>APPROVED</Text>
                          </View>
                        </View>
                      </View>

                      {/* Info Notification Box */}
                      <View style={styles.reviewInfoBox}>
                        <Ionicons name="information-circle-outline" size={19} color="#D4AF37" />
                        <Text style={styles.reviewInfoText}>
                          You will be notified via email and SMS once your account is approved. You cannot accept bookings until verification is complete.
                        </Text>
                      </View>

                      {extraNote ? <Text style={styles.extraNote}>{extraNote}</Text> : null}

                      {/* Profile Details Card */}
                      <View style={styles.detailCardBox}>
                        <View style={styles.detailCardHead}>
                          <Text style={styles.detailCardHeadText}>PROFILE DETAILS</Text>
                        </View>
                        <View style={styles.detailRowsWrap}>
                          {[
                            { label: 'Partner Name', value: ownerName || '—' },
                            { label: 'Phone Number', value: normalizeMobile(mobile) },
                            {
                              label: 'Partner Role',
                              value: accountType === 'MULTIPLE' ? 'Fleet Owner' : 'Individual Owner',
                            },
                            { label: 'Application ID', value: applicationId || '—' },
                            { label: 'Business Name', value: businessName || '—' },
                            { label: 'Email ID', value: email.trim() || 'Not provided' },
                            { label: 'Submitted On', value: submittedAt || 'Just now' },
                          ].map((item, idx) => (
                            <View
                              key={item.label}
                              style={[
                                styles.detailRow,
                                idx === 0 && { borderTopWidth: 0 },
                              ]}
                            >
                              <Text style={styles.detailRowLabel}>{item.label}</Text>
                              <Text style={styles.detailRowValue} numberOfLines={1}>
                                {item.value}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </View>

                      {/* Mandatory Flow Checklist Card */}
                      <View style={styles.detailCardBox}>
                        <View style={styles.detailCardHead}>
                          <Text style={styles.detailCardHeadText}>MANDATORY FLOW</Text>
                        </View>
                        <View style={styles.detailRowsWrap}>
                          {[
                            {
                              title: 'Partner Profile',
                              sub: `Submitted on ${submittedAt || 'today'}`,
                              status: 'VERIFIED',
                              done: true,
                            },
                            {
                              title: 'Business & KYC Profile',
                              sub: 'In review',
                              status: 'REVIEWING',
                              done: false,
                            },
                            {
                              title: 'Tanker Details',
                              sub:
                                tankers.length > 0
                                  ? `${tankers.length} tanker${tankers.length > 1 ? 's' : ''} submitted`
                                  : 'Pending verification',
                              status: 'REVIEWING',
                              done: false,
                            },
                            ...(accountType === 'MULTIPLE'
                              ? [
                                  {
                                    title: 'Driver Details',
                                    sub:
                                      drivers.length > 0
                                        ? `${drivers.length} driver${drivers.length > 1 ? 's' : ''} submitted`
                                        : 'Can add after approval',
                                    status: drivers.length > 0 ? 'REVIEWING' : 'OPTIONAL',
                                    done: false,
                                  },
                                ]
                              : []),
                          ].map((flow, idx) => (
                            <View
                              key={flow.title}
                              style={[
                                styles.flowRow,
                                idx === 0 && { borderTopWidth: 0 },
                              ]}
                            >
                              <Ionicons
                                name={flow.done ? 'checkmark-circle-outline' : 'time-outline'}
                                size={22}
                                color={flow.done ? '#B8911F' : '#D4AF37'}
                              />
                              <View style={styles.flex}>
                                <Text style={styles.flowTitle}>{flow.title}</Text>
                                <Text style={styles.flowSub}>{flow.sub}</Text>
                              </View>
                              <Text
                                style={[
                                  styles.flowBadgeText,
                                  { color: flow.done ? '#B8911F' : '#D4AF37' },
                                ]}
                              >
                                {flow.status}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </View>

                      <TouchableOpacity
                        style={styles.indigoBtn}
                        activeOpacity={0.88}
                        onPress={() => router.replace('/(tabs)/dashboard')}
                      >
                        <Text style={styles.indigoBtnText}>Go to Dashboard</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </ScrollView>

                {/* Sticky Sheet Footer CTA */}
                {step !== 'SUCCESS' && (
                  <View style={styles.sheetFooter}>
                    {personalError && step === 'PERSONAL' ? (
                      <View style={styles.errorBanner}>
                        <Text style={styles.errorBannerText}>{personalError}</Text>
                      </View>
                    ) : null}
                    {kycError && step === 'KYC' ? (
                      <View style={styles.errorBanner}>
                        <Text style={styles.errorBannerText}>{kycError}</Text>
                      </View>
                    ) : null}
                    {submitError ? (
                      <View style={styles.errorBanner}>
                        <Text style={styles.errorBannerText}>{submitError}</Text>
                      </View>
                    ) : null}

                    <TouchableOpacity
                      style={[styles.indigoBtn, isFooterDisabled && { opacity: 0.5 }]}
                      disabled={isFooterDisabled}
                      activeOpacity={0.88}
                      onPress={handleFooterSubmit}
                    >
                      <Text style={styles.indigoBtnText}>{footerCtaLabel}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </KeyboardAvoidingView>
            </BottomPopupSheet>
          </SafeAreaView>
        </GradientBackdrop>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerShell: {
    flex: 1,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
  },
  screenWelcome: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  screenSheetShell: {
    flex: 1,
    overflow: 'hidden',
  },
  flex: {
    flex: 1,
  },

  /* Welcome (Role selection matching Screenshot 1) */
  welcomeBrandRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 6,
  },
  partnerAppLogo: {
    width: 196,
    height: 70,
  },
  welcomeHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 4,
    paddingTop: 6,
    paddingBottom: 16,
    minHeight: 158,
  },
  welcomeHeroCopy: {
    flex: 1.15,
    paddingRight: 6,
    zIndex: 2,
  },
  welcomeTitle: {
    fontSize: 23,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  welcomeTitleAccentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
  },
  welcomeTitleGreen: {
    fontSize: 23,
    fontWeight: '900',
    color: '#D4AF37',
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  greenUnderlineBar: {
    height: 3.5,
    borderRadius: 999,
    backgroundColor: '#B8911F',
    marginTop: 1,
    transform: [{ rotate: '-2deg' }],
    opacity: 0.9,
  },
  welcomeSub: {
    fontSize: 12.5,
    color: '#334155',
    marginTop: 10,
    lineHeight: 18,
    fontWeight: '500',
  },
  welcomeTankerHero: {
    width: 170,
    height: 120,
    marginLeft: -12,
  },
  welcomeCardSheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#E8D89E',
    marginHorizontal: 10,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 20,
    shadowColor: '#D4AF37',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  chooseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  chooseIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeSectionLabel: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  chooseSubText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1.4,
    borderColor: '#ECE1B8',
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
  },
  accountCardActive: {
    borderColor: '#D4AF37',
    backgroundColor: '#FBF5DE',
    borderWidth: 1.8,
  },
  accountVisualBox: {
    width: 68,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverAvatarBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  driverCapDot: {
    position: 'absolute',
    right: -1,
    bottom: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#B8911F',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fleetVisualStack: {
    width: 68,
    height: 50,
    position: 'relative',
  },
  fleetTruckBack: {
    position: 'absolute',
    left: -4,
    top: 2,
    width: 48,
    height: 36,
    opacity: 0.72,
  },
  fleetTruckFront: {
    position: 'absolute',
    right: -4,
    bottom: 0,
    width: 56,
    height: 42,
  },
  accountVerticalDivider: {
    width: 1,
    height: 48,
    backgroundColor: '#E2E8F0',
  },
  accountTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  accountDesc: {
    fontSize: 12,
    color: '#475569',
    marginTop: 3,
    lineHeight: 16.5,
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActiveGreen: {
    borderColor: '#D4AF37',
    borderWidth: 2,
  },
  radioInnerGreen: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#D4AF37',
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: SHEET_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxBoxActive: {
    backgroundColor: SHEET_COLORS.indigo,
    borderColor: SHEET_COLORS.indigo,
  },
  alreadyAccountBtn: {
    alignSelf: 'center',
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  alreadyAccountText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  alreadyAccountLink: {
    color: '#D4AF37',
    fontWeight: '800',
  },
  welcomeFooterWrap: {
    position: 'relative',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  welcomeBottomWave: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: 82,
    opacity: 0.22,
  },
  welcomeContinueBtn: {
    height: 54,
    borderRadius: 999,
    backgroundColor: '#123456',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#123456',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 5,
  },
  welcomeContinueBtnText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  /* Gradient Header Bar above Bottom Popup Sheet */
  gradientHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 8,
  },
  headerBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE1B8',
  },
  gradientHeaderTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: SHEET_COLORS.title,
    letterSpacing: -0.2,
  },
  headerStepPill: {
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  headerStepPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },

  /* Sheet Interior */
  sheetScrollContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 24,
  },

  /* Avatar Upload (Screenshot 2) */
  avatarSection: {
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 4,
  },
  dashedAvatarWrap: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarPlaceholderInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  avatarUploadText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  avatarPreviewImg: {
    width: 89,
    height: 89,
    borderRadius: 45,
  },
  avatarPlusBadge: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: SHEET_COLORS.indigo,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCaption: {
    fontSize: 12.5,
    color: SHEET_COLORS.placeholder,
    marginTop: 10,
    fontWeight: '500',
  },

  /* Form Controls */
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    color: SHEET_COLORS.body,
    marginBottom: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveLocLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: SHEET_COLORS.indigo,
    marginBottom: 6,
  },
  reqStar: {
    color: SHEET_COLORS.required,
    fontWeight: '700',
  },
  optLabel: {
    color: SHEET_COLORS.placeholder,
    fontWeight: '500',
    fontSize: 11.5,
  },
  inputWithIcon: {
    height: 46,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  inputInnerFlex: {
    flex: 1,
    fontSize: 13.5,
    color: SHEET_COLORS.title,
    paddingVertical: 0,
  },
  inputBorderSuccess: {
    borderColor: SHEET_COLORS.success,
  },
  inputBorderError: {
    borderColor: SHEET_COLORS.required,
  },
  matchHintText: {
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 12,
    marginLeft: 2,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    fontSize: 13.5,
    color: SHEET_COLORS.title,
    marginBottom: 14,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 12,
  },
  halfColWrap: {
    width: '48.5%',
  },

  /* WhatsApp Toggle Card (Screenshot 2) */
  whatsappCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginTop: 2,
    marginBottom: 18,
  },
  whatsappTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },
  whatsappSub: {
    fontSize: 11.5,
    color: SHEET_COLORS.placeholder,
    marginTop: 2,
  },

  /* Tanker / Driver Helpers */
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  capChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  capChipActive: {
    backgroundColor: SHEET_COLORS.indigo,
    borderColor: SHEET_COLORS.indigo,
  },
  capChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },
  capChipTextActive: {
    color: '#FFFFFF',
  },
  typeCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 12,
    padding: 11,
    backgroundColor: '#FFFFFF',
  },
  typeCardActive: {
    borderColor: SHEET_COLORS.indigo,
    backgroundColor: SHEET_COLORS.indigoSoft,
  },
  typeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },
  typeSub: {
    fontSize: 11,
    color: SHEET_COLORS.muted,
  },
  daysRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dayPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
    backgroundColor: SHEET_COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
  },
  dayPillActive: {
    backgroundColor: SHEET_COLORS.indigo,
    borderColor: SHEET_COLORS.indigo,
  },
  dayText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },
  dayTextActive: {
    color: '#FFFFFF',
  },
  timeBox: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    fontSize: 13,
    fontWeight: '600',
    color: SHEET_COLORS.title,
  },
  addDashedBtn: {
    height: 54,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: SHEET_COLORS.indigo,
    borderRadius: 14,
    backgroundColor: SHEET_COLORS.indigoSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  addDashedBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: SHEET_COLORS.indigo,
  },

  /* Summary Cards (Fleet / Drivers / Review) */
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: SHEET_COLORS.border,
    borderRadius: 14,
    padding: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  summaryIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: SHEET_COLORS.indigoSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: SHEET_COLORS.title,
  },
  summarySub: {
    fontSize: 12,
    color: SHEET_COLORS.muted,
    marginTop: 2,
  },
  editPill: {
    backgroundColor: SHEET_COLORS.indigoSoft,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  editPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: SHEET_COLORS.indigo,
  },
  skipLink: {
    alignSelf: 'center',
    paddingVertical: 10,
  },
  skipLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: SHEET_COLORS.indigo,
  },

  /* Application Under Review (Screenshot 2 design) */
  reviewHeroCard: {
    borderRadius: 20,
    backgroundColor: '#2B2618',
    paddingHorizontal: 18,
    paddingVertical: 22,
    alignItems: 'center',
    marginBottom: 14,
  },
  reviewHeroIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  reviewHeroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  reviewHeroSub: {
    fontSize: 12.5,
    color: '#DCEBF7',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 18,
    maxWidth: 280,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 6,
  },
  stepperItem: {
    alignItems: 'center',
    width: 72,
  },
  stepperLineDone: {
    flex: 1,
    height: 2,
    backgroundColor: '#B8911F',
    marginTop: 12,
  },
  stepperLinePending: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
    marginTop: 12,
  },
  stepperDotDone: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#B8911F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDotActive: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDotActiveCore: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  stepperDotPending: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperDotPendingCore: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  stepperLabelDone: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#5EEAD4',
    marginTop: 6,
    letterSpacing: 0.4,
  },
  stepperLabelActive: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FCD34D',
    marginTop: 6,
    letterSpacing: 0.4,
  },
  stepperLabelPending: {
    fontSize: 9.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.6)',
    marginTop: 6,
    letterSpacing: 0.4,
  },
  reviewInfoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 12,
    marginBottom: 14,
  },
  reviewInfoText: {
    flex: 1,
    fontSize: 12.5,
    color: '#2B2618',
    lineHeight: 18,
    fontWeight: '500',
  },
  detailCardBox: {
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    marginBottom: 14,
  },
  detailCardHead: {
    backgroundColor: '#F6F9FC',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3ECD0',
  },
  detailCardHeadText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
  },
  detailRowsWrap: {
    paddingHorizontal: 14,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 12,
  },
  detailRowLabel: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  detailRowValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#2B2618',
    textAlign: 'right',
  },
  flowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  flowTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#2B2618',
  },
  flowSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  flowBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  extraNote: {
    fontSize: 12,
    color: SHEET_COLORS.indigo,
    textAlign: 'center',
    marginBottom: 12,
    fontWeight: '600',
  },

  /* Sheet Footer & Primary Indigo Button */
  sheetFooter: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 18,
    borderTopWidth: 1,
    borderTopColor: SHEET_COLORS.divider,
    backgroundColor: '#FFFFFF',
  },
  errorBanner: {
    marginBottom: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    padding: 11,
  },
  errorBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C',
  },
  indigoBtn: {
    height: 52,
    borderRadius: 15,
    backgroundColor: SHEET_COLORS.indigo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: SHEET_COLORS.indigo,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  indigoBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
  },
});
