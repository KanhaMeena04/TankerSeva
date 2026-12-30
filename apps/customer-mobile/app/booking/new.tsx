import { useEffect, useMemo, useRef, useState } from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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
import {
  BOOKING_TYPES,
  type BookingType,
} from '@tankerseva/shared-constants';
import { formatCurrencyMinor, type SavedAddressDTO } from '@tankerseva/shared-types';
import { AddressLocationMap } from '../../src/components/AddressLocationMap';
import { BottomSheetScreen } from '../../src/components/BottomSheetScreen';
import { CustomerLoginSheet } from '../../src/components/CustomerLoginSheet';
import { customerApi } from '../../src/services/api';
import {
  resolvePlaceSuggestion,
  reverseGeocodePlace,
  searchAddressCoordinates,
  searchPlaceSuggestions,
  type PlaceSuggestion,
} from '../../src/services/geocoding';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

const INSTANT_DELIVERY_WINDOWS: readonly string[] = [
  'ASAP (Within 30 - 45 mins)',
  'Deliver within 1 Hour',
  'Deliver within 2 Hours',
  'Deliver before 4:00 PM Today',
  'Deliver before 7:00 PM Today',
  'Deliver before 10:00 PM Today',
];

function getDateOptions() {
  const out: Array<{ label: string; iso: string; dayNum: string; weekday: string }> = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.now() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const label =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const dayNum = String(d.getDate());
    const weekday = d.toLocaleDateString('en-IN', { weekday: 'short' });
    out.push({ label, iso, dayNum, weekday });
  }
  return out;
}

function formatSavedAddressLine(addr: SavedAddressDTO, cityName?: string): string {
  const parts = [addr.houseOrFlat, addr.localityName, addr.street, cityName, addr.pincode]
    .map((p) => p?.trim())
    .filter(Boolean);
  return parts.join(', ');
}

