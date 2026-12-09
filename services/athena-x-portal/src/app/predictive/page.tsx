'use client';
import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, CalendarClock, ShieldAlert, Gauge, Sparkles } from 'lucide-react';
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { useAthena } from '@/lib/store';
import { forecast } from '@/lib/sim';
import { Panel, PageHeader, SectionLabel, stagger, rise } from '@/components/ui/Panel';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';

const THREATS_BASE = [
  { title: 'Postgres volume IOPS exhaustion', target: 'database-master-01', risk: 0, color: '#fb7185' },
  { title: 'EC2 vCPU quota saturation', target: 'aws us-east-1', risk: 42, color: '#fbbf24' },
  { title: 'Checkout ingress rate ceiling', target: 'api-gateway', risk: 12, color: '#22d3ee' },
];

function RiskGauge({ value }: { value: number }) {
  const r = 70;
  const c = Math.PI * r;
  return (
    <svg viewBox="0 0 180 110" className="w-full max-w-[260px]">
      <defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stopColor="#34d399" /><stop offset=".55" stopColor="#fbbf24" /><stop offset="1" stopColor="#fb7185" /></linearGradient></defs>
      <path d="M20 95 A70 70 0 0 1 160 95" fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="12" strokeLinecap="round" />
      <motion.path d="M20 95 A70 70 0 0 1 160 95" fill="none" stroke="url(#gg)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }} style={{ filter: 'drop-shadow(0 0 8px rgba(251,113,133,.5))' }} />
    </svg>
  );
}

export default function PredictiveIntelligencePage() {
  const { now, openCopilot } = useAthena();
  const data = useMemo(() => forecast(now).map((d) => ({ ...d, diskActual: d.projected ? null : d.disk, diskProj: d.projected || d.day === 'Fri' ? d.disk : null })), [now]);
  const peak = data[data.length - 1];
  const THREATS = THREATS_BASE.map((t, i) => (i === 0 ? { ...t, risk: peak.outageRisk } : t));
  const daysToFull = Math.max(0.5, (100 - data[4].disk) / ((data[4].disk - data[0].disk) / 4));

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader
        icon={TrendingUp}
        eyebrow="7-day horizon · capacity model"
        title="Predictive Intelligence"
        subtitle="Exhaustion forecasts and outage risk projected from the twin's capacity trends, with the AI on hand to turn a forecast into a plan."
        right={<button onClick={() => openCopilot('Looking at the capacity forecast, what should we change before the weekend to avoid an outage?')} className="ax-btn-primary px-4 py-2 text-[12px] flex items-center gap-2"><Sparkles size={14} />Plan ahead with Athena</button>}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { icon: CalendarClock, label: 'Disk exhaustion ETA', node: <><AnimatedNumber value={daysToFull} decimals={1} /> days</>, sub: 'us-east-1 DB pool' },
          { icon: ShieldAlert, label: 'Peak outage risk', node: <><AnimatedNumber value={peak.outageRisk} />%</>, sub: `${peak.day} · checkout path` },
          { icon: Gauge, label: 'Reserve compute', node: <><AnimatedNumber value={18} />%</>, sub: 'pooled for autonomous scaling' },
        ].map((k) => (
          <Panel key={k.label} variants={rise} className="p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl border border-white/[0.07] bg-white/[0.03] text-amber-300"><k.icon size={20} /></div>
            <div><SectionLabel>{k.label}</SectionLabel><div className="font-display text-2xl text-white mt-1">{k.node}</div><div className="text-[11px] text-zinc-500">{k.sub}</div></div>
          </Panel>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel variants={rise} className="xl:col-span-2 p-5">
          <SectionLabel>Capacity depletion</SectionLabel>
          <div className="font-display text-white text-lg mt-1 mb-4">Disk & memory trajectory</div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="pd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbbf24" stopOpacity={0.35} /><stop offset="1" stopColor="#fbbf24" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 6" stroke="rgba(255,255,255,.06)" vertical={false} />
                <XAxis dataKey="day" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} domain={[50, 100]} unit="%" />
                <Tooltip contentStyle={{ background: 'rgba(8,9,14,.95)', border: '1px solid rgba(255,255,255,.1)', borderRadius: 12, fontSize: 11 }} />
                <ReferenceLine y={90} stroke="#fb7185" strokeDasharray="4 4" label={{ value: 'danger 90%', fill: '#fb7185', fontSize: 10, position: 'insideTopLeft' }} />
                <Area type="monotone" dataKey="diskActual" name="Disk" stroke="#fbbf24" strokeWidth={2} fill="url(#pd)" connectNulls={false} />
                <Line type="monotone" dataKey="diskProj" name="Disk (projected)" stroke="#fbbf24" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                <Line type="monotone" dataKey="memory" name="Memory" stroke="#22d3ee" strokeWidth={1.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel variants={rise} glow="rose" className="p-5 flex flex-col">
          <SectionLabel>Threat scenarios</SectionLabel>
          <div className="font-display text-white text-lg mt-1">Outage likelihood · 24h</div>
          <div className="flex justify-center my-3 relative">
            <RiskGauge value={THREATS[0].risk} />
            <div className="absolute bottom-1 text-center"><div className="font-display text-3xl text-white"><AnimatedNumber value={THREATS[0].risk} />%</div><div className="text-[10px] font-mono text-zinc-500">highest scenario</div></div>
          </div>
          <div className="space-y-3">
            {THREATS.map((t, i) => (
              <button key={t.title} onClick={() => openCopilot(`How do we prevent "${t.title}" on ${t.target}?`)} className="w-full text-left group">
                <div className="flex justify-between text-[12px]"><span className="text-zinc-200 group-hover:text-white">{t.title}</span><span className="font-mono" style={{ color: t.color }}>{t.risk}%</span></div>
                <div className="text-[10.5px] font-mono text-zinc-500 mb-1.5">{t.target}</div>
                <div className="h-1.5 rounded-full bg-white/5 overflow-hidden"><motion.div className="h-full rounded-full" style={{ background: t.color, boxShadow: `0 0 10px ${t.color}` }} initial={{ width: 0 }} animate={{ width: `${t.risk}%` }} transition={{ delay: 0.3 + i * 0.15, duration: 1.1, ease: [0.16, 1, 0.3, 1] }} /></div>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </motion.div>
  );
}
