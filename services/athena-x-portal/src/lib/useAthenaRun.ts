'use client';
import { useCallback, useRef, useState } from 'react';
import type { AthenaEvent, ChatTurn, Mode } from './athena-agent';
import type { AgentRole } from './tools';

export interface ToolStep { id: string; name: string; agent: AgentRole; input: unknown; summary?: string; isError?: boolean }

export interface RunState {
  status: 'idle' | 'running' | 'done' | 'error';
  text: string;
  reasoning: string;
  steps: ToolStep[];
  activeAgent: AgentRole | null;
  visited: AgentRole[];
  live: boolean | null;
  model: string | null;
  error: string | null;
  usage?: { input: number; output: number };
}

const EMPTY: RunState = { status: 'idle', text: '', reasoning: '', steps: [], activeAgent: null, visited: [], live: null, model: null, error: null };

/** Streams an ATHENA run from /api/athena and folds NDJSON events into state. */
export function useAthenaRun() {
  const [state, setState] = useState<RunState>(EMPTY);
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async (mode: Mode, messages: ChatTurn[] = []) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setState({ ...EMPTY, status: 'running' });
    let finalText = '';
    try {
      const res = await fetch('/api/athena', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, messages }),
        signal: ac.signal,
      });
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        return finalText;
      }
      if (!res.ok || !res.body) {
        const msg = await res.json().then((d) => d.error).catch(() => null);
        throw new Error(msg || `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as AthenaEvent;
          if (e.type === 'text') finalText += e.delta;
          setState((s) => reduce(s, e));
        }
      }
      setState((s) => (s.status === 'running' ? { ...s, status: 'done', activeAgent: null } : s));
    } catch (err) {
      if ((err as Error).name === 'AbortError') return finalText;
      setState((s) => ({ ...s, status: 'error', error: (err as Error).message, activeAgent: null }));
    }
    return finalText;
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setState(EMPTY);
  }, []);

  return { state, run, reset };
}

function reduce(s: RunState, e: AthenaEvent): RunState {
  switch (e.type) {
    case 'meta':
      return { ...s, live: e.live, model: e.model };
    case 'stage':
      return { ...s, activeAgent: e.agent, visited: s.visited.includes(e.agent) ? s.visited : [...s.visited, e.agent] };
    case 'reasoning':
      return { ...s, reasoning: s.reasoning + e.delta };
    case 'text':
      return { ...s, text: s.text + e.delta };
    case 'tool_call':
      return { ...s, steps: [...s.steps, { id: e.id, name: e.name, agent: e.agent, input: e.input }] };
    case 'tool_result':
      return { ...s, steps: s.steps.map((st) => (st.id === e.id ? { ...st, summary: e.summary, isError: e.isError } : st)) };
    case 'done':
      return { ...s, status: 'done', activeAgent: null, usage: e.usage };
    case 'error':
      return { ...s, status: 'error', error: e.message, activeAgent: null };
  }
}