export default function NewMobileBookingScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    type?: string;
    capacity?: string;
    cityId?: string;
    openAddAddress?: string;
    editAddressId?: string;
  }>();
  const user = useCustomerAuthStore((s) => s.user);
  const [loginPopupOpen, setLoginPopupOpen] = useState(false);
  const [useWallet, setUseWallet] = useState(false);
  const [guestAddress, setGuestAddress] = useState<SavedAddressDTO | null>(null);
  const dateOptions = useMemo(() => getDateOptions(), []);

  const initialCap = Number(params.capacity);
  const validInitialCap = Number.isFinite(initialCap) && initialCap > 0 ? initialCap : null;

  // Booking Configuration
  const [bookingType, setBookingType] = useState<BookingType>(
    params.type === 'SCHEDULED' ? BOOKING_TYPES.SCHEDULED : BOOKING_TYPES.INSTANT
  );
  const [tankerCapacity, setTankerCapacity] = useState<number>(validInitialCap ?? 6000);
  const [tankerQty, setTankerQty] = useState<number>(1);
  const [isUrgent, setIsUrgent] = useState(false);
  const [tankerVariant, setTankerVariant] = useState<'FULL' | 'HALF'>('FULL');
  const [variantDropdownOpen, setVariantDropdownOpen] = useState(false);
  const [cityId, setCityId] = useState<string>(params.cityId || '');
  const [scheduledDate, setScheduledDate] = useState<string>(dateOptions[1].iso);
  const [slotCode, setSlotCode] = useState<string>('');
  const [instantWindow, setInstantWindow] = useState<string>(INSTANT_DELIVERY_WINDOWS[0]);

  // Selected Saved Address State
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [openMenuAddrId, setOpenMenuAddrId] = useState<string | null>(null);

  // Dropdown Modals
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [timeDropdownOpen, setTimeDropdownOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [customHour, setCustomHour] = useState<number>(4);
  const [customMinute, setCustomMinute] = useState<string>('00');
  const [customPeriod, setCustomPeriod] = useState<'AM' | 'PM'>('PM');
  const [customTimeLabel, setCustomTimeLabel] = useState('');

  // Address Flow Modals (1: Saved Addresses -> 2: Map Picker -> 3: Address Detail Form)
  const [addressListOpen, setAddressListOpen] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [addressFormOpen, setAddressFormOpen] = useState(false);

  // Address Form Draft (used for both Add New & Edit Address)
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [draftCoords, setDraftCoords] = useState<[number, number]>([75.8577, 22.7196]);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [mapSuggestions, setMapSuggestions] = useState<PlaceSuggestion[]>([]);
  const [draftLocalityTitle, setDraftLocalityTitle] = useState('Selected Location');
  const [draftLocalityLine, setDraftLocalityLine] = useState('');
  const [draftDetectedCity, setDraftDetectedCity] = useState('');
  const [draftPincode, setDraftPincode] = useState('');
  const [draftHouseOrFlat, setDraftHouseOrFlat] = useState('');
  const [draftContactName, setDraftContactName] = useState(user?.name ?? '');
  const [draftContactMobile, setDraftContactMobile] = useState(user?.mobile ?? '');
  const [draftAltMobile, setDraftAltMobile] = useState('');
  const [draftInstructions, setDraftInstructions] = useState('');
  const [draftLabel, setDraftLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [draftIsDefault, setDraftIsDefault] = useState(true);
  const [locatingMap, setLocatingMap] = useState(false);

  // Coupons & GST Invoice Modals
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [gstModalOpen, setGstModalOpen] = useState(false);
  const [gstinNumber, setGstinNumber] = useState('');
  const [gstBusinessName, setGstBusinessName] = useState('');

  // Public Cities from Admin Panel
  const { data: citiesRes } = useQuery({
    queryKey: ['mobile-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  // Saved Addresses from Customer Profile / DB
  const { data: addressesRes, isLoading: loadingAddresses } = useQuery({
    queryKey: ['mobile-saved-addresses'],
    queryFn: () => customerApi.customers.listAddresses(),
    enabled: Boolean(user),
  });
  const savedAddresses = addressesRes?.data ?? [];

  // Auto-open Map Picker or Edit Form if navigated with openAddAddress / editAddressId
  const handledDeepLinkRef = useRef(false);
  useEffect(() => {
    if (handledDeepLinkRef.current) return;
    if (params.openAddAddress === '1') {
      handledDeepLinkRef.current = true;
      setEditingAddressId(null);
      setMapPickerOpen(true);
      return;
    }
    if (params.editAddressId && savedAddresses.length > 0) {
      const target = savedAddresses.find((a) => a.id === params.editAddressId);
      if (target) {
        handledDeepLinkRef.current = true;
        setEditingAddressId(target.id);
        setDraftHouseOrFlat(target.houseOrFlat || '');
        setDraftLocalityLine(
          [target.localityName, target.pincode].filter(Boolean).join(', ')
        );
        setDraftPincode(target.pincode || '');
        setDraftContactName(target.contactName || '');
        setDraftContactMobile(target.contactMobile.replace(/^\+91/, ''));
        setDraftAltMobile(target.landmark?.replace(/^Alt:\s*/i, '') ?? '');
        setDraftInstructions(target.deliveryInstructions ?? '');
        setDraftLabel((target.label as 'Home' | 'Work' | 'Other') || 'Home');
        setDraftIsDefault(Boolean(target.isDefault));
        if (target.location?.coordinates?.length === 2) {
          setDraftCoords(target.location.coordinates);
        }
        setAddressFormOpen(true);
      }
    }
  }, [params.openAddAddress, params.editAddressId, savedAddresses]);

  // Auto-select default saved address on load
  useEffect(() => {
    if (savedAddresses.length === 0) return;
    const stillExists = savedAddresses.some((a) => a.id === selectedAddressId);
    if (!selectedAddressId || !stillExists) {
      const def = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
      setSelectedAddressId(def.id);
    }
  }, [savedAddresses, selectedAddressId]);

  const selectedAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) ??
    (guestAddress && (selectedAddressId === guestAddress.id || savedAddresses.length === 0)
      ? guestAddress
      : undefined) ??
    savedAddresses.find((a) => a.isDefault) ??
    savedAddresses[0];

  // Sync cityId initially from params -> default address city -> first active city
  useEffect(() => {
    if (cities.length === 0) return;
    if (!cityId) {
      if (selectedAddress?.cityId && cities.some((c) => c.id === selectedAddress.cityId)) {
        setCityId(selectedAddress.cityId);
      } else {
        setCityId(cities[0].id);
      }
    }
  }, [cities, cityId, selectedAddress?.cityId]);

  const activeCity = cities.find((c) => c.id === cityId) ?? cities[0];

  const { data: catalogRes } = useQuery({
    queryKey: ['mobile-booking-catalog', activeCity?.id],
    queryFn: () => customerApi.pricing.getCatalog({ cityId: activeCity!.id }),
    enabled: Boolean(activeCity?.id),
  });
  const catalog = catalogRes?.data;
  const tankersCatalog = catalog?.tankers ?? [];
  const enabledCapacities =
    tankersCatalog.length > 0 ? tankersCatalog.map((t) => t.capacityLiters) : [3000, 6000, 10000];
  const instantDeliveryWindows =
    catalog?.instantDeliveryWindows?.length ? catalog.instantDeliveryWindows : INSTANT_DELIVERY_WINDOWS;
  const activeTankerMeta = tankersCatalog.find((t) => t.capacityLiters === tankerCapacity);
  const supportsHalfSelected = activeTankerMeta
    ? activeTankerMeta.supportsHalfTanker
    : tankerCapacity >= 6000;
  const effectiveVariant: 'FULL' | 'HALF' =
    supportsHalfSelected && tankerVariant === 'HALF' ? 'HALF' : 'FULL';

  useEffect(() => {
    if (instantDeliveryWindows.length > 0 && !instantDeliveryWindows.includes(instantWindow)) {
      setInstantWindow(instantDeliveryWindows[0]);
    }
  }, [instantDeliveryWindows.join('|')]);

  useEffect(() => {
    if (enabledCapacities.length > 0 && !enabledCapacities.includes(tankerCapacity)) {
      setTankerCapacity(enabledCapacities.includes(6000) ? 6000 : enabledCapacities[0]);
    }
  }, [cityId, enabledCapacities.join(',')]);

  // Scheduled slots from Admin Panel
  const { data: slotsRes } = useQuery({
    queryKey: ['mobile-slots', cityId, scheduledDate],
    queryFn: () => customerApi.cities.getSlots(cityId, scheduledDate),
    enabled: Boolean(cityId && bookingType === BOOKING_TYPES.SCHEDULED),
  });
  const slots = slotsRes?.data ?? [];

  useEffect(() => {
    if (bookingType === BOOKING_TYPES.SCHEDULED && slots.length > 0 && !slotCode) {
      const firstAvail = slots.find((s) => s.available);
      if (firstAvail) setSlotCode(firstAvail.code);
    }
  }, [bookingType, slots, slotCode]);

  // Public Coupons from Admin CMS
  const { data: couponsRes } = useQuery({
    queryKey: ['mobile-public-coupons'],
    queryFn: () => customerApi.cms.listPublicCoupons(),
  });
  const publicCoupons = couponsRes?.data ?? [];

  const items = useMemo(
    () => [
      {
        waterCategory: 'STANDARD' as const,
        capacityLiters: tankerCapacity,
        variant: effectiveVariant,
        quantity: tankerQty,
      },
    ],
    [tankerQty, tankerCapacity, effectiveVariant]
  );

  // Use selected address coordinates if in selected city, else active city center
  const quoteCoordinates: [number, number] =
    selectedAddress && selectedAddress.cityId === activeCity?.id
      ? selectedAddress.location.coordinates
      : (activeCity?.center.coordinates ?? [75.8577, 22.7196]);

  const {
    data: quoteRes,
    isFetching: isQuoting,
    error: quoteError,
  } = useQuery({
    queryKey: [
      'mobile-quote',
      cityId,
      bookingType,
      tankerCapacity,
      effectiveVariant,
      tankerQty,
      quoteCoordinates[0],
      quoteCoordinates[1],
      appliedCoupon,
      isUrgent,
    ],
    queryFn: () =>
      (customerApi.pricing.calculateQuote as (p: unknown) => ReturnType<typeof customerApi.pricing.calculateQuote>)({
        cityId,
        bookingType,
        waterCategory: 'STANDARD',
        items,
        deliveryLocation: { type: 'Point', coordinates: quoteCoordinates },
        couponCode: appliedCoupon || undefined,
        isUrgent,
      }),
    enabled: Boolean(cityId),
  });

  const quote = quoteRes?.data;

  // Aggregated Breakdown across items (qty 1 or 2)
  const aggregatedBreakdown = useMemo(() => {
    if (!quote?.items?.length) return null;
    return quote.items.reduce(
      (acc, it) => ({
        basePriceMinor: acc.basePriceMinor + it.breakdown.basePriceMinor,
        distanceChargeMinor: acc.distanceChargeMinor + it.breakdown.distanceChargeMinor,
        peakSurchargeMinor: acc.peakSurchargeMinor + it.breakdown.peakSurchargeMinor,
        platformFeeMinor: acc.platformFeeMinor + it.breakdown.platformFeeMinor,
        otherChargesMinor: acc.otherChargesMinor + it.breakdown.otherChargesMinor,
        taxMinor: acc.taxMinor + it.breakdown.taxMinor,
        discountMinor: acc.discountMinor + it.breakdown.discountMinor,
        advancePercent: it.breakdown.advancePercent,
      }),
      {
        basePriceMinor: 0,
        distanceChargeMinor: 0,
        peakSurchargeMinor: 0,
        platformFeeMinor: 0,
        otherChargesMinor: 0,
        taxMinor: 0,
        discountMinor: 0,
        advancePercent: quote.items[0].breakdown.advancePercent,
      }
    );
  }, [quote]);

  // Reverse geocode helper for live Map Pin -> Area/Locality/Pincode (Expo + Google fallback)
  const resolveLocalityFromCoords = async (lng: number, lat: number) => {
    const place = await reverseGeocodePlace(lng, lat);
    if (place) {
      setDraftLocalityTitle(place.title);
      setDraftLocalityLine(place.formattedLine);
      if (place.city) setDraftDetectedCity(place.city);
      if (place.pincode) setDraftPincode(place.pincode);
      return;
    }
    setDraftLocalityTitle(activeCity?.name || 'Pinned Location');
    setDraftLocalityLine(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  };

  const handleUseCurrentLocation = async () => {
    try {
      setLocatingMap(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Please allow location permission to detect your current address.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const next: [number, number] = [pos.coords.longitude, pos.coords.latitude];
      setDraftCoords(next);
      await resolveLocalityFromCoords(next[0], next[1]);
    } catch {
      Alert.alert('GPS Error', 'Unable to fetch current device location.');
    } finally {
      setLocatingMap(false);
    }
  };

  useEffect(() => {
    if (!mapPickerOpen || mapSearchQuery.trim().length < 2) {
      setMapSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      void searchPlaceSuggestions(mapSearchQuery, draftCoords).then(setMapSuggestions);
    }, 300);
    return () => clearTimeout(timer);
  }, [mapPickerOpen, mapSearchQuery, draftCoords]);

  const handleSelectSuggestion = async (item: PlaceSuggestion) => {
    setMapSuggestions([]);
    setMapSearchQuery(item.title);
    try {
      setLocatingMap(true);
      const place = await resolvePlaceSuggestion(item);
      if (!place?.coordinates) return;
      setDraftCoords(place.coordinates);
      setDraftLocalityTitle(place.title || item.title);
      setDraftLocalityLine(place.formattedLine || item.fullText);
      if (place.city) setDraftDetectedCity(place.city);
      if (place.pincode) setDraftPincode(place.pincode);
    } finally {
      setLocatingMap(false);
    }
  };

  const handleMapSearch = async () => {
    const q = mapSearchQuery.trim();
    if (!q) return;
    setMapSuggestions([]);
    try {
      setLocatingMap(true);
      const place = await searchAddressCoordinates(q);
      if (!place?.coordinates) {
        Alert.alert('Not Found', 'Could not find that area/street. Try nearby landmark.');
        return;
      }
      setDraftCoords(place.coordinates);
      setDraftLocalityTitle(place.title);
      setDraftLocalityLine(place.formattedLine);
      if (place.city) setDraftDetectedCity(place.city);
      if (place.pincode) setDraftPincode(place.pincode);
    } catch {
      Alert.alert('Search Error', 'Address search failed. Please drag map or use GPS.');
    } finally {
      setLocatingMap(false);
    }
  };

  const openAddNewAddressFlow = () => {
    const center = activeCity?.center.coordinates ?? [75.8577, 22.7196];
    setEditingAddressId(null);
    setDraftCoords(center);
    setDraftLocalityTitle(activeCity?.name ?? 'Delivery Area');
    setDraftLocalityLine(activeCity ? `${activeCity.name}, ${activeCity.state}` : '');
    setDraftPincode('');
    setDraftHouseOrFlat('');
    setDraftContactName(user?.name ?? '');
    setDraftContactMobile((user?.mobile ?? '').replace(/^\+91/, ''));
    setDraftAltMobile('');
    setDraftInstructions('');
    setDraftLabel('Home');
    setDraftIsDefault(savedAddresses.length === 0 || true);
    setAddressListOpen(false);
    setMapPickerOpen(true);
    void handleUseCurrentLocation();
  };

  const openEditAddressFlow = (addr: SavedAddressDTO) => {
    setOpenMenuAddrId(null);
    setEditingAddressId(addr.id);
    setDraftCoords(addr.location.coordinates);
    setDraftLocalityTitle(addr.localityName || activeCity?.name || 'Locality');
    setDraftLocalityLine(
      [addr.localityName, addr.pincode].filter(Boolean).join(', ') ||
        `${addr.location.coordinates[1].toFixed(4)}, ${addr.location.coordinates[0].toFixed(4)}`
    );
    setDraftPincode(addr.pincode || '');
    setDraftHouseOrFlat(addr.houseOrFlat);
    setDraftContactName(addr.contactName);
    setDraftContactMobile(addr.contactMobile.replace(/^\+91/, ''));
    setDraftAltMobile(addr.landmark?.replace(/^Alt:\s*/i, '') ?? '');
    setDraftInstructions(addr.deliveryInstructions ?? '');
    setDraftLabel(addr.label === 'Work' ? 'Work' : addr.label === 'Home' ? 'Home' : 'Other');
    setDraftIsDefault(addr.isDefault);
    setAddressListOpen(false);
    setAddressFormOpen(true);
  };

  const saveAddressMutation = useMutation({
    mutationFn: async () => {
      if (!draftHouseOrFlat.trim()) throw new Error('Enter Flat / House / Building name');
      if (draftContactName.trim().length < 2) throw new Error('Enter valid full name');
      const cleanedMobile = draftContactMobile.replace(/\D/g, '');
      if (cleanedMobile.length < 10) throw new Error('Enter valid 10-digit mobile number');

      const formattedMobile = cleanedMobile.length === 10 ? `+91${cleanedMobile}` : `+${cleanedMobile}`;
      const targetCityId = activeCity?.id || cities[0]?.id;
      if (!targetCityId) throw new Error('Select a valid city first');

      const payload: Omit<SavedAddressDTO, 'id'> = {
        label: draftLabel,
        houseOrFlat: draftHouseOrFlat.trim(),
        localityName: draftLocalityLine.trim() || draftLocalityTitle.trim() || undefined,
        landmark: draftAltMobile.trim() ? `Alt: ${draftAltMobile.trim()}` : undefined,
        pincode: draftPincode.trim() || undefined,
        cityId: targetCityId,
        location: { type: 'Point', coordinates: draftCoords },
        contactName: draftContactName.trim(),
        contactMobile: formattedMobile,
        deliveryInstructions: draftInstructions.trim() || undefined,
        isDefault: draftIsDefault,
      };

      if (!user && !useCustomerAuthStore.getState().user) {
        const localAddr: SavedAddressDTO = {
          ...payload,
          id: 'guest-addr-1',
        };
        setGuestAddress(localAddr);
        return localAddr;
      }

      if (editingAddressId) {
        const res = await customerApi.customers.updateAddress(editingAddressId, payload);
        return res.data;
      }
      const res = await customerApi.customers.addAddress(payload);
      return res.data;
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-saved-addresses'] });
      setSelectedAddressId(saved.id);
      if (saved.cityId && cities.some((c) => c.id === saved.cityId)) {
        setCityId(saved.cityId);
      }
      setAddressFormOpen(false);

      const cityText = draftDetectedCity.trim();
      const matchedCity = cityText
        ? cities.find(
            (c) =>
              c.name.toLowerCase().includes(cityText.toLowerCase()) ||
              cityText.toLowerCase().includes(c.name.toLowerCase())
          )
        : cities.find((c) => c.id === saved.cityId);
      const isServiceable = !cityText || Boolean(matchedCity);

      if (params.openAddAddress === '1' || params.editAddressId) {
        const displayLabel = [saved.localityName || draftLocalityTitle, cityText || matchedCity?.name]
          .filter(Boolean)
          .join(', ');
        router.replace(
          `/(tabs)/home?addrCity=${encodeURIComponent(cityText || matchedCity?.name || '')}&addrLabel=${encodeURIComponent(displayLabel)}&serviceable=${isServiceable ? '1' : '0'}` as never
        );
      } else if (!isServiceable) {
        Alert.alert(
          'Coming Soon to Your City!',
          `Thank you for choosing TankerSeva! Currently we are not providing service in ${cityText}. We are coming soon!`
        );
      }
    },
    onError: (err) => {
      Alert.alert('Address Error', (err as Error).message);
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (addressId: string) => customerApi.customers.setDefaultAddress(addressId),
    onSuccess: async (data) => {
      setOpenMenuAddrId(null);
      setSelectedAddressId(data.data.id);
      await queryClient.invalidateQueries({ queryKey: ['mobile-saved-addresses'] });
    },
  });

  const deleteAddressMutation = useMutation({
    mutationFn: (addressId: string) => customerApi.customers.deleteAddress(addressId),
    onSuccess: async () => {
      setOpenMenuAddrId(null);
      await queryClient.invalidateQueries({ queryKey: ['mobile-saved-addresses'] });
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!activeCity) throw new Error('Please select a city');
      if (!selectedAddress) throw new Error('Please add or select a delivery address');
      if (bookingType === BOOKING_TYPES.SCHEDULED && !slotCode) {
        throw new Error('Please select a scheduled delivery time slot');
      }

      const preferredNotesParts: string[] = [];
      if (tankerCapacity === 6000 || tankerCapacity === 10000) {
        preferredNotesParts.push(`Tanker Variant: ${tankerVariant === 'HALF' ? 'Half Tanker' : 'Full Tanker'}`);
      }
      if (bookingType === BOOKING_TYPES.INSTANT) {
        preferredNotesParts.push(`Preferred Delivery Time: ${instantWindow}`);
      } else if (customTimeLabel) {
        preferredNotesParts.push(`Custom Scheduled Time: ${customTimeLabel}`);
      }
      if (gstinNumber.trim()) {
        preferredNotesParts.push(
          `GSTIN: ${gstinNumber.trim().toUpperCase()}${gstBusinessName.trim() ? ` (${gstBusinessName.trim()})` : ''}`
        );
      }

      if (selectedAddress.id === 'guest-addr-1') {
        void customerApi.customers
          .addAddress({
            label: selectedAddress.label || 'Home',
            houseOrFlat: selectedAddress.houseOrFlat?.trim() || 'Delivery Address',
            localityName: selectedAddress.localityName?.trim() || undefined,
            landmark: selectedAddress.landmark?.trim() || undefined,
            pincode: selectedAddress.pincode?.trim() || undefined,
            cityId: activeCity.id,
            location: { type: 'Point', coordinates: quoteCoordinates },
            contactName: selectedAddress.contactName?.trim() || user?.name || 'Customer',
            contactMobile: selectedAddress.contactMobile?.trim() || user?.mobile || '+919999999999',
            deliveryInstructions: selectedAddress.deliveryInstructions?.trim() || undefined,
            isDefault: true,
          })
          .catch(() => {});
      }

      const res = await (customerApi.bookings.create as (payload: unknown) => Promise<{ data: { id: string } }>)({
        cityId: activeCity.id,
        bookingType,
        waterCategory: 'STANDARD',
        items,
        deliveryLocation: {
          type: 'Point',
          coordinates: quoteCoordinates,
        },
        scheduledDate: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledDate : undefined,
        scheduledSlotCode: bookingType === BOOKING_TYPES.SCHEDULED ? slotCode : undefined,
        couponCode: appliedCoupon || undefined,
        useWallet,
        isUrgent,
        notes: preferredNotesParts.length > 0 ? preferredNotesParts.join(' | ') : undefined,
        deliveryAddress: {
          label: selectedAddress.label || 'Home',
          houseOrFlat: selectedAddress.houseOrFlat?.trim() || 'Delivery Address',
          localityName: selectedAddress.localityName?.trim() || undefined,
          landmark: selectedAddress.landmark?.trim() || undefined,
          pincode: selectedAddress.pincode?.trim() || undefined,
          cityId: activeCity.id,
          location: {
            type: 'Point',
            coordinates: quoteCoordinates,
          },
          contactName: selectedAddress.contactName?.trim() || user?.name || 'Customer',
          contactMobile: selectedAddress.contactMobile?.trim() || user?.mobile || '+919999999999',
          deliveryInstructions: selectedAddress.deliveryInstructions?.trim() || undefined,
        },
      });

      try {
        await customerApi.payments.createOrder(
          { bookingId: res.data.id, purpose: 'ADVANCE' },
          `mob-adv-${res.data.id}`
        );
      } catch {
        // Payment order can be initiated/retried on the booking payment screen
      }
      return res.data;
    },
    onSuccess: (booking) => {
      router.replace(`/booking/${booking.id}`);
    },
    onError: (err) => {
      Alert.alert('Booking Error', (err as Error).message);
    },
  });

  const activeSlotObj = slots.find((s) => s.code === slotCode);
  const currentStep = addressListOpen || mapPickerOpen || addressFormOpen ? 1 : 2;
  const remainingPercent = aggregatedBreakdown ? Math.max(0, 100 - aggregatedBreakdown.advancePercent) : 75;

  const { data: walletProfileRes } = useQuery({
    queryKey: ['mobile-customer-profile-wallet'],
    queryFn: () => customerApi.customers.getProfile(),
    enabled: Boolean(user),
  });
  const walletBalanceMinor = Number(
    (walletProfileRes?.data as { walletBalanceMinor?: number } | undefined)?.walletBalanceMinor ?? 0
  );
  const walletAppliedMinor =
    useWallet && quote ? Math.min(walletBalanceMinor, quote.totalMinor) : 0;
  const netTotalMinor = quote ? Math.max(0, quote.totalMinor - walletAppliedMinor) : 0;
  const netAdvanceMinor = quote ? Math.max(0, quote.advanceAmountMinor - walletAppliedMinor) : 0;
  const netRemainingMinor = Math.max(0, netTotalMinor - netAdvanceMinor);

  return (
    <BottomSheetScreen
      title="Confirm details"
      subtitle="Select delivery address, tanker & schedule"
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/home'))}
      footer={
        <View style={styles.stickyFooter}>
          <View style={styles.footerPriceCol}>
            <Text style={styles.footerAdvHint}>
              Advance Payable ({aggregatedBreakdown?.advancePercent ?? 25}%)
            </Text>
            <Text style={styles.footerTotalText}>
              {quote ? formatCurrencyMinor(netAdvanceMinor) : '--'}
              <Text style={styles.footerSubTotal}>
                {quote ? `  / Total ${formatCurrencyMinor(netTotalMinor)}` : ''}
              </Text>
            </Text>
          </View>
          <Pressable
            onPress={() => {
              if (!selectedAddress) {
                Alert.alert('Address Required', 'Please add or select a delivery address first.');
                setAddressListOpen(true);
                return;
              }
              if (!quote) {
                Alert.alert(
                  'Price Loading',
                  (quoteError as Error)?.message || 'Waiting for live city pricing. Please try again.'
                );
                return;
              }
              if (!user && !useCustomerAuthStore.getState().user) {
                setLoginPopupOpen(true);
                return;
              }
              createMutation.mutate();
            }}
            disabled={createMutation.isPending}
            style={[
              styles.continueBtn,
              createMutation.isPending && { opacity: 0.55 },
            ]}
          >
            <Text style={styles.continueBtnText}>
              {createMutation.isPending ? 'Creating...' : 'Continue →'}
            </Text>
          </Pressable>
        </View>
      }
    >
      {/* 3-Step Checkout Indicator (1 Address -> 2 Confirm details -> 3 Payment) */}
      <View style={styles.stepperBar}>
        <Pressable style={styles.stepItem} onPress={() => setAddressListOpen(true)}>
          <View style={[styles.stepCircle, currentStep > 1 ? styles.stepDone : styles.stepActive]}>
            {currentStep > 1 ? (
              <Ionicons name="checkmark" size={13} color={COLORS.primary} />
            ) : (
              <Text style={styles.stepNumActive}>1</Text>
            )}
          </View>
          <Text style={[styles.stepLabel, currentStep === 1 && styles.stepLabelActive]}>Address</Text>
        </Pressable>

        <View style={styles.stepLine} />

        <View style={styles.stepItem}>
          <View style={[styles.stepCircle, currentStep === 2 ? styles.stepActive : styles.stepIdle]}>
            <Text style={currentStep === 2 ? styles.stepNumActive : styles.stepNumIdle}>2</Text>
          </View>
          <Text style={[styles.stepLabel, currentStep === 2 && styles.stepLabelActive]}>
            Confirm details
          </Text>
        </View>

        <View style={styles.stepLine} />

        <View style={styles.stepItem}>
          <View style={[styles.stepCircle, styles.stepIdle]}>
            <Text style={styles.stepNumIdle}>3</Text>
          </View>
          <Text style={styles.stepLabel}>Payment</Text>
        </View>
      </View>

      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {/* 1. Delivering To Card (Screenshot 4) */}
        <View style={styles.card}>
          <View style={styles.deliverHeader}>
            <Text style={styles.deliverTitle}>Delivering to</Text>
            <Pressable
              style={styles.changeOutlineBtn}
              onPress={() =>
                savedAddresses.length > 0 ? setAddressListOpen(true) : openAddNewAddressFlow()
              }
            >
              <Text style={styles.changeBtnText}>
                {selectedAddress ? 'Change' : '+ Add Address'}
              </Text>
            </Pressable>
          </View>

          {loadingAddresses ? (
            <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 10 }} />
          ) : selectedAddress ? (
            <View style={styles.addrBox}>
              <View style={styles.addrNameRow}>
                <Ionicons name="location" size={16} color={COLORS.primary} />
                <Text style={styles.addrName}>{selectedAddress.contactName}</Text>
                <View style={styles.addrTagChip}>
                  <Text style={styles.addrTagText}>{selectedAddress.label}</Text>
                </View>
                {selectedAddress.isDefault && (
                  <View style={styles.defaultChip}>
                    <Text style={styles.defaultChipText}>Default</Text>
                  </View>
                )}
              </View>
              <Text style={styles.addrFullText}>
                {formatSavedAddressLine(
                  selectedAddress,
                  cities.find((c) => c.id === selectedAddress.cityId)?.name ?? activeCity?.name
                )}
              </Text>
              <View style={styles.addrPhoneRow}>
                <Ionicons name="call-outline" size={13} color={COLORS.muted} />
                <Text style={styles.addrPhoneText}>
                  {selectedAddress.contactMobile}
                  {selectedAddress.landmark ? ` · ${selectedAddress.landmark}` : ''}
                </Text>
              </View>
            </View>
          ) : (
            <Pressable style={styles.emptyAddrBox} onPress={openAddNewAddressFlow}>
              <Ionicons name="add-circle-outline" size={22} color={COLORS.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.emptyAddrTitle}>Add your full delivery address</Text>
                <Text style={styles.emptyAddrSub}>
                  Pick on map or use live GPS — saved as default for quick future bookings
                </Text>
              </View>
            </Pressable>
          )}
        </View>

        {/* 2. Tanker Summary & Quantity + Capacity Selection */}
        <View style={styles.card}>
          <View style={styles.tankerTopRow}>
            <View style={styles.tankerThumbBox}>
              <MaterialCommunityIcons name="tanker-truck" size={40} color={COLORS.primary} />
              <Text style={styles.tankerThumbCap}>{tankerCapacity / 1000} KL</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.tankerProdTitle}>
                Water Tanker Supply ({tankerCapacity.toLocaleString('en-IN')} L)
              </Text>
              <Text style={styles.tankerProdSub}>
                Multi-purpose water tanker · Verified quality &amp; measured volume
              </Text>
              <View style={styles.tankerPriceRow}>
                <Text style={styles.tankerMainPrice}>
                  {quote ? formatCurrencyMinor(quote.totalMinor) : '--'}
                </Text>
                {aggregatedBreakdown && aggregatedBreakdown.discountMinor > 0 && (
                  <Text style={styles.tankerSavingsTag}>
                    Save {formatCurrencyMinor(aggregatedBreakdown.discountMinor)}
                  </Text>
                )}
              </View>
            </View>
          </View>

          {/* Tanker Capacity Selector (Admin city enabledCapacitiesLiters) */}
          <Text style={styles.fieldLabel}>Select Tanker Capacity</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.capScrollRow}
          >
            {(tankersCatalog.length > 0
              ? tankersCatalog.map((t) => ({
                  liters: t.capacityLiters,
                  supportsHalfFull: t.supportsHalfTanker,
                }))
              : enabledCapacities.map((liters) => ({
                  liters,
                  supportsHalfFull: liters === 6000 || liters === 10000,
                }))
            ).map(({ liters, supportsHalfFull }) => {
              const active = tankerCapacity === liters;
              return (
                <Pressable
                  key={liters}
                  onPress={() => setTankerCapacity(liters)}
                  style={[styles.capTile, active && styles.capTileActive]}
                >
                  {active && (
                    <View style={styles.capCheckBadge}>
                      <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                    </View>
                  )}
                  <MaterialCommunityIcons
                    name="tanker-truck"
                    size={22}
                    color={active ? '#FFFFFF' : COLORS.primary}
                  />
                  <Text style={[styles.capTileText, active && { color: '#FFFFFF' }]}>
                    {liters.toLocaleString('en-IN')} L
                  </Text>
                  {supportsHalfFull && (
                    <Text style={{ fontSize: 9, fontWeight: '700', color: active ? '#D8F5F0' : COLORS.muted }}>
                      Half / Full
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Compact Number of Tankers + Side-by-Side Half/Full Dropdown */}
          <View style={styles.qtyRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.qtyLabel}>Tankers</Text>
              <View style={styles.qtyStepper}>
                <Pressable
                  style={[styles.qtyBtn, tankerQty <= 1 && { opacity: 0.4 }]}
                  onPress={() => setTankerQty((q) => Math.max(1, q - 1))}
                >
                  <Ionicons name="remove" size={14} color={COLORS.text} />
                </Pressable>
                <Text style={styles.qtyValue}>{tankerQty}</Text>
                <Pressable
                  style={[styles.qtyBtn, tankerQty >= 3 && { opacity: 0.4 }]}
                  onPress={() => setTankerQty((q) => Math.min(3, q + 1))}
                >
                  <Ionicons name="add" size={14} color={COLORS.text} />
                </Pressable>
              </View>
            </View>

            {supportsHalfSelected && (
              <Pressable
                style={styles.variantDropdownPill}
                onPress={() => setVariantDropdownOpen(true)}
              >
                <Text style={styles.variantDropdownTxt}>
                  {tankerVariant === 'HALF' ? 'Half Tanker' : 'Full Tanker'}
                </Text>
                <Ionicons name="chevron-down" size={15} color={COLORS.primary} />
              </Pressable>
            )}
          </View>

          {/* SOS / Emergency Priority Dispatch Toggle (Dynamic from Admin Commercial Policy) */}
          {((catalog?.feesSummary as { urgentDispatchEnabled?: boolean } | undefined)?.urgentDispatchEnabled ?? true) && (
          <Pressable
            onPress={() => setIsUrgent((v) => !v)}
            style={{
              marginTop: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: isUrgent ? '#FEF2F2' : '#F8FAFC',
              borderWidth: 1,
              borderColor: isUrgent ? '#EF4444' : '#E2E8F0',
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Ionicons
                name="alert-circle"
                size={18}
                color={isUrgent ? '#DC2626' : '#64748B'}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: isUrgent ? '#991B1B' : '#0F172A' }}>
                  Urgent / Priority Dispatch (+₹
                  {Math.round(
                    ((catalog?.feesSummary as { urgentDispatchFeeMinor?: number } | undefined)
                      ?.urgentDispatchFeeMinor ?? 15000) / 100
                  )}
                  )
                </Text>
                <Text style={{ fontSize: 11, color: '#64748B' }}>
                  SOS priority tanker allocation for Hospitals, Events &amp; Urgent needs
                </Text>
              </View>
            </View>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: 1.5,
                borderColor: isUrgent ? '#DC2626' : '#CBD5E1',
                backgroundColor: isUrgent ? '#DC2626' : '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isUrgent && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
            </View>
          </Pressable>
          )}
        </View>

        {/* 3. City Dropdown & Delivery Time Dropdown */}
        <View style={styles.card}>
          {/* City Dropdown (Admin Panel / DB cities) */}
          <Text style={styles.fieldLabel}>City (Service Region)</Text>
          <Pressable style={styles.dropdownBox} onPress={() => setCityDropdownOpen(true)}>
            <View style={styles.dropdownLeft}>
              <Ionicons name="business-outline" size={18} color={COLORS.primary} />
              <Text style={styles.dropdownValue}>
                {activeCity ? `${activeCity.name}, ${activeCity.state}` : 'Select City from list'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={COLORS.muted} />
          </Pressable>

          {/* Delivery Mode Toggle */}
          <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Delivery Mode</Text>
          <View style={styles.modeRow}>
            <Pressable
              onPress={() => setBookingType(BOOKING_TYPES.INSTANT)}
              style={[
                styles.modePill,
                bookingType === BOOKING_TYPES.INSTANT && styles.modePillActive,
              ]}
            >
              <Ionicons
                name="flash"
                size={15}
                color={bookingType === BOOKING_TYPES.INSTANT ? '#FFFFFF' : COLORS.primary}
              />
              <Text
                style={[
                  styles.modePillText,
                  bookingType === BOOKING_TYPES.INSTANT && { color: '#FFFFFF' },
                ]}
              >
                Instant Booking
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setBookingType(BOOKING_TYPES.SCHEDULED)}
              style={[
                styles.modePill,
                bookingType === BOOKING_TYPES.SCHEDULED && styles.modePillActive,
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={15}
                color={bookingType === BOOKING_TYPES.SCHEDULED ? '#FFFFFF' : COLORS.primary}
              />
              <Text
                style={[
                  styles.modePillText,
                  bookingType === BOOKING_TYPES.SCHEDULED && { color: '#FFFFFF' },
                ]}
              >
                Schedule Later
              </Text>
            </Pressable>
          </View>

          {/* Scheduled Date & Time Slot in ONE single row */}
          {bookingType === BOOKING_TYPES.SCHEDULED ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <View style={{ flex: 0.9 }}>
                <Text style={styles.fieldLabel}>Delivery Date</Text>
                <Pressable style={styles.dropdownBox} onPress={() => setDateModalOpen(true)}>
                  <View style={styles.dropdownLeft}>
                    <Ionicons name="calendar-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.dropdownValue} numberOfLines={1}>
                      {dateOptions.find((d) => d.iso === scheduledDate)?.label ?? scheduledDate}
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
                </Pressable>
              </View>

              <View style={{ flex: 1.1 }}>
                <Text style={styles.fieldLabel}>Time Slot</Text>
                <Pressable style={styles.dropdownBox} onPress={() => setTimeDropdownOpen(true)}>
                  <View style={styles.dropdownLeft}>
                    <Ionicons name="time-outline" size={16} color={COLORS.primary} />
                    <Text style={styles.dropdownValue} numberOfLines={1}>
                      {customTimeLabel
                        ? customTimeLabel
                        : activeSlotObj
                          ? `${activeSlotObj.label}`
                          : slots.length === 0
                            ? 'Loading...'
                            : 'Select Slot'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={16} color={COLORS.muted} />
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
                Available Time (Deliver By)
              </Text>
              <Pressable style={styles.dropdownBox} onPress={() => setTimeDropdownOpen(true)}>
                <View style={styles.dropdownLeft}>
                  <Ionicons name="time-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.dropdownValue} numberOfLines={1}>
                    {customTimeLabel || instantWindow}
                  </Text>
                </View>
                <Ionicons name="chevron-down" size={18} color={COLORS.muted} />
              </Pressable>
            </>
          )}
        </View>

        {/* 4. Savings Zone / Coupons Card (Screenshot 4) */}
        <Pressable style={styles.savingsCard} onPress={() => setCouponModalOpen(true)}>
          <View style={styles.savingsHeader}>
            <View style={styles.wowBadge}>
              <Text style={styles.wowText}>SAVINGS</Text>
            </View>
            <Text style={styles.savingsTitle}>
              {appliedCoupon ? `Coupon ${appliedCoupon} applied` : 'Coupons & Offers'}
            </Text>
          </View>
          <View style={styles.savingsRow}>
            <Text style={styles.savingsLinkText}>
              {appliedCoupon
                ? 'Tap to change or remove coupon'
                : publicCoupons.length > 0
                  ? `${publicCoupons.length} offers available · View all coupons`
                  : 'Have a promo code? Apply coupon'}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={COLORS.text} />
          </View>
        </Pressable>

        {/* 5. Price Details Card (Screenshot 5) */}
        <View style={styles.card}>
          <View style={styles.priceHeadRow}>
            <Text style={styles.sectionHeading}>Price Details</Text>
            {isQuoting && <ActivityIndicator size="small" color={COLORS.primary} />}
          </View>

          {quoteError && (
            <Text style={styles.quoteErrorText}>
              {(quoteError as Error).message || 'Pricing unavailable for selected location/city.'}
            </Text>
          )}

          {createMutation.isError && (
            <Text style={styles.quoteErrorText}>
              {(createMutation.error as Error)?.message || 'Could not create booking. Please try again.'}
            </Text>
          )}

          {quote && aggregatedBreakdown ? (
            <View style={styles.priceTable}>
              <View style={styles.priceLine}>
                <Text style={styles.priceKey}>Tanker Base Charge ({tankerQty}x)</Text>
                <Text style={styles.priceVal}>
                  {formatCurrencyMinor(aggregatedBreakdown.basePriceMinor)}
                </Text>
              </View>

              {aggregatedBreakdown.distanceChargeMinor > 0 && (
                <View style={styles.priceLine}>
                  <Text style={styles.priceKey}>Distance Charge</Text>
                  <Text style={styles.priceVal}>
                    {formatCurrencyMinor(aggregatedBreakdown.distanceChargeMinor)}
                  </Text>
                </View>
              )}

              {aggregatedBreakdown.peakSurchargeMinor > 0 && (
                <View style={styles.priceLine}>
                  <Text style={styles.priceKey}>Peak Hour Surcharge</Text>
                  <Text style={styles.priceVal}>
                    {formatCurrencyMinor(aggregatedBreakdown.peakSurchargeMinor)}
                  </Text>
                </View>
              )}

              {aggregatedBreakdown.platformFeeMinor > 0 && (
                <View style={styles.priceLine}>
                  <Text style={styles.priceKey}>Platform Fee</Text>
                  <Text style={styles.priceVal}>
                    {formatCurrencyMinor(aggregatedBreakdown.platformFeeMinor)}
                  </Text>
                </View>
              )}

              {aggregatedBreakdown.taxMinor > 0 && (
                <View style={styles.priceLine}>
                  <Text style={styles.priceKey}>Taxes &amp; GST</Text>
                  <Text style={styles.priceVal}>
                    {formatCurrencyMinor(aggregatedBreakdown.taxMinor)}
                  </Text>
                </View>
              )}

              {aggregatedBreakdown.discountMinor > 0 && (
                <View style={styles.priceLine}>
                  <Text style={styles.priceKey}>Coupon Discount ({appliedCoupon})</Text>
                  <Text style={[styles.priceVal, { color: '#123456', fontWeight: '800' }]}>
                    -{formatCurrencyMinor(aggregatedBreakdown.discountMinor)}
                  </Text>
                </View>
              )}

              <Pressable
                disabled={walletBalanceMinor <= 0}
                onPress={() => walletBalanceMinor > 0 && setUseWallet((prev) => !prev)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: useWallet ? '#EAF4FF' : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: useWallet ? '#123456' : '#E2E8F0',
                  borderRadius: 12,
                  padding: 10,
                  marginVertical: 6,
                  opacity: walletBalanceMinor > 0 ? 1 : 0.72,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#123456' }}>
                    Use Referral Wallet ({formatCurrencyMinor(walletBalanceMinor)})
                  </Text>
                  <Text style={{ fontSize: 10.5, color: '#64748B', marginTop: 1 }}>
                    {walletBalanceMinor > 0
                      ? 'Tap to apply non-withdrawable referral credit on this booking'
                      : 'Refer friends to earn ₹50 · Usable only on bookings'}
                  </Text>
                </View>
                <Ionicons
                  name={useWallet ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={walletBalanceMinor > 0 ? '#123456' : '#94A3B8'}
                />
              </Pressable>

              {walletAppliedMinor > 0 && (
                <View style={styles.priceLine}>
                  <Text style={styles.priceKey}>Wallet Credit Applied</Text>
                  <Text style={[styles.priceVal, { color: '#059669', fontWeight: '800' }]}>
                    -{formatCurrencyMinor(walletAppliedMinor)}
                  </Text>
                </View>
              )}

              <View style={styles.totalDivider} />

              <View style={styles.priceLine}>
                <Text style={styles.totalKey}>Total Amount</Text>
                <Text style={styles.totalVal}>{formatCurrencyMinor(netTotalMinor)}</Text>
              </View>

              <View style={styles.priceLine}>
                <Text style={styles.advKey}>
                  Pay Advance Now ({aggregatedBreakdown.advancePercent}%)
                </Text>
                <Text style={styles.advVal}>{formatCurrencyMinor(netAdvanceMinor)}</Text>
              </View>

              <View style={styles.priceLine}>
                <Text style={styles.remKey}>
                  Remaining on Delivery ({remainingPercent}%)
                </Text>
                <Text style={styles.remVal}>{formatCurrencyMinor(netRemainingMinor)}</Text>
              </View>

              {aggregatedBreakdown.discountMinor > 0 && (
                <View style={styles.savedStrip}>
                  <Ionicons name="pricetag" size={14} color="#123456" />
                  <Text style={styles.savedStripText}>
                    You&apos;ll Save {formatCurrencyMinor(aggregatedBreakdown.discountMinor)} on this order
                  </Text>
                </View>
              )}
            </View>
          ) : (
            !quoteError && (
              <Text style={styles.mutedSmall}>Calculating live city price breakdown...</Text>
            )
          )}
        </View>

        {/* Safe Payments Trust Strip (Screenshot 5) */}
        <View style={styles.trustRow}>
          <Ionicons name="shield-checkmark" size={22} color="#64748B" />
          <Text style={styles.trustText}>
            Safe and secure payments. Verified tanker fleet with 4-digit Gate PIN delivery proof.
          </Text>
        </View>

        {/* 6. GST Invoice Card (Screenshot 5) */}
        <Pressable style={styles.gstCard} onPress={() => setGstModalOpen(true)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.gstTitle}>
              {gstinNumber
                ? `GSTIN Added: ${gstinNumber}`
                : 'Claim GST input credit on business & society purchases'}
            </Text>
            <Text style={styles.gstActionLink}>
              {gstinNumber ? 'Edit GSTIN details' : 'Add GSTIN number'}
            </Text>
          </View>
          <View style={styles.gstIconBox}>
            <Ionicons name="receipt-outline" size={26} color={COLORS.primary} />
          </View>
        </Pressable>
      </ScrollView>

      {/* ==================== MODAL 1: SELECT DELIVERY ADDRESS (Screenshot 1) ==================== */}
      <Modal
        visible={addressListOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAddressListOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetPanel}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select delivery address</Text>
              <Pressable onPress={() => setAddressListOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            <Pressable style={styles.addNewAddrBtn} onPress={openAddNewAddressFlow}>
              <Ionicons name="add" size={20} color="#123456" />
              <Text style={styles.addNewAddrText}>Add New</Text>
              <Ionicons name="chevron-forward" size={18} color="#123456" style={{ marginLeft: 'auto' }} />
            </Pressable>

            <Text style={styles.savedSectionHeading}>Saved addresses</Text>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {savedAddresses.length === 0 ? (
                <Text style={styles.emptySavedText}>
                  No saved addresses yet. Tap &quot;+ Add New&quot; above to add one.
                </Text>
              ) : (
                savedAddresses.map((addr) => {
                  const isSel = selectedAddress?.id === addr.id;
                  const menuOpen = openMenuAddrId === addr.id;
                  return (
                    <Pressable
                      key={addr.id}
                      style={[styles.savedAddrCard, isSel && styles.savedAddrCardActive]}
                      onPress={() => {
                        setSelectedAddressId(addr.id);
                        if (addr.cityId && cities.some((c) => c.id === addr.cityId)) {
                          setCityId(addr.cityId);
                        }
                        setAddressListOpen(false);
                      }}
                    >
                      <View style={styles.savedAddrIconBox}>
                        <Ionicons
                          name={
                            addr.label === 'Work'
                              ? 'business-outline'
                              : addr.label === 'Other'
                                ? 'location-outline'
                                : 'home-outline'
                          }
                          size={20}
                          color={COLORS.text}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.savedAddrTopRow}>
                          <Text style={styles.savedAddrName}>{addr.contactName}</Text>
                          {isSel && (
                            <View style={styles.selectedPill}>
                              <Text style={styles.selectedPillText}>Selected</Text>
                            </View>
                          )}
                          {addr.isDefault && (
                            <View style={styles.defaultChip}>
                              <Text style={styles.defaultChipText}>Default</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.savedAddrLines} numberOfLines={2}>
                          {formatSavedAddressLine(
                            addr,
                            cities.find((c) => c.id === addr.cityId)?.name
                          )}
                        </Text>
                        <Text style={styles.savedAddrPhone}>
                          📞 {addr.contactMobile}
                        </Text>

                        {menuOpen && (
                          <View style={styles.addrActionsStrip}>
                            {!addr.isDefault && (
                              <Pressable
                                style={styles.addrActionPill}
                                onPress={() => setDefaultMutation.mutate(addr.id)}
                              >
                                <Text style={styles.addrActionText}>Set Default</Text>
                              </Pressable>
                            )}
                            <Pressable
                              style={styles.addrActionPill}
                              onPress={() => openEditAddressFlow(addr)}
                            >
                              <Text style={styles.addrActionText}>Edit</Text>
                            </Pressable>
                            <Pressable
                              style={[styles.addrActionPill, { borderColor: '#FCA5A5' }]}
                              onPress={() => deleteAddressMutation.mutate(addr.id)}
                            >
                              <Text style={[styles.addrActionText, { color: '#DC2626' }]}>
                                Delete
                              </Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                      <Pressable
                        hitSlop={10}
                        onPress={() => setOpenMenuAddrId(menuOpen ? null : addr.id)}
                      >
                        <Ionicons name="ellipsis-vertical" size={18} color={COLORS.muted} />
                      </Pressable>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==================== MODAL 2: MAP PIN PICKER (Screenshot 2) ==================== */}
      <Modal
        visible={mapPickerOpen}
        animationType="slide"
        onRequestClose={() => setMapPickerOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['top', 'bottom', 'left', 'right']}>
          <View style={styles.mapHeaderBar}>
            <Pressable onPress={() => setMapPickerOpen(false)}>
              <Ionicons name="arrow-back" size={22} color={COLORS.text} />
            </Pressable>
            <Text style={styles.mapHeaderTitle}>
              {editingAddressId ? 'Edit Address' : 'Pin Delivery Location'}
            </Text>
          </View>

          <View style={{ flex: 1, position: 'relative' }}>
            <AddressLocationMap
              latitude={draftCoords[1]}
              longitude={draftCoords[0]}
              onChangeCoordinates={(next) => {
                setDraftCoords(next);
                void resolveLocalityFromCoords(next[0], next[1]);
              }}
            />

            {/* Floating Search Bar + Live Autocomplete Suggestions */}
            <View style={{ position: 'absolute', top: 12, left: 12, right: 12, zIndex: 20 }}>
              <View style={[styles.mapSearchWrap, { position: 'relative', top: 0, left: 0, right: 0 }]}>
                <Ionicons name="search" size={18} color={COLORS.muted} />
                <TextInput
                  value={mapSearchQuery}
                  onChangeText={setMapSearchQuery}
                  onSubmitEditing={handleMapSearch}
                  returnKeyType="search"
                  placeholder="Search area, landmark, or any city..."
                  placeholderTextColor="#94A3B8"
                  style={[styles.mapSearchInput, { color: '#0F172A' }]}
                />
                {mapSearchQuery.length > 0 && (
                  <Pressable onPress={handleMapSearch}>
                    <Text style={styles.mapSearchGo}>Go</Text>
                  </Pressable>
                )}
              </View>
              {mapSuggestions.length > 0 && (
                <View
                  style={{
                    marginTop: 4,
                    backgroundColor: '#FFFFFF',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#CBD5E1',
                    maxHeight: 220,
                    overflow: 'hidden',
                    elevation: 6,
                  }}
                >
                  <ScrollView keyboardShouldPersistTaps="handled">
                    {mapSuggestions.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() => void handleSelectSuggestion(item)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 8,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          borderBottomWidth: 1,
                          borderBottomColor: '#F1F5F9',
                        }}
                      >
                        <Ionicons name="location-outline" size={16} color={COLORS.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }} numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={{ fontSize: 11, color: '#64748B' }} numberOfLines={1}>
                            {item.subtitle}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>

            {/* Use My Current Location Floating Pill */}
            <Pressable
              style={styles.useCurrentLocBtn}
              onPress={handleUseCurrentLocation}
              disabled={locatingMap}
            >
              {locatingMap ? (
                <ActivityIndicator size="small" color="#123456" />
              ) : (
                <Ionicons name="locate" size={17} color="#123456" />
              )}
              <Text style={styles.useCurrentLocText}>Use my current location</Text>
            </Pressable>
          </View>

          {/* Bottom Deliver To Preview Card */}
          <View style={styles.mapBottomPanel}>
            <Text style={styles.deliverToLabel}>Deliver To</Text>
            <View style={styles.mapDeliverCard}>
              <View style={styles.mapLocIcon}>
                <Ionicons name="location-outline" size={18} color="#123456" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.mapLocTitle} numberOfLines={1}>
                  {draftLocalityTitle}
                </Text>
                <Text style={styles.mapLocSub} numberOfLines={2}>
                  {draftLocalityLine || 'Tap map or Use my current location to fetch area'}
                </Text>
              </View>
            </View>
            <Pressable
              style={styles.proceedBlueBtn}
              onPress={() => {
                setMapPickerOpen(false);
                setAddressFormOpen(true);
              }}
            >
              <Text style={styles.proceedBlueBtnText}>Update pin and proceed</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>

      {/* ==================== MODAL 3: DELIVER TO ADDRESS FORM (Screenshot 3) ==================== */}
      <Modal
        visible={addressFormOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setAddressFormOpen(false);
          if (params.openAddAddress || params.editAddressId) {
            router.replace('/(tabs)/home');
          }
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetBackdrop}
        >
          <View style={[styles.sheetPanel, { maxHeight: '85%' }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Deliver To</Text>
              <Pressable
                onPress={() => {
                  setAddressFormOpen(false);
                  if (params.openAddAddress || params.editAddressId) {
                    router.replace('/(tabs)/home');
                  }
                }}
              >
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={{ paddingBottom: 36 }}
              style={{ flexShrink: 1 }}
            >
              <View style={styles.infoBannerYellow}>
                <Ionicons name="information-circle-outline" size={16} color="#92400E" />
                <Text style={styles.infoBannerText}>
                  Ensure your address details are accurate for a smooth delivery experience
                </Text>
              </View>

              <Text style={styles.formFieldLabel}>Flat/House/building name *</Text>
              <TextInput
                value={draftHouseOrFlat}
                onChangeText={setDraftHouseOrFlat}
                placeholder="e.g., 100 Sourabh Apartment / Plot 12"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { color: '#0F172A' }]}
              />

              <Text style={styles.formFieldLabel}>Area / Sector / Locality</Text>
              <View style={styles.localityBox}>
                <TextInput
                  value={draftLocalityLine}
                  onChangeText={setDraftLocalityLine}
                  placeholder="Area, Road, Locality, Pincode"
                  placeholderTextColor="#94A3B8"
                  multiline
                  style={[styles.formInput, { flex: 1, marginBottom: 0, borderWidth: 0, padding: 0, color: '#0F172A' }]}
                />
                <Pressable
                  style={styles.smallChangeBtn}
                  onPress={() => {
                    setAddressFormOpen(false);
                    setMapPickerOpen(true);
                  }}
                >
                  <Text style={styles.smallChangeBtnText}>Change</Text>
                </Pressable>
              </View>

              <Text style={styles.formFieldLabel}>Enter your full name *</Text>
              <TextInput
                value={draftContactName}
                onChangeText={setDraftContactName}
                placeholder="Full Name"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { color: '#0F172A' }]}
              />

              <Text style={styles.formFieldLabel}>10-digit mobile number *</Text>
              <TextInput
                value={draftContactMobile}
                onChangeText={setDraftContactMobile}
                keyboardType="phone-pad"
                maxLength={13}
                placeholder="10-digit mobile number"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { color: '#0F172A' }]}
              />

              <Text style={styles.formFieldLabel}>Alternate phone number (Optional)</Text>
              <TextInput
                value={draftAltMobile}
                onChangeText={setDraftAltMobile}
                keyboardType="phone-pad"
                maxLength={13}
                placeholder="Alternate phone number (Optional)"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { color: '#0F172A' }]}
              />

              <Text style={styles.formFieldLabel}>Gate / Parking / Road Instructions (Optional)</Text>
              <TextInput
                value={draftInstructions}
                onChangeText={setDraftInstructions}
                placeholder="Gate / parking / road width instructions (Optional)"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { color: '#0F172A' }]}
              />

              <Text style={styles.formFieldLabel}>Type of address</Text>
              <View style={styles.typeChipRow}>
                {(
                  [
                    { label: 'Home', icon: 'home-outline' },
                    { label: 'Work', icon: 'business-outline' },
                    { label: 'Other', icon: 'location-outline' },
                  ] as const
                ).map((t) => {
                  const active = draftLabel === t.label;
                  return (
                    <Pressable
                      key={t.label}
                      onPress={() => setDraftLabel(t.label)}
                      style={[styles.addrTypeChip, active && styles.addrTypeChipActive]}
                    >
                      <Ionicons
                        name={t.icon}
                        size={15}
                        color={active ? '#123456' : COLORS.muted}
                      />
                      <Text
                        style={[
                          styles.addrTypeChipText,
                          active && { color: '#123456', fontWeight: '800' },
                        ]}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                style={styles.defaultToggleRow}
                onPress={() => setDraftIsDefault((v) => !v)}
              >
                <Ionicons
                  name={draftIsDefault ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={COLORS.primary}
                />
                <Text style={styles.defaultToggleText}>Save as my default delivery address</Text>
              </Pressable>

              <Pressable
                style={[styles.proceedBlueBtn, saveAddressMutation.isPending && { opacity: 0.6 }]}
                disabled={saveAddressMutation.isPending}
                onPress={() => saveAddressMutation.mutate()}
              >
                <Text style={styles.proceedBlueBtnText}>
                  {saveAddressMutation.isPending
                    ? 'Saving Address...'
                    : editingAddressId
                      ? 'Update address'
                      : 'Save & Deliver Here'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ==================== MODAL 4: CITY DROPDOWN (Admin DB Cities) ==================== */}
      <Modal
        visible={cityDropdownOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setCityDropdownOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCityDropdownOpen(false)}>
          <View style={styles.dropdownModalCard}>
            <Text style={styles.dropdownModalTitle}>Select Service City</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {cities.map((c) => {
                const active = c.id === activeCity?.id;
                return (
                  <Pressable
                    key={c.id}
                    style={[styles.dropdownOption, active && styles.dropdownOptionActive]}
                    onPress={() => {
                      setCityId(c.id);
                      setSlotCode('');
                      setCityDropdownOpen(false);
                    }}
                  >
                    <View>
                      <Text style={styles.dropdownOptTitle}>{c.name}</Text>
                      <Text style={styles.dropdownOptSub}>{c.state}</Text>
                    </View>
                    {active && <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      {/* ==================== MODAL 5: AVAILABLE TIME DROPDOWN ==================== */}
      <Modal
        visible={timeDropdownOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setTimeDropdownOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setTimeDropdownOpen(false)}>
          <View style={styles.dropdownModalCard}>
            <Text style={styles.dropdownModalTitle}>
              {bookingType === BOOKING_TYPES.INSTANT
                ? 'Choose Preferred Delivery Time'
                : `Select Time Slot (${scheduledDate})`}
            </Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {bookingType === BOOKING_TYPES.INSTANT ? (
                instantDeliveryWindows.map((win) => {
                  const active = instantWindow === win;
                  return (
                    <Pressable
                      key={win}
                      style={[styles.dropdownOption, active && styles.dropdownOptionActive]}
                      onPress={() => {
                        setInstantWindow(win);
                        setTimeDropdownOpen(false);
                      }}
                    >
                      <Text style={styles.dropdownOptTitle}>{win}</Text>
                      {active && (
                        <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                      )}
                    </Pressable>
                  );
                })
              ) : slots.length === 0 ? (
                <Text style={styles.emptySavedText}>No slots available for selected date.</Text>
              ) : (
                slots.map((s) => {
                  const active = slotCode === s.code;
                  return (
                    <Pressable
                      key={s.code}
                      disabled={!s.available}
                      style={[
                        styles.dropdownOption,
                        active && styles.dropdownOptionActive,
                        !s.available && { opacity: 0.45 },
                      ]}
                      onPress={() => {
                        setCustomTimeLabel('');
                        setSlotCode(s.code);
                        setTimeDropdownOpen(false);
                      }}
                    >
                      <View>
                        <Text style={styles.dropdownOptTitle}>{s.label}</Text>
                        <Text style={styles.dropdownOptSub}>
                          {s.available
                            ? `${s.remainingCapacity} slots remaining`
                            : 'Slot full'}
                        </Text>
                      </View>
                      {active && (
                        <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                      )}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>

            {/* Custom AM/PM Time Picker (Screenshot 3 style) */}
            <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E5E7EB' }}>
              <Text style={styles.fieldLabel}>Custom Preferred Time (AM / PM)</Text>
              <View style={styles.wheelRow}>
                <ScrollView style={styles.wheelCol} showsVerticalScrollIndicator={false}>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((hr) => (
                    <Pressable
                      key={hr}
                      onPress={() => setCustomHour(hr)}
                      style={[styles.wheelItem, customHour === hr && styles.wheelItemActive]}
                    >
                      <Text style={[styles.wheelTxt, customHour === hr && styles.wheelTxtActive]}>
                        {hr}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <ScrollView style={styles.wheelCol} showsVerticalScrollIndicator={false}>
                  {['00', '15', '30', '45'].map((mn) => (
                    <Pressable
                      key={mn}
                      onPress={() => setCustomMinute(mn)}
                      style={[styles.wheelItem, customMinute === mn && styles.wheelItemActive]}
                    >
                      <Text style={[styles.wheelTxt, customMinute === mn && styles.wheelTxtActive]}>
                        {mn}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <View style={styles.wheelCol}>
                  {(['AM', 'PM'] as const).map((ap) => (
                    <Pressable
                      key={ap}
                      onPress={() => setCustomPeriod(ap)}
                      style={[styles.wheelItem, customPeriod === ap && styles.wheelItemActive]}
                    >
                      <Text style={[styles.wheelTxt, customPeriod === ap && styles.wheelTxtActive]}>
                        {ap}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <Pressable
                style={[styles.applySmallBtn, { marginTop: 10 }]}
                onPress={() => {
                  const formatted = `${customHour}:${customMinute} ${customPeriod}`;
                  setCustomTimeLabel(formatted);
                  setInstantWindow(formatted);
                  if (bookingType === BOOKING_TYPES.SCHEDULED && !slotCode && slots[0]) {
                    setSlotCode(slots[0].code);
                  }
                  setTimeDropdownOpen(false);
                }}
              >
                <Text style={styles.applySmallText}>
                  Set Custom Time ({customHour}:{customMinute} {customPeriod})
                </Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* ==================== MODAL 5B: FULL MONTH/YEAR CALENDAR POPUP (Screenshot 1) ==================== */}
      <Modal
        visible={dateModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setDateModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.dropdownModalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={[styles.dropdownModalTitle, { marginBottom: 0 }]}>Select Date</Text>
              <Pressable onPress={() => setDateModalOpen(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            {/* Month & Year Controls */}
            <View style={styles.calHeaderRow}>
              <Pressable
                style={styles.calNavBtn}
                onPress={() => {
                  if (calMonth === 0) {
                    setCalMonth(11);
                    setCalYear((y) => y - 1);
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
              >
                <Ionicons name="chevron-back" size={16} color={COLORS.text} />
              </Pressable>
              <Text style={styles.calMonthTitle}>
                {new Date(calYear, calMonth, 1).toLocaleDateString('en-IN', {
                  month: 'long',
                  year: 'numeric',
                })}
              </Text>
              <Pressable
                style={styles.calNavBtn}
                onPress={() => {
                  if (calMonth === 11) {
                    setCalMonth(0);
                    setCalYear((y) => y + 1);
                  } else {
                    setCalMonth((m) => m + 1);
                  }
                }}
              >
                <Ionicons name="chevron-forward" size={16} color={COLORS.text} />
              </Pressable>
            </View>

            {/* Weekday Header */}
            <View style={styles.calWeekRow}>
              {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((w) => (
                <Text key={w} style={[styles.calWeekTxt, w === 'SUN' && { color: COLORS.primary }]}>
                  {w}
                </Text>
              ))}
            </View>

            {/* Month Days Grid */}
            <View style={styles.calDaysGrid}>
              {(() => {
                const firstDay = new Date(calYear, calMonth, 1).getDay();
                const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
                const todayIso = new Date().toISOString().slice(0, 10);
                const cells: Array<{ key: string; day?: number; iso?: string }> = [];
                for (let i = 0; i < firstDay; i++) cells.push({ key: `empty-${i}` });
                for (let d = 1; d <= daysInMonth; d++) {
                  const mm = String(calMonth + 1).padStart(2, '0');
                  const dd = String(d).padStart(2, '0');
                  cells.push({ key: `${calYear}-${mm}-${dd}`, day: d, iso: `${calYear}-${mm}-${dd}` });
                }
                return cells.map((c) => {
                  if (!c.day || !c.iso) {
                    return <View key={c.key} style={styles.calDayCell} />;
                  }
                  const isPast = c.iso < todayIso;
                  const active = scheduledDate === c.iso;
                  return (
                    <Pressable
                      key={c.key}
                      disabled={isPast}
                      onPress={() => {
                        setScheduledDate(c.iso!);
                        setSlotCode('');
                      }}
                      style={[
                        styles.calDayCell,
                        active && styles.calDayCellActive,
                        isPast && { opacity: 0.3 },
                      ]}
                    >
                      <Text style={[styles.calDayTxt, active && { color: '#FFFFFF', fontWeight: '900' }]}>
                        {String(c.day).padStart(2, '0')}
                      </Text>
                    </Pressable>
                  );
                });
              })()}
            </View>

            <Pressable
              style={[styles.applySmallBtn, { marginTop: 12 }]}
              onPress={() => setDateModalOpen(false)}
            >
              <Text style={styles.applySmallText}>Confirm</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ==================== MODAL 5C: HALF / FULL VARIANT DROPDOWN ==================== */}
      <Modal
        visible={variantDropdownOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setVariantDropdownOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setVariantDropdownOpen(false)}>
          <View style={styles.dropdownModalCard}>
            <Text style={styles.dropdownModalTitle}>Select Tanker Variant</Text>
            {(
              [
                { k: 'FULL', label: 'Full Tanker (100% Capacity)' },
                { k: 'HALF', label: 'Half Tanker (50% Capacity)' },
              ] as const
            ).map((v) => (
              <Pressable
                key={v.k}
                style={[styles.dropdownOption, tankerVariant === v.k && styles.dropdownOptionActive]}
                onPress={() => {
                  setTankerVariant(v.k);
                  setVariantDropdownOpen(false);
                }}
              >
                <Text style={styles.dropdownOptTitle}>{v.label}</Text>
                {tankerVariant === v.k && (
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                )}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      {/* ==================== MODAL 6: FULL-SCREEN OFFERS & COUPONS ==================== */}
      <Modal
        visible={couponModalOpen}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setCouponModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={{ flex: 1, backgroundColor: '#F5F7FA' }}
        >
          {/* Gold Top Header matching App Theme */}
          <View
            style={{
              backgroundColor: '#E8C65B',
              paddingTop: 48,
              paddingBottom: 14,
              paddingHorizontal: 16,
              borderBottomLeftRadius: 24,
              borderBottomRightRadius: 24,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Pressable
              onPress={() => setCouponModalOpen(false)}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: 'rgba(255,255,255,0.75)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="arrow-back" size={20} color="#123456" />
            </Pressable>
            <Text style={{ fontSize: 18, fontWeight: '800', color: '#123456' }}>
              Offers &amp; Coupons
            </Text>
            <View style={{ width: 38 }} />
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            <View style={styles.couponApplyRow}>
              <TextInput
                value={couponInput}
                onChangeText={setCouponInput}
                autoCapitalize="characters"
                placeholder="Enter Promo / Voucher Code"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { flex: 1, marginBottom: 0, color: '#0F172A', backgroundColor: '#FFFFFF' }]}
              />
              <Pressable
                style={styles.applySmallBtn}
                onPress={() => {
                  if (!couponInput.trim()) return;
                  setAppliedCoupon(couponInput.trim().toUpperCase());
                  setCouponModalOpen(false);
                }}
              >
                <Text style={styles.applySmallText}>Apply</Text>
              </Pressable>
            </View>

            {appliedCoupon ? (
              <Pressable
                style={[
                  styles.removeCouponBtn,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#FEF2F2',
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderWidth: 1,
                    borderColor: '#FECACA',
                  },
                ]}
                onPress={() => {
                  setAppliedCoupon('');
                  setCouponInput('');
                }}
              >
                <Text style={styles.removeCouponText}>Applied: {appliedCoupon}</Text>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#DC2626' }}>
                  Cancel / Remove
                </Text>
              </Pressable>
            ) : null}

            <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748B', marginTop: 4 }}>
              AVAILABLE OFFERS ({publicCoupons.length})
            </Text>

            {publicCoupons.length === 0 ? (
              <View
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 14,
                  padding: 24,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                }}
              >
                <Text style={{ fontSize: 13, color: '#64748B' }}>
                  No active coupons available right now.
                </Text>
              </View>
            ) : (
              publicCoupons.map((cp) => {
                const isApplied = appliedCoupon === cp.code;
                return (
                  <View
                    key={cp.id}
                    style={[
                      styles.couponItemCard,
                      {
                        backgroundColor: '#FFFFFF',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.couponCodePill}>
                        <Text style={styles.couponCodeText}>{cp.code}</Text>
                      </View>
                      <Text style={styles.couponTitleText}>{cp.title}</Text>
                      {cp.description ? (
                        <Text style={styles.couponDescText}>{cp.description}</Text>
                      ) : null}
                    </View>
                    {isApplied ? (
                      <Pressable
                        onPress={() => {
                          setAppliedCoupon('');
                          setCouponInput('');
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 10,
                          backgroundColor: '#FEE2E2',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#DC2626' }}>
                          Cancel
                        </Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={() => {
                          setAppliedCoupon(cp.code);
                          setCouponInput(cp.code);
                          setCouponModalOpen(false);
                        }}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderRadius: 10,
                          backgroundColor: '#123456',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>
                          Apply
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ==================== MODAL 7: GSTIN INPUT CREDIT ==================== */}
      <Modal
        visible={gstModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setGstModalOpen(false)}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)' }}
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 18 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={[styles.dropdownModalCard, { width: '100%' }]}>
              <Text style={styles.dropdownModalTitle}>Add GSTIN for Invoice</Text>
              <Text style={styles.formFieldLabel}>GSTIN Number (15 characters)</Text>
              <TextInput
                value={gstinNumber}
                onChangeText={setGstinNumber}
                autoCapitalize="characters"
                maxLength={15}
                placeholder="e.g. 23AABCT1234D1Z5"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { color: '#0F172A' }]}
              />
              <Text style={styles.formFieldLabel}>Business / Society Registered Name</Text>
              <TextInput
                value={gstBusinessName}
                onChangeText={setGstBusinessName}
                placeholder="Enter registered business or society name"
                placeholderTextColor="#94A3B8"
                style={[styles.formInput, { color: '#0F172A' }]}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable
                  style={[styles.changeOutlineBtn, { flex: 1, alignItems: 'center', paddingVertical: 11 }]}
                  onPress={() => setGstModalOpen(false)}
                >
                  <Text style={styles.changeBtnText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.applySmallBtn, { flex: 1 }]}
                  onPress={() => setGstModalOpen(false)}
                >
                  <Text style={styles.applySmallText}>Save GSTIN</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <CustomerLoginSheet
        visible={loginPopupOpen}
        onClose={() => setLoginPopupOpen(false)}
        onAuthenticated={() => createMutation.mutate()}
        title="Login to Confirm Booking"
        subtitle="Verify your mobile number with OTP to confirm your tanker booking."
      />
    </BottomSheetScreen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F0',
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  stepItem: { alignItems: 'center', gap: 4 },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: { borderWidth: 1.5, borderColor: COLORS.primary, backgroundColor: '#D8F5F0' },
  stepActive: { backgroundColor: '#123456' },
  stepIdle: { borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  stepNumActive: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  stepNumIdle: { color: '#64748B', fontSize: 12, fontWeight: '700' },
  stepLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  stepLabelActive: { color: COLORS.text, fontWeight: '800' },
  stepLine: { flex: 1, height: 1, backgroundColor: '#CBD5E1', marginHorizontal: 8, marginBottom: 14 },

  page: { flex: 1, backgroundColor: '#F3F4F6' },
  scrollContent: { padding: 12, paddingBottom: 110, gap: 12 },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  deliverHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  deliverTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  changeOutlineBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: '#FFFFFF',
  },
  changeBtnText: { fontSize: 12, fontWeight: '800', color: '#123456' },
  addrBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  addrNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  addrName: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  addrTagChip: {
    backgroundColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  addrTagText: { fontSize: 10, fontWeight: '700', color: COLORS.text },
  defaultChip: {
    backgroundColor: '#DBEAFE',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  defaultChipText: { fontSize: 10, fontWeight: '800', color: '#123456' },
  addrFullText: { fontSize: 13, color: '#334155', lineHeight: 18, marginTop: 6 },
  addrPhoneRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  addrPhoneText: { fontSize: 12, color: COLORS.muted, fontWeight: '600' },
  emptyAddrBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  emptyAddrTitle: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  emptyAddrSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },

  tankerTopRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  tankerThumbBox: {
    width: 78,
    height: 78,
    borderRadius: 14,
    backgroundColor: '#D8F5F0',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tankerThumbCap: { fontSize: 11, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  tankerProdTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  tankerProdSub: { fontSize: 11, color: COLORS.muted, marginTop: 2, lineHeight: 15 },
  tankerPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  tankerMainPrice: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  tankerSavingsTag: {
    fontSize: 11,
    fontWeight: '800',
    color: '#123456',
    backgroundColor: '#D8F5F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginBottom: 7 },
  capScrollRow: { gap: 8, paddingTop: 4, paddingBottom: 4 },
  capTile: {
    minWidth: 78,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE3DF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    gap: 3,
  },
  capTileActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  capTileText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  capCheckBadge: {
    position: 'absolute',
    top: -5,
    right: -4,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#123456',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  qtyLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  qtyBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  qtyValue: { fontSize: 14, fontWeight: '800', color: COLORS.text, paddingHorizontal: 8 },

  dropdownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#F8FAFC',
  },
  dropdownLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  dropdownValue: { fontSize: 14, fontWeight: '700', color: COLORS.text, flex: 1 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  modePillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  modePillText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  dateChipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },

  savingsCard: {
    backgroundColor: '#EEF4FF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  savingsHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  wowBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  wowText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  savingsTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  savingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  savingsLinkText: { fontSize: 13, fontWeight: '700', color: COLORS.text },

  priceHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionHeading: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  quoteErrorText: { fontSize: 12, color: '#DC2626', fontWeight: '600', marginBottom: 8 },
  priceTable: { gap: 8 },
  priceLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceKey: { fontSize: 13, color: '#334155' },
  priceVal: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  totalDivider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 4 },
  totalKey: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  totalVal: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  advKey: { fontSize: 13, fontWeight: '700', color: '#123456' },
  advVal: { fontSize: 14, fontWeight: '900', color: '#123456' },
  remKey: { fontSize: 12, color: COLORS.muted },
  remVal: { fontSize: 12, fontWeight: '700', color: COLORS.muted },
  savedStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#D8F5F0',
    borderRadius: 10,
    padding: 9,
    marginTop: 4,
  },
  savedStripText: { fontSize: 12, fontWeight: '800', color: '#123456' },
  mutedSmall: { fontSize: 12, color: COLORS.muted },

  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  trustText: { flex: 1, fontSize: 12, color: '#64748B', lineHeight: 16 },

  gstCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 12,
  },
  gstTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text, lineHeight: 18 },
  gstActionLink: {
    fontSize: 13,
    fontWeight: '800',
    color: '#123456',
    textDecorationLine: 'underline',
    marginTop: 4,
  },
  gstIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  footerPriceCol: { flex: 1 },
  footerAdvHint: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },
  footerTotalText: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  footerSubTotal: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  continueBtn: {
    backgroundColor: '#123456',
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueBtnText: { fontSize: 15, fontWeight: '900', color: '#FFFFFF' },

  // Sheets & Modals
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheetPanel: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: '#123456',
    padding: 16,
    paddingBottom: 28,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  addNewAddrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0F5FF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    marginBottom: 14,
  },
  addNewAddrText: { fontSize: 14, fontWeight: '800', color: '#123456' },
  savedSectionHeading: { fontSize: 12, fontWeight: '700', color: COLORS.muted, marginBottom: 8 },
  emptySavedText: { fontSize: 13, color: COLORS.muted, textAlign: 'center', paddingVertical: 18 },
  savedAddrCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 10,
  },
  savedAddrCardActive: { borderColor: '#3B82F6', backgroundColor: '#F8FAFF' },
  savedAddrIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedAddrTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  savedAddrName: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  selectedPill: {
    backgroundColor: '#DBEAFE',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  selectedPillText: { fontSize: 10, fontWeight: '800', color: '#123456' },
  savedAddrLines: { fontSize: 12, color: '#475569', marginTop: 4, lineHeight: 17 },
  savedAddrPhone: { fontSize: 12, color: COLORS.text, fontWeight: '600', marginTop: 4 },
  addrActionsStrip: { flexDirection: 'row', gap: 8, marginTop: 8 },
  addrActionPill: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#FFFFFF',
  },
  addrActionText: { fontSize: 11, fontWeight: '700', color: COLORS.text },

  // Map Picker Modal
  mapHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  mapHeaderTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  mapSearchWrap: {
    position: 'absolute',
    top: 12,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  mapSearchInput: { flex: 1, fontSize: 13, color: COLORS.text, paddingVertical: 0 },
  mapSearchGo: { fontSize: 13, fontWeight: '800', color: '#123456', paddingHorizontal: 6 },
  useCurrentLocBtn: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
  useCurrentLocText: { fontSize: 13, fontWeight: '800', color: '#123456' },
  mapBottomPanel: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  deliverToLabel: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  mapDeliverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  mapLocIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapLocTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  mapLocSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  proceedBlueBtn: {
    backgroundColor: '#123456',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  proceedBlueBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },

  // Deliver To Form Modal
  infoBannerYellow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  infoBannerText: { flex: 1, fontSize: 11, color: '#92400E', fontWeight: '600', lineHeight: 16 },
  formFieldLabel: { fontSize: 12, fontWeight: '700', color: COLORS.muted, marginBottom: 5 },
  formInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  localityBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  smallChangeBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#FFFFFF',
  },
  smallChangeBtnText: { fontSize: 12, fontWeight: '700', color: '#123456' },
  typeChipRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  addrTypeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  addrTypeChipActive: { borderColor: '#123456', backgroundColor: '#EFF6FF' },
  addrTypeChipText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  defaultToggleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  defaultToggleText: { fontSize: 13, fontWeight: '700', color: COLORS.text },

  // Dropdown Modals & Coupons
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  dropdownModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#123456',
  },
  dropdownModalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 12 },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownOptionActive: { backgroundColor: '#F0FDF4' },
  dropdownOptTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  dropdownOptSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  couponApplyRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  applySmallBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applySmallText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  removeCouponBtn: { marginTop: 8, alignSelf: 'flex-start' },
  removeCouponText: { fontSize: 12, color: '#DC2626', fontWeight: '700' },
  couponItemCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#F8FAFC',
  },
  couponCodePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#D8F5F0',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  couponCodeText: { fontSize: 12, fontWeight: '900', color: COLORS.primary },
  couponTitleText: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  couponDescText: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  variantDropdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#D8F5F0',
  },
  variantDropdownTxt: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  wheelRow: { flexDirection: 'row', gap: 8, height: 118, backgroundColor: '#F8FAFC', borderRadius: 12, padding: 6 },
  wheelCol: { flex: 1 },
  wheelItem: { paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  wheelItemActive: { backgroundColor: '#E2E8F0' },
  wheelTxt: { fontSize: 15, fontWeight: '600', color: COLORS.muted },
  wheelTxtActive: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  calHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  calNavBtn: { padding: 6, borderRadius: 8, backgroundColor: '#F1F5F9' },
  calMonthTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  calWeekRow: { flexDirection: 'row', marginBottom: 6 },
  calWeekTxt: { flex: 1, textAlign: 'center', fontSize: 10, fontWeight: '800', color: COLORS.muted },
  calDaysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calDayCell: { width: '14.28%', paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  calDayCellActive: { backgroundColor: COLORS.primary },
  calDayTxt: { fontSize: 13, fontWeight: '700', color: COLORS.text },
});
