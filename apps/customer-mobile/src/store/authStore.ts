import { create } from 'zustand';
import type { UserDTO } from '@tankerseva/shared-types';
import { customerApi, markOnboardingSeen, mobileTokenStorage, setUnauthorizedHandler } from '../services/api';

interface CustomerAuthState {
  user: UserDTO | null;
  isLoading: boolean;
  initialize: () => Promise<void>;
  setSession: (user: UserDTO, access: string, refresh: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useCustomerAuthStore = create<CustomerAuthState>((set) => ({
  user: null,
  isLoading: true,
  initialize: async () => {
    const token = await mobileTokenStorage.getAccessToken();
    if (!token) {
      set({ user: null, isLoading: false });
      return;
    }
    try {
      const res = await customerApi.auth.me();
      set({ user: res.data.user, isLoading: false });
    } catch {
      await mobileTokenStorage.clearTokens();
      set({ user: null, isLoading: false });
    }
  },
  setSession: async (user, access, refresh) => {
    await mobileTokenStorage.setTokens(access, refresh);
    await markOnboardingSeen().catch(() => {});
    set({ user, isLoading: false });
  },
  logout: async () => {
    try {
      const refresh = await mobileTokenStorage.getRefreshToken();
      await customerApi.auth.logout(refresh ?? undefined);
    } catch {
      // ignore
    } finally {
      await mobileTokenStorage.clearTokens();
      set({ user: null });
    }
  },
}));

setUnauthorizedHandler(() => {
  useCustomerAuthStore.setState({ user: null, isLoading: false });
});
