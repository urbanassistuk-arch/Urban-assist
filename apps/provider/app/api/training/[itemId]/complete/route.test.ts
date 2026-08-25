import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const upsert = vi.fn();
const rpc = vi.fn();

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({ auth: { getUser } })),
  createServiceRole: vi.fn(() => ({ from: fromTable, upsert, rpc })),
}));

const { POST } = await import('./route');

type Row = Record<string, unknown>;
const tables = new Map<string, Row[]>();

function fromTable(table: string) {
  if (table === 'provider_training_completions') {
    return {
      upsert: (...args: unknown[]) => upsert(...(args as [])),
      delete: () => ({
        eq: () => ({ eq: () => Promise.resolve({ error: null }) }),
      }),
    };
  }
  // Deferred envelope: every chain method returns the builder; awaiting it (or
  // calling maybeSingle) resolves late so tests can mutate `tables` first.
  const resolve = () => {
    const rows = tables.get(table) ?? [];
    if (table === 'training_items') {
      return { data: rows[0] ?? null, error: null };
    }
    return { data: rows, error: null, count: rows.length };
  };
  const builder: any = {};
  for (const method of ['select', 'eq', 'order', 'limit'] as const) {
    builder[method] = () => builder;
  }
  builder.maybeSingle = async () => {
    const r = resolve();
    return { data: r.data, error: null };
  };
  builder.single = builder.maybeSingle;
  builder.upsert = (...args: unknown[]) => upsert(...(args as []));
  builder.then = (
    onFulfilled: (value: ReturnType<typeof resolve>) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(resolve()).then(onFulfilled, onRejected);
  return builder;
}

function post(itemId: string, body: unknown) {
  return POST(
    new Request('http://local/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }) as any,
    { params: Promise.resolve({ itemId }) },
  );
}

const ITEM_ID = '10000000-0000-4000-8000-000000000001';

beforeEach(() => {
  tables.clear();
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  upsert.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ error: null });
});

describe('POST /api/provider training complete', () => {
  it('blocks self-attestation of quiz modules — the quiz route is the only path', async () => {
    tables.set('training_items', [
      { id: ITEM_ID, pass_score: 80, gates_category: true, category_id: 'c1' },
    ]);
    tables.set('training_quiz_questions', [{ id: 'q1' }, { id: 'q2' }]);

    const res = await post(ITEM_ID, { completed: true });

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'quiz_required' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects a self-attested score below the pass score', async () => {
    tables.set('training_items', [
      { id: ITEM_ID, pass_score: 80, gates_category: false, category_id: 'c1' },
    ]);
    tables.set('training_quiz_questions', []);

    const res = await post(ITEM_ID, { completed: true, score: 50 });

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'score_below_pass' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('records a legitimate self-attested completion and refreshes eligibility', async () => {
    tables.set('training_items', [
      { id: ITEM_ID, pass_score: null, gates_category: false, category_id: 'c1' },
    ]);
    tables.set('training_quiz_questions', []);

    const res = await post(ITEM_ID, { completed: true });

    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ provider_id: 'provider-1', item_id: ITEM_ID }),
      expect.anything(),
    );
    expect(rpc).toHaveBeenCalledWith('refresh_provider_training_eligibility', {
      p_provider_id: 'provider-1',
    });
  });
});
