'use client';
import { create } from 'zustand';
import { clusterSnapshot } from './sim';
import type { SessionUser } from './auth/roles';

type Snapshot = ReturnType<typeof clusterSnapshot>;

interface UIState {
  now: number;
  snapshot: Snapshot;
  history: { t: number; health: number; rps: number; latency: number; errors: number }[];
  paletteOpen: boolean;
  user: SessionUser | null;
  setUser: (u: SessionUser | null) => void;
  copilotOpen: boolean;
  copilotDraft: string | null;
  tick: () => void;
  setPalette: (open: boolean) => void;
  openCopilot: (draft?: string) => void;
  closeCopilot: () => void;
  consumeDraft: () => string | null;
}

// Fixed epoch for the server render so hydration matches; the first client tick swaps in real time.
const initialNow = 1_699_999_968_000;

function seedHistory(now: number) {
  const out: UIState['history'] = [];
  for (let i = 40; i > 0; i--) {
    const t = now - i * 3000;
    const s = clusterSnapshot(t);
    const checkout = s.services.find((x) => x.id === 'checkout-service')!;
    out.push({ t, health: s.healthScore, rps: s.totalRps, latency: checkout.latencyP99, errors: checkout.errorRate });
  }
  return out;
}

export const useAthena = create<UIState>((set, get) => ({
  now: initialNow,
  snapshot: clusterSnapshot(initialNow),
  history: seedHistory(initialNow),
  paletteOpen: false,
  user: null,
  setUser: (user) => set({ user }),
  copilotOpen: false,
  copilotDraft: null,
  tick: () => {
    const now = Date.now();
    const snapshot = clusterSnapshot(now);
    const checkout = snapshot.services.find((x) => x.id === 'checkout-service')!;
    const prevHistory = get().now === initialNow ? seedHistory(now) : get().history;
    const history = [...prevHistory.slice(-59), { t: now, health: snapshot.healthScore, rps: snapshot.totalRps, latency: checkout.latencyP99, errors: checkout.errorRate }];
    set({ now, snapshot, history });
  },
  setPalette: (open) => set({ paletteOpen: open }),
  openCopilot: (draft) => set({ copilotOpen: true, copilotDraft: draft ?? null, paletteOpen: false }),
  closeCopilot: () => set({ copilotOpen: false }),
  consumeDraft: () => {
    const d = get().copilotDraft;
    if (d) set({ copilotDraft: null });
    return d;
  },
}));
