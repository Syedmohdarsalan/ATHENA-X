import { runAthena, type ChatTurn, type Mode } from '@/lib/athena-agent';
import { requirePermission, sameOrigin } from '@/lib/auth/guard';
import { rateLimit } from '@/lib/auth/rate-limit';
import type { Permission } from '@/lib/auth/roles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// 60s fits every Vercel plan. Raise it (e.g. 300) on plans with Fluid compute for long investigations.
export const maxDuration = 60;

const MODES: Mode[] = ['chat', 'investigate', 'postmortem', 'briefing'];
const NEEDS: Record<Mode, Permission> = { chat: 'ai:chat', briefing: 'ai:chat', investigate: 'ai:investigate', postmortem: 'ai:postmortem' };

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: 'Cross-site request blocked' }, { status: 403 });

  let body: { mode?: string; messages?: ChatTurn[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const mode = MODES.includes(body.mode as Mode) ? (body.mode as Mode) : 'chat';

  // Authorisation: the caller's role must allow this mode.
  const auth = await requirePermission(NEEDS[mode]);
  if ('error' in auth) return auth.error;

  // Cost control: each user gets 30 AI runs per 10 minutes.
  const limit = rateLimit(`ai:${auth.user.email}`, 30, 10 * 60 * 1000);
  if (!limit.ok) {
    return Response.json({ error: `AI rate limit reached. Try again in ${limit.retryAfter}s.` }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } });
  }

  // Input validation: only user/assistant text turns, capped in count and length.
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (mode === 'chat' && (history.length === 0 || history[history.length - 1].role !== 'user')) {
    return Response.json({ error: 'Chat needs a user message last' }, { status: 400 });
  }
  // The API requires the first message to come from the user.
  while (history.length && history[0].role !== 'user') history.shift();

  return new Response(runAthena(mode, history), {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  });
}
