'use client';

import { MotionConfig, motion } from 'motion/react';
import { usePathname } from 'next/navigation';
import { ReactNode, Suspense } from 'react';
import { Toaster } from 'sonner';

function TopProgressBar() {
  const pathname = usePathname();

  return (
    <motion.div
      key={pathname}
      aria-hidden="true"
      className="route-progress-bar"
      initial={{ scaleX: 0, opacity: 1 }}
      animate={{ scaleX: [0, 0.72, 1], opacity: [1, 1, 0] }}
      transition={{ duration: 0.42, times: [0, 0.65, 1], ease: 'easeOut' }}
    />
  );
}

export function UiProviders({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={null}>
        <TopProgressBar />
      </Suspense>
      {children}
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        toastOptions={{
          style: {
            fontFamily: 'var(--font-body), system-ui, sans-serif',
            borderRadius: '10px',
          },
        }}
      />
    </MotionConfig>
  );
}
