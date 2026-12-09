'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AthenaMark } from '../shell/Logo';

const LINES = [
  'mounting digital twin · 7 services · 11 edges',
  'syncing knowledge graph relations',
  'arming OPA policy shield · 4 rules',
  'warming supervisor agent · tools ready',
  'telemetry stream online',
];

/** First-visit cinematic boot. Skips on click, on repeat visits and for reduced motion. */
export function BootSequence() {
  const [show, setShow] = useState(true);
  const [line, setLine] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (sessionStorage.getItem('ax-booted') || reduce || navigator.webdriver && !location.search.includes('boot')) {
      setShow(false);
      return;
    }
    sessionStorage.setItem('ax-booted', '1');
    const timers = LINES.map((_, i) => setTimeout(() => setLine(i + 1), 450 + i * 330));
    timers.push(setTimeout(() => setShow(false), 450 + LINES.length * 330 + 650));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[100] bg-[#05060a] flex items-center justify-center cursor-pointer"
          onClick={() => setShow(false)}
          exit={{ clipPath: 'circle(0% at 50% 50%)', opacity: 0.6 }}
          initial={{ clipPath: 'circle(150% at 50% 50%)' }}
          transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
        >
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute left-0 right-0 h-1/3 bg-gradient-to-b from-transparent via-amber-400/[0.06] to-transparent animate-scan" />
          </div>
          <div className="flex flex-col items-center gap-7 w-[min(420px,86vw)]">
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 14 }} className="relative">
              <div className="absolute inset-0 blur-2xl bg-amber-400/30 rounded-full" />
              <AthenaMark size={84} draw />
            </motion.div>
            <motion.div initial={{ opacity: 0, letterSpacing: '0.6em' }} animate={{ opacity: 1, letterSpacing: '0.28em' }} transition={{ delay: 0.3, duration: 1 }} className="font-display text-2xl font-semibold text-white">
              ATHENA<span className="text-amber-400">-X</span>
            </motion.div>
            <div className="w-full font-mono text-[11px] text-zinc-500 space-y-1.5 h-[96px]">
              {LINES.slice(0, line).map((l) => (
                <motion.div key={l} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2">
                  <span className="text-emerald-400">✓</span> {l}
                </motion.div>
              ))}
            </div>
            <div className="w-full h-[2px] bg-white/5 rounded-full overflow-hidden">
              <motion.div className="h-full bg-gradient-to-r from-amber-300 via-amber-500 to-cyan-400" initial={{ width: '0%' }} animate={{ width: `${(line / LINES.length) * 100}%` }} transition={{ ease: 'easeOut' }} />
            </div>
            <div className="text-[10px] font-mono text-zinc-600">click to skip</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
