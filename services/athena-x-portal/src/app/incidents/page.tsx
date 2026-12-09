'use client';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertOctagon, DollarSign, Clock, Users, CheckCircle2, FileText, Sparkles, Copy, Check } from 'lucide-react';
import { useAthena } from '@/lib/store';
import { useAthenaRun } from '@/lib/useAthenaRun';
import { can } from '@/lib/auth/roles';
import { INCIDENT, incidentPhase } from '@/lib/sim';
import { Panel, PageHeader, SectionLabel, stagger, rise } from '@/components/ui/Panel';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Markdown } from '@/components/ui/Markdown';
import { ToolTrace } from '@/components/copilot/ToolTrace';
import { cn } from '@/lib/cn';

const CHAIN = [
  { id: 'api-gateway', role: 'Ingress' },
  { id: 'checkout-service', role: 'Service' },
  { id: 'payment-service', role: 'Service' },
  { id: 'database-master-01', role: 'Root cause' },
];

const STEPS = [
  { label: 'OPA policy check', desc: 'IOPS x2 is within autonomous limits', at: 0.6 },
  { label: 'ModifyVolume dispatched', desc: 'gp3 IOPS 3000 → 6000', at: 0.65 },
  { label: 'Throttle reindex batch', desc: 'Queue depth falling toward < 8', at: 0.72 },
  { label: 'Verify recovery in twin', desc: 'p99 and 5xx back to baseline', at: 0.8 },
];

