import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import { supplierApi } from './api';

export const DRIVER_GPS_TASK_NAME = 'TANKERSEVA_ACTIVE_TRIP_GPS';
const ACTIVE_ITEM_KEY = 'ts_active_trip_item_id';

let activeSubscription: Location.LocationSubscription | null = null;

export async function startActiveTripTracking(bookingItemId: string): Promise<boolean> {
  if (Platform.OS === 'web' || !bookingItemId) return false;
  try {
    await SecureStore.setItemAsync(ACTIVE_ITEM_KEY, bookingItemId);

    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') return false;

    if (activeSubscription) {
      activeSubscription.remove();
      activeSubscription = null;
    }

    activeSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 10000,
        distanceInterval: 25,
      },
      async (latest) => {
        const activeItemId = await SecureStore.getItemAsync(ACTIVE_ITEM_KEY).catch(() => null);
        if (!activeItemId || !latest?.coords) return;
        try {
          await supplierApi.driver.sendLocation(activeItemId, {
            coordinates: [latest.coords.longitude, latest.coords.latitude],
            heading: latest.coords.heading ?? undefined,
            speedKmh:
              typeof latest.coords.speed === 'number' && latest.coords.speed >= 0
                ? Math.round(latest.coords.speed * 3.6)
                : undefined,
          });
        } catch {
          // Next interval will retry if network briefly dropped
        }
      }
    );
    return true;
  } catch {
    return false;
  }
}

export async function stopActiveTripTracking(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.deleteItemAsync(ACTIVE_ITEM_KEY);
    if (activeSubscription) {
      activeSubscription.remove();
      activeSubscription = null;
    }
  } catch {
    // Safe cleanup
  }
}
