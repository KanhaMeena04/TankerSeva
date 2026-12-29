import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createTankerSevaApi, HttpClient, type TokenStorageAdapter } from '@tankerseva/api-client';

const ACCESS_KEY = 'ts_sup_mobile_access';
const REFRESH_KEY = 'ts_sup_mobile_refresh';

interface WebStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getWebStorage(): WebStorage | undefined {
  return (globalThis as { localStorage?: WebStorage }).localStorage;
}

export const supplierTokenStorage: TokenStorageAdapter = {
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

export const supplierHttpClient = new HttpClient({
  baseUrl: API_BASE_URL,
  tokenStorage: supplierTokenStorage,
});

export const supplierApi = createTankerSevaApi(supplierHttpClient);

export async function uploadSupplierImage(
  uri: string,
  folder = 'suppliers'
): Promise<string | undefined> {
  if (!uri) return undefined;
  if (/^https?:\/\//i.test(uri)) return uri;

  const token = await supplierTokenStorage.getAccessToken();
  const formData = new FormData();
  const filename = uri.split('/').pop()?.split('?')[0] || `photo-${Date.now()}.jpg`;
  const ext = filename.split('.').pop()?.toLowerCase();
  const mimeType =
    ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  const appendField = (formData as unknown as {
    append: (key: string, value: unknown, name?: string) => void;
  }).append.bind(formData);

  if (Platform.OS === 'web') {
    const resp = await fetch(uri);
    const blob = await resp.blob();
    appendField('file', blob, filename);
    formData.append('folder', folder);

    const res = await fetch(`${API_BASE_URL}/uploads`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as {
      data?: { fileKey?: string; url?: string; signedDownloadPath?: string };
    };
    return json.data?.url || json.data?.signedDownloadPath || json.data?.fileKey;
  }

  // Native (Android/iOS): Read URI as base64 data URL and upload via JSON POST /uploads/base64
  // so Android NetworkingModule never hits "Unsupported FormDataPart implementation".
  try {
    const resp = await fetch(uri);
    const blob = await resp.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read image data'));
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(blob);
    });

    const jsonRes = await supplierHttpClient.post<{
      fileKey?: string;
      url?: string;
      signedDownloadPath?: string;
    }>('/uploads/base64', {
      base64: dataUrl,
      filename,
      mimeType,
      folder,
    });
    return jsonRes.data?.url || jsonRes.data?.signedDownloadPath || jsonRes.data?.fileKey;
  } catch {
    return undefined;
  }
}
