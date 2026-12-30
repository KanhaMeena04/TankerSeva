// import * as Notifications from 'expo-notifications';
// import { Platform, Vibration } from 'react-native';
// import { io, type Socket } from 'socket.io-client';
// import { SOCKET_EVENTS } from '@tankerseva/shared-constants';
// import { SOCKET_URL, supplierApi, supplierTokenStorage } from './api';
import { startOrderRingLoop, stopOrderRingLoop } from './orderRingTone';

// export const OFFER_NOTIFICATION_CATEGORY = 'BOOKING_OFFER';
// export const OFFER_CHANNEL_ID = 'tanker-offers-high';

// Notifications.setNotificationHandler({
//   handleNotification: async () => ({
//     shouldShowBanner: true,
//     shouldShowList: true,
//     shouldPlaySound: true,
//     shouldSetBadge: true,
//   }),
// });

// export async function configureSupplierNotifications(): Promise<void> {
//   await Notifications.requestPermissionsAsync();

//   if (Platform.OS === 'android') {
//     await Notifications.setNotificationChannelAsync(OFFER_CHANNEL_ID, {
//       name: 'Incoming Tanker Booking Alerts',
//       importance: Notifications.AndroidImportance.MAX,
//       sound: 'default',
//       vibrationPattern: [0, 600, 300, 600, 300, 600],
//       enableVibrate: true,
//       lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
//     });
//   }

//   await Notifications.setNotificationCategoryAsync(OFFER_NOTIFICATION_CATEGORY, [
//     {
//       identifier: 'ACCEPT_OFFER',
//       buttonTitle: 'Accept',
//       options: { opensAppToForeground: true },
//     },
//     {
//       identifier: 'REJECT_OFFER',
//       buttonTitle: 'Reject',
//       options: { isDestructive: true, opensAppToForeground: false },
//     },
//   ]);
// }

// export async function triggerIncomingBookingRing(offer: {
//   bookingItemId: string;
//   waterCategory: string;
//   capacityLiters: number;
// }): Promise<void> {
//   Vibration.vibrate([0, 700, 300, 700, 300, 700]);
//   await Notifications.scheduleNotificationAsync({
//     content: {
//       title: 'New Tanker Booking Request!',
//       body: `${offer.capacityLiters}L ${offer.waterCategory} tanker requested. Tap to Accept or Reject.`,
//       sound: 'default',
//       categoryIdentifier: OFFER_NOTIFICATION_CATEGORY,
//       data: { bookingItemId: offer.bookingItemId },
//     },
//     trigger: null,
//   });
// }

// export async function connectSupplierOfferSocket(
//   supplierId: string,
//   onOfferReceived: () => void
// ): Promise<() => void> {
//   const token = await supplierTokenStorage.getAccessToken();
//   if (!token || !supplierId) return () => {};

//   const socket: Socket = io(SOCKET_URL, {
//     auth: { token },
//     reconnection: true,
//   });

//   socket.on('connect', () => {
//     socket.emit(SOCKET_EVENTS.JOIN_SUPPLIER_ROOM, supplierId);
//   });

//   socket.on(
//     SOCKET_EVENTS.SUPPLIER_OFFER_RECEIVED,
//     (payload: { bookingItemId: string; waterCategory: string; capacityLiters: number }) => {
//       void triggerIncomingBookingRing(payload);
//       onOfferReceived();
//     }
//   );

//   const sub = Notifications.addNotificationResponseReceivedListener(async (response) => {
//     const actionId = response.actionIdentifier;
//     const itemId = response.notification.request.content.data?.bookingItemId as string | undefined;
//     if (actionId === 'REJECT_OFFER' && itemId) {
//       try {
//         await supplierApi.suppliers.rejectOffer(itemId, 'Rejected from notification');
//         onOfferReceived();
//       } catch {
//         // Ignore if already expired or accepted
//       }
//     }
//   });

//   return () => {
//     sub.remove();
//     socket.disconnect();
//   };
// }



import Constants from 'expo-constants';
import { Platform, Vibration } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@tankerseva/shared-constants';
import {
  SOCKET_URL,
  supplierApi,
  supplierHttpClient,
  supplierTokenStorage,
} from './api';

export const OFFER_NOTIFICATION_CATEGORY = 'BOOKING_OFFER';
export const OFFER_CHANNEL_ID = 'tanker-offers-high';

// Expo Go mein native push notifications supported nahi hain.
const isExpoGo = Constants.executionEnvironment === 'storeClient';

