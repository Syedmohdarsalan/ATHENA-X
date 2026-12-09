'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Sparkles, CornerDownLeft, Cpu, FileText, Server } from 'lucide-react';
import { useAthena } from '@/lib/store';
import { SERVICES } from '@/lib/sim';
import { NAV } from './nav';
import { cn } from '@/lib/cn';
type IconType = React.ComponentType<{ size?: number; className?: string }>;

type Item = { id: string; group: string; label: string; hint?: string; icon: IconType; run: () => void };

export function CommandPalette() {
  const router = useRouter();
  const { paletteOpen, setPalette, openCopilot } = useAthena();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (paletteOpen) { setQ(''); setIdx(0); } }, [paletteOpen]);

  const items = useMemo<Item[]>(() => {
    const go = (r: string) => () => { setPalette(false); router.push(r); };
    const base: Item[] = [
      ...NAV.map((n) => ({ id: n.route, group: 'Navigate', label: n.label, hint: n.hint, icon: n.icon, run: go(n.route) })),
      { id: 'inv', group: 'AI actions', label: 'Run root-cause investigation on INC-8821', icon: Cpu, run: go('/reasoning?run=1') },
      { id: 'pm', group: 'AI actions', label: 'Draft blameless postmortem', icon: FileText, run: go('/incidents?postmortem=1') },
      { id: 'brief', group: 'AI actions', label: 'Brief me on the cluster', icon: Sparkles, run: () => openCopilot('Brief me on the cluster right now.') },
      ...SERVICES.map((s) => ({ id: `svc-${s.id}`, group: 'Services', label: s.id, hint: `${s.runtime} · ${s.team}`, icon: Server, run: () => openCopilot(`How is ${s.id} doing right now?`) })),
    ];
    const needle = q.trim().toLowerCase();
    const filtered = needle ? base.filter((i) => `${i.label} ${i.hint ?? ''} ${i.group}`.toLowerCase().includes(needle)) : base;
    if (needle) filtered.unshift({ id: 'ask', group: 'Ask Athena', label: `“${q.trim()}”`, hint: 'Ask the AI copilot', icon: Sparkles, run: () => openCopilot(q.trim()) });
    return filtered;
  }, [q, router, setPalette, openCopilot]);

  useEffect(() => { setIdx(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-idx="${idx}"]`)?.scrollIntoView({ block: 'nearest' }); }, [idx]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    if (e.key === 'Enter') { e.preventDefault(); items[idx]?.run(); }
  };

  let lastGroup = '';
  return (
    <Dialog.Root open={paletteOpen} onOpenChange={setPalette}>
      <AnimatePresence>
        {paletteOpen && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild onKeyDown={onKey} aria-describedby={undefined}>
              <motion.div
                className="fixed left-1/2 top-[14vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 rounded-2xl border border-white/10 bg-[#0b0c12]/95 shadow-[0_40px_120px_-20px_rgba(0,0,0,.9),0_0_0_1px_rgba(251,191,36,.08)] overflow-hidden"
                initial={{ opacity: 0, scale: 0.96, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: -6 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              >
                <Dialog.Title className="sr-only">Command palette</Dialog.Title>
                <div className="flex items-center gap-3 px-4 border-b border-white/[0.07]">
                  <Search size={16} className="text-amber-300" />
                  <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a command, a service, or ask anything…" className="flex-1 bg-transparent py-4 text-[14px] text-white placeholder-zinc-600 outline-none" />
                  <span className="ax-kbd">ESC</span>
                </div>
                <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
                  {items.map((it, i) => {
                    const header = it.group !== lastGroup ? it.group : null;
                    lastGroup = it.group;
                    const Icon = it.icon;
                    return (
                      <div key={it.id}>
                        {header && <div className="px-3 pt-3 pb-1.5 text-[9px] font-mono tracking-[0.25em] text-zinc-600 uppercase">{header}</div>}
                        <button data-idx={i} onMouseEnter={() => setIdx(i)} onClick={it.run} className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors', i === idx ? 'bg-amber-400/10 text-white' : 'text-zinc-400')}>
                          <Icon size={15} className={i === idx ? 'text-amber-300' : 'text-zinc-500'} />
                          <span className="text-[13px] flex-1 truncate">{it.label}</span>
                          {it.hint && <span className="text-[11px] text-zinc-600 truncate max-w-[45%]">{it.hint}</span>}
                          {i === idx && <CornerDownLeft size={13} className="text-amber-300/70" />}
                        </button>
                      </div>
                    );
                  })}
                  {items.length === 0 && <div className="p-6 text-center text-[12px] text-zinc-500">No matches</div>}
                </div>
                <div className="flex items-center gap-4 px-4 py-2.5 border-t border-white/[0.06] text-[10px] text-zinc-600 font-mono">
                  <span><span className="ax-kbd">↑↓</span> move</span><span><span className="ax-kbd">↵</span> run</span><span className="ml-auto"><span className="ax-kbd">⌘J</span> copilot</span>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
