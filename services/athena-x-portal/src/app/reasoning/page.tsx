'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, { Background, type Edge, type Node } from 'reactflow';
import 'reactflow/dist/style.css';
import { motion, AnimatePresence } from 'framer-motion';
import { Cpu, Play, Square, Compass, ListChecks, ShieldCheck, FlaskConical, Crown, Brain, Timer, Wrench, Coins } from 'lucide-react';
import { useAthenaRun } from '@/lib/useAthenaRun';
import { useAthena } from '@/lib/store';
import { can } from '@/lib/auth/roles';
import type { AgentRole } from '@/lib/tools';
import { INCIDENT } from '@/lib/sim';
import { nodeTypes, type GlowNodeData } from '@/components/flow/GlowNode';
import { Panel, PageHeader, SectionLabel, stagger, rise } from '@/components/ui/Panel';
import { Markdown } from '@/components/ui/Markdown';
import { ToolTrace } from '@/components/copilot/ToolTrace';

const ROLES: { id: AgentRole; tone: GlowNodeData['tone']; icon: GlowNodeData['icon']; sub: string; x: number; y: number }[] = [
  { id: 'Supervisor', tone: 'amber', icon: Crown, sub: 'plans · decides · reports', x: 210, y: 0 },
  { id: 'Explorer', tone: 'cyan', icon: Compass, sub: 'snapshot · graph · metrics', x: 0, y: 150 },
  { id: 'Planner', tone: 'violet', icon: ListChecks, sub: 'runbook search', x: 420, y: 150 },
  { id: 'Executor', tone: 'rose', icon: ShieldCheck, sub: 'OPA policy gate', x: 0, y: 300 },
  { id: 'Verifier', tone: 'emerald', icon: FlaskConical, sub: 'twin dry-run', x: 420, y: 300 },
];

const ROLE_DESC: Record<AgentRole, string> = {
  Supervisor: 'Claude itself: decomposes the incident, chooses which specialist tool to call next, and writes the final report.',
  Explorer: 'Reads the digital twin: cluster snapshot, dependency graph and metric time series.',
  Planner: 'Searches the runbook library and ranks remediations by fit and historical success.',
  Executor: 'Evaluates the chosen action against OPA policies. Nothing runs without an allow.',
  Verifier: 'Dry-runs the action in the twin and projects recovery before anyone touches production.',
};

