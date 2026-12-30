import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AddressLocationMap } from '../src/components/AddressLocationMap';
import { BottomSheetScreen } from '../src/components/BottomSheetScreen';
import { customerApi, customerHttpClient as api } from '../src/services/api';
import {
  resolvePlaceSuggestion,
  reverseGeocodePlace,
  searchAddressCoordinates,
  searchPlaceSuggestions,
  type PlaceSuggestion,
} from '../src/services/geocoding';
import { useCustomerAuthStore } from '../src/store/authStore';

const SIZES = [
  { label: '3,000 L', value: 3000, suggested: 950 },
  { label: '6,000 L', value: 6000, suggested: 1450 },
  { label: '10,000 L', value: 10000, suggested: 2150 },
];

export default function QuickBidScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useCustomerAuthStore((s) => s.user);
  const [address, setAddress] = useState('');
  const [selectedCoords, setSelectedCoords] = useState<[number, number] | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string | undefined>(undefined);
  const [bookFor, setBookFor] = useState<'SELF' | 'OTHER'>('SELF');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [capacity, setCapacity] = useState(6000);
  const [offeredPrice, setOfferedPrice] = useState('1450');
  const [searching, setSearching] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [searchingModal, setSearchingModal] = useState<{
    open: boolean;
    bookingId: string;
    bookingCode: string;
    price: number;
    nearbySuppliers: Array<{ id: string; name: string; supplierType: string; availability: string }>;
    acceptedSupplier: {
      businessName: string;
      ownerName?: string;
      vehicleNumber?: string;
    } | null;
  }>({
    open: false,
    bookingId: '',
    bookingCode: '',
    price: 0,
    nearbySuppliers: [],
    acceptedSupplier: null,
  });

  // In-place Google Map Add Address Modal
  const [addAddrOpen, setAddAddrOpen] = useState(false);
  const [mapCoords, setMapCoords] = useState<[number, number]>([75.8577, 22.7196]);
  const [mapSearch, setMapSearch] = useState('');
  const [mapSuggestions, setMapSuggestions] = useState<PlaceSuggestion[]>([]);
  const [locating, setLocating] = useState(false);
  const [newHouse, setNewHouse] = useState('');
  const [newLocality, setNewLocality] = useState('');
  const [newContactName, setNewContactName] = useState(user?.name ?? '');
  const [newContactMobile, setNewContactMobile] = useState((user?.mobile ?? '').replace(/^\+91/, ''));
  const [addrError, setAddrError] = useState<string | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  const { data: addrRes } = useQuery({
    queryKey: ['quick-bid-addresses'],
    queryFn: () => customerApi.customers.listAddresses(),
    enabled: Boolean(user),
  });
  const { data: citiesRes } = useQuery({
    queryKey: ['quick-bid-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const savedAddresses = addrRes?.data ?? [];
  const cities = citiesRes?.data ?? [];

  // Pre-fill default saved address automatically
  useEffect(() => {
    if (address || savedAddresses.length === 0) return;
    const def = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
    if (def) {
      const line = [def.houseOrFlat, def.localityName, def.pincode].filter(Boolean).join(', ');
      setAddress(`${def.label ? `${def.label}: ` : ''}${line}`);
      if (def.location?.coordinates) setSelectedCoords(def.location.coordinates);
      if (def.cityId) setSelectedCityId(def.cityId);
    }
  }, [savedAddresses, address]);

  // Poll booking while Searching modal is open: wait until a supplier actually accepts
  useEffect(() => {
    if (!searchingModal.open || !searchingModal.bookingId || searchingModal.acceptedSupplier) return;
    const ACCEPTED_STATUSES = new Set([
      'SUPPLIER_ACCEPTED',
      'SUPPLIER_ALLOCATED',
      'PARTIALLY_ALLOCATED',
      'ON_THE_WAY',
      'IN_TRANSIT',
      'ARRIVED',
      'DELIVERED',
      'COMPLETED',
    ]);
    const timer = setInterval(() => {
      void customerApi.bookings
        .getById(searchingModal.bookingId)
        .then((res) => {
          const st = String(res.data?.status ?? '');
          const snap = res.data?.items?.[0]?.supplierSnapshot;
          if (ACCEPTED_STATUSES.has(st) || Boolean(snap?.businessName)) {
            setSearchingModal((prev) => ({
              ...prev,
              acceptedSupplier: {
                businessName: snap?.businessName || 'Verified Tanker Partner',
                ownerName: snap?.ownerName,
                vehicleNumber: snap?.vehicleNumber,
              },
            }));
          }
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [searchingModal.open, searchingModal.bookingId, searchingModal.acceptedSupplier]);

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coords: [number, number] = [loc.coords.longitude, loc.coords.latitude];
      setMapCoords(coords);
      const place = await reverseGeocodePlace(coords[0], coords[1]);
      if (place) {
        setNewLocality(place.formattedLine || [place.title, place.city].filter(Boolean).join(', '));
      }
    } catch {
      // ignore
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    if (!addAddrOpen || mapSearch.trim().length < 2) {
      setMapSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      void searchPlaceSuggestions(mapSearch, mapCoords).then(setMapSuggestions);
    }, 300);
    return () => clearTimeout(timer);
  }, [addAddrOpen, mapSearch, mapCoords]);

  const handleSelectSuggestion = async (item: PlaceSuggestion) => {
    setMapSuggestions([]);
    setMapSearch(item.title);
    const found = await resolvePlaceSuggestion(item);
    if (found?.coordinates) {
      setMapCoords(found.coordinates);
      setNewLocality(found.formattedLine || found.title);
    }
  };

  const handleSearchMap = async () => {
    if (!mapSearch.trim()) return;
    setMapSuggestions([]);
    const found = await searchAddressCoordinates(mapSearch.trim());
    if (found?.coordinates) {
      setMapCoords(found.coordinates);
      setNewLocality(found.formattedLine || found.title);
    }
  };

  const handleSaveNewAddress = async () => {
    setAddrError(null);
    const digits = newContactMobile.replace(/\D/g, '');
    if (!newHouse.trim() || newContactName.trim().length < 2 || digits.length < 10) {
      setAddrError('Fill House/Flat, Contact Name & 10-digit Mobile (*).');
      return;
    }
    const cityId = selectedCityId || cities[0]?.id;
    if (!cityId) {
      setAddrError('Service city unavailable.');
      return;
    }
    setSavingAddr(true);
    try {
      const saved = await customerApi.customers.addAddress({
        label: 'Home',
        houseOrFlat: newHouse.trim(),
        localityName: newLocality.trim() || cities[0]?.name,
        cityId,
        location: { type: 'Point', coordinates: mapCoords },
        contactName: newContactName.trim(),
        contactMobile: digits.length === 10 ? `+91${digits}` : `+${digits}`,
        isDefault: true,
      });
      await queryClient.invalidateQueries({ queryKey: ['quick-bid-addresses'] });
      const line = [saved.data.houseOrFlat, saved.data.localityName].filter(Boolean).join(', ');
      setAddress(`Home: ${line}`);
      setSelectedCoords(mapCoords);
      setSelectedCityId(cityId);
      setAddAddrOpen(false);
      setNewHouse('');
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Could not save address');
    } finally {
      setSavingAddr(false);
    }
  };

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
      const res = await api.post<{
        id?: string;
        bookingCode: string;
        nearbySuppliers?: Array<{ id: string; name: string; supplierType: string; availability: string }>;
      }>('/bookings/quick-bid', {
        address: address.trim(),
        capacityLiters: capacity,
        offeredPriceMinor: Math.round(priceRupees * 100),
        cityId: selectedCityId || cities[0]?.id,
        coordinates: selectedCoords ?? undefined,
        bookFor,
        recipientName: bookFor === 'OTHER' ? recipientName.trim() : undefined,
        recipientPhone: bookFor === 'OTHER' ? recipientPhone.trim() : undefined,
      });
      let nearby = res.data?.nearbySuppliers ?? [];
      if (nearby.length === 0) {
        try {
          const nb = await api.get<
            Array<{ id: string; name: string; supplierType: string; availability: string }>
          >(`/bookings/nearby-suppliers?cityId=${encodeURIComponent(selectedCityId || cities[0]?.id || '')}`);
          nearby = nb.data ?? [];
        } catch {
          nearby = [];
        }
      }
      setSearchingModal({
        open: true,
        bookingId: res.data?.id ?? '',
        bookingCode: res.data?.bookingCode ?? 'BID-LIVE',
        price: priceRupees,
        nearbySuppliers: nearby,
        acceptedSupplier: null,
      });
    } catch (err) {
      Alert.alert('Request Failed', err instanceof Error ? err.message : 'Unable to broadcast request');
    } finally {
      setSearching(false);
    }
  };

  const handleCancelBid = async () => {
    const emptyState = {
      open: false,
      bookingId: '',
      bookingCode: '',
      price: 0,
      nearbySuppliers: [],
      acceptedSupplier: null,
    };
    if (!searchingModal.bookingId) {
      setSearchingModal(emptyState);
      return;
    }
    setCancelling(true);
    try {
      await customerApi.bookings.cancel(searchingModal.bookingId, {
        reason: 'Customer cancelled quick bid',
      });
      setSearchingModal(emptyState);
    } catch {
      setSearchingModal(emptyState);
    } finally {
      setCancelling(false);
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
            <TouchableOpacity
              onPress={() => {
                if (selectedCoords) setMapCoords(selectedCoords);
                else if (cities[0]?.center?.coordinates) setMapCoords(cities[0].center.coordinates);
                setAddAddrOpen(true);
              }}
            >
              <Text style={styles.addNewLink}>+ Add New</Text>
            </TouchableOpacity>
          </View>

          {savedAddresses.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {savedAddresses.map((item) => {
                  const line = [item.houseOrFlat, item.localityName, item.pincode]
                    .filter(Boolean)
                    .join(', ');
                  const full = `${item.label ? `${item.label}: ` : ''}${line}`;
                  const selected = address === full;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.addrChip, selected && styles.addrChipActive]}
                      onPress={() => {
                        setAddress(full);
                        if (item.location?.coordinates) setSelectedCoords(item.location.coordinates);
                        if (item.cityId) setSelectedCityId(item.cityId);
                      }}
                    >
                      <Text style={[styles.addrChipText, selected && { color: '#FFFFFF' }]}>
                        {item.label || line.slice(0, 18)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          )}

          <TextInput
            style={[styles.input, formError && !address.trim() && styles.inputError]}
            placeholder="Enter delivery address / landmark"
            value={address}
            onChangeText={(t) => {
              setAddress(t);
              if (formError) setFormError(null);
            }}
            multiline
          />

          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggleBtn, bookFor === 'SELF' && styles.toggleBtnActive]}
              onPress={() => setBookFor('SELF')}
            >
              <Text style={[styles.toggleText, bookFor === 'SELF' && { color: '#FFF' }]}>
                Book for Self
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, bookFor === 'OTHER' && styles.toggleBtnActive]}
              onPress={() => setBookFor('OTHER')}
            >
              <Text style={[styles.toggleText, bookFor === 'OTHER' && { color: '#FFF' }]}>
                Book for Other
              </Text>
            </TouchableOpacity>
          </View>

          {bookFor === 'OTHER' && (
            <View style={{ gap: 8, marginTop: 10 }}>
              <TextInput
                style={styles.input}
                placeholder="Recipient Name *"
                value={recipientName}
                onChangeText={setRecipientName}
              />
              <TextInput
                style={styles.input}
                placeholder="Recipient 10-digit Mobile *"
                keyboardType="phone-pad"
                maxLength={10}
                value={recipientPhone}
                onChangeText={setRecipientPhone}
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

      {/* Searching Nearby Tankers Modal with Close (X), Nearby Supplier Names & Track (enabled only after accept) */}
      <Modal visible={searchingModal.open} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Pressable
              onPress={() =>
                setSearchingModal((prev) => ({
                  ...prev,
                  open: false,
                }))
              }
              style={styles.modalCloseX}
            >
              <Ionicons name="close" size={18} color="#123456" />
            </Pressable>

            {searchingModal.acceptedSupplier ? (
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 26,
                  backgroundColor: '#DCFCE7',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="checkmark-circle" size={34} color="#15803D" />
              </View>
            ) : (
              <ActivityIndicator size="large" color="#123456" />
            )}

            <Text style={styles.modalTitle}>
              {searchingModal.acceptedSupplier ? 'Supplier Accepted!' : 'Searching Nearby Tankers'}
            </Text>
            <Text style={styles.modalSub}>
              {searchingModal.acceptedSupplier
                ? `Your Quick Bid ${searchingModal.bookingCode} at ₹${searchingModal.price} has been accepted.`
                : `Request ${searchingModal.bookingCode} (${capacity.toLocaleString()} L) sent to nearby verified partners at ₹${searchingModal.price}.`}
            </Text>

            {searchingModal.acceptedSupplier ? (
              <View
                style={{
                  width: '100%',
                  backgroundColor: '#F0FDF4',
                  borderWidth: 1,
                  borderColor: '#BBF7D0',
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 14,
                  gap: 3,
                }}
              >
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#14532D' }}>
                  {searchingModal.acceptedSupplier.businessName}
                </Text>
                {searchingModal.acceptedSupplier.ownerName ? (
                  <Text style={{ fontSize: 12, color: '#166534' }}>
                    Supplier Owner: {searchingModal.acceptedSupplier.ownerName}
                  </Text>
                ) : null}
                {searchingModal.acceptedSupplier.vehicleNumber ? (
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#166534' }}>
                    Tanker: {searchingModal.acceptedSupplier.vehicleNumber}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View
                style={{
                  width: '100%',
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  borderRadius: 12,
                  padding: 10,
                  marginBottom: 14,
                  maxHeight: 150,
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    color: '#475569',
                    marginBottom: 6,
                    textTransform: 'uppercase',
                  }}
                >
                  Nearby Verified Suppliers ({searchingModal.nearbySuppliers.length})
                </Text>
                {searchingModal.nearbySuppliers.length === 0 ? (
                  <Text style={{ fontSize: 12, color: '#64748B' }}>
                    Notifying available tanker partners in your city...
                  </Text>
                ) : (
                  <ScrollView style={{ maxHeight: 110 }} showsVerticalScrollIndicator={false}>
                    <View style={{ gap: 6 }}>
                      {searchingModal.nearbySuppliers.map((sup) => (
                        <View
                          key={sup.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            backgroundColor: '#FFFFFF',
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: '#E2E8F0',
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            <Ionicons name="business-outline" size={14} color="#123456" />
                            <Text
                              style={{ fontSize: 12.5, fontWeight: '700', color: '#0F172A', flex: 1 }}
                              numberOfLines={1}
                            >
                              {sup.name}
                            </Text>
                          </View>
                          <View
                            style={{
                              backgroundColor: '#EFF6FF',
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                              borderRadius: 999,
                            }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#1D4ED8' }}>
                              {sup.supplierType === 'INDIVIDUAL' ? 'Individual' : 'Fleet'}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { flex: 1 }]}
                disabled={cancelling}
                onPress={() => void handleCancelBid()}
              >
                <Text style={styles.modalCancelBtnText}>
                  {cancelling ? 'Cancelling...' : 'Cancel Bid'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={!searchingModal.acceptedSupplier}
                style={[
                  styles.modalBtn,
                  { flex: 1 },
                  !searchingModal.acceptedSupplier && { backgroundColor: '#CBD5E1', opacity: 0.7 },
                ]}
                onPress={() => {
                  const targetId = searchingModal.bookingId;
                  setSearchingModal((prev) => ({ ...prev, open: false }));
                  if (targetId) router.replace(`/tracking/${targetId}`);
                }}
              >
                <Text
                  style={[
                    styles.modalBtnText,
                    !searchingModal.acceptedSupplier && { color: '#475569' },
                  ]}
                >
                  {searchingModal.acceptedSupplier ? 'Track Tanker →' : 'Track (Wait)'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* In-place Google Map Add New Address Bottom Popup */}
      <Modal visible={addAddrOpen} transparent animationType="slide" onRequestClose={() => setAddAddrOpen(false)}>
        <View style={styles.addrSheetBackdrop}>
          <View style={styles.addrSheetCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.label}>Pin Delivery Location</Text>
              <Pressable onPress={() => setAddAddrOpen(false)}>
                <Ionicons name="close" size={22} color="#123456" />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
              <TextInput
                value={mapSearch}
                onChangeText={setMapSearch}
                onSubmitEditing={() => void handleSearchMap()}
                placeholder="Search area, street, or any city..."
                placeholderTextColor="#94A3B8"
                style={[styles.input, { flex: 1, marginBottom: 0, color: '#0F172A' }]}
              />
              <Pressable style={styles.gpsBtn} onPress={() => void handleUseCurrentLocation()}>
                {locating ? (
                  <ActivityIndicator size="small" color="#123456" />
                ) : (
                  <Ionicons name="locate" size={18} color="#123456" />
                )}
              </Pressable>
            </View>
            {mapSuggestions.length > 0 && (
              <View
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
                  maxHeight: 160,
                  marginBottom: 8,
                  overflow: 'hidden',
                }}
              >
                <ScrollView keyboardShouldPersistTaps="handled">
                  {mapSuggestions.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => void handleSelectSuggestion(item)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderBottomWidth: 1,
                        borderBottomColor: '#F1F5F9',
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F172A' }} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={{ fontSize: 10, color: '#64748B' }} numberOfLines={1}>
                        {item.subtitle}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={{ height: 190, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#123456', marginBottom: 10 }}>
              <AddressLocationMap
                latitude={mapCoords[1]}
                longitude={mapCoords[0]}
                onChangeCoordinates={async (coords) => {
                  setMapCoords(coords);
                  const place = await reverseGeocodePlace(coords[0], coords[1]);
                  if (place) {
                    setNewLocality(place.formattedLine || [place.title, place.city].filter(Boolean).join(', '));
                  }
                }}
              />
            </View>

            <ScrollView style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
              <TextInput
                value={newHouse}
                onChangeText={setNewHouse}
                placeholder="House / Flat / Society *"
                style={[styles.input, { marginBottom: 8 }]}
              />
              <TextInput
                value={newLocality}
                onChangeText={setNewLocality}
                placeholder="Area / Street / Landmark"
                style={[styles.input, { marginBottom: 8 }]}
              />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                <TextInput
                  value={newContactName}
                  onChangeText={setNewContactName}
                  placeholder="Contact Name *"
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                />
                <TextInput
                  value={newContactMobile}
                  onChangeText={setNewContactMobile}
                  placeholder="10-digit Mobile *"
                  keyboardType="phone-pad"
                  maxLength={10}
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                />
              </View>
              {addrError && <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700', marginBottom: 6 }}>{addrError}</Text>}
              <TouchableOpacity
                style={[styles.searchBtn, savingAddr && { opacity: 0.6 }]}
                disabled={savingAddr}
                onPress={() => void handleSaveNewAddress()}
              >
                <Text style={styles.searchBtnText}>
                  {savingAddr ? 'Saving...' : 'Save & Use Address'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </BottomSheetScreen>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: '#F8FAFC',
  },
  toggleRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    alignItems: 'center',
  },
  toggleBtnActive: { backgroundColor: '#123456', borderColor: '#123456' },
  toggleText: { fontSize: 12, fontWeight: '700', color: '#123456' },
  sizeRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  sizeBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D9E8EF',
    alignItems: 'center',
  },
  sizeBtnActive: { backgroundColor: '#123456', borderColor: '#123456' },
  sizeLabel: { fontSize: 14, fontWeight: '700', color: '#123456' },
  sizeSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  priceInput: {
    borderWidth: 1.5,
    borderColor: '#123456',
    borderRadius: 12,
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
    backgroundColor: 'rgba(18, 52, 86, 0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#123456',
    padding: 24,
    alignItems: 'center',
    gap: 12,
    position: 'relative',
  },
  modalCloseX: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#123456' },
  modalSub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  modalBtn: {
    backgroundColor: '#123456',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalBtnText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  modalCancelBtn: {
    borderWidth: 1.5,
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalCancelBtnText: { color: '#DC2626', fontWeight: '800', fontSize: 13 },
  addrSheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.52)',
    justifyContent: 'flex-end',
  },
  addrSheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: '#123456',
    padding: 16,
    paddingBottom: 24,
  },
  gpsBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#123456',
    backgroundColor: '#EAF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
