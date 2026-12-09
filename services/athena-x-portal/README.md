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

## Security

- **Authentication:** email + password, hashed with PBKDF2-SHA256 (210k iterations, per-user salt). Sessions are signed JWTs (HS256, `AUTH_SECRET`) in an `httpOnly`, `SameSite=Lax`, `Secure` cookie that expires after 8 hours.
- **Authorisation (RBAC):** `viewer` sees everything and can chat with the copilot; `operator` and `admin` can also run investigations and postmortems. Rules live in `src/lib/auth/roles.ts`; the middleware blocks anyone signed out, and each API checks the role again.
- **Abuse limits:** login is rate-limited per IP, per account+IP and per account; AI calls are limited to 30 per user per 10 minutes. (In-memory: use Redis/Upstash when running several instances.)
- **CSRF:** SameSite cookies plus an Origin check on every state-changing API.
- **Headers:** CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer and permissions policies (`next.config.js`).
- **Fails closed:** in production, sign-in is disabled until `AUTH_SECRET` is set. Demo accounts only appear when no real users are configured and `ATHENA_DEMO_ACCOUNTS=true`.

Create a real account:

```bash
npm run hash-password -- "a long passphrase"
# put the output in ATHENA_USERS (see .env.example)
```

## Run it

```bash
npm install
cp .env.example .env.local   # optional: ANTHROPIC_API_KEY for live Claude, AUTH_SECRET, ATHENA_USERS
npm run dev
```

Model defaults to `claude-opus-5-5` (override with `ATHENA_MODEL`). Requests use adaptive thinking, prompt caching on the system prompt and server-side refusal fallback.

In development, demo accounts are on and a dev-only secret is used. On Vercel, set `AUTH_SECRET` (required), `ATHENA_DEMO_ACCOUNTS=true` or `ATHENA_USERS`, and optionally `ANTHROPIC_API_KEY` in Project Settings → Environment Variables. `/api/athena` has `maxDuration = 60`; raise it on plans that allow longer functions if investigations get cut off.

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind · Framer Motion · Three.js / react-three-fiber / drei · React Flow · Recharts · Zustand · Radix Dialog · Anthropic TypeScript SDK
