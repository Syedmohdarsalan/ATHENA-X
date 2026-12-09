/** Helpers used by API route handlers: who is calling, may they, and is the request same-origin. */
import { cookies } from 'next/headers';
import { readSessionToken, SESSION_COOKIE } from './session';
import { can, type Permission, type SessionUser } from './roles';

export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  return readSessionToken(jar.get(SESSION_COOKIE)?.value);
}

/** Rejects state-changing requests that come from another site (CSRF defence in depth). */
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return req.headers.get('sec-fetch-site') !== 'cross-site';
  try {
    return new URL(origin).host === (req.headers.get('x-forwarded-host') ?? req.headers.get('host'));
  } catch {
    return false;
  }
}

export async function requirePermission(permission: Permission): Promise<{ user: SessionUser } | { error: Response }> {
  const user = await currentUser();
  if (!user) return { error: Response.json({ error: 'Not signed in' }, { status: 401 }) };
  if (!can(user.role, permission)) return { error: Response.json({ error: `Your role (${user.role}) cannot do this` }, { status: 403 }) };
  return { user };
}

export function clientIp(req: Request) {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
}
