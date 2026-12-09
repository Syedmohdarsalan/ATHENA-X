'use client';
import { useEffect, useRef } from 'react';
import { animate, useInView, useReducedMotion } from 'framer-motion';

export function AnimatedNumber({ value, decimals = 0, prefix = '', suffix = '', className }: { value: number; decimals?: number; prefix?: string; suffix?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    const fmt = (v: number) => `${prefix}${v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;
    if (reduce) { el.textContent = fmt(value); prev.current = value; return; }
    const controls = animate(prev.current, value, { duration: prev.current === 0 ? 1.4 : 0.6, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => { el.textContent = fmt(v); } });
    prev.current = value;
    return () => controls.stop();
  }, [value, decimals, prefix, suffix, inView, reduce]);
  return <span ref={ref} className={className}>{`${prefix}0${suffix}`}</span>;
}
