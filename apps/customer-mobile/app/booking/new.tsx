import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  BOOKING_TYPES,
  TANKER_CAPACITIES,
  WATER_CATEGORIES,
  type BookingType,
  type WaterCategory,
} from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function NewMobileBookingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string; category?: string }>();
  const user = useCustomerAuthStore((s) => s.user);

  const [bookingType, setBookingType] = useState<BookingType>(
    params.type === 'SCHEDULED' ? BOOKING_TYPES.SCHEDULED : BOOKING_TYPES.INSTANT
  );
  const [waterCategory, setWaterCategory] = useState<WaterCategory>(
    (params.category as WaterCategory) || WATER_CATEGORIES.DRINKING
  );
  const [drinkingCapacity, setDrinkingCapacity] = useState(5000);
  const [nonDrinkingCapacity, setNonDrinkingCapacity] = useState(10000);
  const [cityId, setCityId] = useState('');
  const [scheduledDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [slotCode, setSlotCode] = useState('');
  const [houseOrFlat, setHouseOrFlat] = useState('');
  const [instructions, setInstructions] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['mobile-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) setCityId(cities[0].id);
  }, [cities, cityId]);

  const { data: slotsRes } = useQuery({
    queryKey: ['mobile-slots', cityId, scheduledDate],
    queryFn: () => customerApi.cities.getSlots(cityId, scheduledDate),
    enabled: Boolean(cityId && bookingType === BOOKING_TYPES.SCHEDULED),
  });
  const slots = slotsRes?.data ?? [];

  const activeCity = cities.find((c) => c.id === cityId);
  const coordinates = activeCity?.center.coordinates ?? [75.7873, 26.9124];

  const items =
    waterCategory === WATER_CATEGORIES.BOTH
      ? [
          { waterCategory: 'DRINKING' as const, capacityLiters: drinkingCapacity },
          { waterCategory: 'NON_DRINKING' as const, capacityLiters: nonDrinkingCapacity },
        ]
      : [
          {
            waterCategory: waterCategory as 'DRINKING' | 'NON_DRINKING',
            capacityLiters: waterCategory === 'DRINKING' ? drinkingCapacity : nonDrinkingCapacity,
          },
        ];

  const { data: quoteRes } = useQuery({
    queryKey: ['mobile-quote', cityId, bookingType, waterCategory, drinkingCapacity, nonDrinkingCapacity],
    queryFn: () =>
      customerApi.pricing.calculateQuote({
        cityId,
        bookingType,
        waterCategory,
        items,
        deliveryLocation: { type: 'Point', coordinates },
      }),
    enabled: Boolean(cityId),
  });

  const quote = quoteRes?.data;

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!houseOrFlat.trim()) throw new Error('Enter delivery address');
      if (bookingType === 'SCHEDULED' && !slotCode) throw new Error('Select a time slot');

      const res = await customerApi.bookings.create({
        cityId,
        bookingType,
        waterCategory,
        items,
        scheduledDate: bookingType === 'SCHEDULED' ? scheduledDate : undefined,
        scheduledSlotCode: bookingType === 'SCHEDULED' ? slotCode : undefined,
        deliveryAddress: {
          label: 'Mobile Delivery',
          houseOrFlat: houseOrFlat.trim(),
          cityId,
          location: { type: 'Point', coordinates },
          contactName: user?.name ?? 'Customer',
          contactMobile: user?.mobile ?? '+919800000001',
          deliveryInstructions: instructions.trim() || undefined,
        },
      });
      await customerApi.payments.createOrder(
        { bookingId: res.data.id, purpose: 'ADVANCE' },
        `mob-adv-${res.data.id}`
      );
      return res.data;
    },
    onSuccess: (booking) => {
      router.replace(`/booking/${booking.id}`);
    },
    onError: (err) => {
      Alert.alert('Booking Error', (err as Error).message);
    },
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.title}>New Tanker Booking</Text>

      <ScreenCard>
        <Text style={styles.label}>Delivery Mode</Text>
        <View style={styles.row}>
          {(['INSTANT', 'SCHEDULED'] as const).map((m) => (
            <Pressable
              key={m}
              onPress={() => setBookingType(m)}
              style={[styles.chip, bookingType === m && styles.chipActive]}
            >
              <Text style={[styles.chipText, bookingType === m && styles.chipTextActive]}>{m}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Water Category</Text>
        <View style={styles.row}>
          {(['DRINKING', 'NON_DRINKING', 'BOTH'] as const).map((c) => (
            <Pressable
              key={c}
              onPress={() => setWaterCategory(c)}
              style={[styles.chip, waterCategory === c && styles.chipActive]}
            >
              <Text style={[styles.chipText, waterCategory === c && styles.chipTextActive]}>{c}</Text>
            </Pressable>
          ))}
        </View>

        {(waterCategory === 'DRINKING' || waterCategory === 'BOTH') && (
          <>
            <Text style={styles.label}>Drinking Tanker Capacity</Text>
            <View style={styles.wrapRow}>
              {TANKER_CAPACITIES.map((cap) => (
                <Pressable
                  key={`d-${cap.liters}`}
                  onPress={() => setDrinkingCapacity(cap.liters)}
                  style={[styles.capChip, drinkingCapacity === cap.liters && styles.chipActive]}
                >
                  <Text style={[styles.chipText, drinkingCapacity === cap.liters && styles.chipTextActive]}>
                    {cap.liters}L
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {(waterCategory === 'NON_DRINKING' || waterCategory === 'BOTH') && (
          <>
            <Text style={styles.label}>Non-Drinking Tanker Capacity</Text>
            <View style={styles.wrapRow}>
              {TANKER_CAPACITIES.map((cap) => (
                <Pressable
                  key={`nd-${cap.liters}`}
                  onPress={() => setNonDrinkingCapacity(cap.liters)}
                  style={[styles.capChip, nonDrinkingCapacity === cap.liters && styles.chipActive]}
                >
                  <Text style={[styles.chipText, nonDrinkingCapacity === cap.liters && styles.chipTextActive]}>
                    {cap.liters}L
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScreenCard>

      {bookingType === 'SCHEDULED' && (
        <ScreenCard>
          <Text style={styles.label}>Available Time Slots ({scheduledDate})</Text>
          <View style={styles.wrapRow}>
            {slots.map((s) => (
              <Pressable
                key={s.code}
                disabled={!s.available}
                onPress={() => setSlotCode(s.code)}
                style={[styles.capChip, slotCode === s.code && styles.chipActive]}
              >
                <Text style={[styles.chipText, slotCode === s.code && styles.chipTextActive]}>
                  {s.label} ({s.remainingCapacity})
                </Text>
              </Pressable>
            ))}
          </View>
        </ScreenCard>
      )}

      <ScreenCard>
        <Text style={styles.label}>City</Text>
        <View style={styles.wrapRow}>
          {cities.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setCityId(c.id)}
              style={[styles.capChip, cityId === c.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, cityId === c.id && styles.chipTextActive]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Delivery Address *</Text>
        <TextInput
          value={houseOrFlat}
          onChangeText={setHouseOrFlat}
          placeholder="House / Flat / Society"
          style={styles.input}
        />
        <TextInput
          value={instructions}
          onChangeText={setInstructions}
          placeholder="Parking / gate instructions"
          style={styles.input}
        />
      </ScreenCard>

      {quote && (
        <ScreenCard>
          <Text style={styles.label}>Price Breakdown</Text>
          <Text style={styles.priceLine}>Total: {formatCurrencyMinor(quote.totalMinor)}</Text>
          <Text style={styles.advLine}>
            Advance ({quote.items[0]?.breakdown.advancePercent}%): {formatCurrencyMinor(quote.advanceAmountMinor)}
          </Text>
          <Text style={styles.muted}>Remaining on Delivery: {formatCurrencyMinor(quote.remainingAmountMinor)}</Text>
        </ScreenCard>
      )}

      <PrimaryButton
        label={createMutation.isPending ? 'Creating Booking...' : 'Confirm & Create Booking'}
        onPress={() => createMutation.mutate()}
        disabled={createMutation.isPending || !quote}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginBottom: 12, marginTop: 28 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8, marginTop: 6 },
  row: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  capChip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, marginBottom: 10, backgroundColor: '#FFF' },
  priceLine: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  advLine: { fontSize: 14, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  muted: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
});
