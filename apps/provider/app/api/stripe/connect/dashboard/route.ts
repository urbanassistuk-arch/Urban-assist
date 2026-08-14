import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@urban-assist/db/server';
import { createDashboardLoginLink } from '@urban-assist/integrations/stripe';

export async function POST() {
  const { data: { user } } = await (await getSupabaseServer()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    const result = await createDashboardLoginLink(await getSupabaseServer(), user.id);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? 'failed_to_create_dashboard_link' }, { status: 400 });
  }
}

