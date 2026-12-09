'use client';

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { usePathname, useRouter } from 'next/navigation';
import { roleHome, User } from '@/lib/types';
import { authService } from '@/services/auth';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

const publicRoutes = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
];

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const isPublicRoute = publicRoutes.includes(pathname);

  // Periksa session dari backend
  useEffect(() => {
    authService
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // Proteksi route
  useEffect(() => {
    if (loading) return;

    if (!user && !isPublicRoute) {
      router.replace('/login');
    } else if (user && isPublicRoute) {
      router.replace(roleHome(user.role));
    }
  }, [user, loading, isPublicRoute, router]);

  const login = useCallback(async (email: string, password: string) => {
    const u = await authService.login(email, password);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      router.replace('/login');
    }
  }, [router]);

  const value = useMemo(
    () => ({ user, loading, login, logout, setUser }),
    [user, loading, login, logout]
  );

  // Tunggu sampai session selesai diperiksa
  if (loading) {
    return <div>Memeriksa autentikasi...</div>;
  }

  // Cegah protected page tampil sebelum redirect
  if (!user && !isPublicRoute) {
    return null;
  }

  // Cegah login/register tampil jika sudah login
  if (user && isPublicRoute) {
    return null;
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth harus dipakai di dalam <AuthProvider>');
  }

  return ctx;
}