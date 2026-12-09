import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/auth/session';
import { sameOrigin } from '@/lib/auth/guard';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: 'Cross-site request blocked' }, { status: 403 });
  const jar = await cookies();
  // Overwrite the cookie with an expired one so the browser drops it.
  jar.set({ name: SESSION_COOKIE, value: '', path: '/', maxAge: 0 });
  return Response.json({ ok: true });
}