export default function IncidentCenterPage() {
  const { snapshot, now, user } = useAthena();
  const allowed = can(user?.role, 'ai:postmortem');
  const pm = useAthenaRun();
  const [tab, setTab] = useState<'blast' | 'timeline'>('blast');
  const [copied, setCopied] = useState(false);
  const phase = incidentPhase(now);
  const checkout = snapshot.services.find((s) => s.id === 'checkout-service')!;
  const loss = INCIDENT.revenueLossPerMin * phase.intensity;
  const elapsedSec = Math.max(0, Math.round((phase.progress - 0.15) * 360));

  useEffect(() => {
    if (allowed && new URLSearchParams(window.location.search).get('postmortem') === '1') pm.run('postmortem');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  const health = Object.fromEntries(snapshot.services.map((s) => [s.id, s]));

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader
        icon={AlertOctagon}
        tone="rose"
        eyebrow={`${INCIDENT.id} · ${INCIDENT.severity} · opened ${INCIDENT.openedAt}`}
        title="Incident Command"
        subtitle={INCIDENT.summary}
        right={<div className={cn('px-3 py-1.5 rounded-full text-[11px] font-mono border', phase.stage === 'critical' ? 'text-rose-300 border-rose-400/30 bg-rose-500/10' : phase.stage === 'remediating' ? 'text-cyan-300 border-cyan-400/30 bg-cyan-400/10' : phase.stage === 'building' ? 'text-amber-300 border-amber-400/30 bg-amber-400/10' : 'text-emerald-300 border-emerald-400/30 bg-emerald-400/10')}>STAGE · {phase.stage.toUpperCase()}</div>}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { icon: DollarSign, label: 'Revenue at risk', node: <><AnimatedNumber value={loss} decimals={2} prefix="$" /><span className="text-sm text-zinc-500"> /min</span></>, tone: 'rose' as const },
          { icon: Clock, label: 'Time in incident cycle', node: <>{Math.floor(elapsedSec / 60)}m {elapsedSec % 60}s</>, tone: 'amber' as const },
          { icon: Users, label: 'Checkout p99 / 5xx', node: <><AnimatedNumber value={checkout.latencyP99} />ms <span className="text-sm text-zinc-500">· {checkout.errorRate}%</span></>, tone: 'cyan' as const },
        ].map((k) => (
          <Panel key={k.label} variants={rise} glow={k.tone} className="p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl border border-white/[0.07] bg-white/[0.03] text-zinc-300"><k.icon size={20} /></div>
            <div><SectionLabel>{k.label}</SectionLabel><div className="text-2xl text-white mt-1">{k.node}</div></div>
          </Panel>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel variants={rise} className="xl:col-span-2 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div><SectionLabel>RCA trace</SectionLabel><div className="text-white text-lg font-semibold mt-0.5">Failure propagation</div></div>
            <div className="flex gap-1 p-1 rounded-xl border border-white/[0.07] bg-black/30 text-[11px]">
              {(['blast', 'timeline'] as const).map((k) => (
                <button key={k} onClick={() => setTab(k)} className={cn('relative px-3 py-1.5 rounded-lg', tab === k ? 'text-black font-semibold' : 'text-zinc-400 hover:text-white')}>
                  {tab === k && <motion.span layoutId="inc-tab" className="absolute inset-0 rounded-lg bg-amber-400" />}
                  <span className="relative">{k === 'blast' ? 'Blast radius' : 'Timeline'}</span>
                </button>
              ))}
            </div>
          </div>
          <AnimatePresence mode="wait">
            {tab === 'blast' ? (
              <motion.div key="b" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                  {CHAIN.map((c, i) => {
                    const m = health[c.id];
                    const root = c.role === 'Root cause';
                    return (
                      <div key={c.id} className="flex flex-col md:flex-row items-center gap-3 flex-1">
                        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.12 }} className={cn('w-full rounded-2xl border p-3 text-center', root ? 'border-rose-400/40 bg-rose-500/[0.08] shadow-[0_0_30px_rgba(244,63,94,.25)]' : 'border-white/[0.08] bg-white/[0.02]')}>
                          <div className={cn('text-[11px] font-medium', root ? 'text-rose-300' : 'text-zinc-500')}>{c.role}</div>
                          <div className="text-[12px] font-mono text-white mt-1 truncate">{c.id}</div>
                          <div className={cn('text-[11px] font-mono mt-1', m?.health === 'critical' ? 'text-rose-300' : m?.health === 'degraded' ? 'text-amber-300' : 'text-emerald-300')}>{m?.latencyP99}ms · {m?.errorRate}%</div>
                        </motion.div>
                        {i < CHAIN.length - 1 && (
                          <div className="relative h-6 w-px md:h-px md:w-10 bg-white/10 overflow-hidden shrink-0">
                            <motion.span className="absolute h-2 w-2 -ml-1 md:ml-0 md:-mt-1 rounded-full bg-rose-400 shadow-[0_0_10px_#fb7185]" animate={{ left: ['0%', '100%'], top: ['0%', '100%'] }} transition={{ repeat: Infinity, duration: 1.1, delay: i * 0.25, ease: 'easeIn' }} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="rounded-xl border border-white/[0.07] overflow-hidden text-[12px]">
                  <div className="grid grid-cols-4 px-4 py-2 bg-white/[0.03] text-[11px] font-medium text-zinc-500"><span>Component</span><span>Owner</span><span>CPU</span><span>State</span></div>
                  {INCIDENT.blastRadius.map((id) => {
                    const m = health[id];
                    return (
                      <div key={id} className="grid grid-cols-4 px-4 py-2.5 border-t border-white/[0.05] text-zinc-400">
                        <span className="font-mono text-white truncate">{id}</span>
                        <span className="truncate">{{ 'database-master-01': 'DB Infrastructure', 'checkout-service': 'Core Transactions', 'payment-service': 'Billing', 'api-gateway': 'Platform Edge' }[id]}</span>
                        <span className="font-mono">{m?.cpu}%</span>
                        <span className={cn('font-mono', m?.health === 'critical' ? 'text-rose-300' : m?.health === 'degraded' ? 'text-amber-300' : 'text-emerald-300')}>{m?.health}</span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            ) : (
              <motion.ol key="t" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="relative pl-6 space-y-4 before:absolute before:left-[7px] before:top-1 before:bottom-1 before:w-px before:bg-gradient-to-b before:from-rose-400/60 before:via-amber-400/40 before:to-emerald-400/60">
                {INCIDENT.timeline.map((e, i) => (
                  <motion.li key={e.t} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }} className="relative">
                    <span className={cn('absolute -left-[22px] top-1 h-3 w-3 rounded-full border-2 border-[#05060a]', e.tone === 'crit' ? 'bg-rose-400' : e.tone === 'warn' ? 'bg-amber-400' : e.tone === 'ok' ? 'bg-emerald-400' : 'bg-cyan-400')} />
                    <div className="font-mono text-[11px] text-zinc-500">{e.t} UTC</div>
                    <div className="text-[13px] text-zinc-200">{e.label}</div>
                  </motion.li>
                ))}
              </motion.ol>
            )}
          </AnimatePresence>
        </Panel>

        <Panel variants={rise} glow="emerald" className="p-5 flex flex-col">
          <SectionLabel>Remediation blueprint</SectionLabel>
          <div className="text-white text-lg font-semibold mt-0.5 mb-4">Self-healing plan</div>
          <div className="space-y-4 flex-1">
            {STEPS.map((s) => {
              const done = phase.progress >= s.at && phase.stage !== 'nominal';
              const activeStep = !done && phase.progress >= s.at - 0.08 && phase.progress < s.at;
              return (
                <div key={s.label} className="flex gap-3">
                  {done ? <CheckCircle2 size={17} className="text-emerald-400 shrink-0 mt-0.5" /> : activeStep ? <span className="h-4 w-4 mt-0.5 rounded-full border-2 border-amber-400 border-t-transparent animate-spin shrink-0" /> : <span className="h-4 w-4 mt-0.5 rounded-full border border-white/15 shrink-0" />}
                  <div><div className={cn('text-[12.5px] font-medium', done ? 'text-zinc-200' : activeStep ? 'text-amber-300' : 'text-zinc-500')}>{s.label}</div><div className="text-[11px] text-zinc-500">{s.desc}</div></div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 text-[10.5px] text-zinc-600 font-mono">Steps advance with the simulated incident cycle (6 min loop).</div>
        </Panel>
      </div>

      <Panel variants={rise} className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div><SectionLabel>Generative postmortem</SectionLabel><div className="text-white text-xl font-semibold mt-0.5 flex items-center gap-2"><FileText size={18} className="text-amber-300" />Blameless write-up</div></div>
          <div className="flex gap-2">
            {pm.state.text && pm.state.status === 'done' && (
              <button onClick={() => { navigator.clipboard.writeText(pm.state.text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="ax-btn-ghost px-3 py-2 text-[12px] flex items-center gap-1.5">{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Copied' : 'Copy Markdown'}</button>
            )}
            <button disabled={!allowed || pm.state.status === 'running'} title={allowed ? undefined : 'Needs the Operator role'} onClick={() => pm.run('postmortem')} className="ax-btn-primary px-4 py-2 text-[12px] flex items-center gap-1.5"><Sparkles size={13} />{pm.state.status === 'running' ? 'Writing…' : pm.state.text ? 'Regenerate' : 'Generate with AI'}</button>
          </div>
        </div>
        {pm.state.steps.length > 0 && <div className="mb-4 rounded-xl border border-white/[0.06] bg-black/30 p-3"><ToolTrace steps={pm.state.steps} /></div>}
        {pm.state.text ? <Markdown text={pm.state.text} className="text-[13px] leading-relaxed text-zinc-300 max-w-3xl" /> : <p className="text-[12.5px] text-zinc-500">The supervisor pulls the incident record, live metrics and the runbook used, then drafts the postmortem with action items and owners.</p>}
        {pm.state.error && <div className="mt-3 text-[12px] text-rose-300">{pm.state.error}</div>}
      </Panel>
    </motion.div>
  );
}
