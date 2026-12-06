import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { supplierApi } from './api';

export const DRIVER_GPS_TASK_NAME = 'TANKERSEVA_ACTIVE_TRIP_GPS';
const ACTIVE_ITEM_KEY = 'ts_active_trip_item_id';

if (Platform.OS !== 'web') {
  TaskManager.defineTask(DRIVER_GPS_TASK_NAME, async ({ data, error }) => {
    if (error || !data) return;
    const activeItemId = await SecureStore.getItemAsync(ACTIVE_ITEM_KEY);
    if (!activeItemId) return;

    const { locations } = data as { locations: Location.LocationObject[] };
    const latest = locations[locations.length - 1];
    if (!latest) return;

    try {
      await supplierApi.driver.sendLocation(activeItemId, {
        coordinates: [latest.coords.longitude, latest.coords.latitude],
        heading: latest.coords.heading ?? undefined,
        speedKmh: latest.coords.speed ? Math.round(latest.coords.speed * 3.6) : undefined,
      });
    } catch {
      // Next interval will retry if network briefly dropped
    }
  });
}

export async function startActiveTripTracking(bookingItemId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(ACTIVE_ITEM_KEY, bookingItemId);
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return;

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status === 'granted') {
    const started = await Location.hasStartedLocationUpdatesAsync(DRIVER_GPS_TASK_NAME);
    if (!started) {
      await Location.startLocationUpdatesAsync(DRIVER_GPS_TASK_NAME, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 10000,
        distanceInterval: 25,
        foregroundService: {
          notificationTitle: 'TankerSeva Delivery Active',
          notificationBody: 'Sharing live tanker GPS location for this active trip.',
        },
      });
    }
  }
}

export async function stopActiveTripTracking(): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.deleteItemAsync(ACTIVE_ITEM_KEY);
  const started = await Location.hasStartedLocationUpdatesAsync(DRIVER_GPS_TASK_NAME);
  if (started) {
    await Location.stopLocationUpdatesAsync(DRIVER_GPS_TASK_NAME);
  }
}
