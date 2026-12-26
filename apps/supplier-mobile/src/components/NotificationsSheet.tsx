import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SUPPLIER_VERIFICATION_STATUSES } from '@tankerseva/shared-constants';
import { supplierApi } from '../services/api';
import { useSupplierAuthStore } from '../store/authStore';
import { COLORS } from '../theme/colors';

function formatStatusLabel(status: string): string {
  if (status === 'PENDING' || status === 'PENDING_VERIFICATION' || status === 'SUBMITTED') {
    return 'Pending Verification';
  }
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

interface NotificationsSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function NotificationsSheet({ visible, onClose }: NotificationsSheetProps) {
  const router = useRouter();
  const user = useSupplierAuthStore((s) => s.user);
  const { data } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
    enabled: visible,
  });

  const dash = data?.data;
  const ownerName = user?.name ?? dash?.profile.businessName ?? 'Partner';
  const isApproved =
    dash?.profile.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
  const newRequestsCount =
    dash?.metrics.newRequests ??
    (dash?.metrics as { pendingRequests?: number } | undefined)?.pendingRequests ??
    0;
  const activeTrips = dash?.metrics.activeTrips ?? 0;
  const scheduledBookings = dash?.metrics.scheduledBookings ?? 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Notifications</Text>
              <Text style={styles.sub} numberOfLines={1}>
                Updates for {ownerName}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.navy} />
            </Pressable>
          </View>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {dash && !isApproved ? (
              <Pressable
                style={styles.item}
                onPress={() => {
                  onClose();
                  router.push('/(auth)/onboarding');
                }}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#FBF5DE' }]}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={20}
                    color={COLORS.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>KYC Verification Pending</Text>
                  <Text style={styles.itemDesc}>
                    Status: {formatStatusLabel(dash.profile.verificationStatus)}. You will
                    receive bookings once approved.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
              </Pressable>
            ) : null}

            {newRequestsCount > 0 ? (
              <Pressable
                style={[
                  styles.item,
                  { borderColor: COLORS.primary, backgroundColor: '#FBF5DE' },
                ]}
                onPress={() => {
                  onClose();
                  router.push('/(tabs)/bookings');
                }}
              >
                <View style={[styles.iconCircle, { backgroundColor: COLORS.primary }]}>
                  <Ionicons name="flash" size={18} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {newRequestsCount} New Booking Request{newRequestsCount > 1 ? 's' : ''}
                  </Text>
                  <Text style={styles.itemDesc}>
                    Open Bookings tab to review and accept.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.primary} />
              </Pressable>
            ) : null}

            {activeTrips > 0 ? (
              <Pressable
                style={styles.item}
                onPress={() => {
                  onClose();
                  router.push('/(tabs)/bookings');
                }}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#FBF5DE' }]}>
                  <MaterialCommunityIcons
                    name="truck-fast-outline"
                    size={20}
                    color={COLORS.teal}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {activeTrips} Active Trip{activeTrips > 1 ? 's' : ''}
                  </Text>
                  <Text style={styles.itemDesc}>
                    Track ongoing water tanker deliveries.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
              </Pressable>
            ) : null}

            {scheduledBookings > 0 ? (
              <Pressable
                style={styles.item}
                onPress={() => {
                  onClose();
                  router.push('/(tabs)/fleet');
                }}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#FBF5DE' }]}>
                  <Ionicons name="calendar-outline" size={19} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {scheduledBookings} Scheduled Booking{scheduledBookings > 1 ? 's' : ''}
                  </Text>
                  <Text style={styles.itemDesc}>
                    Check your fleet availability and schedule.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
              </Pressable>
            ) : null}

            {(!dash || isApproved) &&
            newRequestsCount === 0 &&
            activeTrips === 0 &&
            scheduledBookings === 0 ? (
              <View style={styles.empty}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: '#FBF5DE', width: 52, height: 52, borderRadius: 26 },
                  ]}
                >
                  <Ionicons name="checkmark-done" size={24} color={COLORS.teal} />
                </View>
                <Text style={styles.emptyTitle}>You&apos;re all caught up!</Text>
                <Text style={styles.emptyDesc}>
                  New booking requests and account alerts will appear here.
                </Text>
              </View>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.42)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#E8D89E',
    maxHeight: '65%',
    paddingBottom: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3ECD0',
  },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.navy },
  sub: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FBF5DE',
    borderWidth: 1,
    borderColor: '#ECE1B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { paddingHorizontal: 16, paddingTop: 12 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#ECE1B8',
    borderRadius: 14,
    padding: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.navy },
  itemDesc: { fontSize: 12, color: COLORS.muted, marginTop: 2, lineHeight: 16 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 30, gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  emptyDesc: { fontSize: 12.5, color: COLORS.muted, textAlign: 'center', maxWidth: 260 },
});
