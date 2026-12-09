'use client';
import { useMemo, useState } from 'react';
import ReactFlow, { Background, Controls, MiniMap, type Edge, type Node } from 'reactflow';
import 'reactflow/dist/style.css';
import { motion } from 'framer-motion';
import { Network, History, Server, Database, Zap, Layers, Radio, Sparkles } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts';
import { useAthena } from '@/lib/store';
import { SERVICES, clusterSnapshot, metricSeries } from '@/lib/sim';
import { nodeTypes, type GlowNodeData } from '@/components/flow/GlowNode';
import { Panel, PageHeader, SectionLabel, stagger, rise } from '@/components/ui/Panel';
import { cn } from '@/lib/cn';

const POS: Record<string, { x: number; y: number }> = {
  'api-gateway': { x: 300, y: 0 },
  'checkout-service': { x: 300, y: 150 },
  'payment-service': { x: 600, y: 150 },
  'catalog-service': { x: 0, y: 150 },
  'database-master-01': { x: 450, y: 320 },
  'redis-cache': { x: 120, y: 320 },
  'event-bus': { x: 760, y: 320 },
};
const KIND_ICON = { gateway: Radio, service: Server, database: Database, cache: Zap, queue: Layers } as const;
const toneOf = (h: string): GlowNodeData['tone'] => (h === 'critical' ? 'rose' : h === 'degraded' ? 'amber' : 'emerald');

export default function DigitalTwinPage() {
  const { now, openCopilot } = useAthena();
  const [offsetMin, setOffsetMin] = useState(0);
  const [selected, setSelected] = useState('database-master-01');
  const at = now - offsetMin * 60_000;
  const snap = useMemo(() => clusterSnapshot(at), [at]);
  const byId = Object.fromEntries(snap.services.map((s) => [s.id, s]));

  const nodes: Node<GlowNodeData>[] = useMemo(() => SERVICES.map((s) => {
    const m = byId[s.id];
    return { id: s.id, type: 'glow', position: POS[s.id], selected: s.id === selected, data: { label: s.name, sub: s.id, tone: toneOf(m.health), icon: KIND_ICON[s.kind], active: m.health === 'critical', metric: `${m.latencyP99}ms · ${m.errorRate}% err${m.iops ? ` · ${m.iops} IOPS` : ''}` } };
  }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [snap, selected]);
  const edges: Edge[] = useMemo(() => SERVICES.flatMap((s) =>
    s.dependsOn.map((d) => {
      const h = byId[d].health;
      const color = h === 'critical' ? '#fb7185' : h === 'degraded' ? '#fbbf24' : 'rgba(34,211,238,.55)';
      return { id: `${s.id}-${d}`, source: s.id, target: d, animated: true, style: { stroke: color, strokeWidth: h === 'critical' ? 2.5 : 1.5 } };
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [snap]);

  const def = SERVICES.find((s) => s.id === selected)!;
  const m = byId[selected];
  const series = useMemo(() => metricSeries(selected, 'latencyP99', at, 36, 10_000), [selected, at]);
  const Icon = KIND_ICON[def.kind];

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader
        icon={Network}
        tone="cyan"
        eyebrow="prod-aws-eks-01 · digital twin"
        title="Live Topology"
        subtitle="Every node and edge is recomputed from the twin every 3 seconds. Scrub back in time to replay how the incident propagated."
        right={
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.02]">
            <History size={15} className="text-cyan-300" />
            <input aria-label="Time travel" type="range" min={0} max={30} value={offsetMin} onChange={(e) => setOffsetMin(Number(e.target.value))} className="w-40 accent-amber-400" />
            <span className={cn('font-mono text-[11px] w-20 text-right', offsetMin ? 'text-amber-300' : 'text-emerald-300')}>{offsetMin ? `T−${offsetMin}m` : '● LIVE'}</span>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <Panel variants={rise} glow="cyan" className="xl:col-span-3 h-[560px] overflow-hidden">
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodeClick={(_, n) => setSelected(n.id)} fitView fitViewOptions={{ padding: 0.2 }} proOptions={{ hideAttribution: true }}>
            <Background color="rgba(255,255,255,.06)" gap={22} size={1} />
            <Controls showInteractive={false} />
            <MiniMap position="top-right" pannable nodeColor={(n) => ({ rose: '#fb7185', amber: '#fbbf24', emerald: '#34d399' } as Record<string, string>)[(n.data as GlowNodeData).tone] ?? '#52525b'} maskColor="rgba(5,6,10,.7)" style={{ background: 'rgba(10,11,17,.9)', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12 }} />
          </ReactFlow>
        </Panel>

        <Panel variants={rise} className="p-5 flex flex-col gap-5">
          <div>
            <SectionLabel>Selected entity</SectionLabel>
            <div className="flex items-center gap-2.5 mt-2">
              <div className={cn('h-9 w-9 rounded-xl grid place-items-center border', m.health === 'critical' ? 'text-rose-300 border-rose-400/30 bg-rose-500/10' : m.health === 'degraded' ? 'text-amber-300 border-amber-400/30 bg-amber-400/10' : 'text-emerald-300 border-emerald-400/30 bg-emerald-400/10')}><Icon size={17} /></div>
              <div><div className="font-display text-white text-[15px]">{def.name}</div><div className="font-mono text-[10.5px] text-zinc-500">{def.id}</div></div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              ['CPU', `${m.cpu}%`],
              ['p99', `${m.latencyP99}ms`],
              ['Req/s', m.rps.toLocaleString()],
              ['Errors', `${m.errorRate}%`],
              ...(m.iops ? [['IOPS', `${m.iops}/3000`]] : []),
              ['Health', m.health],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2"><div className="text-[9px] font-mono text-zinc-500 tracking-widest uppercase">{k}</div><div className="font-mono text-[13px] text-white mt-0.5">{v}</div></div>
            ))}
          </div>
          <div>
            <SectionLabel>p99 latency · last 6 min</SectionLabel>
            <div className="h-20 mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series}><YAxis hide domain={['auto', 'auto']} /><defs><linearGradient id="tw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22d3ee" stopOpacity={0.4} /><stop offset="1" stopColor="#22d3ee" stopOpacity={0} /></linearGradient></defs><Area dataKey="value" type="monotone" stroke="#22d3ee" strokeWidth={1.5} fill="url(#tw)" isAnimationActive={false} /></AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="space-y-1.5 text-[11.5px]">
            {[['Owner', def.team], ['Runtime', def.runtime], ['Capacity', def.instance], ['Depends on', def.dependsOn.join(', ') || '—']].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><span className="text-zinc-500">{k}</span><span className="text-zinc-200 text-right">{v}</span></div>
            ))}
          </div>
          <button onClick={() => openCopilot(`Diagnose ${def.id}: what is happening and what should I do?`)} className="mt-auto ax-btn-primary py-2.5 text-[12px] flex items-center justify-center gap-2"><Sparkles size={14} />Diagnose with Athena</button>
        </Panel>
      </div>
    </motion.div>
  );
}
