'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { BrandLogo } from '@/components/BrandLogo';
import { roleHome } from '@/lib/types';

/** Beranda root diarahkan ke dashboard sesuai peran pengguna yang sedang login. */
export default function HomePage() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) {
      router.replace(roleHome(user.role));
    }
  }, [user, router]);

  return (
    <div className="splash" role="status" aria-live="polite">
      <div className="splash-inner">
        <BrandLogo variant="mark" surface="light" className="splash-logo-pulse" />
        <span>Mengarahkan ke beranda Anda...</span>
      </div>
    </div>
  );
}
