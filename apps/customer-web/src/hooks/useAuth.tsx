import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserDTO } from '@tankerseva/shared-types';
import { api, webTokenStorage } from '../services/api';

interface AuthContextValue {
  user: UserDTO | null;
  isLoading: boolean;
  setSession: (user: UserDTO, accessToken: string, refreshToken: string) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = webTokenStorage.getAccessToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const res = await api.auth.me();
      setUser(res.data.user);
    } catch {
      webTokenStorage.clearTokens();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const setSession = useCallback(
    (nextUser: UserDTO, accessToken: string, refreshToken: string) => {
      webTokenStorage.setTokens(accessToken, refreshToken);
      setUser(nextUser);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      const refreshToken = (await webTokenStorage.getRefreshToken()) ?? undefined;
      await api.auth.logout(refreshToken);
    } catch {
      // ignore logout transport error
    } finally {
      webTokenStorage.clearTokens();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, setSession, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
