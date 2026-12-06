import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function NotificationsScreen() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['mobile-notifications'],
    queryFn: () => customerApi.notifications.list(),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => customerApi.notifications.markRead(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['mobile-notifications'] }),
  });

  const list = data?.data ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      {list.length === 0 ? (
        <ScreenCard>
          <Text style={{ color: COLORS.muted }}>No notifications yet.</Text>
        </ScreenCard>
      ) : (
        list.map((n) => (
          <Pressable key={n.id} onPress={() => !n.isRead && markRead.mutate(n.id)}>
            <ScreenCard style={!n.isRead ? { borderColor: COLORS.secondary } : undefined}>
              <Text style={styles.title}>{n.title}</Text>
              <Text style={styles.body}>{n.body}</Text>
            </ScreenCard>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  body: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
});
