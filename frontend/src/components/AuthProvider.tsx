'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch } from '@/lib/api';

export type UserRole = 'student' | 'faculty' | 'admin';

export interface AuthUserProfile {
  id: string;
  email: string;
  role: UserRole;
  status: 'active' | 'blocked';
  hodFlag: boolean;
  fullName: string | null;
  usn?: string;
  departmentCode?: string;
  departmentName?: string;
  year?: number;
  currentSemester?: number;
  section?: string;
  batch?: number;
  designation?: string;
  permissions?: Array<'placement_cell' | 'achievers_committee'>;
}

interface AuthContextValue {
  user: AuthUserProfile | null;
  loading: boolean;
  refreshUser: () => Promise<AuthUserProfile | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: AuthUserProfile }>('/auth/me');
      setUser(res.user);
      return res.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      router.push('/login');
    }
  }, [router]);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
