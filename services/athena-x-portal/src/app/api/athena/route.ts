import { runAthena, type ChatTurn, type Mode } from '@/lib/athena-agent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// 60s fits every Vercel plan. Raise it (e.g. 300) on plans with Fluid compute for long investigations.
export const maxDuration = 60;

const MODES: Mode[] = ['chat', 'investigate', 'postmortem', 'briefing'];

export async function POST(req: Request) {
  let body: { mode?: string; messages?: ChatTurn[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const mode = MODES.includes(body.mode as Mode) ? (body.mode as Mode) : 'chat';
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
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
