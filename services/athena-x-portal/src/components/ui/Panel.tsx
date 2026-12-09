'use client';
import React, { useRef } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/cn';

/** Glass panel with a cursor-following spotlight border. */
export function Panel({ className, children, glow = 'amber', ...rest }: HTMLMotionProps<'div'> & { glow?: 'amber' | 'cyan' | 'rose' | 'emerald' }) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <motion.div ref={ref} onMouseMove={onMove} data-glow={glow} className={cn('ax-panel', className)} {...rest}>
      {children as React.ReactNode}
    </motion.div>
  );
}

export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
};

export const rise = {
  hidden: { opacity: 0, y: 18, filter: 'blur(6px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { type: 'spring', stiffness: 140, damping: 20 } },
};

export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn('text-[10px] uppercase tracking-[0.22em] text-zinc-500 font-semibold font-mono', className)}>{children}</span>;
}

export function PageHeader({ icon: Icon, eyebrow, title, subtitle, right, tone = 'amber' }: { icon: React.ComponentType<{ size?: number; className?: string }>; eyebrow: string; title: string; subtitle: string; right?: React.ReactNode; tone?: 'amber' | 'rose' | 'cyan' }) {
  const toneCls = tone === 'rose' ? 'text-rose-300 from-rose-500/25' : tone === 'cyan' ? 'text-cyan-300 from-cyan-500/25' : 'text-amber-300 from-amber-500/25';
  return (
    <motion.div variants={rise} className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2">
      <div className="flex items-center gap-4">
        <div className={cn('relative h-12 w-12 rounded-2xl bg-gradient-to-br to-transparent border border-white/10 flex items-center justify-center', toneCls)}>
          <Icon size={22} />
          <span className="absolute inset-0 rounded-2xl ax-ring" />
        </div>
        <div>
          <SectionLabel>{eyebrow}</SectionLabel>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight leading-tight ax-title">{title}</h1>
          <p className="text-[13px] text-zinc-400 mt-1 max-w-2xl">{subtitle}</p>
        </div>
      </div>
      {right}
    </motion.div>
  );
}
