import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createTankerSevaApi, HttpClient, type TokenStorageAdapter } from '@tankerseva/api-client';

const ACCESS_KEY = 'ts_cust_mobile_access';
const REFRESH_KEY = 'ts_cust_mobile_refresh';
const ONBOARDING_SEEN_KEY = 'ts_cust_onboarding_seen';

export async function markOnboardingSeen(): Promise<void> {
  if (Platform.OS === 'web') {
    getWebStorage()?.setItem(ONBOARDING_SEEN_KEY, '1');
    return;
  }
  await SecureStore.setItemAsync(ONBOARDING_SEEN_KEY, '1');
}

export async function hasSeenOnboarding(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return getWebStorage()?.getItem(ONBOARDING_SEEN_KEY) === '1';
  }
  return (await SecureStore.getItemAsync(ONBOARDING_SEEN_KEY)) === '1';
}

interface WebStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getWebStorage(): WebStorage | undefined {
  return (globalThis as { localStorage?: WebStorage }).localStorage;
}

export const mobileTokenStorage: TokenStorageAdapter = {
  getAccessToken: async () =>
    Platform.OS === 'web'
      ? (getWebStorage()?.getItem(ACCESS_KEY) ?? null)
      : SecureStore.getItemAsync(ACCESS_KEY),
  getRefreshToken: async () =>
    Platform.OS === 'web'
      ? (getWebStorage()?.getItem(REFRESH_KEY) ?? null)
      : SecureStore.getItemAsync(REFRESH_KEY),
  setTokens: async (access, refresh) => {
    if (Platform.OS === 'web') {
      const storage = getWebStorage();
      storage?.setItem(ACCESS_KEY, access);
      storage?.setItem(REFRESH_KEY, refresh);
      return;
    }
    await SecureStore.setItemAsync(ACCESS_KEY, access);
    await SecureStore.setItemAsync(REFRESH_KEY, refresh);
  },
  clearTokens: async () => {
    if (Platform.OS === 'web') {
      const storage = getWebStorage();
      storage?.removeItem(ACCESS_KEY);
      storage?.removeItem(REFRESH_KEY);
      return;
    }
    await SecureStore.deleteItemAsync(ACCESS_KEY);
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  },
};

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://tankerseva.onrender.com/api/v1';

export const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL ?? 'https://tankerseva.onrender.com';

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export const customerHttpClient = new HttpClient({
  baseUrl: API_BASE_URL,
  tokenStorage: mobileTokenStorage,
  onUnauthorized: () => unauthorizedHandler?.(),
});

export const customerApi = createTankerSevaApi(customerHttpClient);
