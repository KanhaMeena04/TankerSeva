import { create } from 'zustand';
import type { UserDTO } from '@tankerseva/shared-types';
import { adminApi, adminTokenStorage } from '../services/api';

interface AdminAuthState {
  user: UserDTO | null;
  isInitialized: boolean;
  setSession: (user: UserDTO, accessToken: string, refreshToken: string) => void;
  initialize: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAdminAuthStore = create<AdminAuthState>((set) => ({
  user: null,
  isInitialized: false,
  setSession: (user, accessToken, refreshToken) => {
    adminTokenStorage.setTokens(accessToken, refreshToken);
    set({ user, isInitialized: true });
  },
  initialize: async () => {
    const token = adminTokenStorage.getAccessToken();
    if (!token) {
      set({ user: null, isInitialized: true });
      return;
    }
    try {
      const res = await adminApi.auth.me();
      set({ user: res.data.user, isInitialized: true });
    } catch {
      adminTokenStorage.clearTokens();
      set({ user: null, isInitialized: true });
    }
  },
  logout: async () => {
    try {
      const refreshToken = (await adminTokenStorage.getRefreshToken()) ?? undefined;
      await adminApi.auth.logout(refreshToken);
    } catch {
      // ignore
    } finally {
      adminTokenStorage.clearTokens();
      set({ user: null });
    }
  },
}));
