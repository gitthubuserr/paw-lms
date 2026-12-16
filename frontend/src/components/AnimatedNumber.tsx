'use client';

import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';

export interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  className?: string;
}

function formatNumber(n: number, decimals: number): string {
  return decimals > 0 ? n.toFixed(decimals) : String(Math.round(n));
}

export function AnimatedNumber({
  value,
  decimals = 0,
  className,
}: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion();
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const prevValueRef = useRef<number>(0);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (prefersReduced) {
      el.textContent = formatNumber(value, decimals);
      prevValueRef.current = value;
      return;
    }

    const from = prevValueRef.current;
    const controls = animate(from, value, {
      duration: 0.45,
      ease: 'easeOut',
      onUpdate: (latest) => {
        prevValueRef.current = latest;
        if (spanRef.current) {
          spanRef.current.textContent = formatNumber(latest, decimals);
        }
      },
      onComplete: () => {
        prevValueRef.current = value;
        if (spanRef.current) {
          spanRef.current.textContent = formatNumber(value, decimals);
        }
      },
    });

    return () => {
      controls.stop();
    };
  }, [value, decimals, prefersReduced]);

  return (
    <span ref={spanRef} className={className} suppressHydrationWarning>
      {formatNumber(prefersReduced ? value : 0, decimals)}
    </span>
  );
}
