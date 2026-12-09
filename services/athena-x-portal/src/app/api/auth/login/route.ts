import { cookies } from 'next/headers';
import { authenticate } from '@/lib/auth/users';
import { authConfigured, createSessionToken, sessionCookie } from '@/lib/auth/session';
import { clientIp, sameOrigin } from '@/lib/auth/guard';
import { rateLimit, resetRateLimit } from '@/lib/auth/rate-limit';

export const runtime = 'nodejs';

const WINDOW = 15 * 60 * 1000;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: 'Cross-site request blocked' }, { status: 403 });
  if (!authConfigured()) return Response.json({ error: 'Sign-in is not configured on this server (AUTH_SECRET missing).' }, { status: 503 });

  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
  const email = typeof body.email === 'string' ? body.email.slice(0, 254) : '';
  const password = typeof body.password === 'string' ? body.password.slice(0, 256) : '';
  if (!email || !password) return Response.json({ error: 'Email and password are required' }, { status: 400 });

  // Three limits:
  //  - per IP: stops one machine spraying many accounts
  //  - per account + IP: stops one machine guessing one password (5 tries)
  //  - per account overall (generous): slows a botnet, without letting a
  //    stranger lock the real user out after 5 bad tries
  const ip = clientIp(req);
  const acct = email.toLowerCase();
  const byIp = rateLimit(`login:ip:${ip}`, 20, WINDOW);
  const byAccountIp = rateLimit(`login:acct-ip:${acct}:${ip}`, 5, WINDOW);
  const byAccount = rateLimit(`login:acct:${acct}`, 50, WINDOW);
  if (!byIp.ok || !byAccountIp.ok || !byAccount.ok) {
    const retry = Math.max(byIp.retryAfter, byAccountIp.retryAfter, byAccount.retryAfter);
    return Response.json({ error: `Too many attempts. Try again in ${Math.ceil(retry / 60)} min.` }, { status: 429, headers: { 'Retry-After': String(retry) } });
  }

  const user = await authenticate(email, password);
  if (!user) return Response.json({ error: 'Incorrect email or password' }, { status: 401 });

  resetRateLimit(`login:acct-ip:${acct}:${ip}`);
  const jar = await cookies();
  jar.set(sessionCookie(await createSessionToken(user)));
  return Response.json({ user });
}