export async function configureSupplierNotifications(): Promise<void> {
  if (isExpoGo) {
    return;
  }

  // Dynamic import: Expo Go mein module load hi nahi hoga.
  const Notifications = await import('expo-notifications');

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });

  await Notifications.requestPermissionsAsync();

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(
      OFFER_CHANNEL_ID,
      {
        name: 'Incoming Tanker Booking Alerts',
        importance: Notifications.AndroidImportance.MAX,
        sound: 'default',
        vibrationPattern: [0, 600, 300, 600, 300, 600],
        enableVibrate: true,
        lockscreenVisibility:
          Notifications.AndroidNotificationVisibility.PUBLIC,
      }
    );
  }

  await Notifications.setNotificationCategoryAsync(
    OFFER_NOTIFICATION_CATEGORY,
    [
      {
        identifier: 'ACCEPT_OFFER',
        buttonTitle: 'Accept',
        options: {
          opensAppToForeground: true,
        },
      },
      {
        identifier: 'REJECT_OFFER',
        buttonTitle: 'Reject',
        options: {
          isDestructive: true,
          opensAppToForeground: false,
        },
      },
    ]
  );
}

export async function triggerIncomingBookingRing(
  offer: {
    bookingItemId: string;
    waterCategory: string;
    capacityLiters: number;
  }
): Promise<void> {
  // Expo Go aur development build dono mein vibration + looping TONE.mpeg ring.
  Vibration.vibrate([0, 700, 300, 700, 300, 700]);
  void startOrderRingLoop();

  if (isExpoGo) {
    return;
  }

  const Notifications = await import('expo-notifications');

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'New Tanker Booking Request!',
      body: `${offer.capacityLiters}L ${offer.waterCategory} tanker requested. Tap to Accept or Reject.`,
      sound: 'default',
      categoryIdentifier: OFFER_NOTIFICATION_CATEGORY,
      data: {
        bookingItemId: offer.bookingItemId,
      },
    },
    trigger: null,
  });
}

export async function connectSupplierOfferSocket(
  supplierId: string,
  onOfferReceived: () => void
): Promise<() => void> {
  const token = await supplierTokenStorage.getAccessToken();

  if (!token || !supplierId) {
    return () => {};
  }

  const socket: Socket = io(SOCKET_URL, {
    auth: { token },
    reconnection: true,
  });

  socket.on('connect', () => {
    socket.emit(SOCKET_EVENTS.JOIN_SUPPLIER_ROOM, supplierId);
  });

  socket.on(
    SOCKET_EVENTS.SUPPLIER_OFFER_RECEIVED,
    (payload: {
      bookingItemId: string;
      waterCategory: string;
      capacityLiters: number;
    }) => {
      void triggerIncomingBookingRing(payload).catch((error) => {
        console.warn('Booking notification error:', error);
      });

      onOfferReceived();
    }
  );

  // Notification response listener only in development/production builds.
  let sub: { remove: () => void } | undefined;

  if (!isExpoGo) {
    const Notifications = await import('expo-notifications');

    sub = Notifications.addNotificationResponseReceivedListener(
      async (response) => {
        const actionId = response.actionIdentifier;

        const itemId = response.notification.request.content.data
          ?.bookingItemId as string | undefined;

        if (actionId === 'REJECT_OFFER' && itemId) {
          try {
            stopOrderRingLoop();
            await supplierApi.suppliers.rejectOffer(
              itemId,
              'Rejected from notification'
            );

            onOfferReceived();
          } catch (error) {
            console.warn(
              'Could not reject offer from notification:',
              error
            );
          }
        }
      }
    );
  }

  return () => {
    sub?.remove();
    socket.disconnect();
  };
}

export async function registerSupplierPushToken(): Promise<void> {
  if (isExpoGo || Platform.OS === 'web') return;
  try {
    await configureSupplierNotifications();
    const Notifications = await import('expo-notifications');
    const perm = await Notifications.getPermissionsAsync();
    let finalStatus = perm.status;
    if (finalStatus !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      finalStatus = req.status;
    }
    if (finalStatus !== 'granted') return;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ||
      '6e3d6683-e87c-4026-a6a0-6831bf02cff6';
    const tokenObj = await Notifications.getExpoPushTokenAsync({ projectId });
    if (tokenObj?.data) {
      await supplierHttpClient.post('/notifications/push-token', { token: tokenObj.data });
    }
  } catch (err) {
    console.warn('registerSupplierPushToken error:', err);
  }
}

export async function subscribeNotificationTap(onOpenBookings: () => void): Promise<() => void> {
  if (isExpoGo || Platform.OS === 'web') return () => {};
  const Notifications = await import('expo-notifications');

  // Handle cold start when app was completely closed and opened via notification tap
  const lastResp = await Notifications.getLastNotificationResponseAsync();
  const lastScreen = lastResp?.notification?.request?.content?.data?.screen;
  const lastItem = lastResp?.notification?.request?.content?.data?.bookingItemId;
  if (lastResp && (lastScreen === '/(tabs)/bookings' || lastItem)) {
    onOpenBookings();
  }

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const actionId = response.actionIdentifier;
    if (actionId === 'REJECT_OFFER') return;
    const data = response.notification.request.content.data as
      | { screen?: string; bookingItemId?: string }
      | undefined;
    if (data?.screen === '/(tabs)/bookings' || data?.bookingItemId) {
      onOpenBookings();
    }
  });

  return () => sub.remove();
}
