import { useEffect, useState } from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Image,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BOOKING_TYPES } from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

type DropdownKind = 'CITY' | 'SIZE' | 'TYPE' | null;

export default function AvailableTankersScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ capacity?: string; cityId?: string; type?: string }>();

  const initialCap = Number(params.capacity);
  const [selectedCityId, setSelectedCityId] = useState<string>(params.cityId || '');
  const [selectedCapacity, setSelectedCapacity] = useState<number | null>(
    Number.isFinite(initialCap) && initialCap > 0 ? initialCap : null
  );
  const [selectedType, setSelectedType] = useState<'ALL' | 'INSTANT' | 'SCHEDULED'>(
    params.type === 'INSTANT' || params.type === 'SCHEDULED' ? params.type : 'ALL'
  );
  const [sortBy, setSortBy] = useState<'NEAREST' | 'PRICE'>('NEAREST');
  const [activeDropdown, setActiveDropdown] = useState<DropdownKind>(null);
  const [deviceLocationLabel, setDeviceLocationLabel] = useState<string | null>(null);

  const { data: citiesRes } = useQuery({
    queryKey: ['mobile-public-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  // Detect device location to auto-pick nearest city & show GPS label when user hasn't overridden
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || !active) return;
        const pos = await Location.getCurrentPositionAsync({});
        const rev = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        if (!active) return;
        const first = rev[0];
        if (first) {
          const area = first.city || first.district || first.subregion || '';
          if (area) setDeviceLocationLabel(area);
          if (!selectedCityId && cities.length > 0) {
            const matched = cities.find(
              (c) =>
                area.toLowerCase().includes(c.name.toLowerCase()) ||
                c.name.toLowerCase().includes(area.toLowerCase())
            );
            setSelectedCityId(matched ? matched.id : cities[0].id);
          }
        }
      } catch {
        // Fallback to first active city
      }
    })();
    return () => {
      active = false;
    };
  }, [cities.length]);

  useEffect(() => {
    if (!selectedCityId && cities.length > 0) {
      setSelectedCityId(cities[0].id);
    }
  }, [cities, selectedCityId]);

  const activeCity = cities.find((c) => c.id === selectedCityId) ?? cities[0];
  const cityCapacities = [3000, 6000, 10000];

  const effectiveCat = (activeCity?.enabledWaterCategories?.[0] ?? 'DRINKING') as
    | 'DRINKING'
    | 'NON_DRINKING';

  const { data: quotesMap } = useQuery({
    queryKey: ['avail-quotes-all', activeCity?.id, effectiveCat, cityCapacities.join(',')],
    enabled: Boolean(activeCity?.id),
    queryFn: async () => {
      if (!activeCity) return {} as Record<string, number>;
      const out: Record<string, number> = {};
      await Promise.all(
        cityCapacities.map(async (cap) => {
          try {
            const res = await customerApi.pricing.calculateQuote({
              cityId: activeCity.id,
              bookingType: BOOKING_TYPES.INSTANT,
              waterCategory: effectiveCat,
              items: [{ waterCategory: effectiveCat, capacityLiters: cap }],
              deliveryLocation: { type: 'Point', coordinates: activeCity.center.coordinates },
            });
            out[String(cap)] = res.data.totalMinor;
          } catch {
            // Fallback estimate below if pricing rule not configured
          }
        })
      );
      return out;
    },
  });

  const fallbackPriceFor = (cap: number) =>
    cap <= 2000 ? 99900 : cap <= 5000 ? 149900 : cap <= 10000 ? 249900 : 420000;

  const allOptions = cityCapacities.flatMap((cap) => {
    const priceMinor = quotesMap?.[String(cap)] ?? fallbackPriceFor(cap);
    const klLabel = cap >= 1000 ? `${cap / 1000} KL` : `${cap} L`;
    return [
      {
        id: `inst-${cap}`,
        title: `${klLabel} Water Tanker · Instant`,
        badge: cap === 5000 ? 'Recommended' : undefined,
        capacity: cap,
        type: 'INSTANT' as const,
        eta: '30 - 45 min',
        distance: '2.8 km',
        priceMinor,
      },
      {
        id: `sched-${cap}`,
        title: `${klLabel} Water Tanker · Scheduled`,
        badge: undefined,
        capacity: cap,
        type: 'SCHEDULED' as const,
        eta: 'Choose preferred slot',
        distance: '4.1 km',
        priceMinor,
      },
    ];
  });

  const filteredOptions = allOptions
    .filter((o) => (selectedCapacity ? o.capacity === selectedCapacity : true))
    .filter((o) => (selectedType === 'ALL' ? true : o.type === selectedType))
    .sort((a, b) => (sortBy === 'PRICE' ? a.priceMinor - b.priceMinor : 0));

  const locationDisplay = activeCity
    ? activeCity.name
    : deviceLocationLabel || 'Device GPS';
  const sizeDisplay = selectedCapacity
    ? selectedCapacity >= 1000
      ? `${selectedCapacity / 1000} KL`
      : `${selectedCapacity} L`
    : 'All Sizes';
  const typeDisplay =
    selectedType === 'ALL'
      ? 'All Types'
      : selectedType === 'INSTANT'
        ? 'Instant (ASAP)'
        : 'Scheduled';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Pressable style={styles.iconBtn} onPress={() => router.back()}>
            <Ionicons name="chevron-back" size={20} color={COLORS.primary} />
          </Pressable>
          <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
          <Pressable style={styles.iconBtn} onPress={() => router.push('/(tabs)/notifications')}>
            <Ionicons name="notifications-outline" size={20} color={COLORS.primary} />
          </Pressable>
        </View>

        <Text style={styles.heading}>Available Tankers</Text>
        <Text style={styles.sub}>Choose from nearby verified suppliers</Text>

        {/* 3 Interactive Filter Dropdowns */}
        <View style={styles.summaryStrip}>
          <Pressable style={styles.summaryCol} onPress={() => setActiveDropdown('CITY')}>
            <Text style={styles.sumLabel}>Location</Text>
            <View style={styles.sumValRow}>
              <Text style={styles.sumVal} numberOfLines={1}>
                {locationDisplay}
              </Text>
              <Ionicons name="chevron-down" size={14} color={COLORS.primary} />
            </View>
          </Pressable>

          <View style={styles.stripDivider} />

          <Pressable style={styles.summaryCol} onPress={() => setActiveDropdown('SIZE')}>
            <Text style={styles.sumLabel}>Tanker Size</Text>
            <View style={styles.sumValRow}>
              <Text style={styles.sumVal} numberOfLines={1}>
                {sizeDisplay}
              </Text>
              <Ionicons name="chevron-down" size={14} color={COLORS.primary} />
            </View>
          </Pressable>

          <View style={styles.stripDivider} />

          <Pressable style={styles.summaryCol} onPress={() => setActiveDropdown('TYPE')}>
            <Text style={styles.sumLabel}>Delivery Type</Text>
            <View style={styles.sumValRow}>
              <Text style={styles.sumVal} numberOfLines={1}>
                {typeDisplay}
              </Text>
              <Ionicons name="chevron-down" size={14} color={COLORS.primary} />
            </View>
          </Pressable>
        </View>

        {/* Sort Bar */}
        <View style={styles.sortRow}>
          <Pressable
            style={styles.sortBtn}
            onPress={() => setSortBy((s) => (s === 'NEAREST' ? 'PRICE' : 'NEAREST'))}
          >
            <Ionicons name="swap-vertical" size={14} color={COLORS.primary} />
            <Text style={styles.sortText}>
              Sort by: {sortBy === 'NEAREST' ? 'Nearest' : 'Lowest Price'}
            </Text>
          </Pressable>
          <Text style={styles.countText}>{filteredOptions.length} Options Found</Text>
        </View>

        {filteredOptions.map((opt) => (
          <View
            key={opt.id}
            style={[styles.card, opt.badge ? styles.cardHighlight : undefined]}
          >
            <View style={styles.cardTop}>
              {opt.badge ? (
                <View style={styles.recPill}>
                  <Text style={styles.recText}>{opt.badge}</Text>
                </View>
              ) : (
                <View />
              )}
              <View style={styles.availPill}>
                <Text style={styles.availText}>● Available</Text>
              </View>
            </View>

            <View style={styles.cardBody}>
              <View style={styles.thumb}>
                <MaterialCommunityIcons name="tanker-truck" size={32} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{opt.title}</Text>
                <Text style={styles.metaText}>
                  {opt.capacity.toLocaleString('en-IN')} L · {opt.eta} · {opt.distance}
                </Text>
                <View style={styles.priceRow}>
                  <View>
                    <Text style={styles.priceVal}>{formatCurrencyMinor(opt.priceMinor)}</Text>
                    <Text style={styles.incl}>(Incl. Delivery)</Text>
                  </View>
                  <Pressable
                    style={styles.bookBtn}
                    onPress={() =>
                      router.push(
                        `/booking/new?type=${opt.type}&capacity=${opt.capacity}${activeCity?.id ? `&cityId=${activeCity.id}` : ''}`
                      )
                    }
                  >
                    <Text style={styles.bookBtnText}>Book Now →</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Filter Dropdown Picker Modal */}
      <Modal
        visible={activeDropdown !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setActiveDropdown(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setActiveDropdown(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {activeDropdown === 'CITY'
                ? 'Select Delivery City'
                : activeDropdown === 'SIZE'
                  ? 'Select Tanker Size'
                  : 'Select Delivery Type'}
            </Text>

            <ScrollView style={{ maxHeight: 320 }}>
              {activeDropdown === 'CITY' &&
                cities.map((c) => (
                  <Pressable
                    key={c.id}
                    style={[styles.modalOpt, activeCity?.id === c.id && styles.modalOptActive]}
                    onPress={() => {
                      setSelectedCityId(c.id);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>
                      {c.name}, {c.state}
                    </Text>
                    {activeCity?.id === c.id && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                ))}

              {activeDropdown === 'SIZE' && (
                <>
                  <Pressable
                    style={[styles.modalOpt, selectedCapacity === null && styles.modalOptActive]}
                    onPress={() => {
                      setSelectedCapacity(null);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>All Sizes</Text>
                    {selectedCapacity === null && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                  {cityCapacities.map((cap) => (
                    <Pressable
                      key={cap}
                      style={[styles.modalOpt, selectedCapacity === cap && styles.modalOptActive]}
                      onPress={() => {
                        setSelectedCapacity(cap);
                        setActiveDropdown(null);
                      }}
                    >
                      <Text style={styles.modalOptTxt}>
                        {cap >= 1000 ? `${cap / 1000} KL` : `${cap} L`} (
                        {cap.toLocaleString('en-IN')} L)
                      </Text>
                      {selectedCapacity === cap && (
                        <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                      )}
                    </Pressable>
                  ))}
                </>
              )}

              {activeDropdown === 'TYPE' &&
                (
                  [
                    { k: 'ALL', label: 'All Types (Instant & Scheduled)' },
                    { k: 'INSTANT', label: 'Instant (ASAP)' },
                    { k: 'SCHEDULED', label: 'Scheduled Slot' },
                  ] as const
                ).map((t) => (
                  <Pressable
                    key={t.k}
                    style={[styles.modalOpt, selectedType === t.k && styles.modalOptActive]}
                    onPress={() => {
                      setSelectedType(t.k);
                      setActiveDropdown(null);
                    }}
                  >
                    <Text style={styles.modalOptTxt}>{t.label}</Text>
                    {selectedType === t.k && (
                      <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                    )}
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 124, height: 32 },
  heading: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.muted, marginTop: 2, marginBottom: 12 },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
    marginBottom: 12,
  },
  summaryCol: { flex: 1 },
  stripDivider: { width: 1, height: 28, backgroundColor: COLORS.border },
  sumLabel: { fontSize: 10, color: COLORS.muted, fontWeight: '600' },
  sumValRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  sumVal: { fontSize: 12, color: COLORS.text, fontWeight: '800', flexShrink: 1 },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sortText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  countText: { fontSize: 12, color: COLORS.muted, fontWeight: '700' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  cardHighlight: { borderColor: COLORS.secondary, borderWidth: 1.5 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  recPill: {
    backgroundColor: COLORS.secondary,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  recText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  availPill: {
    backgroundColor: '#D8F5F0',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  availText: { color: '#0878C9', fontSize: 10, fontWeight: '800' },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: {
    width: 66,
    height: 66,
    borderRadius: 14,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  metaText: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  priceVal: { fontSize: 18, fontWeight: '900', color: COLORS.secondary },
  incl: { fontSize: 10, color: COLORS.muted },
  bookBtn: {
    backgroundColor: COLORS.secondary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  bookBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  modalOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    borderRadius: 8,
  },
  modalOptActive: { backgroundColor: '#D8F5F0' },
  modalOptTxt: { fontSize: 13, fontWeight: '700', color: COLORS.text },
});
