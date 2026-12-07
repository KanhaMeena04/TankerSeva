import { createTankerSevaApi, HttpClient, type TokenStorageAdapter } from '@tankerseva/api-client';

const ACCESS_KEY = 'ts_admin_access_token';
const REFRESH_KEY = 'ts_admin_refresh_token';

export const adminTokenStorage: TokenStorageAdapter = {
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

export const adminHttpClient = new HttpClient({
  baseUrl: API_BASE_URL,
  tokenStorage: adminTokenStorage,
});

export const adminApi = createTankerSevaApi(adminHttpClient);
