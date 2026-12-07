import { createTankerSevaApi, HttpClient, type TokenStorageAdapter } from '@tankerseva/api-client';

const ACCESS_KEY = 'ts_customer_access_token';
const REFRESH_KEY = 'ts_customer_refresh_token';

export const webTokenStorage: TokenStorageAdapter = {
  getAccessToken: () => localStorage.getItem(ACCESS_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_KEY),
  setTokens: (access, refresh) => {
    localStorage.setItem(ACCESS_KEY, access);
    localStorage.setItem(REFRESH_KEY, refresh);
  },
  clearTokens: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  (import.meta.env.PROD
    ? 'https://tankerseva-production.up.railway.app/api/v1'
    : 'http://localhost:5000/api/v1');

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ??
  (import.meta.env.PROD
    ? 'https://tankerseva-production.up.railway.app'
    : 'http://localhost:5000');

export const httpClient = new HttpClient({
  baseUrl: API_BASE_URL,
  tokenStorage: webTokenStorage,
});

export const api = createTankerSevaApi(httpClient);
