'use client';

import { Command } from 'cmdk';
import {
  Award,
  BookOpen,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Search,
  UserCircle,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { NAV_ITEMS, NavIconName } from '@/lib/navigation';
import { request } from '@/services/api';
import { useAuth } from './AuthProvider';

interface QuickClassItem {
  id: number;
  name: string;
  lecturerName?: string;
}

interface RawClassItem {
  id: number;
  name: string;
  lecturerId: number;
  lecturer?: { name: string };
}

interface RawEnrollmentItem {
  id: number;
  class: {
    id: number;
    name: string;
    lecturer?: { name: string };
  };
}

export function NavIcon({
  name,
  size = 18,
}: {
  name: NavIconName;
  size?: number;
}) {
  switch (name) {
    case 'LayoutDashboard':
      return <LayoutDashboard size={size} aria-hidden="true" />;
    case 'Users':
      return <Users size={size} aria-hidden="true" />;
    case 'BookOpen':
      return <BookOpen size={size} aria-hidden="true" />;
    case 'GraduationCap':
      return <GraduationCap size={size} aria-hidden="true" />;
    case 'FileText':
      return <FileText size={size} aria-hidden="true" />;
    case 'Award':
      return <Award size={size} aria-hidden="true" />;
    case 'UserCircle':
      return <UserCircle size={size} aria-hidden="true" />;
  }
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [classes, setClasses] = useState<QuickClassItem[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const loadedForUserRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === 'Escape' && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open || !user) return;
    if (loadedForUserRef.current === user.id) return;

    let cancelled = false;
    async function loadClasses() {
      setLoadingClasses(true);
      try {
        if (user?.role === 'STUDENT') {
          const res = await request<RawEnrollmentItem[]>(
            '/enrollments/my-classes',
          );
          if (!cancelled) {
            setClasses(
              (res.data ?? []).map((item) => ({
                id: item.class.id,
                name: item.class.name,
                lecturerName: item.class.lecturer?.name,
              })),
            );
            loadedForUserRef.current = user.id;
          }
        } else {
          const res = await request<RawClassItem[]>('/classes');
          if (!cancelled) {
            const list = res.data ?? [];
            const scoped =
              user?.role === 'LECTURER'
                ? list.filter((c) => c.lecturerId === user.id)
                : list;
            setClasses(
              scoped.map((c) => ({
                id: c.id,
                name: c.name,
                lecturerName: c.lecturer?.name,
              })),
            );
            loadedForUserRef.current = user?.id ?? null;
          }
        }
      } catch {
        if (!cancelled) setClasses([]);
      } finally {
        if (!cancelled) setLoadingClasses(false);
      }
    }

    void loadClasses();
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  if (!user) return null;

  const navItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cmdk-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={() => onOpenChange(false)}
        >
          <motion.div
            className="cmdk-dialog"
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
          >
            <Command label="Pencarian cepat PAW LMS">
              <div className="cmdk-input-wrap">
                <Search size={18} className="cmdk-search-icon" aria-hidden="true" />
                <Command.Input
                  autoFocus
                  placeholder="Cari menu, kelas, atau aksi cepat..."
                  className="cmdk-input"
                />
                <kbd className="cmdk-kbd">Esc</kbd>
              </div>

              <Command.List className="cmdk-list">
                <Command.Empty className="cmdk-empty">
                  Tidak ada hasil yang cocok.
                </Command.Empty>

                <Command.Group heading="Navigasi" className="cmdk-group">
                  {navItems.map((item) => {
                    const href =
                      typeof item.href === 'function'
                        ? item.href(user.role)
                        : item.href;
                    return (
                      <Command.Item
                        key={item.label}
                        value={`${item.label} ${href}`}
                        onSelect={() => go(href)}
                        className="cmdk-item"
                      >
                        <NavIcon name={item.icon} size={16} />
                        <span>{item.label}</span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>

                {(loadingClasses || classes.length > 0) && (
                  <Command.Group heading="Kelas" className="cmdk-group">
                    {loadingClasses ? (
                      <div className="cmdk-loading">Memuat daftar kelas...</div>
                    ) : (
                      classes.map((cls) => (
                        <Command.Item
                          key={cls.id}
                          value={`kelas ${cls.name} ${cls.lecturerName ?? ''}`}
                          onSelect={() => go(`/classes/${cls.id}`)}
                          className="cmdk-item"
                        >
                          <BookOpen size={16} aria-hidden="true" />
                          <span className="flex-1 truncate">{cls.name}</span>
                          {cls.lecturerName && (
                            <span className="cmdk-item-meta">
                              {cls.lecturerName}
                            </span>
                          )}
                        </Command.Item>
                      ))
                    )}
                  </Command.Group>
                )}

                <Command.Group heading="Aksi Cepat" className="cmdk-group">
                  <Command.Item
                    value="profil pengaturan akun kata sandi"
                    onSelect={() => go('/profile')}
                    className="cmdk-item"
                  >
                    <UserCircle size={16} aria-hidden="true" />
                    <span>Buka Profil &amp; Keamanan Akun</span>
                  </Command.Item>
                  <Command.Item
                    value="keluar logout sesi"
                    onSelect={() => {
                      onOpenChange(false);
                      void logout();
                    }}
                    className="cmdk-item cmdk-item-danger"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span>Keluar dari PAW LMS</span>
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
