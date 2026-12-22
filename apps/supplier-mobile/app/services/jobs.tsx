import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supplierHttpClient } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

interface CategoryItem {
  slug: string;
  name: string;
}

interface ServiceJobItem {
  _id: string;
  categorySlug: string;
  serviceTitle: string;
  address: string;
  contactPhone: string;
  preferredDate: string;
  preferredSlot: string;
  estimatedPriceMinor: number;
  status: 'PENDING' | 'ASSIGNED' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
}

export default function ProviderServiceJobsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const { data: categories = [] } = useQuery({
    queryKey: ['provider-service-categories'],
    queryFn: async () => (await supplierHttpClient.get<CategoryItem[]>('/services/categories')).data,
  });

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['provider-service-jobs'],
    queryFn: async () => (await supplierHttpClient.get<ServiceJobItem[]>('/services/provider/jobs')).data,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' }) =>
      supplierHttpClient.patch(`/services/provider/jobs/${id}/status`, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['provider-service-jobs'] });
    },
    onError: (err: unknown) => {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Unable to update job status');
    },
  });

  const filteredJobs =
    selectedCategory === 'all' ? jobs : jobs.filter((j) => j.categorySlug === selectedCategory);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Service Jobs</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={{ maxHeight: 54 }}
      >
        <Pressable
          style={[styles.chip, selectedCategory === 'all' && styles.chipActive]}
          onPress={() => setSelectedCategory('all')}
        >
          <Text style={[styles.chipText, selectedCategory === 'all' && styles.chipTextActive]}>
            All Services
          </Text>
        </Pressable>
        {categories.map((cat) => (
          <Pressable
            key={cat.slug}
            style={[styles.chip, selectedCategory === cat.slug && styles.chipActive]}
            onPress={() => setSelectedCategory(cat.slug)}
          >
            <Text style={[styles.chipText, selectedCategory === cat.slug && styles.chipTextActive]}>
              {cat.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <ActivityIndicator size="small" color={COLORS.primary} style={{ marginTop: 20 }} />
        ) : filteredJobs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Service Jobs Available</Text>
            <Text style={styles.emptySub}>
              New Tank Cleaning, RO Service, Pump &amp; Plumbing, and Cook/Cleaning requests will appear here.
            </Text>
          </View>
        ) : (
          filteredJobs.map((job) => (
            <View key={job._id} style={styles.jobCard}>
              <View style={styles.jobTop}>
                <Text style={styles.jobTitle}>{job.serviceTitle}</Text>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{job.status}</Text>
                </View>
              </View>
              <Text style={styles.jobMeta}>{job.address}</Text>
              <Text style={styles.jobMeta}>
                {job.preferredDate} · {job.preferredSlot} · {job.contactPhone}
              </Text>
              {job.estimatedPriceMinor > 0 ? (
                <Text style={styles.jobPrice}>
                  Est. ₹{Math.round(job.estimatedPriceMinor / 100)}
                </Text>
              ) : null}

              <View style={styles.actionRow}>
                {(job.status === 'PENDING' || job.status === 'ASSIGNED') && (
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() => statusMutation.mutate({ id: job._id, status: 'ACCEPTED' })}
                  >
                    <Text style={styles.primaryBtnText}>Accept Job</Text>
                  </Pressable>
                )}
                {job.status === 'ACCEPTED' && (
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() => statusMutation.mutate({ id: job._id, status: 'IN_PROGRESS' })}
                  >
                    <Text style={styles.primaryBtnText}>Start Job</Text>
                  </Pressable>
                )}
                {job.status === 'IN_PROGRESS' && (
                  <Pressable
                    style={[styles.primaryBtn, { backgroundColor: COLORS.teal }]}
                    onPress={() => statusMutation.mutate({ id: job._id, status: 'COMPLETED' })}
                  >
                    <Text style={styles.primaryBtnText}>Complete Job</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))
        )}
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
    paddingVertical: 14,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backText: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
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
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  emptySub: { fontSize: 12, color: COLORS.muted, textAlign: 'center', marginTop: 6 },
  jobCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  jobTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  jobTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.navy },
  statusPill: {
    backgroundColor: COLORS.sand,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  jobMeta: { fontSize: 12, color: COLORS.muted },
  jobPrice: { fontSize: 14, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  primaryBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.surface, fontSize: 13, fontWeight: '700' },
});
