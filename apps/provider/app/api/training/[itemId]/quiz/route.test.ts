import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const upsert = vi.fn();
const rpc = vi.fn();
let userRole: string | null = 'provider';

vi.mock('@urban-assist/db/server', () => ({
  getSupabaseServer: vi.fn(async () => ({
    auth: { getUser },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: userRole ? { role: userRole } : null,
            error: null,
          }),
        }),
      }),
    }),
  })),
  createServiceRole: vi.fn(() => ({
    from: fromTable,
    upsert,
    rpc,
    insert: vi.fn(async () => ({ error: null })),
  })),
}));

const { GET, POST } = await import('./route');

type Row = Record<string, unknown>;
const tables = new Map<string, Row[]>();

function fromTable(table: string) {
  // Deferred envelope: chain methods return the builder; awaiting resolves late
  // so tests can mutate `tables` between setup and call.
  const resolve = () => {
    const rows = tables.get(table) ?? [];
    if (table === 'training_items') {
      return { data: rows[0] ?? null, error: null };
    }
    return { data: rows, error: null };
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
  // attempt + analytics inserts go through this
  builder.insert = async () => ({ error: null });
  builder.upsert = (...args: unknown[]) => upsert(...(args as []));
  builder.then = (
    onFulfilled: (value: ReturnType<typeof resolve>) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(resolve()).then(onFulfilled, onRejected);
  return builder;
}

const ITEM_ID = '10000000-0000-4000-8000-000000000001';

function activeItem() {
  return {
    id: ITEM_ID,
    title: 'Safety basics',
    pass_score: 80,
    kind: 'quiz',
    gates_category: true,
    category_id: 'c1',
    is_active: true,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  tables.clear();
  userRole = 'provider';
  getUser.mockResolvedValue({ data: { user: { id: 'provider-1' } } });
  upsert.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ error: null });
});

describe('provider training quiz', () => {
  it('returns 403 for a customer session on GET and POST', async () => {
    userRole = 'customer';

    const getRes = await GET(new Request('http://local/x') as any, {
      params: Promise.resolve({ itemId: ITEM_ID }),
    });
    expect(getRes.status).toBe(403);

    const postRes = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers: [] }),
      }) as any,
      { params: Promise.resolve({ itemId: ITEM_ID }) },
    );
    expect(postRes.status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
  });
  it('GET serves questions without ever leaking correct_index', async () => {
    tables.set('training_items', [activeItem()]);
    tables.set('training_quiz_questions', [
      { id: '10000000-0000-4000-8000-000000000011', prompt: 'PPE?', options: ['Yes', 'No'], sort_order: 1, correct_index: 0 },
    ]);

    const res = await GET(new Request('http://local/x') as any, {
      params: Promise.resolve({ itemId: ITEM_ID }),
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.questions[0]).toEqual({ id: '10000000-0000-4000-8000-000000000011', prompt: 'PPE?', options: ['Yes', 'No'] });
    expect(JSON.stringify(body)).not.toContain('correct_index');
  });

  it('GET refuses an item without a configured pass score', async () => {
    tables.set('training_items', [{ ...activeItem(), pass_score: null }]);
    tables.set('training_quiz_questions', [{ id: '10000000-0000-4000-8000-000000000011' }]);

    const res = await GET(new Request('http://local/x') as any, {
      params: Promise.resolve({ itemId: ITEM_ID }),
    });

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'quiz_not_configured' });
  });

  it('rejects incomplete answer sets before scoring', async () => {
    tables.set('training_items', [activeItem()]);
    tables.set('training_quiz_questions', [
      { id: '10000000-0000-4000-8000-000000000011', prompt: 'A', options: ['x'], sort_order: 1 },
      { id: '10000000-0000-4000-8000-000000000012', prompt: 'B', options: ['y'], sort_order: 2 },
    ]);

    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers: [{ questionId: '10000000-0000-4000-8000-000000000011', selectedIndex: 0 }] }),
      }) as any,
      { params: Promise.resolve({ itemId: ITEM_ID }) },
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'incomplete_answers' });
  });

  it('scores server-side; a pass records the completion and refreshes eligibility', async () => {
    tables.set('training_items', [activeItem()]);
    tables.set('training_quiz_questions', [
      { id: '10000000-0000-4000-8000-000000000011', prompt: 'A', options: ['x'], sort_order: 1, correct_index: 0 },
    ]);

    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers: [{ questionId: '10000000-0000-4000-8000-000000000011', selectedIndex: 0 }] }),
      }) as any,
      { params: Promise.resolve({ itemId: ITEM_ID }) },
    );
    const body = await res.json();

    expect(body.passed).toBe(true);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        provider_id: 'provider-1',
        item_id: ITEM_ID,
        source: 'quiz',
      }),
      expect.anything(),
    );
    expect(rpc).toHaveBeenCalledWith('refresh_provider_training_eligibility', {
      p_provider_id: 'provider-1',
    });
  });

  it('a fail records the attempt but writes no completion', async () => {
    tables.set('training_items', [activeItem()]);
    tables.set('training_quiz_questions', [
      { id: '10000000-0000-4000-8000-000000000011', prompt: 'A', options: ['x'], sort_order: 1, correct_index: 0 },
    ]);
    upsert.mockClear();

    const res = await POST(
      new Request('http://local/x', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ answers: [{ questionId: '10000000-0000-4000-8000-000000000011', selectedIndex: 1 }] }),
      }) as any,
      { params: Promise.resolve({ itemId: ITEM_ID }) },
    );
    const body = await res.json();

    expect(body.passed).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});

