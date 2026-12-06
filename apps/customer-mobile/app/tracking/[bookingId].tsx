import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { io } from 'socket.io-client';
import { SOCKET_EVENTS } from '@tankerseva/shared-constants';
import type { TrackingPointDTO } from '@tankerseva/shared-types';
import { customerApi, mobileTokenStorage, SOCKET_URL } from '../../src/services/api';
import { COLORS } from '../../src/theme/colors';

export default function LiveTrackingMapScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const [livePoint, setLivePoint] = useState<TrackingPointDTO | null>(null);

  const { data } = useQuery({
    queryKey: ['mobile-tracking', bookingId],
    queryFn: () => customerApi.bookings.getTracking(bookingId!),
    enabled: Boolean(bookingId),
  });

  useEffect(() => {
    let active = true;
    let socketInstance: ReturnType<typeof io> | null = null;

    (async () => {
      const token = await mobileTokenStorage.getAccessToken();
      if (!token || !bookingId || !active) return;

      socketInstance = io(SOCKET_URL, { auth: { token } });
      socketInstance.on('connect', () => {
        socketInstance?.emit(SOCKET_EVENTS.JOIN_BOOKING_ROOM, bookingId);
      });
      socketInstance.on(SOCKET_EVENTS.DRIVER_LOCATION_BROADCAST, (point: TrackingPointDTO) => {
        setLivePoint(point);
      });
    })();

    return () => {
      active = false;
      socketInstance?.disconnect();
    };
  }, [bookingId]);

  const initialPoint = livePoint ?? data?.data.items[0]?.latestPoint;
  const lat = initialPoint?.location.coordinates[1] ?? 26.9124;
  const lon = initialPoint?.location.coordinates[0] ?? 75.7873;

  return (
    <View style={{ flex: 1 }}>
      <MapView
        style={StyleSheet.absoluteFill}
        region={{
          latitude: lat,
          longitude: lon,
          latitudeDelta: 0.03,
          longitudeDelta: 0.03,
        }}
      >
        <Marker coordinate={{ latitude: lat, longitude: lon }} title="Water Tanker" />
      </MapView>

      <View style={styles.overlay}>
        <Text style={styles.title}>Live Tanker Tracking</Text>
        <Text style={styles.sub}>
          {initialPoint
            ? `Speed: ${initialPoint.speedKmh ?? 0} km/h · ETA: ${initialPoint.etaMinutes ?? 'Calculating'} mins`
            : 'Waiting for driver trip start GPS updates...'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    elevation: 4,
  },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  sub: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
});
