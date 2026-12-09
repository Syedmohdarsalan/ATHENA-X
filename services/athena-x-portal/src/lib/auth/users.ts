/**
 * User directory. Real accounts come from the ATHENA_USERS environment variable
 * (JSON array of { email, name, role, passwordHash }). Create a hash with
 * `npm run hash-password`.
 *
 * Demo accounts exist only when no real users are configured AND either we are
 * in development, ATHENA_DEMO_ACCOUNTS=true, or public demo mode (see session.ts).
 */
import type { Role, SessionUser } from './roles';
import { verifyPassword } from './password';
import { publicDemoMode } from './session';

interface StoredUser extends SessionUser { passwordHash: string }

export const DEMO_PASSWORD = 'athena-demo-2026';
const DEMO_USERS: { email: string; name: string; role: Role }[] = [
  { email: 'viewer@athena-x.demo', name: 'Demo Viewer', role: 'viewer' },
  { email: 'operator@athena-x.demo', name: 'Demo Operator', role: 'operator' },
];

function configuredUsers(): StoredUser[] {
  const raw = process.env.ATHENA_USERS;
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as StoredUser[];
    return list.filter((u) => u.email && u.passwordHash && ['viewer', 'operator', 'admin'].includes(u.role)).map((u) => ({ ...u, email: u.email.toLowerCase() }));
  } catch {
    console.error('[auth] ATHENA_USERS is not valid JSON; no real accounts loaded.');
    return [];
  }
}

export function demoAccountsEnabled() {
  return configuredUsers().length === 0 && (process.env.NODE_ENV !== 'production' || process.env.ATHENA_DEMO_ACCOUNTS === 'true' || publicDemoMode());
}

export function demoAccounts() {
  return demoAccountsEnabled() ? DEMO_USERS : [];
}

// A real hash of a random string, so unknown emails cost the same time as known ones.
const DUMMY_HASH = 'pbkdf2$210000$c2FsdHNhbHRzYWx0c2FsdA==$Pq5ZbYc0r0n9b7y8wq3oQe2vD2Kx3YJ8bPq1rT6sU0A=';

/** Returns the user on a correct email + password, otherwise null. Never says which part was wrong. */
export async function authenticate(email: string, password: string): Promise<SessionUser | null> {
  const e = email.trim().toLowerCase();
  const real = configuredUsers().find((u) => u.email === e);
  if (real) {
    return (await verifyPassword(password, real.passwordHash)) ? { email: real.email, name: real.name, role: real.role } : null;
  }
  const demo = demoAccounts().find((u) => u.email === e);
  if (demo) {
    // Demo password is public by design; still run the same code path.
    await verifyPassword(password, DUMMY_HASH);
    return password === DEMO_PASSWORD ? demo : null;
  }
  await verifyPassword(password, DUMMY_HASH);
  return null;
}
