/**
 * Stateless sessions: a signed JWT (HS256) in an httpOnly, SameSite=Lax cookie.
 * Uses `jose`, which runs in both the Node runtime and the edge middleware.
 */
import { SignJWT, jwtVerify } from 'jose';
import type { Role, SessionUser } from './roles';

export const SESSION_COOKIE = 'ax_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

const ROLES: Role[] = ['viewer', 'operator', 'admin'];
const hasSecret = () => (process.env.AUTH_SECRET?.length ?? 0) >= 32;

/**
 * Public demo mode: a production deploy with nothing configured (no secret,
 * no real users, no Claude key). Everything behind the login is simulated and
 * costs nothing, so the app runs with a built-in, publicly known key and the
 * demo accounts. The moment AUTH_SECRET, ATHENA_USERS or ANTHROPIC_API_KEY is
 * set, this switches off and a real AUTH_SECRET is required (fail closed).
 */
export function publicDemoMode() {
  return process.env.NODE_ENV === 'production' && !hasSecret() && !process.env.ATHENA_USERS && !process.env.ANTHROPIC_API_KEY;
}

let warned = false;
function secretKey(): Uint8Array | null {
  if (hasSecret()) return new TextEncoder().encode(process.env.AUTH_SECRET);
  if (process.env.NODE_ENV !== 'production') {
    if (!warned) { console.warn('[auth] AUTH_SECRET not set; using an insecure development secret.'); warned = true; }
    return new TextEncoder().encode('dev-only-insecure-secret-change-me-0123456789');
  }
  if (publicDemoMode()) return new TextEncoder().encode('athena-x-public-demo-key-not-secret-0123456789');
  return null; // fail closed in production
}

export function authConfigured() {
  return secretKey() !== null;
}

export async function createSessionToken(user: SessionUser) {
  const key = secretKey();
  if (!key) throw new Error('AUTH_SECRET is not configured');
  return new SignJWT({ name: user.name, role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.email)
    .setIssuedAt()
    .setIssuer('athena-x')
    .setAudience('athena-x-portal')
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key);
}

export async function readSessionToken(token: string | undefined): Promise<SessionUser | null> {
  const key = secretKey();
  if (!token || !key) return null;
  try {
    const { payload } = await jwtVerify(token, key, { issuer: 'athena-x', audience: 'athena-x-portal', algorithms: ['HS256'] });
    if (!payload.sub || !ROLES.includes(payload.role as Role)) return null;
    return { email: payload.sub, name: String(payload.name ?? payload.sub), role: payload.role as Role };
  } catch {
    return null; // expired, tampered or signed with another key
  }
}

export function sessionCookie(token: string) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true, // JavaScript in the page cannot read it (limits XSS damage)
    secure: process.env.NODE_ENV === 'production', // HTTPS only in production
    sameSite: 'lax' as const, // not sent on cross-site POSTs (CSRF defence)
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}
