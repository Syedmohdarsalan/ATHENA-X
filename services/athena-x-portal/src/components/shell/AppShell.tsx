'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Sparkles, Menu, X, Lock, Bell, LogOut } from 'lucide-react';
import { ROLE_LABEL } from '@/lib/auth/roles';
import { useAthena } from '@/lib/store';
import { NAV } from './nav';
import { AthenaMark } from './Logo';
import { BootSequence } from '../fx/BootSequence';
import { CommandPalette } from './CommandPalette';
import { CopilotPanel } from '../copilot/CopilotPanel';
import { cn } from '@/lib/cn';

const STAGE_STYLE: Record<string, { label: string; cls: string; dot: string }> = {
  nominal: { label: 'All systems nominal', cls: 'text-emerald-300 border-emerald-400/25 bg-emerald-400/[0.06]', dot: 'bg-emerald-400' },
  building: { label: 'Anomaly building', cls: 'text-amber-300 border-amber-400/25 bg-amber-400/[0.06]', dot: 'bg-amber-400' },
  critical: { label: 'P1 · INC-8821 active', cls: 'text-rose-300 border-rose-400/30 bg-rose-500/[0.08]', dot: 'bg-rose-400' },
  remediating: { label: 'Self-healing in progress', cls: 'text-cyan-300 border-cyan-400/25 bg-cyan-400/[0.06]', dot: 'bg-cyan-400' },
  recovered: { label: 'Recovered · verifying', cls: 'text-emerald-300 border-emerald-400/25 bg-emerald-400/[0.06]', dot: 'bg-emerald-400' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/login') {
    return (
      <>
        <div className="ax-backdrop" aria-hidden><div className="blob b1" /><div className="blob b2" /><div className="grid" /></div>
        <div className="relative z-10 h-screen w-screen overflow-y-auto">{children}</div>
      </>
    );
  }
  return <Console>{children}</Console>;
}

