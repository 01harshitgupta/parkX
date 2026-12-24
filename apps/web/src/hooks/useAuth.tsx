'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { UserDTO } from '@parkx/shared';
import { apiFetch, setAccessToken } from '@/lib/api';

interface AuthContextValue {
  user: UserDTO | null;
  loading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  canManageLots: boolean;
  login: (email: string, password: string) => Promise<UserDTO>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    vehiclePlate?: string;
    vehicleType?: string;
  }) => Promise<UserDTO>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserDTO | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: UserDTO }>('/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
      setAccessToken(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    // Skip /auth/refresh for guests to eliminate pointless 401 calls and speed up initial paint
    const hasSessionHint =
      typeof document !== 'undefined' && document.cookie.includes('parkx_has_session=1');
    if (!hasSessionHint) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const refreshed = await apiFetch<{ user: UserDTO; accessToken: string }>('/auth/refresh', {
          method: 'POST',
          skipAuthRefresh: true,
        });
        if (mounted) {
          setAccessToken(refreshed.accessToken);
          setUser(refreshed.user);
        }
      } catch {
        if (mounted) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch<{ user: UserDTO; accessToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      vehiclePlate?: string;
      vehicleType?: string;
    }) => {
      const data = await apiFetch<{ user: UserDTO; accessToken: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
        skipAuthRefresh: true,
      });
      setAccessToken(data.accessToken);
      setUser(data.user);
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // Ignore network errors during logout
    }
    setAccessToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'ADMIN',
        isOwner: user?.role === 'OWNER',
        canManageLots: user?.role === 'ADMIN' || user?.role === 'OWNER',
        login,
        register,
        logout,
        refreshUser,
        setUser,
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
