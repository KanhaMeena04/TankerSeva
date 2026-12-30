import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SUPPLIER_VERIFICATION_STATUSES } from '@tankerseva/shared-constants';
import { supplierApi, supplierHttpClient } from '../services/api';
import { useSupplierAuthStore } from '../store/authStore';
import { COLORS } from '../theme/colors';

function formatRelTime(iso?: string): string {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

function formatStatusLabel(status: string): string {
  if (status === 'PENDING' || status === 'PENDING_VERIFICATION' || status === 'SUBMITTED') {
    return 'Pending Verification';
  }
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function SwipeableNotifRow({
  children,
  onSwipeDelete,
}: {
  children: React.ReactNode;
  onSwipeDelete: () => void;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gs) => Math.abs(gs.dx) > 12 && Math.abs(gs.dy) < 15,
      onPanResponderMove: (_evt, gs) => {
        translateX.setValue(gs.dx);
      },
      onPanResponderRelease: (_evt, gs) => {
        if (Math.abs(gs.dx) > 85) {
          Animated.timing(translateX, {
            toValue: gs.dx > 0 ? 320 : -320,
            duration: 160,
            useNativeDriver: true,
          }).start(() => onSwipeDelete());
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  return (
    <Animated.View style={{ transform: [{ translateX }] }} {...panResponder.panHandlers}>
      {children}
    </Animated.View>
  );
}

interface NotificationsSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function NotificationsSheet({ visible, onClose }: NotificationsSheetProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useSupplierAuthStore((s) => s.user);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
    enabled: visible,
  });

  const { data: notifRes } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => supplierApi.notifications.list(),
    enabled: visible && Boolean(user),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => supplierApi.notifications.markRead(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => supplierHttpClient.patch('/notifications/read-all'),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const deleteNotif = useMutation({
    mutationFn: (id: string) => supplierHttpClient.delete(`/notifications/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const bulkDeleteNotifs = useMutation({
    mutationFn: (body: { ids?: string[]; deleteAll?: boolean }) =>
      supplierHttpClient.post('/notifications/bulk-delete', body),
    onSuccess: () => {
      setSelectedIds([]);
      setSelectMode(false);
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const notifications = notifRes?.data ?? [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const visibleNotifs = filter === 'UNREAD' ? notifications.filter((n) => !n.isRead) : notifications;

  const dash = data?.data;
  const isApproved =
    dash?.profile.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
  const newRequestsCount =
    dash?.metrics.newRequests ??
    (dash?.metrics as { pendingRequests?: number } | undefined)?.pendingRequests ??
    0;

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
            <Text style={styles.title}>Notifications</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {unreadCount > 0 && (
                <Pressable
                  disabled={markAllRead.isPending}
                  onPress={() => markAllRead.mutate()}
                  style={styles.markAllBtn}
                >
                  <Text style={styles.markAllTxt}>
                    {markAllRead.isPending ? 'Marking...' : 'Mark all read'}
                  </Text>
                </Pressable>
              )}
              <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color="#334155" />
              </Pressable>
            </View>
          </View>

          <View style={styles.filterRow}>
            <Pressable
              onPress={() => setFilter('ALL')}
              style={[styles.pill, filter === 'ALL' && styles.pillActive]}
            >
              <Text style={[styles.pillTxt, filter === 'ALL' && styles.pillTxtActive]}>All</Text>
            </Pressable>
            <Pressable
              onPress={() => setFilter('UNREAD')}
              style={[styles.pill, filter === 'UNREAD' && styles.pillActive]}
            >
              <Text style={[styles.pillTxt, filter === 'UNREAD' && styles.pillTxtActive]}>
                Unread ({unreadCount})
              </Text>
            </Pressable>
            {notifications.length > 0 && (
              <Pressable
                onPress={() => {
                  setSelectMode((p) => !p);
                  setSelectedIds([]);
                }}
                style={[styles.pill, selectMode && { backgroundColor: '#EEF2FF', borderColor: '#6366F1' }]}
              >
                <Text style={[styles.pillTxt, selectMode && { color: '#4338CA' }]}>
                  {selectMode ? 'Cancel' : 'Select'}
                </Text>
              </Pressable>
            )}
          </View>

          {selectMode && visibleNotifs.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <Pressable
                onPress={() => {
                  if (selectedIds.length === visibleNotifs.length) {
                    setSelectedIds([]);
                  } else {
                    setSelectedIds(visibleNotifs.map((n) => n.id));
                  }
                }}
                style={[styles.pill, { backgroundColor: '#F1F5F9' }]}
              >
                <Text style={styles.pillTxt}>
                  {selectedIds.length === visibleNotifs.length ? 'Unselect All' : 'Select All'}
                </Text>
              </Pressable>
              <Pressable
                disabled={selectedIds.length === 0 || bulkDeleteNotifs.isPending}
                onPress={() => bulkDeleteNotifs.mutate({ ids: selectedIds })}
                style={[styles.pill, { backgroundColor: selectedIds.length > 0 ? '#FEE2E2' : '#F1F5F9', borderColor: '#FCA5A5' }]}
              >
                <Text style={[styles.pillTxt, { color: selectedIds.length > 0 ? '#DC2626' : '#94A3B8' }]}>
                  Delete ({selectedIds.length})
                </Text>
              </Pressable>
            </View>
          )}

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {filter === 'ALL' && dash && !isApproved ? (
              <Pressable
                style={styles.row}
                onPress={() => {
                  onClose();
                  router.push('/(auth)/onboarding');
                }}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#FEF3C7' }]}>
                  <Ionicons name="shield-checkmark-outline" size={19} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>KYC Verification Pending</Text>
                  <Text style={styles.itemDesc} numberOfLines={2}>
                    Status: {formatStatusLabel(dash.profile.verificationStatus)}. You will receive bookings once approved.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.muted} />
              </Pressable>
            ) : null}

            {filter === 'ALL' && newRequestsCount > 0 ? (
              <Pressable
                style={[styles.row, styles.rowUnread]}
                onPress={() => {
                  onClose();
                  router.push('/(tabs)/bookings');
                }}
              >
                <View style={[styles.iconCircle, { backgroundColor: '#EEF2FF' }]}>
                  <MaterialCommunityIcons name="tanker-truck" size={19} color="#4F46E5" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {newRequestsCount} New Booking Request{newRequestsCount > 1 ? 's' : ''}
                  </Text>
                  <Text style={styles.itemDesc} numberOfLines={2}>
                    Open Bookings tab to review and accept.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#4F46E5" />
              </Pressable>
            ) : null}

            {visibleNotifs.map((n) => {
              const isSelected = selectedIds.includes(n.id);
              return (
                <SwipeableNotifRow key={n.id} onSwipeDelete={() => deleteNotif.mutate(n.id)}>
                  <Pressable
                    style={[styles.row, !n.isRead && styles.rowUnread]}
                    onPress={() => {
                      if (selectMode) {
                        setSelectedIds((prev) =>
                          prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]
                        );
                        return;
                      }
                      if (!n.isRead) markRead.mutate(n.id);
                    }}
                  >
                    {selectMode ? (
                      <Ionicons
                        name={isSelected ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={isSelected ? '#0F2752' : '#94A3B8'}
                      />
                    ) : (
                      <View style={[styles.iconCircle, !n.isRead && { backgroundColor: '#EEF2FF' }]}>
                        <Ionicons
                          name={!n.isRead ? 'notifications' : 'notifications-outline'}
                          size={19}
                          color={!n.isRead ? '#4F46E5' : '#64748B'}
                        />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {n.title}
                      </Text>
                      <Text style={styles.itemDesc} numberOfLines={2}>
                        {n.body}
                      </Text>
                      <Text style={styles.time}>
                        {formatRelTime((n as { createdAt?: string }).createdAt)}
                      </Text>
                    </View>
                    {!n.isRead && !selectMode && <View style={styles.blueDot} />}
                    {!selectMode && (
                      <Pressable
                        onPress={() => deleteNotif.mutate(n.id)}
                        hitSlop={8}
                        style={{ padding: 4 }}
                      >
                        <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                      </Pressable>
                    )}
                  </Pressable>
                </SwipeableNotifRow>
              );
            })}

            {visibleNotifs.length === 0 && (filter === 'UNREAD' || (newRequestsCount === 0 && (!dash || isApproved))) ? (
              <View style={styles.empty}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: '#F1F5F9', width: 52, height: 52, borderRadius: 26 },
                  ]}
                >
                  <Ionicons name="checkmark-done" size={24} color="#64748B" />
                </View>
                <Text style={styles.emptyTitle}>
                  {filter === 'UNREAD' ? 'No unread notifications' : "You're all caught up!"}
                </Text>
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
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '72%',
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
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  markAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#EEF2FF',
  },
  markAllTxt: { fontSize: 11.5, fontWeight: '700', color: '#4F46E5' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pillActive: { backgroundColor: '#E2E8F0', borderColor: '#CBD5E1' },
  pillTxt: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  pillTxtActive: { color: '#0F172A' },
  list: { paddingHorizontal: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowUnread: { backgroundColor: '#F8FAFC' },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  itemDesc: { fontSize: 12.5, color: '#475569', marginTop: 2, lineHeight: 17 },
  time: { fontSize: 11, color: '#94A3B8', marginTop: 4 },
  blueDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4F46E5' },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 30, gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  emptyDesc: { fontSize: 12.5, color: '#64748B', textAlign: 'center', maxWidth: 260 },
});
