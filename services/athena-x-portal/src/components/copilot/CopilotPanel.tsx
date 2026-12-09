'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, X, ArrowUp, Brain, RotateCcw } from 'lucide-react';
import { useAthena } from '@/lib/store';
import { useAthenaRun, type RunState } from '@/lib/useAthenaRun';
import type { ChatTurn } from '@/lib/athena-agent';
import { Markdown } from '../ui/Markdown';
import { ToolTrace } from './ToolTrace';
import { AthenaMark } from '../shell/Logo';

type Turn = { role: 'user'; content: string } | { role: 'assistant'; content: string; run: RunState };

const SUGGESTIONS = ['Why is checkout slow?', 'Brief me on the cluster', 'Is it safe to double the Postgres IOPS?', 'What does payment-service depend on?'];

export function CopilotPanel() {
  const { copilotOpen, closeCopilot, consumeDraft, copilotDraft } = useAthena();
  const { state, run, reset } = useAthenaRun();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const busy = state.status === 'running';

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setInput('');
    const history: ChatTurn[] = [...turns.map((t) => ({ role: t.role, content: t.content })), { role: 'user', content: q }];
    setTurns((t) => [...t, { role: 'user', content: q }]);
    await run('chat', history);
  };

  // When a run finishes, fold it into the transcript.
  useEffect(() => {
    if (state.status === 'done' || state.status === 'error') {
      setTurns((t) => [...t, { role: 'assistant', content: state.text || state.error || '', run: state }]);
      reset();
    }
  }, [state, reset]);

  useEffect(() => {
    if (copilotOpen) {
      const d = consumeDraft();
      if (d) send(d);
      else setTimeout(() => inputRef.current?.focus(), 250);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copilotOpen, copilotDraft]);

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [turns, state.text, state.steps.length]);

  return (
    <AnimatePresence>
      {copilotOpen && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:bg-transparent lg:backdrop-blur-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeCopilot} />
          <motion.aside
            role="dialog" aria-label="Athena copilot"
            className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-[440px] flex flex-col border-l border-white/10 bg-[#07080d]/95 backdrop-blur-2xl shadow-[-40px_0_120px_-20px_rgba(0,0,0,.9)]"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 32 }}
          >
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
            <div className="flex items-center justify-between px-5 h-16 border-b border-white/[0.06] shrink-0">
              <div className="flex items-center gap-3">
                <div className="relative"><div className="absolute inset-0 blur-md bg-amber-400/40 rounded-full" /><AthenaMark size={26} /></div>
                <div>
                  <div className="font-display text-[14px] font-semibold text-white">Athena Copilot</div>
                  <div className="text-[10px] font-mono text-zinc-500">supervisor agent · grounded in the live twin</div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => { reset(); setTurns([]); }} className="p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5" aria-label="New conversation"><RotateCcw size={15} /></button>
                <button onClick={closeCopilot} className="p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5" aria-label="Close"><X size={17} /></button>
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {turns.length === 0 && !busy && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="pt-6">
                  <div className="font-display text-xl text-white mb-1">What do you need, operator?</div>
                  <p className="text-[12.5px] text-zinc-500 mb-5">I call the twin's tools (snapshot, metrics, dependency graph, runbooks, OPA policy, dry-run) and answer from what they return.</p>
                  <div className="grid gap-2">
                    {SUGGESTIONS.map((s, i) => (
                      <motion.button key={s} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.06 }} onClick={() => send(s)} className="text-left px-3.5 py-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] text-[12.5px] text-zinc-300 hover:border-amber-400/30 hover:bg-amber-400/[0.05] transition">
                        {s}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}
              {turns.map((t, i) => (t.role === 'user' ? <UserBubble key={i} text={t.content} /> : <AssistantBlock key={i} run={t.run} />))}
              {busy && <AssistantBlock run={state} />}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="p-4 border-t border-white/[0.06] shrink-0">
              <div className="relative rounded-2xl border border-white/10 bg-white/[0.03] focus-within:border-amber-400/40 focus-within:shadow-[0_0_0_4px_rgba(251,191,36,.08)] transition">
                <textarea ref={inputRef} rows={2} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} placeholder="Ask about any service, incident or risk…" className="w-full resize-none bg-transparent px-4 pt-3 pb-10 text-[13px] text-white placeholder-zinc-600 outline-none" />
                <button type="submit" disabled={busy || !input.trim()} className="absolute right-2.5 bottom-2.5 h-8 w-8 rounded-xl ax-btn-primary flex items-center justify-center" aria-label="Send"><ArrowUp size={15} /></button>
              </div>
            </form>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
      <div className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-br-md bg-gradient-to-br from-amber-400/20 to-amber-600/10 border border-amber-400/20 text-[13px] text-amber-50">{text}</div>
    </motion.div>
  );
}

export function AssistantBlock({ run }: { run: RunState }) {
  const [showReasoning, setShowReasoning] = useState(false);
  const thinking = run.status === 'running' && !run.text;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
      <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500">
        <Sparkles size={11} className="text-amber-300" />
        {run.live === false ? 'ATHENA · demo mode' : run.model ? `ATHENA · ${run.model}` : 'ATHENA'}
        {run.usage && run.usage.output > 0 && <span className="text-zinc-600">· {run.usage.input + run.usage.output} tokens</span>}
      </div>
      {run.reasoning && (
        <button onClick={() => setShowReasoning((v) => !v)} className="flex items-center gap-1.5 text-[11px] text-zinc-500 hover:text-zinc-300">
          <Brain size={12} /> {thinking ? <span className="ax-shimmer-text">Reasoning…</span> : showReasoning ? 'Hide reasoning' : 'Show reasoning'}
        </button>
      )}
      {showReasoning && run.reasoning && <div className="text-[11.5px] text-zinc-500 italic border-l border-white/10 pl-3 whitespace-pre-wrap">{run.reasoning}</div>}
      {run.steps.length > 0 && <div className="rounded-xl border border-white/[0.06] bg-black/30 p-3"><ToolTrace steps={run.steps} /></div>}
      {thinking && run.steps.length === 0 && <div className="text-[12px] ax-shimmer-text">Consulting the twin…</div>}
      {run.text && <Markdown text={run.text} className="text-[13px] leading-relaxed text-zinc-300" />}
      {run.error && <div className="text-[12px] text-rose-300 border border-rose-500/20 bg-rose-500/[0.06] rounded-lg px-3 py-2">{run.error}</div>}
    </motion.div>
  );
}
