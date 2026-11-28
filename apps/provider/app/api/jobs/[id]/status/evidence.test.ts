// P3: swipe-time GPS evidence is recorded after the transition applies, and a
// replayed (old) fix never overwrites a newer provider_location.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const applyProviderJobEvent = vi.fn();
const calls: { table: string; op: string; payload?: any; filters: Record<string, unknown> }[] = [];
let currentLocation: { recorded_at: string } | null = null;

function builder(table: string) {
  const entry = { table, op: 'select', payload: undefined as any, filters: {} as Record<string, unknown> };
  const b: any = {
    select: () => b,
    insert: (p: any) => ((entry.op = 'insert'), (entry.payload = p), calls.push(entry), Promise.resolve({ error: null })),
    update: (p: any) => ((entry.op = 'update'), (entry.payload = p), b),
    upsert: (p: any) => ((entry.op = 'upsert'), (entry.payload = p), calls.push(entry), Promise.resolve({ error: null })),
    eq: (k: string, v: unknown) => ((entry.filters[k] = v), b),
    maybeSingle: async () => ({ data: table === 'provider_location' ? currentLocation : null, error: null }),
    then: (resolve: (v: unknown) => void) => (calls.push(entry), resolve({ error: null })),
  };
  return b;
}

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from: (t: string) => builder(t) })),
}));
vi.mock('@urban-assist/domain', () => ({ applyProviderJobEvent }));
vi.mock('@urban-assist/integrations/firebase', () => ({ appendBookingStatus: vi.fn() }));
vi.mock('@urban-assist/integrations/redis', () => ({
  jobStartCodeRateLimit: () => ({ limit: async () => ({ success: true }) }),
  rateLimited: () => Response.json({ error: 'too_many_attempts' }, { status: 429 }),
}));

const { PATCH } = await import('./route');

const JOB_ID = 'b0000000-0000-4000-8000-000000000002';
const EVENT_ID = '6f1a2b3c-0000-4000-8000-000000000001';

function patch(body: unknown) {
  return PATCH(
    new Request(`http://local/api/jobs/${JOB_ID}/status`, { method: 'PATCH', body: JSON.stringify(body) }) as any,
    { params: Promise.resolve({ id: JOB_ID }) },
  );
}

const evidence = (over: Record<string, unknown> = {}) => ({
  lat: 51.5,
  lng: -0.12,
  accuracy: 12,
  recorded_at: new Date().toISOString(),
  source: 'gps',
  confidence: 'high',
  ...over,
});

beforeEach(() => {
  calls.length = 0;
  currentLocation = null;
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  applyProviderJobEvent.mockResolvedValue({
    booking: { id: JOB_ID, customer_id: 'c1', provider_id: 'provider-1', status: 'arrived' },
    duplicate: false,
  });
});

describe('status route GPS evidence', () => {
  it('records the evidence on the event and refreshes provider_location', async () => {
    const res = await patch({ status: 'arrived', client_event_id: EVENT_ID, location: evidence() });
    expect(res.status).toBe(200);
    const ev = calls.find((c) => c.table === 'provider_job_events' && c.op === 'update')!;
    expect(ev.payload).toEqual({ lat: 51.5, lng: -0.12, accuracy_m: 12, location_confidence: 'high' });
    expect(ev.filters).toEqual({ client_event_id: EVENT_ID, provider_id: 'provider-1' });
    const loc = calls.find((c) => c.table === 'provider_location' && c.op === 'upsert')!;
    expect(loc.payload).toMatchObject({ provider_id: 'provider-1', lat: 51.5, accuracy_m: 12, source: 'gps' });
  });

  it('a replayed older fix never overwrites a newer provider_location', async () => {
    currentLocation = { recorded_at: new Date().toISOString() };
    const old = new Date(Date.now() - 3 * 3600_000).toISOString();
    await patch({ status: 'arrived', client_event_id: EVENT_ID, location: evidence({ recorded_at: old }) });
    expect(calls.some((c) => c.table === 'provider_location' && c.op === 'upsert')).toBe(false);
    expect(calls.some((c) => c.table === 'provider_job_events')).toBe(true); // event still tagged
  });

  it('no fix: tags the event "none" and leaves provider_location alone', async () => {
    await patch({
      status: 'arrived',
      client_event_id: EVENT_ID,
      location: evidence({ lat: null, lng: null, accuracy: null, recorded_at: null, source: null, confidence: 'none' }),
    });
    expect(calls.find((c) => c.table === 'provider_job_events')!.payload.location_confidence).toBe('none');
    expect(calls.some((c) => c.table === 'provider_location')).toBe(false);
  });

  it('a malformed location never fails the transition', async () => {
    const res = await patch({ status: 'arrived', client_event_id: EVENT_ID, location: { lat: 'x' } });
    expect(res.status).toBe(200);
    expect(calls.some((c) => c.table === 'provider_job_events')).toBe(false);
  });

  it('a duplicate replay records nothing again', async () => {
    applyProviderJobEvent.mockResolvedValueOnce({
      booking: { id: JOB_ID, provider_id: 'provider-1', status: 'arrived' },
      duplicate: true,
    });
    await patch({ status: 'arrived', client_event_id: EVENT_ID, location: evidence() });
    expect(calls).toHaveLength(0);
  });
});
