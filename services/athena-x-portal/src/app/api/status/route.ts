import { isLive, MODEL } from '@/lib/athena-agent';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ live: isLive(), model: isLive() ? MODEL : 'demo-script' });
}
