import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer } from '@urban-assist/db/server';
import { clampOccurredAt } from '@urban-assist/domain/job-status';
import {
  providerLocationRateLimit,
  rateLimited,
  setCached,
  providerLocKey,
  TTL,
} from '@urban-assist/integrations/redis';
import { getRouteRole } from '@urban-assist/db/route-auth';
import { readJson } from '@urban-assist/utils';

const Schema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  // P3: how good the fix is and when the device took it (epoch ms). Optional
  // so older clients keep working; lenient so a bad value never drops a fix.
  accuracy: z.number().min(0).max(1_000_000).optional().catch(undefined),
  timestamp: z.number().int().positive().optional().catch(undefined),
  source: z.enum(['gps', 'cached']).optional().catch(undefined),
});

export async function POST(req: NextRequest) {
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'provider');
  if (!user) return denied;
  // Heartbeat endpoint (mobile posts every ~15-30s while online + reconnect bursts):
  // dedicated 120/15m per user bounds runaway clients without colliding with lookupRateLimit.
  const rlRes = await providerLocationRateLimit().limit(user.id);
  if (!rlRes.success) return rateLimited(rlRes);
  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const base = {
    provider_id: user.id,
    lat: parsed.data.lat,
    lng: parsed.data.lng,
    updated_at: new Date().toISOString(),
  };
  const recordedAt = clampOccurredAt(
    parsed.data.timestamp ? new Date(parsed.data.timestamp).toISOString() : null,
  );
  // En-route tracking re-sends the latest fix after a failure; never let an
  // older fix replace a newer one (pre-migration the select errors -> no guard).
  const { data: current } = await db
    .from('provider_location')
    .select('recorded_at')
    .eq('provider_id', user.id)
    .maybeSingle();
  if (current?.recorded_at && Date.parse(current.recorded_at) > Date.parse(recordedAt)) {
    return NextResponse.json({ ok: true, stale: true });
  }
  let { error } = await db.from('provider_location').upsert(
    {
      ...base,
      accuracy_m: parsed.data.accuracy ?? null,
      recorded_at: recordedAt,
      source: parsed.data.source ?? null,
    },
    { onConflict: 'provider_id' },
  );
  if (error) {
    // Pre-migration schema (20261103090000 not applied): the columns that
    // always existed still keep the customer's live map moving.
    ({ error } = await db.from('provider_location').upsert(base, { onConflict: 'provider_id' }));
  }
  if (error) {
    console.error('[location] upsert failed:', error);
    return NextResponse.json({ error: 'location_update_failed' }, { status: 400 });
  }

  // Update Redis high-frequency cache to bypass DB in match cascade
  try {
    await setCached(
      providerLocKey(user.id),
      { lat: parsed.data.lat, lng: parsed.data.lng },
      TTL.PROVIDER_LOC
    );
  } catch (redisErr) {
    // Fail silently so location update still succeeds even if Redis is down.
    // Message only: the error object can carry connection strings.
    console.error(
      'Failed to update provider location in Redis:',
      redisErr instanceof Error ? redisErr.message : redisErr,
    );
  }

  return NextResponse.json({ ok: true });
}
