import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import {
  Bricolage_Grotesque,
  Geist,
  Geist_Mono,
  Public_Sans,
} from 'next/font/google';
import { AuthProvider } from '@/components/AuthProvider';
import { BrandLogo } from '@/components/BrandLogo';
import { UiProviders } from '@/components/UiProviders';
import { APP_NAME } from '@/lib/config';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const display = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const body = Public_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description:
    'Platform pembelajaran daring untuk pengelolaan kelas, materi, tugas, dan penilaian.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0f3d33',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} ${body.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <UiProviders>
          <Suspense
            fallback={
              <div className="splash" role="status" aria-live="polite">
                <div className="splash-inner">
                  <BrandLogo variant="mark" surface="light" className="splash-logo-pulse" />
                  <span>Memeriksa autentikasi...</span>
                </div>
              </div>
            }
          >
            <AuthProvider>{children}</AuthProvider>
          </Suspense>
        </UiProviders>
      </body>
    </html>
  );
}