export default function AgentIntelligencePage() {
  const { state, run, reset } = useAthenaRun();
  const role = useAthena((s) => s.user?.role);
  const allowed = can(role, 'ai:investigate');
  const [startedAt, setStartedAt] = useState(0);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (allowed && new URLSearchParams(window.location.search).get('run') === '1') start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed]);

  useEffect(() => { reportRef.current?.scrollTo({ top: reportRef.current.scrollHeight, behavior: 'smooth' }); }, [state.text, state.steps.length]);

  function start() {
    setStartedAt(Date.now());
    run('investigate');
  }

  const counts = useMemo(() => {
    const c: Partial<Record<AgentRole, number>> = {};
    state.steps.forEach((s) => { c[s.agent] = (c[s.agent] ?? 0) + 1; });
    return c;
  }, [state.steps]);

  const visitedKey = state.visited.join(',');
  const countKey = JSON.stringify(counts);
  const nodes: Node<GlowNodeData>[] = useMemo(() => ROLES.map((r) => ({
    id: r.id,
    type: 'glow',
    position: { x: r.x, y: r.y },
    data: { label: `${r.id} Agent`, sub: r.sub, tone: r.tone, icon: r.icon, active: state.activeAgent === r.id, done: state.visited.includes(r.id), metric: counts[r.id] ? `${counts[r.id]} tool call${counts[r.id]! > 1 ? 's' : ''}` : undefined },
  })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [state.activeAgent, visitedKey, countKey]);
  const link = (a: AgentRole, b: AgentRole): Edge => {
    const hot = state.status === 'running' && (state.activeAgent === b || state.activeAgent === a);
    return { id: `${a}-${b}`, source: a, target: b, animated: hot || state.visited.includes(b), style: { stroke: hot ? '#fbbf24' : state.visited.includes(b) ? 'rgba(251,191,36,.45)' : 'rgba(255,255,255,.12)', strokeWidth: hot ? 2.5 : 1.5 } };
  };
  const edges = useMemo(
    () => [link('Supervisor', 'Explorer'), link('Supervisor', 'Planner'), link('Explorer', 'Executor'), link('Planner', 'Verifier'), link('Supervisor', 'Executor'), link('Supervisor', 'Verifier')],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.activeAgent, visitedKey, state.status],
  );

  const running = state.status === 'running';

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
      <PageHeader
        icon={Cpu}
        eyebrow="LLM agent swarm · session-8821"
        title="Agent Intelligence"
        subtitle="A Claude supervisor drives four specialist roles through real tool calls against the digital twin. Watch the swarm reason, gate and verify a fix in real time."
        right={
          running ? (
            <button onClick={reset} className="ax-btn-ghost px-4 py-2 text-[12px] flex items-center gap-2"><Square size={13} />Stop</button>
          ) : (
            <button onClick={start} disabled={!allowed} title={allowed ? undefined : 'Needs the Operator role'} className="ax-btn-primary px-5 py-2.5 text-[13px] flex items-center gap-2"><Play size={14} />{state.status === 'idle' ? `Investigate ${INCIDENT.id}` : 'Run again'}</button>
          )
        }
      />

      <motion.div variants={rise} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { icon: Timer, label: 'Elapsed', value: <Elapsed since={startedAt} running={running} /> },
          { icon: Wrench, label: 'Tool calls', value: String(state.steps.length) },
          { icon: Brain, label: 'Engine', value: state.live === null ? '—' : state.live ? state.model ?? '' : 'Demo script' },
          { icon: Coins, label: 'Tokens', value: state.usage ? (state.usage.input + state.usage.output).toLocaleString() : state.live === false ? 'n/a' : '—' },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-3 px-4 py-3 rounded-2xl border border-white/[0.07] bg-white/[0.02]">
            <s.icon size={15} className="text-amber-300" />
            <div className="min-w-0"><SectionLabel>{s.label}</SectionLabel><div className="font-mono text-[13px] text-white truncate">{s.value}</div></div>
          </div>
        ))}
      </motion.div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <Panel variants={rise} className="xl:col-span-3 h-[460px] overflow-hidden">
          <div className="absolute top-4 left-5 z-10 pointer-events-none">
            <SectionLabel>Orchestration graph</SectionLabel>
            <div className="text-[11px] text-zinc-500 mt-1 max-w-xs">{state.activeAgent ? ROLE_DESC[state.activeAgent] : state.status === 'done' ? `Run complete: ${state.visited.length} roles engaged, ${state.steps.length} tool calls.` : 'Idle. Start an investigation to light up the swarm.'}</div>
          </div>
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.35 }} nodesDraggable={false} zoomOnScroll={false} panOnDrag={false} proOptions={{ hideAttribution: true }}>
            <Background color="rgba(255,255,255,.06)" gap={22} size={1} />
          </ReactFlow>
        </Panel>

        <Panel variants={rise} className="xl:col-span-2 p-5 h-[460px] flex flex-col">
          <SectionLabel>Tool trace</SectionLabel>
          <div className="text-white text-lg font-semibold mt-0.5 mb-3">What the agents did</div>
          <div className="flex-1 overflow-y-auto pr-1 space-y-3">
            {state.steps.length === 0 && !running && <div className="text-[12px] text-zinc-500">Every tool call, its owning agent and a one-line result appears here as it happens.</div>}
            <ToolTrace steps={state.steps} />
            {state.reasoning && (
              <div className="mt-3 border-t border-white/[0.06] pt-3">
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500 mb-1.5"><Brain size={11} /> SUPERVISOR REASONING {state.live ? '(summarised)' : ''}</div>
                <div className="text-[11.5px] text-zinc-500 italic whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">{state.reasoning}</div>
              </div>
            )}
          </div>
        </Panel>
      </div>

      <Panel variants={rise} glow="emerald" className="p-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <SectionLabel>Root-cause report</SectionLabel>
            <div className="text-white text-xl font-semibold mt-0.5">Supervisor verdict</div>
          </div>
          {running && <span className="text-[11px] font-mono ax-shimmer-text">streaming…</span>}
        </div>
        <div ref={reportRef} className="max-h-[520px] overflow-y-auto">
          <AnimatePresence mode="wait">
            {state.text ? (
              <motion.div key="r" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><Markdown text={state.text} className="text-[13.5px] leading-relaxed text-zinc-300 max-w-3xl" /></motion.div>
            ) : (
              <motion.div key="e" className="text-[12.5px] text-zinc-500">{running ? 'Agents are gathering evidence. The report streams in once the supervisor has enough to commit.' : allowed ? 'No report yet.' : 'Your role is Viewer. Investigations need the Operator role, so ask an admin, or sign in with the demo operator account.'}</motion.div>
            )}
          </AnimatePresence>
          {state.error && <div className="mt-3 text-[12px] text-rose-300 border border-rose-500/20 bg-rose-500/[0.06] rounded-lg px-3 py-2">{state.error}</div>}
          {state.live === false && state.status === 'done' && <div className="mt-4 text-[11px] text-zinc-500 font-mono">Demo mode: tools ran for real against the twin; the narrative is scripted. Set ANTHROPIC_API_KEY to let Claude drive.</div>}
        </div>
      </Panel>
    </motion.div>
  );
}

function Elapsed({ since, running }: { since: number; running: boolean }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);
  return <>{since ? ((Math.max(now, since) - since) / 1000).toFixed(1) : '0.0'}s</>;
}
