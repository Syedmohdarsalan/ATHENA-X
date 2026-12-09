'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, AlertTriangle, TrendingDown, Activity, Sparkles, ArrowUpRight, RefreshCw, Globe2 } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { useAthena } from '@/lib/store';
import { useAthenaRun } from '@/lib/useAthenaRun';
import { INCIDENT, SERVICES } from '@/lib/sim';
import { Panel, PageHeader, SectionLabel, stagger, rise } from '@/components/ui/Panel';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Markdown } from '@/components/ui/Markdown';
import { ToolTrace } from '@/components/copilot/ToolTrace';
import { cn } from '@/lib/cn';

const InfraGlobe = dynamic(() => import('@/components/three/InfraGlobe'), { ssr: false, loading: () => <div className="h-full w-full grid place-items-center text-[11px] font-mono text-zinc-600">initialising twin…</div> });

const TABS = [
  { key: 'latency', label: 'Checkout p99', unit: 'ms', color: '#fbbf24' },
  { key: 'rps', label: 'Throughput', unit: 'req/s', color: '#22d3ee' },
  { key: 'errors', label: 'Error rate', unit: '%', color: '#fb7185' },
] as const;

export default function CommandCenterPage() {
  const { snapshot, history, openCopilot } = useAthena();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('latency');
  const brief = useAthenaRun();

  useEffect(() => {
    if (!sessionStorage.getItem('ax-briefed')) {
      sessionStorage.setItem('ax-briefed', '1');
      brief.run('briefing');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const db = snapshot.services.find((s) => s.id === 'database-master-01')!;
  const stressed = snapshot.services.filter((s) => s.health !== 'healthy').map((s) => s.id);
  const spark = history.slice(-24);
  const t = TABS.find((x) => x.key === tab)!;

  const kpis = [
    { label: 'Health score', value: snapshot.healthScore, decimals: 2, suffix: '%', icon: ShieldCheck, tone: 'emerald' as const, key: 'health', detail: snapshot.stage === 'critical' ? 'SLO burn detected' : 'Within SLO' },
    { label: 'Active incidents', value: snapshot.activeIncidents, decimals: 0, suffix: '', icon: AlertTriangle, tone: 'rose' as const, key: 'errors', detail: snapshot.activeIncidents ? `${INCIDENT.id} · ${INCIDENT.severity}` : 'Nothing open' },
    { label: 'Cost efficiency', value: snapshot.costEfficiency, decimals: 1, suffix: '%', icon: TrendingDown, tone: 'amber' as const, key: 'rps', detail: '$4,812/mo savings identified' },
    { label: 'Throughput', value: snapshot.totalRps, decimals: 0, suffix: '', icon: Activity, tone: 'cyan' as const, key: 'rps', detail: 'req/s across 7 services' },
  ];
  const toneColor = { emerald: '#34d399', rose: '#fb7185', amber: '#fbbf24', cyan: '#22d3ee' };

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader
        icon={Globe2}
        eyebrow="prod-aws-eks-01 · live"
        title="Global Command Center"
        subtitle="Cross-cloud health, predictive safety and policy-guarded self-healing, narrated by an AI supervisor."
        right={
          <div className="flex gap-2">
            <button onClick={() => brief.run('briefing')} className="ax-btn-ghost px-3.5 py-2 text-[12px] flex items-center gap-2"><RefreshCw size={13} className={brief.state.status === 'running' ? 'animate-spin' : ''} />Re-brief</button>
            <Link href="/reasoning?run=1" className="ax-btn-primary px-4 py-2 text-[12px] flex items-center gap-2"><Sparkles size={14} />Investigate {INCIDENT.id}</Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <Panel variants={rise} glow="cyan" className="xl:col-span-3 p-5 flex flex-col">
          <div className="flex items-start justify-between gap-4">
            <div>
              <SectionLabel>Digital twin</SectionLabel>
              <div className="text-white text-lg font-semibold mt-0.5">Service map</div>
              <div className="hidden sm:block text-[12px] text-zinc-500 mt-0.5">Lines are live dependencies. Drag to rotate.</div>
            </div>
            <div className="text-right shrink-0">
              <SectionLabel>Postgres IOPS</SectionLabel>
              <div className={cn('font-mono text-xl mt-0.5', (db.iops ?? 0) > 2700 ? 'text-rose-300' : 'text-white')}><AnimatedNumber value={db.iops ?? 0} /> <span className="text-[11px] text-zinc-500">/ 3000</span></div>
            </div>
          </div>
          <div className="relative h-[280px] sm:h-[320px] my-2"><div className="absolute inset-0"><InfraGlobe /></div></div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06] text-[12px]">
            <div className="flex gap-4 text-zinc-400">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-400" />Healthy</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber-400" />Degraded</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-rose-400" />Critical</span>
            </div>
            <div className="text-zinc-500 truncate">
              {stressed.length ? <>Under stress: <span className="font-mono text-zinc-300">{stressed.join(', ')}</span></> : 'All services healthy'}
            </div>
          </div>
        </Panel>

        <Panel variants={rise} className="xl:col-span-2 p-5 flex flex-col min-h-[300px]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <SectionLabel>AI shift briefing</SectionLabel>
              <div className="text-white text-lg font-semibold mt-0.5 flex items-center gap-2"><Sparkles size={16} className="text-amber-300" />Athena says</div>
            </div>
            {brief.state.live !== null && <span className="text-[10px] font-mono text-zinc-500">{brief.state.live ? brief.state.model : 'demo mode'}</span>}
          </div>
          <div className="flex-1 space-y-3">
            {brief.state.steps.length > 0 && <ToolTrace steps={brief.state.steps} compact />}
            <AnimatePresence mode="wait">
              {brief.state.text ? (
                <motion.div key="t" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><Markdown text={brief.state.text} className="text-[13px] leading-relaxed text-zinc-300" /></motion.div>
              ) : brief.state.status === 'running' ? (
                <motion.div key="l" className="space-y-2 pt-1">{[90, 75, 82].map((w, i) => <div key={i} className="h-3 rounded bg-gradient-to-r from-white/5 via-white/10 to-white/5 bg-[length:200%_100%] animate-shimmer" style={{ width: `${w}%` }} />)}</motion.div>
              ) : brief.state.error ? (
                <div className="text-[12px] text-rose-300">{brief.state.error}</div>
              ) : (
                <button onClick={() => brief.run('briefing')} className="ax-btn-ghost px-3 py-2 text-[12px]">Generate briefing</button>
              )}
            </AnimatePresence>
          </div>
          <button onClick={() => openCopilot()} className="mt-4 w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] text-[12px] text-zinc-500 hover:text-zinc-200 hover:border-amber-400/30 transition">
            Ask a follow-up… <span className="ax-kbd">⌘J</span>
          </button>
        </Panel>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Panel key={k.label} variants={rise} glow={k.tone} whileHover={{ y: -3 }} className="p-5 overflow-hidden">
              <div className="flex justify-between items-start">
                <div>
                  <SectionLabel>{k.label}</SectionLabel>
                  <div className="text-3xl font-semibold text-white mt-2 tracking-tight"><AnimatedNumber value={k.value} decimals={k.decimals} suffix={k.suffix} /></div>
                  <div className="text-[11px] text-zinc-500 mt-1">{k.detail}</div>
                </div>
                <div className="p-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03]" style={{ color: toneColor[k.tone] }}><Icon size={18} /></div>
              </div>
              <div className="h-10 -mx-5 -mb-5 mt-3 opacity-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={spark}>
                    <defs><linearGradient id={`sp-${k.label}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={toneColor[k.tone]} stopOpacity={0.35} /><stop offset="1" stopColor={toneColor[k.tone]} stopOpacity={0} /></linearGradient></defs>
                    <Area type="monotone" dataKey={k.key} stroke={toneColor[k.tone]} strokeWidth={1.5} fill={`url(#sp-${k.label})`} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel variants={rise} className="xl:col-span-2 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <SectionLabel>Telemetry stream · 3s</SectionLabel>
              <div className="text-white text-lg font-semibold mt-0.5">Live signal</div>
            </div>
            <div className="relative flex gap-1 p-1 rounded-xl border border-white/[0.07] bg-black/30 text-[11px]">
              {TABS.map((x) => (
                <button key={x.key} onClick={() => setTab(x.key)} className={cn('relative px-3 py-1.5 rounded-lg transition-colors', tab === x.key ? 'text-black font-semibold' : 'text-zinc-400 hover:text-white')}>
                  {tab === x.key && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-lg bg-amber-400" transition={{ type: 'spring', stiffness: 400, damping: 30 }} />}
                  <span className="relative">{x.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <defs><linearGradient id="mainfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={t.color} stopOpacity={0.35} /><stop offset="1" stopColor={t.color} stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="2 6" stroke="rgba(255,255,255,.06)" vertical={false} />
                <XAxis dataKey="t" tickFormatter={(v) => new Date(v).toISOString().slice(14, 19)} stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} minTickGap={40} />
                <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: 'rgba(8,9,14,.95)', border: '1px solid rgba(255,255,255,.1)', borderRadius: 12, fontSize: 11 }} labelFormatter={(v) => new Date(v as number).toISOString().slice(11, 19) + ' UTC'} formatter={(v) => [`${v} ${t.unit}`, t.label]} />
                <Area type="monotone" dataKey={tab} stroke={t.color} strokeWidth={2} fill="url(#mainfill)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel variants={rise} className="p-5">
          <SectionLabel>Service matrix</SectionLabel>
          <div className="text-white text-lg font-semibold mt-0.5 mb-3">Fleet status</div>
          <div className="space-y-1">
            {snapshot.services.map((s) => {
              const def = SERVICES.find((d) => d.id === s.id)!;
              const color = s.health === 'critical' ? 'bg-rose-400' : s.health === 'degraded' ? 'bg-amber-400' : 'bg-emerald-400';
              return (
                <button key={s.id} onClick={() => openCopilot(`How is ${s.id} doing right now?`)} className="w-full group flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-white/[0.04] transition text-left">
                  <span className="relative flex h-2 w-2">{s.health !== 'healthy' && <span className={cn('absolute inline-flex h-full w-full rounded-full opacity-70 animate-ping', color)} />}<span className={cn('relative h-2 w-2 rounded-full', color)} /></span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] text-zinc-200 font-mono truncate">{s.id}</div>
                    <div className="h-1 mt-1 rounded-full bg-white/5 overflow-hidden"><motion.div className={cn('h-full rounded-full', color)} animate={{ width: `${s.cpu}%` }} transition={{ type: 'spring', stiffness: 60 }} /></div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[11px] text-white">{s.latencyP99}<span className="text-zinc-600">ms</span></div>
                    <div className="text-[10px] text-zinc-500">{def.kind}</div>
                  </div>
                  <ArrowUpRight size={12} className="text-zinc-600 opacity-0 group-hover:opacity-100 transition" />
                </button>
              );
            })}
          </div>
        </Panel>
      </div>
    </motion.div>
  );
}
