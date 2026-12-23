import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../api';
import type { User } from '../types';

export interface RegisterPayload {
  username: string;
  password: string;
  fullName: string;
  telegramPhone: string;
  telegramUsername: string;
  acceptPrivacy: boolean;
  phone?: string;
  email?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  needsAdminSetup: boolean;
  refreshAuth: () => Promise<void>;
  login: (username: string, password: string, rememberMe?: boolean) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  setupAdmin: (payload: { username: string; password: string; fullName: string; phone?: string }) => Promise<User>;
  logout: () => Promise<void>;
  updateLocalUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: User | null; needsAdminSetup: boolean }>('/api/auth/me');
      setUser(data.user);
      setNeedsAdminSetup(Boolean(data.needsAdminSetup));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const login = useCallback(async (username: string, password: string, rememberMe = true) => {
    const data = await apiRequest<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, rememberMe }),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const data = await apiRequest<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const setupAdmin = useCallback(async (payload: { username: string; password: string; fullName: string; phone?: string }) => {
    const data = await apiRequest<{ user: User; token: string }>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    setUser(data.user);
    setNeedsAdminSetup(false);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch { /* ignore */ }
    setAuthToken(null);
    setUser(null);
  }, []);

  const updateLocalUser = useCallback((next: User) => {
    setUser(next);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, needsAdminSetup, refreshAuth, login, register, setupAdmin, logout, updateLocalUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
