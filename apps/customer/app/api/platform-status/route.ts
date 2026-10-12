import { NextResponse } from 'next/server';
import { appStatusFor, getPlatformSettings } from '@urban-assist/db/platform-settings';

export const dynamic = 'force-dynamic';

// Polled by <AppStatus /> in every tab (PR3). Unauthenticated by design: a
// maintenance notice has to reach signed-out visitors too. The settings read
// behind it is cached 30 s server-side, so this costs no DB round-trip per poll.
export async function GET() {
  const settings = await getPlatformSettings();
  return NextResponse.json(appStatusFor(settings, 'customer'));
}
