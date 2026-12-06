import { create } from 'zustand';
import type { UserDTO } from '@tankerseva/shared-types';
import { supplierApi, supplierTokenStorage } from '../services/api';

interface SupplierAuthState {
  user: UserDTO | null;
  isLoading: boolean;
  initialize: () => Promise<void>;
  setSession: (user: UserDTO, access: string, refresh: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useSupplierAuthStore = create<SupplierAuthState>((set) => ({
  user: null,
  isLoading: true,
  initialize: async () => {
    const token = await supplierTokenStorage.getAccessToken();
    if (!token) {
      set({ user: null, isLoading: false });
      return;
    }
    try {
      const res = await supplierApi.auth.me();
      set({ user: res.data.user, isLoading: false });
    } catch {
      await supplierTokenStorage.clearTokens();
      set({ user: null, isLoading: false });
    }
  },
  setSession: async (user, access, refresh) => {
    await supplierTokenStorage.setTokens(access, refresh);
    set({ user, isLoading: false });
  },
  logout: async () => {
    try {
      const refresh = await supplierTokenStorage.getRefreshToken();
      await supplierApi.auth.logout(refresh ?? undefined);
    } catch {
      // ignore
    } finally {
      await supplierTokenStorage.clearTokens();
      set({ user: null });
    }
  },
}));
