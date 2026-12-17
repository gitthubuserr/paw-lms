'use client';

import { LogOut, Menu, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { NAV_ITEMS } from '@/lib/navigation';
import { ROLE_LABEL, roleHome } from '@/lib/types';
import { useAuth } from './AuthProvider';
import { BrandLogo } from './BrandLogo';
import { CommandPalette, NavIcon } from './CommandPalette';

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpenedAt, setDrawerOpenedAt] = useState<string | null>(null);
  const drawerOpen = drawerOpenedAt === pathname;

  useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [loading, user, pathname, router]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpenedAt(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  if (loading || !user) {
    return (
      <div className="splash" role="status" aria-live="polite">
        <div className="splash-inner">
          <BrandLogo variant="mark" surface="light" className="splash-logo-pulse" />
          <span>Memuat sesi Anda...</span>
        </div>
      </div>
    );
  }

  const items = NAV_ITEMS.filter((i) => i.roles.includes(user.role));

  const renderSidebarContent = (isDrawer: boolean) => (
    <>
      <div className="sidebar-top">
        <Link
          href={roleHome(user.role)}
          className="sidebar-brand"
          aria-label="PAW LMS - Beranda"
          onClick={() => {
            if (isDrawer) setDrawerOpenedAt(null);
          }}
        >
          <BrandLogo variant="compact" surface="dark" />
        </Link>
        {isDrawer && (
          <button
            type="button"
            className="drawer-close-btn"
            aria-label="Tutup menu"
            onClick={() => setDrawerOpenedAt(null)}
          >
            <X size={20} />
          </button>
        )}
      </div>

      <button
        type="button"
        className="sidebar-search-btn"
        onClick={() => {
          if (isDrawer) setDrawerOpenedAt(null);
          setPaletteOpen(true);
        }}
      >
        <Search size={15} aria-hidden="true" />
        <span className="flex-1 text-left">Cari cepat...</span>
        {!isDrawer && <kbd className="sidebar-kbd">Ctrl+K</kbd>}
      </button>

      <nav aria-label={isDrawer ? 'Menu utama (seluler)' : 'Menu utama'}>
        {items.map((item) => {
          const href =
            typeof item.href === 'function' ? item.href(user.role) : item.href;
          const active = item.exact
            ? pathname === href
            : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={item.label}
              href={href}
              className={active ? 'nav-link active' : 'nav-link'}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                if (isDrawer) setDrawerOpenedAt(null);
              }}
            >
              {active && !isDrawer && (
                <motion.span
                  layoutId="sidebar-active-indicator"
                  className="nav-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  aria-hidden="true"
                />
              )}
              {active && isDrawer && (
                <span className="nav-active-pill" aria-hidden="true" />
              )}
              <span className="nav-link-inner">
                <NavIcon name={item.icon} size={17} />
                <span>{item.label}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-foot">
        <div className="who">
          <span className="who-name">{user.name}</span>
          <span className="who-role">{ROLE_LABEL[user.role]}</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost-light inline-flex items-center justify-center gap-2"
          onClick={logout}
        >
          <LogOut size={15} aria-hidden="true" />
          <span>Keluar</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar sidebar-desktop">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Topbar (< 860px) */}
      <header className="mobile-topbar">
        <Link
          href={roleHome(user.role)}
          className="sidebar-brand"
          aria-label="PAW LMS - Beranda"
        >
          <BrandLogo variant="compact" surface="dark" />
        </Link>
        <div className="mobile-topbar-actions">
          <button
            type="button"
            className="mobile-icon-btn"
            aria-label="Cari cepat"
            onClick={() => setPaletteOpen(true)}
          >
            <Search size={19} />
          </button>
          <button
            type="button"
            className="mobile-icon-btn"
            aria-label="Buka menu navigasi"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpenedAt(pathname)}
          >
            <Menu size={20} />
          </button>
        </div>
      </header>

      {/* Mobile Slide-over Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            className="drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setDrawerOpenedAt(null)}
          >
            <motion.aside
              className="sidebar sidebar-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="content">{children}</main>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
