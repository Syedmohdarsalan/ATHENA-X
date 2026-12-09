import { currentUser } from '@/lib/auth/guard';
import { demoAccounts, DEMO_PASSWORD } from '@/lib/auth/users';
import { authConfigured, publicDemoMode } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await currentUser();
  const demos = demoAccounts();
  return Response.json(
    {
      user,
      configured: authConfigured(),
      publicDemo: publicDemoMode(),
      demoAccounts: demos.map((d) => ({ email: d.email, role: d.role })),
      demoPassword: demos.length ? DEMO_PASSWORD : null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
