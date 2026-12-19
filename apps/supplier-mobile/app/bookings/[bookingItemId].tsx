import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ApiClientError } from '@tankerseva/api-client';
import { supplierApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';
import {
  formatDateTime,
  formatInrCompact,
  normalizeBookingItem,
  type SupplierBookingItemRecord,
} from '../../src/utils/bookingUi';

interface TimelineEntry {
  key: string;
  title: string;
  subtitle: string;
  detail: string;
  state: 'done' | 'current' | 'pending' | 'cancelled';
}

export default function BookingDetailsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { bookingItemId } = useLocalSearchParams<{ bookingItemId: string }>();
  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);

  const { data: itemsRes, isLoading } = useQuery({
    queryKey: ['sup-items'],
    queryFn: () => supplierApi.suppliers.listSupplierBookings(),
  });

  const { data: tankersRes } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });

  const { data: driversRes } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });

  const assignDriverMutation = useMutation({
    mutationFn: (driverId: string) =>
      supplierApi.suppliers.assignDriver(String(bookingItemId), driverId),
    onSuccess: () => {
      setDriverModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
      Alert.alert('Driver Updated', 'Driver assignment has been updated.');
    },
    onError: (err) =>
      Alert.alert(
        'Cannot Assign Driver',
        err instanceof ApiClientError ? err.message : 'Failed to assign driver'
      ),
  });

  const rawItems = (itemsRes?.data as SupplierBookingItemRecord[]) ?? [];
  const tankers = tankersRes?.data ?? [];
  const drivers = driversRes?.data ?? [];

  const booking = useMemo(() => {
    const match = rawItems.find((i) => (i.id || i._id) === bookingItemId);
    if (!match) return null;
    return normalizeBookingItem(match, tankers, drivers);
  }, [rawItems, tankers, drivers, bookingItemId]);

  const handleCall = (phone?: string) => {
    if (!phone || phone === '—') return;
    const cleaned = phone.replace(/[^\d+]/g, '');
    void Linking.openURL(`tel:${cleaned}`).catch(() =>
      Alert.alert('Dialer Unavailable', phone)
    );
  };

  if (isLoading) {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={22} color={COLORS.surface} />
            </Pressable>
            <Text style={styles.headerTitle}>Booking Details</Text>
            <View style={{ width: 38 }} />
          </SafeAreaView>
        </View>
        <View style={styles.centerState}>
          <ActivityIndicator color={COLORS.primary} size="large" />
          <Text style={styles.centerText}>Loading booking details...</Text>
        </View>
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.root}>
        <StatusBar style="light" />
        <View style={styles.headerOuter}>
          <SafeAreaView edges={['top']} style={styles.headerInner}>
            <Pressable style={styles.backBtn} onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={22} color={COLORS.surface} />
            </Pressable>
            <Text style={styles.headerTitle}>Booking Details</Text>
            <View style={{ width: 38 }} />
          </SafeAreaView>
        </View>
        <View style={styles.centerState}>
          <MaterialCommunityIcons
            name="file-search-outline"
            size={44}
            color={COLORS.muted}
          />
          <Text style={styles.missingTitle}>Booking not found</Text>
          <Text style={styles.centerText}>
            This booking may have been updated or reassigned.
          </Text>
          <Pressable style={styles.backHomeBtn} onPress={() => router.back()}>
            <Text style={styles.backHomeText}>Back to Bookings</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const isCancelled = booking.bucket === 'CANCELLED' || booking.bucket === 'REJECTED';
  const isCompleted = booking.bucket === 'COMPLETED';
  const stepIndex = isCancelled ? 3 : isCompleted ? 2 : 1;

  const timeline: TimelineEntry[] = [
    {
      key: 'placed',
      title: 'Booking Placed',
      subtitle: formatDateTime(booking.createdAt, true),
      detail: 'By Customer',
      state: 'done',
    },
    {
      key: 'assigned',
      title: 'Tanker Assigned',
      subtitle: booking.tankerNumber !== 'Unassigned' ? booking.tankerNumber : 'Pending tanker',
      detail:
        booking.tankerNumber !== 'Unassigned'
          ? `${booking.tankerNumber}${booking.driverName !== 'Unassigned' ? ` / ${booking.driverName}` : ''}`
          : 'Awaiting assignment',
      state: booking.tankerNumber !== 'Unassigned' ? 'done' : 'current',
    },
    {
      key: 'route',
      title: isCancelled ? 'Trip Stopped' : booking.raw.status === 'ARRIVED' ? 'Reached Customer' : 'Tanker On Route',
      subtitle: booking.tripStartedAt
        ? formatDateTime(booking.tripStartedAt, true)
        : booking.raw.estimatedArrivalMinutes
          ? `ETA ~${booking.raw.estimatedArrivalMinutes} mins`
          : '—',
      detail: isCancelled
        ? booking.bucket === 'REJECTED'
          ? 'Reassigned / Escalated'
          : 'Cancelled before delivery'
        : isCompleted
          ? 'Arrived at destination'
          : booking.isOnRoute
            ? 'Driver en route to location'
            : 'Ready to start trip',
      state: isCancelled
        ? 'cancelled'
        : isCompleted
          ? 'done'
          : booking.isOnRoute
            ? 'current'
            : 'pending',
    },
    {
      key: 'delivery',
      title: isCancelled
        ? 'Booking Cancelled'
        : isCompleted
          ? 'Water Delivered'
          : 'Delivery Pending',
      subtitle:
        booking.deliveredAt || booking.completedAt
          ? formatDateTime(booking.deliveredAt || booking.completedAt, true)
          : '—',
      detail: isCancelled
        ? 'No delivery required'
        : isCompleted
          ? 'OTP verified & settled'
          : 'Waiting for delivery confirmation',
      state: isCancelled ? 'cancelled' : isCompleted ? 'done' : 'pending',
    },
  ];

  const pricing = booking.raw.pricing;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Top Curved Header */}
      <View style={styles.headerOuter}>
        <View style={styles.headerGlowLeft} />
        <View style={styles.headerGlowRight} />
        <SafeAreaView edges={['top']} style={styles.headerInner}>
          <Pressable
            accessibilityLabel="Back"
            style={styles.backBtn}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={22} color={COLORS.surface} />
          </Pressable>
          <Text style={styles.headerTitle}>Booking Details</Text>
          <Pressable
            accessibilityLabel="Invoice Summary"
            style={styles.backBtn}
            onPress={() => setInvoiceModalOpen(true)}
          >
            <Ionicons name="receipt-outline" size={20} color={COLORS.surface} />
          </Pressable>
        </SafeAreaView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Booking ID Banner Card */}
        <View style={styles.idCard}>
          <View style={styles.idIconWrap}>
            <MaterialCommunityIcons name="tanker-truck" size={28} color={COLORS.teal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.idLabel}>Booking ID</Text>
            <Text style={styles.idValue} numberOfLines={1}>
              {booking.bookingCode}
            </Text>
          </View>
          <View
            style={[
              styles.headerStatusPill,
              { backgroundColor: booking.statusBadgeBg },
            ]}
          >
            <View
              style={[
                styles.headerStatusDot,
                { backgroundColor: booking.statusDotColor },
              ]}
            />
            <Text
              style={[
                styles.headerStatusText,
                { color: booking.statusBadgeText },
              ]}
            >
              {booking.statusLabel}
            </Text>
          </View>
        </View>

        {/* Horizontal 4-Step Progress Stepper */}
        <View style={styles.stepperCard}>
          <View style={styles.stepperTrackRow}>
            {[
              {
                label: 'Booked',
                sub: booking.createdAt ? formatDateTime(booking.createdAt, true).split(',')[0] : '—',
                icon: 'checkmark' as const,
                isDone: true,
                isActive: false,
                isDanger: false,
              },
              {
                label: 'In Progress',
                sub: booking.isOnRoute ? 'On Route' : isCompleted ? 'Completed' : isCancelled ? 'Stopped' : 'Assigned',
                icon: 'tanker-truck' as const,
                isDone: isCompleted,
                isActive: stepIndex === 1,
                isDanger: false,
              },
              {
                label: 'Completed',
                sub: booking.deliveredAt
                  ? formatDateTime(booking.deliveredAt, true).split(',')[0]
                  : '—',
                icon: 'checkmark' as const,
                isDone: isCompleted,
                isActive: false,
                isDanger: false,
              },
              {
                label: 'Cancelled',
                sub: isCancelled ? booking.statusLabel : '—',
                icon: 'close' as const,
                isDone: false,
                isActive: false,
                isDanger: isCancelled,
              },
            ].map((step, i, arr) => {
              const circleBg = step.isDanger
                ? COLORS.danger
                : step.isDone
                  ? COLORS.teal
                  : step.isActive
                    ? COLORS.teal
                    : COLORS.background;
              const circleBorder = step.isDanger
                ? COLORS.danger
                : step.isDone
                  ? COLORS.teal
                  : step.isActive
                    ? COLORS.teal
                    : COLORS.border;
              const iconColor =
                step.isDone || step.isActive || step.isDanger ? COLORS.surface : '#64748B';

              return (
                <View key={step.label} style={styles.stepItem}>
                  {i > 0 && (
                    <View
                      style={[
                        styles.stepLineLeft,
                        {
                          backgroundColor:
                            i <= stepIndex && !isCancelled ? COLORS.teal : COLORS.border,
                        },
                      ]}
                    />
                  )}
                  {i < arr.length - 1 && (
                    <View
                      style={[
                        styles.stepLineRight,
                        {
                          backgroundColor:
                            i < stepIndex && !isCancelled ? COLORS.teal : COLORS.border,
                        },
                      ]}
                    />
                  )}

                  <View
                    style={[
                      styles.stepCircle,
                      { backgroundColor: circleBg, borderColor: circleBorder },
                    ]}
                  >
                    {step.icon === 'tanker-truck' ? (
                      <MaterialCommunityIcons
                        name="tanker-truck"
                        size={16}
                        color={iconColor}
                      />
                    ) : (
                      <Ionicons name={step.icon} size={15} color={iconColor} />
                    )}
                  </View>

                  <Text
                    style={[
                      styles.stepLabel,
                      (step.isActive || step.isDone) && { color: COLORS.navy, fontWeight: '800' },
                      step.isDanger && { color: COLORS.danger, fontWeight: '800' },
                    ]}
                    numberOfLines={1}
                  >
                    {step.label}
                  </Text>
                  <Text style={styles.stepSub} numberOfLines={1}>
                    {step.sub}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Booking Overview Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderStrip}>
            <Ionicons name="clipboard-outline" size={18} color={COLORS.teal} />
            <Text style={styles.sectionTitle}>Booking Overview</Text>
          </View>

          <View style={styles.overviewBody}>
            <InfoRow
              icon="person-outline"
              label="Customer Name"
              value={booking.customerName}
            />
            <InfoRow
              icon="call-outline"
              label="Mobile Number"
              value={booking.customerMobile}
              onPress={
                booking.customerMobile !== '—'
                  ? () => handleCall(booking.customerMobile)
                  : undefined
              }
              valueAccent
            />
            <InfoRow
              icon="location-outline"
              label="Delivery Address"
              value={booking.deliveryAddressLine}
            />
            <InfoRow
              icon="calendar-outline"
              label="Booking Date & Time"
              value={booking.dateTimeLabel}
            />
            <InfoRow
              icon="water-outline"
              label="Water Quantity"
              value={`${booking.capacityLabel} (${booking.variantLabel})`}
            />
            <InfoRow
              icon="cash-outline"
              label="Booking Amount"
              value={formatInrCompact(booking.totalMinor)}
              boldValue
            />

            <View style={styles.infoRow}>
              <View style={styles.infoLabelCol}>
                <Ionicons name="card-outline" size={16} color={COLORS.navy} />
                <Text style={styles.infoLabel}>Payment Status</Text>
              </View>
              <View
                style={[
                  styles.paymentPill,
                  {
                    backgroundColor: booking.paymentPaid
                      ? COLORS.sand
                      : isCancelled
                        ? COLORS.background
                        : COLORS.background,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.paymentPillText,
                    {
                      color: booking.paymentPaid
                        ? COLORS.teal
                        : isCancelled
                          ? COLORS.warning
                          : COLORS.primary,
                    },
                  ]}
                >
                  {booking.paymentStatusLabel}
                </Text>
              </View>
            </View>

            <View style={[styles.infoRow, { borderBottomWidth: 0, paddingBottom: 4 }]}>
              <View style={styles.infoLabelCol}>
                <Ionicons name="document-text-outline" size={16} color={COLORS.navy} />
                <Text style={styles.infoLabel}>Invoice</Text>
              </View>
              <Pressable
                style={styles.invoiceBtn}
                onPress={() => setInvoiceModalOpen(true)}
              >
                <Ionicons name="receipt-outline" size={15} color={COLORS.teal} />
                <Text style={styles.invoiceBtnText}>View Summary</Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Tanker & Driver Details Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderStrip}>
            <MaterialCommunityIcons name="tanker-truck" size={19} color={COLORS.teal} />
            <Text style={[styles.sectionTitle, { flex: 1 }]}>Tanker &amp; Driver Details</Text>
            {booking.isActive && drivers.length > 0 && (
              <Pressable
                style={styles.changeDriverBtn}
                onPress={() => setDriverModalOpen(true)}
              >
                <Text style={styles.changeDriverText}>
                  {booking.driverName === 'Unassigned' ? 'Assign' : 'Change'}
                </Text>
              </Pressable>
            )}
          </View>

          <View style={styles.fleetRow}>
            <View style={styles.fleetCol}>
              <View style={styles.fleetThumbWrap}>
                <Image
                  source={require('../../assets/tanker.png')}
                  style={styles.fleetThumb}
                  resizeMode="contain"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fleetTitle} numberOfLines={1}>
                  Tanker: {booking.tankerNumber}
                </Text>
                <Text style={styles.fleetSub}>Capacity: {booking.tankerCapacityText}</Text>
                <Text style={styles.fleetSub}>Type: {booking.variantLabel}</Text>
              </View>
            </View>

            <View style={styles.fleetDivider} />

            <Pressable
              style={styles.driverCol}
              disabled={!booking.driverMobile}
              onPress={() => handleCall(booking.driverMobile)}
            >
              <View style={styles.driverAvatar}>
                <Text style={styles.driverAvatarText}>{booking.driverInitials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fleetSub}>Driver</Text>
                <Text style={styles.fleetTitle} numberOfLines={1}>
                  {booking.driverName}
                </Text>
                {booking.driverMobile ? (
                  <Text style={styles.driverPhone} numberOfLines={1}>
                    {booking.driverMobile}
                  </Text>
                ) : (
                  <Text style={styles.fleetSub}>Tap Assign above</Text>
                )}
              </View>
            </Pressable>
          </View>
        </View>

        {/* Trip Status & Timeline Card */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderStrip}>
            <MaterialCommunityIcons name="transit-connection-variant" size={19} color={COLORS.teal} />
            <Text style={styles.sectionTitle}>Trip Status &amp; Timeline</Text>
          </View>

          <View style={styles.timelineBody}>
            {timeline.map((item, idx) => {
              const isLast = idx === timeline.length - 1;
              const dotColor =
                item.state === 'done'
                  ? COLORS.teal
                  : item.state === 'current'
                    ? COLORS.teal
                    : item.state === 'cancelled'
                      ? COLORS.danger
                      : COLORS.border;

              return (
                <View key={item.key} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    {item.state === 'done' ? (
                      <View style={[styles.tlCircleFilled, { backgroundColor: COLORS.teal }]}>
                        <Ionicons name="checkmark" size={12} color={COLORS.surface} />
                      </View>
                    ) : item.state === 'cancelled' ? (
                      <View style={[styles.tlCircleFilled, { backgroundColor: COLORS.danger }]}>
                        <Ionicons name="close" size={12} color={COLORS.surface} />
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.tlCircleRing,
                          { borderColor: dotColor, borderWidth: item.state === 'current' ? 4 : 3 },
                        ]}
                      />
                    )}
                    {!isLast && (
                      <View
                        style={[
                          styles.tlLine,
                          {
                            backgroundColor:
                              item.state === 'done' ? COLORS.teal : '#E2E8F0',
                          },
                        ]}
                      />
                    )}
                  </View>

                  <View style={styles.timelineTextCol}>
                    <Text
                      style={[
                        styles.tlTitle,
                        item.state === 'pending' && { color: COLORS.muted },
                        item.state === 'cancelled' && { color: COLORS.danger },
                      ]}
                    >
                      {item.title}
                    </Text>
                    <Text style={styles.tlSub}>{item.subtitle}</Text>
                  </View>

                  <Text style={styles.tlDetail} numberOfLines={2}>
                    {item.detail}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Bottom Sticky Action Bar */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          style={[
            styles.primaryActionBtn,
            isCancelled && { backgroundColor: COLORS.muted },
          ]}
          onPress={() => router.push(`/delivery/${booking.itemId}`)}
        >
          <Ionicons
            name={booking.isActive ? 'navigate-outline' : 'clipboard-outline'}
            size={19}
            color={COLORS.surface}
          />
          <Text style={styles.primaryActionText}>
            {booking.isActive
              ? booking.isOnRoute
                ? 'Continue Delivery Execution (GPS / OTP)'
                : 'Open Delivery Execution'
              : 'View Delivery Execution'}
          </Text>
        </Pressable>
      </SafeAreaView>

      {/* Driver Assignment Modal */}
      <Modal
        visible={driverModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDriverModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setDriverModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Assign Driver</Text>
            <Text style={styles.sheetSub}>
              Each driver can handle one active delivery at a time.
            </Text>
            {drivers.map((d) => {
              const selected = booking.driverId === d.id;
              return (
                <Pressable
                  key={d.id}
                  disabled={assignDriverMutation.isPending}
                  style={[styles.driverOption, selected && styles.driverOptionActive]}
                  onPress={() => assignDriverMutation.mutate(d.id)}
                >
                  <View>
                    <Text style={styles.driverOptionName}>{d.name}</Text>
                    <Text style={styles.driverOptionPhone}>{d.mobile}</Text>
                  </View>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                  )}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Invoice Summary Modal */}
      <Modal
        visible={invoiceModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setInvoiceModalOpen(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setInvoiceModalOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Invoice Summary</Text>
            <Text style={styles.sheetSub}>
              {booking.bookingCode} · {booking.waterCategoryLabel} ({booking.capacityLabel})
            </Text>

            <View style={styles.invoiceBox}>
              <InvoiceLine label="Base Price" amount={pricing?.basePriceMinor ?? 0} />
              {(pricing?.deliveryChargeMinor ?? 0) > 0 && (
                <InvoiceLine label="Delivery Charge" amount={pricing?.deliveryChargeMinor ?? 0} />
              )}
              {(pricing?.distanceChargeMinor ?? 0) > 0 && (
                <InvoiceLine label="Distance Charge" amount={pricing?.distanceChargeMinor ?? 0} />
              )}
              {(pricing?.peakSurchargeMinor ?? 0) > 0 && (
                <InvoiceLine label="Peak Surcharge" amount={pricing?.peakSurchargeMinor ?? 0} />
              )}
              {(pricing?.platformFeeMinor ?? 0) > 0 && (
                <InvoiceLine label="Platform Fee" amount={pricing?.platformFeeMinor ?? 0} />
              )}
              {(pricing?.discountMinor ?? 0) > 0 && (
                <InvoiceLine label="Discount" amount={-(pricing?.discountMinor ?? 0)} isDiscount />
              )}
              {(pricing?.taxMinor ?? 0) > 0 && (
                <InvoiceLine label="Taxes / GST" amount={pricing?.taxMinor ?? 0} />
              )}
              <View style={styles.invoiceDivider} />
              <InvoiceLine label="Total Amount" amount={booking.totalMinor} bold />
              <InvoiceLine label="Advance Paid" amount={booking.advanceMinor} />
              <InvoiceLine label="Remaining Balance" amount={booking.remainingMinor} bold />
            </View>

            <Pressable
              style={styles.closeInvoiceBtn}
              onPress={() => setInvoiceModalOpen(false)}
            >
              <Text style={styles.closeInvoiceText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function InfoRow({
  icon,
  label,
  value,
  boldValue,
  valueAccent,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  boldValue?: boolean;
  valueAccent?: boolean;
  onPress?: () => void;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoLabelCol}>
        <Ionicons name={icon} size={16} color={COLORS.navy} />
        <Text style={styles.infoLabel}>{label}</Text>
      </View>
      <Pressable
        disabled={!onPress}
        onPress={onPress}
        style={styles.infoValueCol}
      >
        <Text
          style={[
            styles.infoValue,
            boldValue && { fontWeight: '800', fontSize: 14 },
            valueAccent && onPress && { color: COLORS.primary, textDecorationLine: 'underline' },
          ]}
        >
          {value}
        </Text>
      </Pressable>
    </View>
  );
}

function InvoiceLine({
  label,
  amount,
  bold,
  isDiscount,
}: {
  label: string;
  amount: number;
  bold?: boolean;
  isDiscount?: boolean;
}) {
  return (
    <View style={styles.invRow}>
      <Text style={[styles.invLabel, bold && { fontWeight: '800', color: COLORS.navy }]}>
        {label}
      </Text>
      <Text
        style={[
          styles.invVal,
          bold && { fontWeight: '800', fontSize: 14.5 },
          isDiscount && { color: COLORS.teal },
        ]}
      >
        {isDiscount ? `-${formatInrCompact(Math.abs(amount))}` : formatInrCompact(amount)}
      </Text>
    </View>
  );
}

const CARD_SHADOW = Platform.select({
  ios: {
    shadowColor: COLORS.navy,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  android: { elevation: 3 },
  default: { boxShadow: '0px 3px 12px rgba(18, 52, 86, 0.08)' },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, paddingBottom: 24, gap: 12 },

  /* Header */
  headerOuter: {
    backgroundColor: COLORS.navy,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
    position: 'relative',
  },
  headerGlowLeft: {
    position: 'absolute',
    top: -40,
    left: -30,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(8, 120, 201, 0.24)',
  },
  headerGlowRight: {
    position: 'absolute',
    bottom: -55,
    right: -20,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(0, 159, 154, 0.24)',
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.surface },

  /* States */
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 8,
  },
  missingTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy, marginTop: 6 },
  centerText: { fontSize: 13.5, color: COLORS.muted, textAlign: 'center' },
  backHomeBtn: {
    marginTop: 12,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  backHomeText: { color: COLORS.surface, fontWeight: '700', fontSize: 13.5 },

  /* Booking ID Banner */
  idCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 13,
    ...CARD_SHADOW,
  },
  idIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idLabel: { fontSize: 11.5, fontWeight: '600', color: COLORS.muted },
  idValue: { fontSize: 17, fontWeight: '900', color: COLORS.navy, marginTop: 1 },
  headerStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  headerStatusDot: { width: 7, height: 7, borderRadius: 3.5 },
  headerStatusText: { fontSize: 12, fontWeight: '800' },

  /* Stepper */
  stepperCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 14,
    paddingHorizontal: 6,
    ...CARD_SHADOW,
  },
  stepperTrackRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepItem: { flex: 1, alignItems: 'center', position: 'relative' },
  stepLineLeft: { position: 'absolute', top: 14, left: 0, width: '50%', height: 2 },
  stepLineRight: { position: 'absolute', top: 14, right: 0, width: '50%', height: 2 },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  stepLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.muted,
    marginTop: 6,
    textAlign: 'center',
  },
  stepSub: { fontSize: 9.5, color: COLORS.muted, marginTop: 1, textAlign: 'center' },

  /* Section Card */
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  sectionHeaderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },

  /* Overview Rows */
  overviewBody: { paddingHorizontal: 14, paddingVertical: 6 },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
    gap: 10,
  },
  infoLabelCol: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  infoLabel: { fontSize: 12.5, color: COLORS.muted, fontWeight: '500' },
  infoValueCol: { flex: 1.15, alignItems: 'flex-end' },
  infoValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.navy,
    textAlign: 'right',
  },
  paymentPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  paymentPillText: { fontSize: 11.5, fontWeight: '800' },
  invoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  invoiceBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.navy },

  /* Tanker & Driver Card */
  changeDriverBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
  },
  changeDriverText: { color: COLORS.surface, fontSize: 11.5, fontWeight: '700' },
  fleetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
  },
  fleetCol: { flex: 1.15, flexDirection: 'row', alignItems: 'center', gap: 9 },
  fleetThumbWrap: {
    width: 54,
    height: 46,
    borderRadius: 9,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fleetThumb: { width: 50, height: 42 },
  fleetDivider: { width: 1, height: 44, backgroundColor: COLORS.border },
  driverCol: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  driverAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.background,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverAvatarText: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  fleetTitle: { fontSize: 12.5, fontWeight: '800', color: COLORS.navy },
  fleetSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  driverPhone: { fontSize: 11, fontWeight: '700', color: COLORS.primary, marginTop: 2 },

  /* Timeline */
  timelineBody: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', minHeight: 54 },
  timelineRail: { width: 26, alignItems: 'center' },
  tlCircleFilled: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tlCircleRing: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
  },
  tlLine: { width: 2, flex: 1, minHeight: 34, marginVertical: 2 },
  timelineTextCol: { flex: 1.15, paddingLeft: 6, paddingBottom: 14 },
  tlTitle: { fontSize: 13, fontWeight: '800', color: COLORS.navy },
  tlSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  tlDetail: {
    flex: 0.9,
    fontSize: 11,
    color: COLORS.muted,
    textAlign: 'right',
    paddingTop: 2,
  },

  /* Bottom Sticky Bar */
  bottomBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
  },
  primaryActionBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryActionText: { fontSize: 14.5, fontWeight: '800', color: COLORS.surface },

  /* Modals */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 10,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy },
  sheetSub: { fontSize: 12.5, color: COLORS.muted, marginBottom: 4 },
  driverOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: COLORS.background,
  },
  driverOptionActive: { borderColor: COLORS.primary, backgroundColor: COLORS.surface },
  driverOptionName: { fontSize: 14, fontWeight: '700', color: COLORS.navy },
  driverOptionPhone: { fontSize: 12, color: COLORS.muted, marginTop: 2 },

  invoiceBox: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 8,
  },
  invRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  invLabel: { fontSize: 13, color: COLORS.muted },
  invVal: { fontSize: 13, fontWeight: '700', color: COLORS.navy },
  invoiceDivider: { height: 1, backgroundColor: COLORS.border, marginVertical: 4 },
  closeInvoiceBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  closeInvoiceText: { fontSize: 14, fontWeight: '800', color: COLORS.surface },
});
