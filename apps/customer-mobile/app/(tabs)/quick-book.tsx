import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BOOKING_TYPES, type BookingType } from '@tankerseva/shared-constants';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

const FALLBACK_SIZES = [
  { label: 'Compact', sub: '3,000 L', liters: 3000 },
  { label: 'Medium', sub: '6,000 L · Half/Full', liters: 6000 },
  { label: 'Large', sub: '10,000 L · Half/Full', liters: 10000 },
] as const;

export default function QuickBookTabScreen() {
  const router = useRouter();
  const [cityIndex, setCityIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<number>(6000);
  const [bookingType, setBookingType] = useState<BookingType>(BOOKING_TYPES.INSTANT);

  const { data: citiesRes } = useQuery({
    queryKey: ['mobile-public-cities'],
    queryFn: () => customerApi.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];
  const activeCity = cities[cityIndex % Math.max(1, cities.length)];

  const { data: catalogRes } = useQuery({
    queryKey: ['mobile-quick-catalog', activeCity?.id],
    queryFn: () => customerApi.pricing.getCatalog(activeCity?.id ? { cityId: activeCity.id } : undefined),
  });
  const SIZES =
    (catalogRes?.data?.tankers?.length ?? 0) > 0
      ? catalogRes!.data.tankers.map((t) => ({
          label: `${t.capacityLiters / 1000} KL`,
          sub: `${t.capacityLiters.toLocaleString('en-IN')} L${t.supportsHalfTanker ? ' · Half/Full' : ''}`,
          liters: t.capacityLiters,
        }))
      : FALLBACK_SIZES;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <View style={styles.topHeader}>
          <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.headerSub}>Search &amp; Book Water Tanker</Text>
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>Search Tanker{'\n'}Near You</Text>
          <Text style={styles.heroSub}>
            Find available verified water tankers and book instantly.
          </Text>
        </View>

        <Text style={styles.label}>Delivery Location</Text>
        <Pressable
          style={styles.locCard}
          onPress={() => {
            if (cities.length > 1) setCityIndex((i) => (i + 1) % cities.length);
          }}
        >
          <Ionicons name="location" size={20} color={COLORS.secondary} />
          <Text style={styles.locText}>
            {activeCity ? `${activeCity.name}, ${activeCity.state}` : 'Select City'}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </Pressable>

        <Text style={styles.label}>Tanker Size</Text>
        <View style={styles.sizeGrid}>
          {SIZES.map((s) => {
            const active = selectedSize === s.liters;
            return (
              <Pressable
                key={s.liters}
                onPress={() => setSelectedSize(s.liters)}
                style={[styles.sizeCard, active && styles.sizeCardActive]}
              >
                <Ionicons
                  name="bus-outline"
                  size={20}
                  color={active ? '#FFFFFF' : COLORS.primary}
                />
                <Text style={[styles.sizeTitle, active && { color: '#FFFFFF' }]}>{s.label}</Text>
                <Text style={[styles.sizeSub, active && { color: COLORS.sand }]}>{s.sub}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Delivery Type</Text>
        <View style={styles.typeRow}>
          <Pressable
            onPress={() => setBookingType(BOOKING_TYPES.INSTANT)}
            style={[styles.typeCard, bookingType === BOOKING_TYPES.INSTANT && styles.typeCardActive]}
          >
            <Ionicons name="flash" size={20} color={COLORS.secondary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.typeTitle}>Instant Booking</Text>
              <Text style={styles.typeSub}>(ASAP)</Text>
            </View>
          </Pressable>

          <Pressable
            onPress={() => setBookingType(BOOKING_TYPES.SCHEDULED)}
            style={[
              styles.typeCard,
              bookingType === BOOKING_TYPES.SCHEDULED && styles.typeCardActive,
            ]}
          >
            <Ionicons name="calendar-outline" size={20} color={COLORS.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.typeTitle}>Schedule Booking</Text>
              <Text style={styles.typeSub}>(Choose date &amp; time)</Text>
            </View>
          </Pressable>
        </View>

        <Pressable
          style={styles.searchBtn}
          onPress={() =>
            bookingType === BOOKING_TYPES.INSTANT
              ? router.push(`/booking/available?capacity=${selectedSize}`)
              : router.push(`/booking/new?type=${bookingType}&capacity=${selectedSize}`)
          }
        >
          <Ionicons name="search" size={18} color="#FFFFFF" />
          <Text style={styles.searchBtnText}>Search &amp; Book Tanker</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  page: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32 },
  topHeader: { alignItems: 'center', marginBottom: 14 },
  logo: { width: 130, height: 34 },
  headerSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  heroCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', lineHeight: 27 },
  heroSub: { fontSize: 13, color: COLORS.sand, marginTop: 6 },
  label: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 8, marginTop: 6 },
  locCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  locText: { flex: 1, fontSize: 14, fontWeight: '800', color: COLORS.text },
  sizeGrid: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  sizeCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sizeCardActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  sizeTitle: { fontSize: 12, fontWeight: '800', color: COLORS.text, marginTop: 5 },
  sizeSub: { fontSize: 10, color: COLORS.muted, marginTop: 2 },
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  typeCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  typeCardActive: { borderColor: COLORS.secondary, borderWidth: 2 },
  typeTitle: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  typeSub: { fontSize: 10, color: COLORS.muted },
  searchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.secondary,
    borderRadius: 999,
    paddingVertical: 15,
  },
  searchBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
