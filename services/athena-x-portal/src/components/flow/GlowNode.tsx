'use client';
import { memo } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import { motion } from 'framer-motion';
import { cn } from '@/lib/cn';

export type GlowNodeData = {
  label: string;
  sub?: string;
  tone: 'amber' | 'cyan' | 'violet' | 'rose' | 'emerald' | 'zinc';
  active?: boolean;
  done?: boolean;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  metric?: string;
};

const TONE: Record<GlowNodeData['tone'], { ring: string; text: string; glow: string }> = {
  amber: { ring: 'border-amber-400/50', text: 'text-amber-300', glow: '251,191,36' },
  cyan: { ring: 'border-cyan-400/50', text: 'text-cyan-300', glow: '34,211,238' },
  violet: { ring: 'border-violet-400/50', text: 'text-violet-300', glow: '167,139,250' },
  rose: { ring: 'border-rose-400/60', text: 'text-rose-300', glow: '251,113,133' },
  emerald: { ring: 'border-emerald-400/50', text: 'text-emerald-300', glow: '52,211,153' },
  zinc: { ring: 'border-white/15', text: 'text-zinc-300', glow: '161,161,170' },
};

function GlowNodeImpl({ data, selected }: NodeProps<GlowNodeData>) {
  const t = TONE[data.tone];
  const Icon = data.icon;
  const lit = data.active || selected;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: lit ? 1.06 : 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className={cn('relative min-w-[150px] rounded-2xl border bg-[#0a0b11]/90 backdrop-blur px-3.5 py-2.5', t.ring)}
      style={{ boxShadow: lit ? `0 0 0 1px rgba(${t.glow},.6), 0 0 36px rgba(${t.glow},.45)` : `0 0 18px rgba(${t.glow},.12)` }}
    >
      {data.active && <span className="absolute -inset-1 rounded-[18px] border animate-ping opacity-40" style={{ borderColor: `rgba(${t.glow},.7)` }} />}
      <Handle type="target" position={Position.Top} />
      <div className="flex items-center gap-2.5">
        {Icon && <div className={cn('h-7 w-7 rounded-lg grid place-items-center bg-white/[0.04] border border-white/10', t.text)}><Icon size={14} /></div>}
        <div className="min-w-0">
          <div className="text-[11.5px] font-semibold text-white leading-tight flex items-center gap-1.5">
            {data.label}
            {data.done && !data.active && <span className="text-emerald-400 text-[10px]">✓</span>}
          </div>
          {data.sub && <div className="text-[9.5px] font-mono text-zinc-500 mt-0.5 truncate max-w-[150px]">{data.sub}</div>}
        </div>
      </div>
      {data.metric && <div className={cn('mt-1.5 text-[10px] font-mono', t.text)}>{data.metric}</div>}
      <Handle type="source" position={Position.Bottom} />
    </motion.div>
  );
}

export const GlowNode = memo(GlowNodeImpl);
export const nodeTypes = { glow: GlowNode };
