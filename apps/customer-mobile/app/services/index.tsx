import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { customerHttpClient } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export const SERVICE_CATEGORIES = [
  {
    id: 'water-tanker',
    name: 'Water Tanker',
    icon: 'water-outline' as const,
    color: '#0878C9',
    bg: '#E0F2FE',
    subcategories: [
      { title: 'Instant Water Tanker', desc: '3000L, 6000L & 10000L fast delivery', route: '/booking/new?type=INSTANT' },
      { title: 'Scheduled Tanker', desc: 'Book for a preferred date & time slot', route: '/booking/new?type=SCHEDULED' },
      { title: 'Corporate & Society Bulk', desc: 'Daily, weekly & monthly supply contracts', route: '/b2b' },
    ],
  },
  {
    id: 'tank-cleaning',
    name: 'Tank Cleaning',
    icon: 'sparkles-outline' as const,
    color: '#009F9A',
    bg: '#D8F5F0',
    subcategories: [
      { title: 'Home Overhead / Underground', desc: 'Mechanized 6-stage disinfection & sludge removal', route: '/b2b' },
      { title: 'Society & Apartment Tanks', desc: 'RCC & Sump deep cleaning with hygiene report', route: '/b2b' },
      { title: 'Hospital & Hotel Tanks', desc: 'Certified commercial tank sanitization & AMC', route: '/b2b' },
    ],
  },
  {
    id: 'ro-service',
    name: 'RO Service & AMC',
    icon: 'funnel-outline' as const,
    color: '#2563EB',
    bg: '#EEF2FF',
    subcategories: [
      { title: 'RO General Service & Filter Change', desc: 'Sediment, carbon & membrane replacement', route: '/b2b' },
      { title: 'New RO Installation / Repair', desc: 'Domestic & commercial RO setup & leakage fix', route: '/b2b' },
      { title: 'RO Annual Maintenance (AMC)', desc: 'Scheduled preventive servicing plans', route: '/subscriptions' },
    ],
  },
  {
    id: 'pump-plumbing',
    name: 'Pump & Plumbing',
    icon: 'construct-outline' as const,
    color: '#D97706',
    bg: '#FEF3C7',
    subcategories: [
      { title: 'Water Motor & Pump Repair', desc: 'Submersible, booster & pressure pump service', route: '/b2b' },
      { title: 'Pipeline & Tank Leakage', desc: 'Emergency plumbing & tank connection repair', route: '/b2b' },
    ],
  },
  {
    id: 'cook-cleaning',
    name: 'Cook & Cleaning',
    icon: 'restaurant-outline' as const,
    color: '#7C3AED',
    bg: '#F3E8FF',
    subcategories: [
      { title: 'Home & Hostel Cook', desc: 'Daily, part-time & trial meal cooks', route: '/b2b' },
      { title: 'Deep Kitchen & Home Cleaning', desc: 'Bathroom, kitchen, move-in & office cleaning', route: '/b2b' },
    ],
  },
];

export default function ServicesCatalogScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const [selectedId, setSelectedId] = useState<string>(
    typeof params.category === 'string' && params.category ? params.category : 'all'
  );

  const { data: apiCategories, isLoading } = useQuery({
    queryKey: ['service-categories'],
    queryFn: async () => {
      const res = await customerHttpClient.get<
        Array<{
          slug: string;
          name: string;
          icon: string;
          color: string;
          bg: string;
          subcategories: Array<{
            slug: string;
            title: string;
            description: string;
            startingPriceMinor: number;
            durationLabel?: string;
            routeHint?: string;
          }>;
        }>
      >('/services/categories');
      return res.data.map((c) => ({
        id: c.slug,
        name: c.name,
        icon: (c.icon || 'water-outline') as keyof typeof Ionicons.glyphMap,
        color: c.color || '#0878C9',
        bg: c.bg || '#E0F2FE',
        subcategories: c.subcategories.map((s) => ({
          title: s.title,
          desc: s.startingPriceMinor
            ? `${s.description} · From ₹${Math.round(s.startingPriceMinor / 100)}`
            : s.description,
          route:
            c.slug === 'water-tanker'
              ? s.routeHint || '/booking/new?type=INSTANT'
              : `/services/book?category=${encodeURIComponent(c.slug)}&subcategory=${encodeURIComponent(s.slug)}&title=${encodeURIComponent(s.title)}&price=${s.startingPriceMinor || 0}`,
        })),
      }));
    },
  });

  const categories = apiCategories && apiCategories.length > 0 ? apiCategories : SERVICE_CATEGORIES;

  const visibleCategories =
    selectedId === 'all'
      ? categories
      : categories.filter((c) => c.id === selectedId);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>All TankerSeva Services</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={{ maxHeight: 54 }}
      >
        <Pressable
          style={[styles.chip, selectedId === 'all' && styles.chipActive]}
          onPress={() => setSelectedId('all')}
        >
          <Text style={[styles.chipText, selectedId === 'all' && styles.chipTextActive]}>
            All Services
          </Text>
        </Pressable>
        {categories.map((cat) => (
          <Pressable
            key={cat.id}
            style={[styles.chip, selectedId === cat.id && styles.chipActive]}
            onPress={() => setSelectedId(cat.id)}
          >
            <Text style={[styles.chipText, selectedId === cat.id && styles.chipTextActive]}>
              {cat.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading && (
          <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 12 }} />
        )}
        {visibleCategories.map((cat) => (
          <View key={cat.id} style={styles.section}>
            <View style={styles.sectionHead}>
              <View style={[styles.catIconWrap, { backgroundColor: cat.bg }]}>
                <Ionicons name={cat.icon} size={20} color={cat.color} />
              </View>
              <Text style={styles.sectionTitle}>{cat.name}</Text>
            </View>

            {cat.subcategories.map((sub) => (
              <Pressable
                key={sub.title}
                style={styles.subCard}
                onPress={() => router.push(sub.route as never)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.subTitle}>{sub.title}</Text>
                  <Text style={styles.subDesc}>{sub.desc}</Text>
                </View>
                <View style={styles.bookPill}>
                  <Text style={styles.bookPillText}>Book →</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy },
  chipRow: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.navy },
  chipTextActive: { color: COLORS.surface },
  content: { padding: 16, gap: 18, paddingBottom: 32 },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy },
  subCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  subTitle: { fontSize: 14, fontWeight: '700', color: COLORS.navy },
  subDesc: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  bookPill: {
    backgroundColor: COLORS.sand,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  bookPillText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
});
