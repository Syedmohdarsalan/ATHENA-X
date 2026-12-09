'use client';
import React from 'react';

/** Minimal Markdown renderer for streamed agent output: headings, lists, bold, italics, inline code. */
export function Markdown({ text, className }: { text: string; className?: string }) {
  const lines = text.split('\n');
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`ul${out.length}`} className="space-y-1.5 my-2">{list}</ul>);
    list = [];
  };
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const li = /^\s*[-*]\s+(.*)$/.exec(line) || /^\s*\d+\.\s+(.*)$/.exec(line);
    if (h) {
      flush();
      out.push(<h4 key={i} className="font-display text-[13px] font-semibold text-amber-200 mt-4 mb-1 first:mt-0 tracking-wide">{inline(h[2])}</h4>);
    } else if (li) {
      list.push(<li key={i} className="flex gap-2"><span className="mt-[7px] h-1 w-1 rounded-full bg-amber-400 shrink-0" /><span>{inline(li[1])}</span></li>);
    } else if (!line.trim()) {
      flush();
    } else {
      flush();
      out.push(<p key={i} className="my-1.5">{inline(line)}</p>);
    }
  });
  flush();
  return <div className={className}>{out}</div>;
}

function inline(s: string): React.ReactNode[] {
  const parts = s.split(/(`[^`]+`|\*\*[^*]+\*\*|_[^_]+_|\*[^*]+\*)/g).filter(Boolean);
  return parts.map((p, i) => {
    if (p.startsWith('`')) return <code key={i} className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-cyan-200">{p.slice(1, -1)}</code>;
    if (p.startsWith('**')) return <strong key={i} className="text-white font-semibold">{p.slice(2, -2)}</strong>;
    if ((p.startsWith('_') && p.endsWith('_')) || (p.startsWith('*') && p.endsWith('*'))) return <em key={i} className="text-zinc-400">{p.slice(1, -1)}</em>;
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}
