import * as SecureStore from 'expo-secure-store';
import { createTankerSevaApi, HttpClient, type TokenStorageAdapter } from '@tankerseva/api-client';

const ACCESS_KEY = 'ts_sup_mobile_access';
const REFRESH_KEY = 'ts_sup_mobile_refresh';

export const supplierTokenStorage: TokenStorageAdapter = {
  getAccessToken: () => SecureStore.getItemAsync(ACCESS_KEY),
  getRefreshToken: () => SecureStore.getItemAsync(REFRESH_KEY),
  setTokens: async (access, refresh) => {
    await SecureStore.setItemAsync(ACCESS_KEY, access);
    await SecureStore.setItemAsync(REFRESH_KEY, refresh);
  },
  clearTokens: async () => {
    await SecureStore.deleteItemAsync(ACCESS_KEY);
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  },
};

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://10.0.2.2:5000/api/v1';

export const SOCKET_URL =
  process.env.EXPO_PUBLIC_SOCKET_URL ?? 'http://10.0.2.2:5000';

export const supplierHttpClient = new HttpClient({
  baseUrl: API_BASE_URL,
  tokenStorage: supplierTokenStorage,
});

export const supplierApi = createTankerSevaApi(supplierHttpClient);
