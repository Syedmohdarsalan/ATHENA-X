# ATHENA-X Portal

The operator console for ATHENA-X: a live digital twin of `prod-aws-eks-01`, a Claude-powered supervisor agent, and policy-guarded self-healing.

## What is real and what is simulated

| Piece | Status |
| --- | --- |
| Telemetry, topology, incident cycle | **Simulated.** `src/lib/sim.ts` is a deterministic, time-driven model (a 6-minute incident loop). The backend services in `services/` are not wired in yet. |
| AI copilot, investigation, postmortem, briefing | **Real LLM** when `ANTHROPIC_API_KEY` is set: Claude runs a streaming tool-use loop (`src/lib/athena-agent.ts`). Without a key it runs a scripted demo that still calls the same tools. The UI shows which mode ran. |
| Agent tools | **Real code** (`src/lib/tools.ts`): cluster snapshot, dependency graph, metric series, incident record, runbook search, OPA-style policy check, digital-twin dry run. All read the simulation; nothing touches real infrastructure. |

## Features

- **Agent Intelligence:** one click runs a root-cause investigation. Claude acts as the supervisor and calls tools owned by the Explorer, Planner, Executor and Verifier roles; the React Flow graph lights up each role as its tool fires, and the report streams in.
- **Athena Copilot** (`⌘J`): chat grounded in the twin, with a visible tool trace and summarised reasoning.
- **Command palette** (`⌘K`): navigate, run AI actions, jump to any service.
- **Command Center:** Three.js service constellation (react-three-fiber), live KPIs and telemetry, AI shift briefing.
- **Digital Twin:** live topology with time travel (scrub up to 30 min back).
- **Incident Center:** animated blast radius, timeline, self-healing plan, generative postmortem.
- **Predictive Intelligence** and **Knowledge Graph** with ask-in-plain-English entry points.

## Run it

```bash
npm install
cp .env.example .env.local   # optional: add ANTHROPIC_API_KEY for live Claude
npm run dev
```

Model defaults to `claude-opus-5-5` (override with `ATHENA_MODEL`). Requests use adaptive thinking, prompt caching on the system prompt and server-side refusal fallback.

On Vercel, set `ANTHROPIC_API_KEY` in Project Settings → Environment Variables. `/api/athena` has `maxDuration = 60`; raise it on plans that allow longer functions if investigations get cut off.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind · Framer Motion · Three.js / react-three-fiber / drei · React Flow · Recharts · Zustand · Radix Dialog · Anthropic TypeScript SDK
