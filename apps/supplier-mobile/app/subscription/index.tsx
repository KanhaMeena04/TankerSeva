import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiClientError } from '@tankerseva/api-client';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { ActionButton, ScreenHeader, StatusPill } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { COLORS, RADIUS, SHADOWS, SPACING, TYPE } from '../../src/theme/theme';

type BillingCycle = 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

const BENEFITS = [
  { icon: 'flash-outline' as const, label: 'More\nBookings' },
  { icon: 'trending-up-outline' as const, label: 'Higher\nVisibility' },
  { icon: 'layers-outline' as const, label: 'Fleet\nManagement' },
  { icon: 'ribbon-outline' as const, label: 'Priority\nSupport' },
];

export default function SubscriptionPlansScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [cycle, setCycle] = useState<BillingCycle>('MONTHLY');

  const { data: plansRes, isLoading } = useQuery({
    queryKey: ['sup-sub-plans'],
    queryFn: () => supplierApi.suppliers.listSubscriptionPlans(),
  });

  const { data: dashRes } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });

  const subscribeMutation = useMutation({
    mutationFn: (planId: string) => supplierApi.suppliers.subscribe(planId),
    onSuccess: () => {
      Alert.alert('Plan Activated', 'Your Partner Subscription plan is now active.');
      void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
    },
    onError: (err) =>
      Alert.alert(
        'Activation Failed',
        err instanceof ApiClientError ? err.message : 'Could not activate plan right now.'
      ),
  });

  const activeSub = dashRes?.data.subscription;
  const allPlans = plansRes?.data ?? [];

  const filteredPlans = useMemo(() => {
    const matching = allPlans.filter((p) => (p.duration || 'MONTHLY').toUpperCase() === cycle);
    return matching.length > 0 ? matching : allPlans;
  }, [allPlans, cycle]);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScreenHeader
        title="Partner Subscription Plan"
        subtitle="More bookings, lower commission & priority dispatch"
        onBack={() => router.back()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Upgrade Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroGlow} />
          <View style={styles.heroTextCol}>
            <Text style={styles.heroTitle}>
              Upgrade Your{'\n'}
              <Text style={{ color: COLORS.aqua }}>Partner Plan</Text>
            </Text>
            <Text style={styles.heroSub}>
              Unlock zero-commission quotas, higher visibility and advanced fleet tools.
            </Text>
          </View>
          <Image
            source={require('../../assets/tanker.png')}
            style={styles.heroTanker}
            resizeMode="contain"
          />
        </View>

        {/* 4 Benefit Tiles */}
        <View style={styles.benefitsStrip}>
          {BENEFITS.map((b) => (
            <View key={b.label} style={styles.benefitTile}>
              <View style={styles.benefitIconWrap}>
                <Ionicons name={b.icon} size={19} color={COLORS.primary} />
              </View>
              <Text style={styles.benefitLabel}>{b.label}</Text>
            </View>
          ))}
        </View>

        {/* Active Plan Banner */}
        {activeSub && (
          <View style={styles.activeBanner}>
            <View style={styles.activeTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.activeOverline}>ACTIVE SUBSCRIPTION</Text>
                <Text style={styles.activeName}>{activeSub.planSnapshotName}</Text>
              </View>
              <StatusPill label={activeSub.status.replace('_', ' ')} tone="success" />
            </View>
            <View style={styles.activeMetaRow}>
              <Text style={styles.activeMeta}>
                Zero-Comm Quota: {activeSub.zeroCommissionQuotaUsed} /{' '}
                {activeSub.zeroCommissionQuotaTotal}
              </Text>
              <Text style={styles.activeMeta}>
                Expires: {new Date(activeSub.expiresAt).toLocaleDateString('en-IN')}
              </Text>
            </View>
          </View>
        )}

        {/* Billing Cycle Toggle */}
        <View style={styles.cycleTrack}>
          {(
            [
              { key: 'MONTHLY', label: 'Monthly' },
              { key: 'QUARTERLY', label: 'Quarterly', badge: 'Save 10%' },
              { key: 'YEARLY', label: 'Yearly', badge: 'Save 20%' },
            ] as Array<{ key: BillingCycle; label: string; badge?: string }>
          ).map((item) => {
            const active = cycle === item.key;
            return (
              <Pressable
                key={item.key}
                style={[styles.cycleBtn, active && styles.cycleBtnActive]}
                onPress={() => setCycle(item.key)}
              >
                <Text style={[styles.cycleText, active && { color: COLORS.surface }]}>
                  {item.label}
                </Text>
                {item.badge ? (
                  <View style={[styles.savePill, active && styles.savePillActive]}>
                    <Text style={[styles.saveText, active && { color: COLORS.surface }]}>
                      {item.badge}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {/* Plans List */}
        {isLoading ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator color={COLORS.primary} />
            <Text style={styles.emptySub}>Loading plans...</Text>
          </View>
        ) : filteredPlans.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="ribbon-outline" size={34} color={COLORS.primary} />
            <Text style={styles.emptyTitle}>No subscription plans published yet</Text>
            <Text style={styles.emptySub}>
              Once Admin publishes plans for your city, they will appear here.
            </Text>
          </View>
        ) : (
          filteredPlans.map((plan, idx) => {
            const isCurrent = activeSub?.planId === plan.id;
            const isPopular = idx === 1 || plan.code?.toUpperCase().includes('GROWTH');
            const iconName = isPopular
              ? 'trending-up'
              : idx >= 2
                ? 'diamond-stone'
                : 'water-outline';

            return (
              <View
                key={plan.id}
                style={[
                  styles.planCard,
                  isPopular && styles.planCardPopular,
                  isCurrent && { borderColor: COLORS.teal },
                ]}
              >
                {isPopular && (
                  <View style={styles.popularBadge}>
                    <Ionicons name="star" size={11} color={COLORS.surface} />
                    <Text style={styles.popularText}>Most Popular</Text>
                  </View>
                )}

                <View style={styles.planTopRow}>
                  <View style={styles.planIconWrap}>
                    <MaterialCommunityIcons name={iconName} size={24} color={COLORS.primary} />
                  </View>

                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.planName}>{plan.name}</Text>
                    <Text style={styles.planDesc} numberOfLines={2}>
                      {plan.description ||
                        `Commission ${plan.commissionPercent}% · ${plan.zeroCommissionQuota} zero-commission bookings`}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.planPrice}>{formatCurrencyMinor(plan.priceMinor)}</Text>
                    <Text style={styles.planDuration}>/{plan.duration.toLowerCase()}</Text>
                  </View>
                </View>

                <View style={styles.benefitsList}>
                  {plan.benefits.map((b, i) => (
                    <View key={i} style={styles.benefitRow}>
                      <Ionicons name="checkmark-circle" size={17} color={COLORS.teal} />
                      <Text style={styles.benefitItemText}>{b}</Text>
                    </View>
                  ))}
                  {plan.benefits.length === 0 && (
                    <>
                      <View style={styles.benefitRow}>
                        <Ionicons name="checkmark-circle" size={17} color={COLORS.teal} />
                        <Text style={styles.benefitItemText}>
                          {plan.commissionPercent}% platform commission
                        </Text>
                      </View>
                      <View style={styles.benefitRow}>
                        <Ionicons name="checkmark-circle" size={17} color={COLORS.teal} />
                        <Text style={styles.benefitItemText}>
                          {plan.zeroCommissionQuota} zero-commission bookings
                        </Text>
                      </View>
                    </>
                  )}
                </View>

                <ActionButton
                  label={
                    isCurrent
                      ? 'Current Active Plan'
                      : subscribeMutation.isPending
                        ? 'Activating...'
                        : 'Upgrade Now'
                  }
                  disabled={isCurrent || subscribeMutation.isPending}
                  variant={isCurrent ? 'outline' : isPopular ? 'primary' : 'secondary'}
                  onPress={() => subscribeMutation.mutate(plan.id)}
                />
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl + 8, gap: SPACING.lg },

  heroCard: {
    backgroundColor: COLORS.navy,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    ...SHADOWS.elevated,
  },
  heroGlow: {
    position: 'absolute',
    top: -30,
    right: -20,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(8, 120, 201, 0.32)',
  },
  heroTextCol: { flex: 1, gap: 6, paddingRight: 8 },
  heroTitle: { ...TYPE.h2, color: COLORS.surface, fontSize: 21, lineHeight: 27 },
  heroSub: { ...TYPE.caption, color: COLORS.sand, lineHeight: 17 },
  heroTanker: { width: 100, height: 74 },

  benefitsStrip: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xs,
    ...SHADOWS.card,
  },
  benefitTile: { flex: 1, alignItems: 'center', gap: 6 },
  benefitIconWrap: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitLabel: {
    ...TYPE.caption,
    fontSize: 10.5,
    lineHeight: 13.5,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },

  activeBanner: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: COLORS.teal,
    padding: SPACING.lg,
    gap: 10,
    ...SHADOWS.card,
  },
  activeTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  activeOverline: { ...TYPE.overline, color: COLORS.teal, fontSize: 10 },
  activeName: { ...TYPE.h3, marginTop: 2 },
  activeMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  activeMeta: { ...TYPE.caption, color: COLORS.text, fontWeight: '600' },

  cycleTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
    ...SHADOWS.card,
  },
  cycleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  cycleBtnActive: { backgroundColor: COLORS.primary },
  cycleText: { ...TYPE.label, fontSize: 12 },
  savePill: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
  },
  savePillActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  saveText: { fontSize: 9.5, fontWeight: '800', color: COLORS.teal },

  planCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md + 2,
    position: 'relative',
    ...SHADOWS.card,
  },
  planCardPopular: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    ...SHADOWS.elevated,
  },
  popularBadge: {
    position: 'absolute',
    top: -11,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  popularText: { fontSize: 10, fontWeight: '800', color: COLORS.surface, letterSpacing: 0.3 },
  planTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 4 },
  planIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planName: { ...TYPE.h3 },
  planDesc: { ...TYPE.caption, lineHeight: 16 },
  planPrice: { ...TYPE.kpiMd, fontSize: 20, color: COLORS.navy },
  planDuration: { ...TYPE.caption, fontSize: 11 },

  benefitsList: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 8,
  },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  benefitItemText: { ...TYPE.bodyStrong, fontSize: 13, flex: 1 },

  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  emptyTitle: { ...TYPE.title, textAlign: 'center' },
  emptySub: { ...TYPE.caption, textAlign: 'center' },
});
