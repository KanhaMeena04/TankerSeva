import { useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { customerApi, customerHttpClient } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';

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

function SwipeableNotifCard({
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
      onPanResponderMove: (_evt, gs) => translateX.setValue(gs.dx),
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

export default function NotificationsScreen() {
  const user = useCustomerAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data } = useQuery({
    queryKey: ['mobile-notifications'],
    queryFn: () => customerApi.notifications.list(),
    enabled: Boolean(user),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => customerApi.notifications.markRead(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mobile-notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => customerHttpClient.patch('/notifications/read-all'),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mobile-notifications'] }),
  });

  const deleteNotif = useMutation({
    mutationFn: (id: string) => customerHttpClient.delete(`/notifications/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mobile-notifications'] }),
  });

  const bulkDelete = useMutation({
    mutationFn: (body: { ids?: string[]; deleteAll?: boolean }) =>
      customerHttpClient.post('/notifications/bulk-delete', body),
    onSuccess: () => {
      setSelectedIds([]);
      setSelectMode(false);
      void queryClient.invalidateQueries({ queryKey: ['mobile-notifications'] });
    },
  });

  const list = data?.data ?? [];
  const unreadCount = list.filter((n) => !n.isRead).length;
  const visible = filter === 'UNREAD' ? list.filter((n) => !n.isRead) : list;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.headerRow}>
        <Text style={styles.headerTitle}>Notifications</Text>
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
        {list.length > 0 && (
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

      {selectMode && visible.length > 0 && (
        <View style={[styles.filterRow, { justifyContent: 'space-between', marginBottom: 8 }]}>
          <Pressable
            onPress={() =>
              setSelectedIds(selectedIds.length === visible.length ? [] : visible.map((n) => n.id))
            }
            style={[styles.pill, { backgroundColor: '#F1F5F9' }]}
          >
            <Text style={styles.pillTxt}>
              {selectedIds.length === visible.length ? 'Unselect All' : 'Select All'}
            </Text>
          </Pressable>
          <Pressable
            disabled={selectedIds.length === 0 || bulkDelete.isPending}
            onPress={() => bulkDelete.mutate({ ids: selectedIds })}
            style={[styles.pill, { backgroundColor: selectedIds.length > 0 ? '#FEE2E2' : '#F1F5F9', borderColor: '#FCA5A5' }]}
          >
            <Text style={[styles.pillTxt, { color: selectedIds.length > 0 ? '#DC2626' : '#94A3B8' }]}>
              Delete ({selectedIds.length})
            </Text>
          </Pressable>
        </View>
      )}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        {visible.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>
              {filter === 'UNREAD' ? 'No unread notifications.' : 'No notifications yet.'}
            </Text>
          </View>
        ) : (
          visible.map((n) => {
            const isSelected = selectedIds.includes(n.id);
            return (
              <SwipeableNotifCard key={n.id} onSwipeDelete={() => deleteNotif.mutate(n.id)}>
                <Pressable
                  onPress={() => {
                    if (selectMode) {
                      setSelectedIds((prev) =>
                        prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]
                      );
                      return;
                    }
                    if (!n.isRead) markRead.mutate(n.id);
                  }}
                  style={[styles.row, !n.isRead && styles.rowUnread]}
                >
                  {selectMode ? (
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={isSelected ? '#0F2752' : '#94A3B8'}
                    />
                  ) : (
                    <View style={[styles.avatarCircle, !n.isRead && styles.avatarCircleUnread]}>
                      <Ionicons
                        name={!n.isRead ? 'notifications' : 'notifications-outline'}
                        size={19}
                        color={!n.isRead ? '#4F46E5' : '#64748B'}
                      />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1}>
                      {n.title}
                    </Text>
                    <Text style={styles.body} numberOfLines={2}>
                      {n.body}
                    </Text>
                    <Text style={styles.time}>
                      {formatRelTime((n as { createdAt?: string }).createdAt)}
                    </Text>
                  </View>
                  {!n.isRead && !selectMode && <View style={styles.blueDot} />}
                  {!selectMode && (
                    <Pressable onPress={() => deleteNotif.mutate(n.id)} hitSlop={8} style={{ padding: 4 }}>
                      <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                    </Pressable>
                  )}
                </Pressable>
              </SwipeableNotifCard>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#0F172A' },
  markAllBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EEF2FF',
  },
  markAllTxt: { fontSize: 12, fontWeight: '700', color: '#4F46E5' },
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
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircleUnread: { backgroundColor: '#EEF2FF' },
  title: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  body: { fontSize: 12.5, color: '#475569', marginTop: 2, lineHeight: 17 },
  time: { fontSize: 11, color: '#94A3B8', marginTop: 4 },
  blueDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4F46E5' },
  emptyBox: { alignItems: 'center', paddingVertical: 40 },
  emptyTxt: { fontSize: 13, color: '#64748B' },
});