function Console({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, setUser } = useAthena();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((d) => {
      if (d.user) setUser(d.user);
      else router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    sessionStorage.clear();
    router.replace('/login');
  };
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { tick, snapshot, setPalette, openCopilot, copilotOpen, closeCopilot } = useAthena();
  const [live, setLive] = useState<{ live: boolean; model: string } | null>(null);

  useEffect(() => {
    tick();
    const id = setInterval(tick, 3000);
    return () => clearInterval(id);
  }, [tick]);

  useEffect(() => {
    fetch('/api/status').then((r) => r.json()).then(setLive).catch(() => setLive({ live: false, model: 'demo-script' }));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(!useAthena.getState().paletteOpen); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); copilotOpen ? closeCopilot() : openCopilot(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPalette, openCopilot, closeCopilot, copilotOpen]);

  const stage = STAGE_STYLE[snapshot.stage];

  return (
    <>
      <div className="ax-backdrop" aria-hidden>
        <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
        <div className="grid" /><div className="noise" />
      </div>
      <BootSequence />

      <div className="relative z-10 h-screen w-screen flex flex-col">
        <header className="h-16 shrink-0 border-b border-white/[0.06] bg-black/30 backdrop-blur-xl flex items-center justify-between px-4 sm:px-6 gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen((v) => !v)} className="p-1.5 text-zinc-400 hover:text-white md:hidden" aria-label="Toggle navigation">
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <Link href="/" className="flex items-center gap-2.5 group">
              <motion.div whileHover={{ rotate: 12, scale: 1.08 }} transition={{ type: 'spring', stiffness: 300 }}>
                <AthenaMark size={30} />
              </motion.div>
              <div className="leading-none">
                <div className="font-semibold text-[15px] tracking-tight text-white">Athena<span className="text-amber-400">-X</span></div>
                <div className="text-[11px] text-zinc-500 mt-0.5">Reliability OS</div>
              </div>
            </Link>
          </div>

          <button onClick={() => setPalette(true)} className="hidden md:flex items-center gap-2.5 w-[380px] px-3.5 py-2 rounded-xl border border-white/[0.08] bg-white/[0.03] text-[12px] text-zinc-500 hover:border-amber-400/30 hover:text-zinc-300 transition">
            <Search size={14} />
            <span className="flex-1 text-left">Search, navigate or ask Athena…</span>
            <span className="ax-kbd">⌘K</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <motion.div key={snapshot.stage} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className={cn('hidden lg:flex items-center gap-2 border px-2.5 py-1 rounded-full text-[11px] font-medium', stage.cls)}>
              <span className="relative flex h-1.5 w-1.5"><span className={cn('absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping', stage.dot)} /><span className={cn('relative inline-flex rounded-full h-1.5 w-1.5', stage.dot)} /></span>
              {stage.label}
            </motion.div>
            {live && (
              <span title={live.live ? `Live LLM: ${live.model}` : 'No ANTHROPIC_API_KEY set: AI runs a scripted demo over the twin'} className={cn('hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-medium border', live.live ? 'text-amber-200 border-amber-400/30 bg-amber-400/10' : 'text-zinc-400 border-white/10 bg-white/[0.03]')}>
                <Sparkles size={11} /> {live.live ? 'Claude live' : 'AI demo mode'}
              </span>
            )}
            <button className="relative p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5" aria-label="Notifications">
              <Bell size={17} />
              {snapshot.activeIncidents > 0 && <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-black" />}
            </button>
            <button onClick={() => openCopilot()} className="ax-btn-primary px-3.5 py-2 text-[12px] flex items-center gap-1.5">
              <Sparkles size={14} /> <span className="hidden sm:inline">Ask Athena</span>
            </button>
            {user && (
              <div className="relative">
                <button onClick={() => setMenuOpen((v) => !v)} aria-label="Account menu" className="h-9 w-9 rounded-full border border-white/10 bg-white/[0.04] text-[12px] font-semibold text-zinc-200 hover:border-amber-400/40">
                  {user.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                </button>
                <AnimatePresence>
                  {menuOpen && (
                    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute right-0 mt-2 w-60 rounded-xl border border-white/10 bg-[#0b0c12] shadow-xl p-1.5 z-50">
                      <div className="px-3 py-2.5">
                        <div className="text-[13px] text-white font-medium">{user.name}</div>
                        <div className="text-[12px] text-zinc-500 truncate">{user.email}</div>
                        <span className="inline-block mt-2 text-[11px] px-2 py-0.5 rounded-md border border-amber-400/25 text-amber-300 bg-amber-400/10">{ROLE_LABEL[user.role]}</span>
                      </div>
                      <button onClick={signOut} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] text-zinc-300 hover:bg-white/5"><LogOut size={14} />Sign out</button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </header>

        <div className="flex flex-1 min-h-0 relative">
          <AnimatePresence>
            {sidebarOpen && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={() => setSidebarOpen(false)} />}
          </AnimatePresence>

          <aside className={cn('fixed md:relative inset-y-0 left-0 top-16 md:top-0 w-[248px] shrink-0 border-r border-white/[0.06] bg-black/60 md:bg-black/20 backdrop-blur-xl flex flex-col py-5 z-30 transition-transform duration-300 md:translate-x-0', sidebarOpen ? 'translate-x-0' : '-translate-x-full')}>
            <div className="px-6 mb-2 text-[11px] font-medium text-zinc-500">Operations</div>
            <nav className="flex-1 flex flex-col gap-0.5 px-3">
              {NAV.map((item) => {
                const active = pathname === item.route;
                const Icon = item.icon;
                const badge = item.route === '/incidents' && snapshot.activeIncidents > 0;
                return (
                  <Link key={item.route} href={item.route} onClick={() => setSidebarOpen(false)} className={cn('relative flex items-center justify-between px-3 py-2.5 rounded-xl text-[12.5px] font-medium transition-colors', active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100')}>
                    {active && (
                      <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-gradient-to-r from-amber-400/[0.14] to-transparent border border-amber-400/20" transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
                        <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,.9)]" />
                      </motion.span>
                    )}
                    <span className="relative flex items-center gap-3">
                      <Icon size={16} className={active ? 'text-amber-300' : ''} />
                      {item.label}
                    </span>
                    {badge && <span className="relative bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-[0_0_12px_rgba(244,63,94,.6)]">1</span>}
                  </Link>
                );
              })}
            </nav>

            <div className="mx-3 mb-3 p-3 rounded-xl border border-white/[0.06] bg-white/[0.02]">
              <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-2">
                <span>Cluster health</span>
                <span className="text-white">{snapshot.healthScore.toFixed(2)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400" animate={{ width: `${Math.max(5, (snapshot.healthScore - 99.4) / 0.6 * 100)}%` }} transition={{ type: 'spring', stiffness: 60 }} />
              </div>
            </div>
            <div className="px-6 pt-3 border-t border-white/[0.06] flex flex-col gap-1.5 text-[10px]">
              <div className="flex items-center gap-2 text-zinc-400"><Lock size={11} /> OPA Shield: enforced</div>
              <div className="font-mono text-zinc-600">prod-aws-eks-01 · us-east-1</div>
            </div>
          </aside>

          <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">{children}</main>
        </div>
      </div>

      <CommandPalette />
      <CopilotPanel />
    </>
  );
}
