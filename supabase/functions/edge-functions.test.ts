import { generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureEdgeException,
  captureEdgeMessage,
  parseSentryDsn,
  scrubEdgeString,
  timedFetch,
} from './_shared/sentry.ts';
import { ORPHAN_GRACE_MS, runCascadeTick } from './match-cascade/cascade.ts';
import {
  MAX_ATTEMPTS,
  deliver,
  markFailed,
  runNotificationBatch,
} from './notification-dispatch/dispatch.ts';
import {
  STRIPE_API_VERSION,
  isAuthorizedRequest,
  releaseBookingWithDeps,
} from './payment-release/release.ts';

const ORIGINAL_SENTRY_DSN = process.env.SENTRY_DSN;

afterEach(() => {
  if (ORIGINAL_SENTRY_DSN === undefined) delete process.env.SENTRY_DSN;
  else process.env.SENTRY_DSN = ORIGINAL_SENTRY_DSN;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('supabase edge _shared/sentry', () => {
  it('parses valid Sentry DSNs into envelope endpoint URLs and rejects invalid ones', () => {
    expect(parseSentryDsn(undefined)).toBeNull();
    expect(parseSentryDsn('not-a-url')).toBeNull();
    expect(parseSentryDsn('https://o123.ingest.sentry.io/456')).toBeNull();
    expect(parseSentryDsn('https://abc123@o1.ingest.de.sentry.io/42')).toEqual({
      dsn: 'https://abc123@o1.ingest.de.sentry.io/42',
      publicKey: 'abc123',
      envelopeUrl: 'https://o1.ingest.de.sentry.io/api/42/envelope/',
    });
  });

  it('scrubs PII and secrets and posts valid Sentry envelopes when DSN is set', async () => {
    expect(
      scrubEdgeString(
        'User test@example.com phone +447911123456 alt +91 98765 43210 postcode SW1A 1AA sk_live_aaaaaaaaaaaa',
      ),
    ).toBe('User [email] phone [phone] alt [phone] postcode [postcode] [stripe-key]');

    // CI exports NEXT_PUBLIC_SENTRY_DSN, which the helper also reads as a fallback.
    vi.stubEnv('SENTRY_DSN', '');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '');
    const noOpFetch = vi.fn();
    vi.stubGlobal('fetch', noOpFetch);
    await expect(captureEdgeMessage('test-fn', 'hello')).resolves.toEqual({
      ok: true,
      skipped: 'not_configured',
    });
    expect(noOpFetch).not.toHaveBeenCalled();

    process.env.SENTRY_DSN = '';
    const postSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', postSpy);
    await expect(
      captureEdgeException('payment-release', new Error('failed for owner@example.com'), {
        dsn: 'https://pub@o1.ingest.sentry.io/99',
        extra: { fcm_token: 'device-token-secret', booking_id: 'b-1' },
      }),
    ).resolves.toEqual({ ok: true });

    const [url, init] = postSpy.mock.calls[0];
    expect(url).toBe('https://o1.ingest.sentry.io/api/99/envelope/');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const lines = String(init.body).split('\n').map((l) => JSON.parse(l));
    expect(lines[2].tags).toMatchObject({ runtime: 'supabase-edge', edge_function: 'payment-release' });
    expect(lines[2].exception.values[0].value).toBe('failed for [email]');
    expect(lines[2].extra).toEqual({ fcm_token: '[redacted]', booking_id: 'b-1' });
  });

  it('timedFetch injects AbortSignal when none is supplied', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const f = timedFetch(12_000);
    await f('https://example.com/health');
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});

describe('match-cascade sweeper & Sentry error capture', () => {
  function makeCascadeDeps(opts: {
    nowMs: number;
    staleOffers?: Array<{ id: string; booking_id: string }>;
    pendingBookings?: Array<{ id: string }>;
    activeOffers?: Array<{ booking_id: string }>;
    bookingsById?: Record<string, any>;
    services?: any[];
    onlineIds?: Set<string>;
    throwOnOfferInsertFor?: Set<string>;
  }) {
    const updates: Array<{ table: string; payload: any; filters: Record<string, unknown> }> = [];
    const inserts: Array<{ table: string; payload: any }> = [];

    const db = {
      from: (table: string) => {
        const state: any = { filters: {} as Record<string, unknown>, isHead: false };
        const q: any = {
          select: (_cols: string, selOpts?: { head?: boolean }) => {
            if (selOpts?.head) state.isHead = true;
            return q;
          },
          update: (payload: any) => {
            state.op = 'update';
            state.payload = payload;
            return q;
          },
          insert: (payload: any) => {
            inserts.push({ table, payload });
            if (table === 'booking_offers' && opts.throwOnOfferInsertFor?.has(payload.booking_id)) {
              const errChain: any = {
                select: () => ({
                  single: async () => ({ data: null, error: new Error('offer_insert_boom') }),
                }),
              };
              return errChain;
            }
            return {
              select: () => ({
                single: async () => ({ data: { id: 'offer-new-1', ...payload }, error: null }),
              }),
              then: (res: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(res),
            };
          },
          eq: (col: string, val: unknown) => {
            state.filters[col] = val;
            return q;
          },
          in: (col: string, val: unknown) => {
            state.filters[col] = val;
            return q;
          },
          lt: (col: string, val: unknown) => {
            state.filters[`lt:${col}`] = val;
            return q;
          },
          lte: () => q,
          gte: () => q,
          order: () => q,
          limit: () => q,
          maybeSingle: async () => {
            if (state.op === 'update' && table === 'booking_offers') {
              updates.push({ table, payload: state.payload, filters: state.filters });
              return { data: { id: state.filters.id }, error: null };
            }
            if (table === 'bookings') {
              const id = String(state.filters.id);
              return { data: opts.bookingsById?.[id] ?? null, error: null };
            }
            return { data: null, error: null };
          },
          then: (res: (v: unknown) => unknown) => {
            if (state.op === 'update') {
              updates.push({ table, payload: state.payload, filters: state.filters });
              return Promise.resolve({ data: null, error: null }).then(res);
            }
            if (table === 'booking_offers' && state.isHead) {
              const active = (opts.activeOffers ?? []).filter((o) => o.booking_id === state.filters.booking_id);
              return Promise.resolve({ count: state.filters.status === 'pending' ? active.length : 0, error: null }).then(res);
            }
            if (table === 'booking_offers' && 'lt:responds_by' in state.filters) {
              return Promise.resolve({ data: opts.staleOffers ?? [], error: null }).then(res);
            }
            if (table === 'booking_offers' && Array.isArray(state.filters.booking_id)) {
              return Promise.resolve({ data: opts.activeOffers ?? [], error: null }).then(res);
            }
            if (table === 'booking_offers') {
              return Promise.resolve({ data: [], error: null }).then(res);
            }
            if (table === 'bookings') {
              return Promise.resolve({ data: opts.pendingBookings ?? [], error: null }).then(res);
            }
            if (table === 'provider_services') {
              return Promise.resolve({ data: opts.services ?? [], error: null }).then(res);
            }
            if (table === 'profiles') {
              return Promise.resolve({
                data: [...(opts.onlineIds ?? [])].map((id) => ({ id, is_online: true })),
                error: null,
              }).then(res);
            }
            return Promise.resolve({ data: [], error: null }).then(res);
          },
        };
        return q;
      },
    };

    const redis = {
      get: vi.fn(async () => null),
      set: vi.fn(async () => 'OK'),
      setex: vi.fn(async () => 'OK'),
      del: vi.fn(async () => 1),
    };

    return {
      deps: { db, redis, offerTtlSeconds: 90, now: () => opts.nowMs },
      updates,
      inserts,
    };
  }

  it('sweeps orphaned pending_match bookings into a new offer or unmatched and skips bookings that already have a pending offer', async () => {
    const nowMs = Date.parse('2026-12-01T10:00:00.000Z');
    const { deps, updates, inserts } = makeCascadeDeps({
      nowMs,
      pendingBookings: [{ id: 'b-orphan-no-prov' }, { id: 'b-orphan-offered' }, { id: 'b-has-offer' }],
      activeOffers: [{ booking_id: 'b-has-offer' }],
      bookingsById: {
        'b-orphan-no-prov': {
          id: 'b-orphan-no-prov',
          category_id: 'cat-empty',
          address_id: 'addr-1',
          scheduled_at: '2026-12-02T12:00:00.000Z',
          addresses: { lat: 51.5, lng: -0.1 },
        },
        'b-orphan-offered': {
          id: 'b-orphan-offered',
          category_id: 'cat-clean',
          address_id: 'addr-1',
          scheduled_at: '2026-12-02T12:00:00.000Z',
          addresses: { lat: 51.5, lng: -0.1 },
        },
      },
      services: [
        {
          provider_id: 'prov-1',
          profiles: {
            id: 'prov-1',
            rating_avg: 4.9,
            acceptance_rate: 0.95,
            kyc_status: 'approved',
            is_blocked: false,
            registration_completed: true,
            last_seen_at: new Date(nowMs - 60_000).toISOString(),
          },
        },
      ],
      onlineIds: new Set(['prov-1']),
    });

    // Empty category yields 0 services for b-orphan-no-prov via conditional mock override:
    const origFrom = deps.db.from;
    deps.db.from = (table: string) => {
      const q = origFrom(table);
      if (table === 'provider_services') {
        let cat: unknown = null;
        const origEq = q.eq;
        q.eq = (col: string, val: unknown) => {
          if (col === 'category_id') cat = val;
          return origEq(col, val);
        };
        q.then = (res: (v: unknown) => unknown) =>
          Promise.resolve({
            data:
              cat === 'cat-empty'
                ? []
                : [
                    {
                      provider_id: 'prov-1',
                      profiles: {
                        id: 'prov-1',
                        rating_avg: 4.9,
                        acceptance_rate: 0.95,
                        kyc_status: 'approved',
                        is_blocked: false,
                        registration_completed: true,
                        last_seen_at: new Date(nowMs - 60_000).toISOString(),
                      },
                    },
                  ],
            error: null,
          }).then(res);
      }
      return q;
    };

    const result = await runCascadeTick(deps);
    expect(ORPHAN_GRACE_MS).toBe(30_000);
    expect(result).toEqual({ expired: 0, swept: 2, unmatched: 1, errors: 0 });
    expect(updates).toContainEqual(
      expect.objectContaining({ table: 'bookings', payload: { status: 'unmatched' }, filters: { id: 'b-orphan-no-prov', status: 'pending_match' } }),
    );
    expect(inserts).toContainEqual(
      expect.objectContaining({
        table: 'booking_offers',
        payload: expect.objectContaining({ booking_id: 'b-orphan-offered', provider_id: 'prov-1', status: 'pending' }),
      }),
    );
    // b-has-offer should never get an offer or status mutation
    expect(inserts.some((i) => i.payload?.booking_id === 'b-has-offer')).toBe(false);
  });

  it('captures per-booking sweeper failures to Sentry without aborting remaining bookings', async () => {
    process.env.SENTRY_DSN = 'https://pub@o1.ingest.sentry.io/99';
    const postSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', postSpy);

    const nowMs = Date.parse('2026-12-01T10:00:00.000Z');
    const { deps } = makeCascadeDeps({
      nowMs,
      pendingBookings: [{ id: 'b-boom' }],
      bookingsById: {
        'b-boom': {
          id: 'b-boom',
          category_id: 'cat-clean',
          address_id: 'addr-1',
          scheduled_at: '2026-12-02T12:00:00.000Z',
          addresses: { lat: 51.5, lng: -0.1 },
        },
      },
      services: [
        {
          provider_id: 'prov-1',
          profiles: {
            id: 'prov-1',
            rating_avg: 5,
            acceptance_rate: 1,
            kyc_status: 'approved',
            is_blocked: false,
            registration_completed: true,
            last_seen_at: new Date(nowMs).toISOString(),
          },
        },
      ],
      onlineIds: new Set(['prov-1']),
      throwOnOfferInsertFor: new Set(['b-boom']),
    });

    const result = await runCascadeTick(deps);
    expect(result).toEqual({ expired: 0, swept: 0, unmatched: 0, errors: 1 });
    expect(postSpy).toHaveBeenCalledTimes(1);
    const envelopeBody = String(postSpy.mock.calls[0][1].body);
    expect(envelopeBody).toContain('offer_insert_boom');
    expect(envelopeBody).toContain('sweeper_send_next');
  });

  it('does not starve orphaned bookings behind 50 active pending_match bookings and clears Redis offer cache on unmatched', async () => {
    const nowMs = Date.parse('2026-12-01T10:00:00.000Z');
    const activeRows = Array.from({ length: 55 }, (_, i) => ({ id: `b-active-${i}` }));
    const { deps, updates } = makeCascadeDeps({
      nowMs,
      pendingBookings: [...activeRows, { id: 'b-orphan-56' }],
      activeOffers: activeRows.map((r) => ({ booking_id: r.id })),
      bookingsById: {
        'b-orphan-56': {
          id: 'b-orphan-56',
          category_id: 'cat-empty',
          address_id: 'addr-1',
          scheduled_at: '2026-12-02T12:00:00.000Z',
          addresses: { lat: 51.5, lng: -0.1 },
        },
      },
      services: [],
    });

    const result = await runCascadeTick(deps);
    expect(result).toEqual({ expired: 0, swept: 1, unmatched: 1, errors: 0 });
    expect(updates).toContainEqual(
      expect.objectContaining({
        table: 'bookings',
        payload: { status: 'unmatched' },
        filters: { id: 'b-orphan-56', status: 'pending_match' },
      }),
    );
    expect(deps.redis.del).toHaveBeenCalledWith('offer:active:b-orphan-56');
  });

  it('throws and reports to Sentry instead of marking unmatched when profiles query fails in sendNext', async () => {
    process.env.SENTRY_DSN = 'https://pub@o1.ingest.sentry.io/99';
    const postSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', postSpy);

    const nowMs = Date.parse('2026-12-01T10:00:00.000Z');
    const { deps, updates } = makeCascadeDeps({
      nowMs,
      pendingBookings: [{ id: 'b-db-err' }],
      bookingsById: {
        'b-db-err': {
          id: 'b-db-err',
          category_id: 'cat-clean',
          address_id: 'addr-1',
          scheduled_at: '2026-12-02T12:00:00.000Z',
          addresses: { lat: 51.5, lng: -0.1 },
        },
      },
      services: [
        {
          provider_id: 'prov-1',
          profiles: {
            id: 'prov-1',
            rating_avg: 5,
            acceptance_rate: 1,
            kyc_status: 'approved',
            is_blocked: false,
            registration_completed: true,
            last_seen_at: new Date(nowMs).toISOString(),
          },
        },
      ],
    });
    const origFrom = deps.db.from;
    deps.db.from = (table: string) => {
      const q = origFrom(table);
      if (table === 'profiles') {
        q.then = (res: (v: unknown) => unknown) =>
          Promise.resolve({ data: null, error: new Error('profiles_read_timeout') }).then(res);
      }
      return q;
    };

    const result = await runCascadeTick(deps);
    expect(result).toEqual({ expired: 0, swept: 0, unmatched: 0, errors: 1 });
    expect(updates.some((u) => u.table === 'bookings' && u.payload?.status === 'unmatched')).toBe(false);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(String(postSpy.mock.calls[0][1].body)).toContain('profiles_read_timeout');
  });
});

describe('notification-dispatch timeout & failed-notification Sentry alert', () => {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const SA = { project_id: 'proj-1', client_email: 'sa@example.com', private_key: privateKey };

  it('passes AbortSignal on FCM send', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    const res = await deliver('proj-1', 'tok-access', 'fcm-dev-1', 'offer.new', { booking_id: 'b-1' }, 'job_offers');
    expect(res).toEqual({ token: 'fcm-dev-1', ok: true, invalidToken: false });
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('alerts Sentry when notification hits failed (warning before MAX_ATTEMPTS, error at MAX_ATTEMPTS) without leaking tokens or payload PII', async () => {
    process.env.SENTRY_DSN = 'https://pub@o1.ingest.sentry.io/99';
    const postSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', postSpy);

    const updates: any[] = [];
    const db = {
      from: () => ({
        update: (p: any) => {
          updates.push(p);
          return { eq: () => ({ eq: async () => ({ error: null }) }) };
        },
      }),
    };

    await markFailed(db, { id: 'notif-1', type: 'offer.new' }, 1, 'fcm_http_503');
    await markFailed(db, { id: 'notif-2', type: 'payment.released' }, MAX_ATTEMPTS, 'fcm_timeout');

    expect(postSpy).toHaveBeenCalledTimes(2);
    const retryEvent = JSON.parse(String(postSpy.mock.calls[0][1].body).split('\n')[2]);
    const terminalEvent = JSON.parse(String(postSpy.mock.calls[1][1].body).split('\n')[2]);
    expect(retryEvent.level).toBe('warning');
    expect(retryEvent.tags).toMatchObject({ notification_type: 'offer.new', terminal: 'false' });
    expect(terminalEvent.level).toBe('error');
    expect(terminalEvent.tags).toMatchObject({ notification_type: 'payment.released', terminal: 'true' });
  });

  it('end-to-end batch triggers failed notification alert on FCM failure', async () => {
    process.env.SENTRY_DSN = 'https://pub@o1.ingest.sentry.io/99';
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input).includes('fcm.googleapis.com')) {
        return {
          ok: false,
          status: 503,
          json: async () => ({ error: { status: 'UNAVAILABLE', message: 'backend error' } }),
        } as Response;
      }
      return { ok: true, status: 200 } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    const db = {
      from: (table: string) => {
        const q: any = {
          select: () => q,
          or: () => q,
          lt: () => q,
          order: () => q,
          limit: async () => ({
            data: [
              {
                id: 'n-fail',
                profile_id: 'p-1',
                type: 'booking.assigned',
                payload: { address: '10 Downing St', body: 'secret address' },
                delivery_status: 'pending',
                delivery_attempts: MAX_ATTEMPTS - 1,
                profile: { role: 'customer' },
              },
            ],
            error: null,
          }),
          eq: () => q,
          in: async () => ({ error: null }),
          update: () => q,
          maybeSingle: async () => ({ data: { id: 'n-fail' }, error: null }),
          then: (res: (v: unknown) => unknown) => {
            if (table === 'fcm_tokens') {
              return Promise.resolve({ data: [{ token: 'secret-fcm-token-xyz' }], error: null }).then(res);
            }
            return Promise.resolve({ error: null }).then(res);
          },
        };
        return q;
      },
    };

    const res = await runNotificationBatch(db, SA, 'access-token');
    expect(res).toEqual({ status: 200, body: { processed: 1, sent: 0, failed: 1, skipped: 0 } });
    const sentryCall = fetchMock.mock.calls.find(([url]) => String(url).includes('sentry.io'));
    expect(sentryCall).toBeDefined();
    const sentryBody = String(sentryCall?.[1]?.body);
    expect(sentryBody).not.toContain('secret-fcm-token-xyz');
    expect(sentryBody).not.toContain('10 Downing St');
  });
});

describe('payment-release Stripe API alignment, transfer_group, auth, and Sentry', () => {
  it('pins the same Stripe API version as @urban-assist/integrations', () => {
    expect(STRIPE_API_VERSION).toBe('2026-10-28.endive');
  });

  it('authorizes EDGE_FUNCTION_SECRET via both x-edge-function-secret and Authorization Bearer (pg_cron)', () => {
    const edgeReqHeader = new Request('https://fn.test', {
      headers: { 'x-edge-function-secret': 'edge-sec' },
    });
    const edgeReqBearer = new Request('https://fn.test', {
      headers: { Authorization: 'Bearer edge-sec' },
    });
    const serviceReqBearer = new Request('https://fn.test', {
      headers: { Authorization: 'Bearer srv-sec' },
    });
    const wrongReq = new Request('https://fn.test', {
      headers: { Authorization: 'Bearer wrong' },
    });

    expect(isAuthorizedRequest(edgeReqHeader, 'edge-sec', 'srv-sec')).toBe(true);
    expect(isAuthorizedRequest(edgeReqBearer, 'edge-sec', 'srv-sec')).toBe(true);
    expect(isAuthorizedRequest(serviceReqBearer, 'edge-sec', 'srv-sec')).toBe(true);
    expect(isAuthorizedRequest(wrongReq, 'edge-sec', 'srv-sec')).toBe(false);
  });

  it('sets transfer_group=booking:<id> when creating a transfer and adopts existing transfer if listed', async () => {
    const payoutUpdates: any[] = [];
    const db = {
      rpc: vi.fn(async (name: string) => {
        if (name === 'claim_booking_payout') {
          return {
            data: [{ payout_id: 'po-1', provider_id: 'prov-1', amount_pence: 4000, stripe_account_id: 'acct_1', claim_state: 'claimed' }],
            error: null,
          };
        }
        return { data: 0, error: null };
      }),
      from: () => {
        const q: any = {
          update: (p: any) => {
            payoutUpdates.push(p);
            return q;
          },
          insert: async () => ({ error: null }),
          eq: () => q,
          or: () => q,
          select: async () => ({ data: [], error: null }),
        };
        return q;
      },
    };

    const transfersList = vi.fn().mockResolvedValue({ data: [] });
    const transfersCreate = vi.fn().mockResolvedValue({ id: 'tr_new', amount: 4000 });
    const stripe = {
      transfers: { list: transfersList, create: transfersCreate, retrieve: vi.fn(), createReversal: vi.fn() },
    };

    const res1 = await releaseBookingWithDeps({ db, stripe }, 'b-1');
    expect(res1.status).toBe(200);
    expect(transfersList).toHaveBeenCalledWith({ transfer_group: 'booking:b-1', limit: 1 });
    expect(transfersCreate).toHaveBeenCalledWith(
      expect.objectContaining({ transfer_group: 'booking:b-1', destination: 'acct_1', amount: 4000 }),
      { idempotencyKey: 'urban-assist:booking:b-1:payout:v1' },
    );

    // Adoption case: transfer already minted by app route
    transfersList.mockResolvedValueOnce({ data: [{ id: 'tr_existing', amount: 4000 }] });
    transfersCreate.mockClear();
    const res2 = await releaseBookingWithDeps({ db, stripe }, 'b-1');
    expect(res2.status).toBe(200);
    expect(transfersCreate).not.toHaveBeenCalled();
    expect(payoutUpdates).toContainEqual(
      expect.objectContaining({ stripe_transfer_id: 'tr_existing', status: 'paid' }),
    );
  });

  it('preserves stripe_transfer_id and reports to Sentry when payout DB update fails after transfer', async () => {
    process.env.SENTRY_DSN = 'https://pub@o1.ingest.sentry.io/99';
    const postSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', postSpy);

    const failureUpdates: any[] = [];
    let updateCount = 0;
    const db = {
      rpc: vi.fn().mockResolvedValue({
        data: [{ payout_id: 'po-1', provider_id: 'prov-1', amount_pence: 4000, stripe_account_id: 'acct_1', claim_state: 'claimed' }],
        error: null,
      }),
      from: () => {
        const q: any = {
          update: (p: any) => {
            updateCount += 1;
            if (updateCount === 1) {
              return { eq: () => ({ eq: async () => ({ error: new Error('db_write_timeout') }) }) };
            }
            failureUpdates.push(p);
            return { eq: () => ({ eq: async () => ({ error: null }) }) };
          },
        };
        return q;
      },
    };
    const stripe = {
      transfers: {
        list: vi.fn().mockResolvedValue({ data: [] }),
        create: vi.fn().mockResolvedValue({ id: 'tr_created', amount: 4000 }),
      },
    };

    const res = await releaseBookingWithDeps({ db, stripe }, 'b-2');
    expect(res.status).toBe(502);
    expect(failureUpdates[0]).toMatchObject({ status: 'failed', stripe_transfer_id: 'tr_created' });
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(String(postSpy.mock.calls[0][1].body)).toContain('db_write_timeout');
  });
});
