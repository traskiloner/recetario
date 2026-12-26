import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { AuthResponseDTO, SystemStatusDTO, UserDTO } from '@recetario/shared';
import { api, clearStoredTokens, getStoredTokens, setStoredTokens } from '../lib/api';

interface AuthContextValue {
  user: UserDTO | null;
  systemStatus: SystemStatusDTO | null;
  loading: boolean;
  setSession: (auth: AuthResponseDTO) => void;
  refreshSystemStatus: () => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatusDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSystemStatus = useCallback(async () => {
    try {
      const status = await api.getSystemStatus();
      setSystemStatus(status);
    } catch {
      setSystemStatus({
        needsAdminSetup: false,
        allowPublicRegistration: false,
        siteTitle: 'Recetario',
        siteSubtitle: 'Cocina casera hecha a mano y con robot de cocina',
      });
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const { accessToken, refreshToken } = getStoredTokens();
    if (!accessToken && !refreshToken) {
      setUser(null);
      return;
    }
    try {
      const me = await api.getMe();
      setUser(me);
    } catch {
      clearStoredTokens();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([refreshSystemStatus(), refreshUser()]);
      setLoading(false);
    })();
  }, [refreshSystemStatus, refreshUser]);

  const setSession = useCallback((auth: AuthResponseDTO) => {
    setStoredTokens(auth.accessToken, auth.refreshToken);
    setUser(auth.user);
    setSystemStatus((prev) => (prev ? { ...prev, needsAdminSetup: false } : prev));
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        systemStatus,
        loading,
        setSession,
        refreshSystemStatus,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
