import Image from 'next/image';
import { APP_NAME } from '@/lib/config';

export interface BrandLogoProps {
  variant?: 'full' | 'compact' | 'mark';
  surface?: 'light' | 'dark';
  className?: string;
}

export function BrandLogo({
  variant = 'full',
  surface = 'light',
  className,
}: BrandLogoProps) {
  const extra = className ? ` ${className}` : '';

  if (variant === 'full') {
    return (
      <div
        className={`brand-logo brand-logo-full brand-surface-${surface}${extra}`}
      >
        <div
          className={
            surface === 'dark' ? 'brand-badge-dark brand-badge-full' : undefined
          }
        >
          <Image
            src="/logo-paw-lms-full.png"
            alt="PAW LMS"
            width={140}
            height={134}
            unoptimized
            priority
            className={surface === 'light' ? 'brand-img-light' : 'brand-img'}
          />
        </div>
      </div>
    );
  }

  if (variant === 'mark') {
    return (
      <div
        className={`brand-logo brand-logo-mark brand-surface-${surface}${extra}`}
      >
        <div
          className={
            surface === 'dark' ? 'brand-badge-dark brand-badge-mark' : undefined
          }
        >
          <Image
            src="/logo-paw-lms-mark.png"
            alt="PAW LMS"
            width={48}
            height={48}
            unoptimized
            priority
            className={surface === 'light' ? 'brand-img-light' : 'brand-img'}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`brand-logo brand-logo-compact brand-surface-${surface}${extra}`}
    >
      <span
        className={
          surface === 'dark'
            ? 'brand-badge-dark brand-badge-compact'
            : 'brand-badge-light'
        }
      >
        <Image
          src="/logo-paw-lms-mark.png"
          alt="PAW LMS"
          width={32}
          height={32}
          unoptimized
          priority
          className={surface === 'light' ? 'brand-img-light' : 'brand-img'}
        />
      </span>
      <span className="brand-text">
        <span className="brand-name">{APP_NAME}</span>
        <span className="brand-sub">Learning Management</span>
      </span>
    </div>
  );
}
