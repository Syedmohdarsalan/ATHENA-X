'use client';
import { motion } from 'framer-motion';

export function AthenaMark({ size = 32, draw = false }: { size?: number; draw?: boolean }) {
  const path = { hidden: { pathLength: 0, opacity: 0 }, show: { pathLength: 1, opacity: 1, transition: { duration: 1.2, ease: [0.65, 0, 0.35, 1] } } };
  return (
    <motion.svg width={size} height={size} viewBox="0 0 48 48" initial={draw ? 'hidden' : false} animate="show" aria-hidden>
      <defs>
        <linearGradient id="axg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset=".55" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <motion.path variants={path} d="M24 4 L43 40 H5 Z" fill="none" stroke="url(#axg)" strokeWidth="2.4" strokeLinejoin="round" />
      <motion.path variants={path} d="M14 30 H34 M24 12 L24 40" fill="none" stroke="url(#axg)" strokeWidth="2" strokeLinecap="round" />
      <motion.circle variants={path} cx="24" cy="26" r="4.5" fill="none" stroke="#fde68a" strokeWidth="2" />
    </motion.svg>
  );
}
