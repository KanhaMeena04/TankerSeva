import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LiveTrackingView } from '../../src/components/LiveTrackingView';
import { customerApi } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function LiveTrackingMapScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['mobile-booking', bookingId],
    queryFn: () => customerApi.bookings.getById(bookingId!),
    enabled: Boolean(bookingId),
    refetchInterval: 10_000,
  });

  if (isLoading || !data?.data) {
    return (
      <SafeAreaView style={styles.center} edges={['top', 'bottom', 'left', 'right']}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading live tanker tracking...</Text>
        <Pressable style={styles.backPill} onPress={() => router.replace('/(tabs)/bookings')}>
          <Text style={styles.backPillText}>Go to My Bookings</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <LiveTrackingView
      booking={data.data}
      showBackButton
      onRefresh={() => {
        void refetch();
      }}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: '#F5F7F6',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: { fontSize: 14, color: COLORS.muted, marginTop: 10 },
  backPill: {
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  backPillText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
});
