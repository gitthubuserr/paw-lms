'use client';

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { usePathname, useRouter } from 'next/navigation';
import { roleHome, User } from '@/lib/types';
import { setUnauthorizedHandler } from '@/services/api';
import { authService } from '@/services/auth';
import { BrandLogo } from './BrandLogo';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

const publicRoutes = ['/login', '/register'];

function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const handlingUnauthorizedRef = useRef(false);

  const isPublicRoute = publicRoutes.includes(pathname);

  // Daftarkan handler global 401 (sesi habis / akun dinonaktifkan di tengah sesi)
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (handlingUnauthorizedRef.current) return;
      handlingUnauthorizedRef.current = true;
      void authService
        .logout()
        .catch(() => {})
        .finally(() => {
          setUser(null);
        });
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  // Periksa session dari backend
  useEffect(() => {
    authService
      .me()
      .then((u) => {
        handlingUnauthorizedRef.current = false;
        setUser(u);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // Proteksi route
  useEffect(() => {
    if (loading) return;

    if (!user && !isPublicRoute) {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const fullPath = `${pathname}${search}`;
      const nextParam =
        fullPath && fullPath !== '/' ? `?next=${encodeURIComponent(fullPath)}` : '';
      router.replace(`/login${nextParam}`);
    } else if (user && isPublicRoute) {
      const nextParam =
        typeof window !== 'undefined'
          ? safeNext(new URLSearchParams(window.location.search).get('next'))
          : null;
      router.replace(nextParam ?? roleHome(user.role));
    }
  }, [user, loading, isPublicRoute, pathname, router]);

  const login = useCallback(async (email: string, password: string) => {
    const u = await authService.login(email, password);
    handlingUnauthorizedRef.current = false;
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Gagal menghubungi endpoint logout:', error);
    } finally {
      setUser(null);
      handlingUnauthorizedRef.current = false;
      router.replace('/login');
    }
  }, [router]);

  const value = useMemo(
    () => ({ user, loading, login, logout, setUser }),
    [user, loading, login, logout]
  );

  // Tunggu sampai session selesai diperiksa
  if (loading) {
    return (
      <div className="splash" role="status" aria-live="polite">
        <div className="splash-inner">
          <BrandLogo variant="mark" surface="light" className="splash-logo-pulse" />
          <span>Memeriksa autentikasi...</span>
        </div>
      </div>
    );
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