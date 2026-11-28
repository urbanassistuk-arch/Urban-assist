import { NextResponse } from 'next/server';
import { appStatusFor, getPlatformSettings } from '@urban-assist/db/platform-settings';

export const dynamic = 'force-dynamic';

// Polled by <AppStatus /> in every tab (PR3). Unauthenticated by design: a
// maintenance notice has to reach signed-out visitors too. The settings read
// behind it is cached 30 s server-side, so this costs no DB round-trip per poll.
export async function GET() {
  const settings = await getPlatformSettings();
  return NextResponse.json(appStatusFor(settings, 'customer'), {
    headers: {
      'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      'CDN-Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
    },
  });
}
