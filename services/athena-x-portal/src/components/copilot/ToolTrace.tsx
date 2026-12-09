'use client';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Check, AlertTriangle } from 'lucide-react';
import type { ToolStep } from '@/lib/useAthenaRun';
import { cn } from '@/lib/cn';

export const AGENT_COLOR: Record<string, string> = {
  Supervisor: 'text-amber-300 border-amber-400/30 bg-amber-400/10',
  Explorer: 'text-cyan-300 border-cyan-400/30 bg-cyan-400/10',
  Planner: 'text-violet-300 border-violet-400/30 bg-violet-400/10',
  Executor: 'text-rose-300 border-rose-400/30 bg-rose-400/10',
  Verifier: 'text-emerald-300 border-emerald-400/30 bg-emerald-400/10',
};

export function ToolTrace({ steps, compact = false }: { steps: ToolStep[]; compact?: boolean }) {
  return (
    <div className="space-y-1.5">
      <AnimatePresence initial={false}>
        {steps.map((s) => (
          <motion.div key={s.id} layout initial={{ opacity: 0, x: -10, height: 0 }} animate={{ opacity: 1, x: 0, height: 'auto' }} className="flex items-start gap-2 text-[11px]">
            <span className={cn('shrink-0 px-1.5 py-0.5 rounded-md border font-mono text-[9px] tracking-wider uppercase', AGENT_COLOR[s.agent])}>{s.agent}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 font-mono text-zinc-300">
                {!s.summary ? <Loader2 size={11} className="animate-spin text-amber-300" /> : s.isError ? <AlertTriangle size={11} className="text-rose-400" /> : <Check size={11} className="text-emerald-400" />}
                <span className="truncate">{s.name}({compact ? '' : briefInput(s.input)})</span>
              </div>
              {s.summary && <div className="text-zinc-500 truncate pl-[17px]">{s.summary}</div>}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function briefInput(input: unknown) {
  if (!input || typeof input !== 'object') return '';
  return Object.values(input as Record<string, unknown>).map((v) => String(v)).join(', ').slice(0, 48);
}
