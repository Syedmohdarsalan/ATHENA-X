'use client';
import { useState } from 'react';
import ReactFlow, { Background, Controls, type Edge, type Node } from 'reactflow';
import 'reactflow/dist/style.css';
import { motion } from 'framer-motion';
import { GitBranch, Search, Users, Server, Database, Cloud, Sparkles } from 'lucide-react';
import { useAthena } from '@/lib/store';
import { SERVICES } from '@/lib/sim';
import { nodeTypes, type GlowNodeData } from '@/components/flow/GlowNode';
import { Panel, PageHeader, SectionLabel, stagger, rise } from '@/components/ui/Panel';
import { cn } from '@/lib/cn';

const REL = {
  depends_on: { color: '#fbbf24', desc: 'Runtime network dependency' },
  owned_by: { color: '#a78bfa', desc: 'Accountable team' },
  hosted_in: { color: '#71717a', desc: 'Network / cloud placement' },
} as const;
type Rel = keyof typeof REL;

const TEAMS = Array.from(new Set(SERVICES.map((s) => s.team)));

function layout() {
  const nodes: Node<GlowNodeData>[] = [];
  const edges: (Edge & { rel: Rel })[] = [];
  SERVICES.forEach((s, i) => {
    nodes.push({ id: s.id, type: 'glow', position: { x: (i % 4) * 230, y: 140 + Math.floor(i / 4) * 170 }, data: { label: s.id, sub: s.runtime, tone: s.kind === 'database' ? 'rose' : s.kind === 'gateway' ? 'amber' : 'cyan', icon: s.kind === 'database' ? Database : Server } });
    s.dependsOn.forEach((d) => edges.push({ id: `${s.id}>${d}`, source: s.id, target: d, rel: 'depends_on', label: 'depends_on' }));
    edges.push({ id: `${s.id}>team`, source: `team:${s.team}`, target: s.id, rel: 'owned_by', label: 'owned_by' });
    edges.push({ id: `${s.id}>vpc`, source: s.id, target: 'vpc', rel: 'hosted_in' });
  });
  TEAMS.map((t) => {
    const owned = SERVICES.map((s, j) => ({ s, j })).filter((x) => x.s.team === t);
    return { t, x: owned.reduce((a, x) => a + (x.j % 4) * 230, 0) / owned.length };
  })
    .sort((a, b) => a.x - b.x)
    .forEach(({ t }, i) => nodes.push({ id: `team:${t}`, type: 'glow', position: { x: i * 200 - 160, y: -60 }, data: { label: t, sub: 'team', tone: 'violet', icon: Users } }));
  nodes.push({ id: 'vpc', type: 'glow', position: { x: 340, y: 520 }, data: { label: 'AWS VPC us-east-1', sub: 'vpc-0a1c…', tone: 'zinc', icon: Cloud } });
  return { nodes, edges };
}
const GRAPH = layout();

export default function KnowledgeGraphPage() {
  const { openCopilot } = useAthena();
  const [filter, setFilter] = useState('');
  const [rels, setRels] = useState<Record<Rel, boolean>>({ depends_on: true, owned_by: true, hosted_in: false });
  const [ask, setAsk] = useState('');

  const f = filter.trim().toLowerCase();
  const match = (id: string) => !f || id.toLowerCase().includes(f);
  const visibleEdges = GRAPH.edges.filter((e) => rels[e.rel]);
  const nodes = GRAPH.nodes.map((n) => ({ ...n, data: { ...n.data, active: !!f && match(n.id) }, style: { opacity: f && !match(n.id) && !visibleEdges.some((e) => (e.source === n.id && match(e.target)) || (e.target === n.id && match(e.source))) ? 0.25 : 1 } }));
  const edges: Edge[] = visibleEdges.map((e) => {
    const hot = !!f && (match(e.source) || match(e.target));
    return { ...e, animated: e.rel === 'depends_on', style: { stroke: REL[e.rel].color, strokeOpacity: f && !hot ? 0.15 : 0.75, strokeWidth: hot ? 2.2 : 1.2 }, labelStyle: { fill: '#a1a1aa', fontSize: 9, fontFamily: 'var(--font-mono)' }, labelBgStyle: { fill: '#0a0b11' } };
  });

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader icon={GitBranch} eyebrow="dependency · ownership · placement" title="Knowledge Graph" subtitle={`${GRAPH.nodes.length} entities and ${GRAPH.edges.length} relations describing how prod-aws-eks-01 fits together. The agents query this graph during every investigation.`} />

      <motion.form variants={rise} onSubmit={(e) => { e.preventDefault(); if (ask.trim()) openCopilot(ask.trim()); }} className="relative">
        <Sparkles size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-300" />
        <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask the graph in plain English: “what breaks if redis-cache goes down?”" className="w-full rounded-2xl border border-white/10 bg-white/[0.03] pl-11 pr-28 py-3.5 text-[13px] text-white placeholder-zinc-600 outline-none focus:border-amber-400/40 focus:shadow-[0_0_0_4px_rgba(251,191,36,.08)] transition" />
        <button className="absolute right-2 top-1/2 -translate-y-1/2 ax-btn-primary px-4 py-2 text-[12px]">Ask Athena</button>
      </motion.form>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <Panel variants={rise} className="xl:col-span-3 h-[600px] overflow-hidden">
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.15 }} proOptions={{ hideAttribution: true }}>
            <Background color="rgba(255,255,255,.06)" gap={22} size={1} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </Panel>
        <Panel variants={rise} className="p-5 space-y-6">
          <div>
            <SectionLabel>Highlight</SectionLabel>
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <Search size={13} className="text-zinc-500" />
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="entity, e.g. postgres" className="bg-transparent outline-none text-[12px] text-white placeholder-zinc-600 w-full" />
            </div>
          </div>
          <div>
            <SectionLabel>Relations</SectionLabel>
            <div className="mt-2 space-y-2">
              {(Object.keys(REL) as Rel[]).map((r) => (
                <button key={r} onClick={() => setRels((s) => ({ ...s, [r]: !s[r] }))} className={cn('w-full flex items-center gap-3 px-3 py-2 rounded-xl border text-left transition', rels[r] ? 'border-white/10 bg-white/[0.04]' : 'border-transparent opacity-50')}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: REL[r].color, boxShadow: `0 0 8px ${REL[r].color}` }} />
                  <div><div className="font-mono text-[12px] text-zinc-200">{r}</div><div className="text-[10.5px] text-zinc-500">{REL[r].desc}</div></div>
                  <span className="ml-auto text-[10px] font-mono text-zinc-500">{GRAPH.edges.filter((e) => e.rel === r).length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="text-[11px] text-zinc-500 leading-relaxed">The graph is the same one the Explorer agent reads through <code className="font-mono text-cyan-200">get_service_dependencies</code>, so what you see here is what the AI reasons over.</div>
        </Panel>
      </div>
    </motion.div>
  );
}
