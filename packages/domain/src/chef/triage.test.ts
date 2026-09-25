import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUDGET_LEVELS,
  CREW_LABOUR_MIN,
  LABOUR_LEVELS,
  TEXT_QUESTION_IDS,
  TRIAGE_QUESTIONS,
  buildQuestions,
  buildTriageState,
  crewGap,
  deterministicSignals,
  dishCountBand,
  partySizeBand,
  runChefTriage,
  toBadges,
  type ChefBookingTriageInput,
  type TriageAnswersLike,
} from './triage';

vi.mock('@urban-assist/db/server', () => ({ createServiceRole: vi.fn() }));
import { createServiceRole } from '@urban-assist/db/server';

const ORIGINAL_KEY = process.env.TYPESAFE_API_KEY;
const ORIGINAL_DPA = process.env.TYPESAFE_DPA_ACKNOWLEDGED;

const NOW = new Date('2026-09-23T12:00:00Z');

function isoDate(offsetDays: number): string {
  const d = new Date(Date.UTC(2026, 8, 23 + offsetDays));
  return d.toISOString().slice(0, 10);
}

function row(over: Partial<ChefBookingTriageInput> = {}): ChefBookingTriageInput {
  return {
    event_type: 'dinner_party',
    event_date: isoDate(10),
    time_slot: 'dinner',
    guest_count: 40,
    cuisine: ['Live Grill', 'South Asian Celebration'],
    dishes_count: 8,
    venue_type: 'outdoor',
    helpers_count: 1,
    dietary_requirements: 'severe nut allergy - anaphylactic, plus one vegan',
    notes: "It's my father's 70th, want it to feel special, budget is flexible.",
    ...over,
  };
}

beforeEach(() => {
  vi.mocked(createServiceRole).mockReset();
});

afterEach(() => {
  if (ORIGINAL_KEY === undefined) delete process.env.TYPESAFE_API_KEY;
  else process.env.TYPESAFE_API_KEY = ORIGINAL_KEY;
  if (ORIGINAL_DPA === undefined) delete process.env.TYPESAFE_DPA_ACKNOWLEDGED;
  else process.env.TYPESAFE_DPA_ACKNOWLEDGED = ORIGINAL_DPA;
  vi.unstubAllGlobals();
});

// ── 1. PII stripping ────────────────────────────────────────────────────────
describe('buildTriageState', () => {
  it('serializes none of the address, postcode, phone, customer_id, full_name or email', () => {
    const wide = {
      ...row(),
      // Structured PII that must never reach the wire. (notes deliberately
      // carries none: a customer CAN type a phone number into free text and
      // there is no reliable way to strip it without breaking the judgment —
      // the guarantee is that only these two text fields and the event shape
      // are sent at all.)
      id: '11111111-1111-4111-8111-111111111111',
      customer_id: '22222222-2222-4222-8222-222222222222',
      address: '221B Baker Street, London',
      postcode: 'NW1 6XE',
      customer: {
        full_name: 'Jordan Lee',
        phone: '07700 900123',
        email: 'jordan.lee@example.com',
      },
    };

    // Assert on the serialized string, not the object: a getter or a nested
    // join can hide a leak from an object-shape assertion.
    const json = JSON.stringify(buildTriageState(wide as unknown as ChefBookingTriageInput));
    for (const secret of [
      '221B Baker Street',
      'NW1 6XE',
      '07700 900123',
      '22222222-2222',
      'Jordan Lee',
      'jordan.lee@example.com',
      'customer_id',
      'address',
      'postcode',
      'phone',
      'email',
    ]) {
      expect(json).not.toContain(secret);
    }
  });

  it('carries neither text key when both text fields are blank', () => {
    const state = buildTriageState(row({ dietary_requirements: '   ', notes: null }));
    expect(state.dietary_text).toBeUndefined();
    expect(state.notes_text).toBeUndefined();
    expect(JSON.stringify(state)).not.toContain('dietary');
    expect(JSON.stringify(state)).not.toContain('notes');
  });

  it('counts cross the wire as semantic bands, never as raw integers', () => {
    const json = JSON.stringify(buildTriageState(row()));
    expect(json).toContain('large (26-60 guests)');
    expect(json).toContain('extensive (7-10 dishes)');
    expect(json).toContain('one chef plus one helper');
    expect(json).not.toMatch(/"guest_count"|"dishes_count"|"helpers_count"/);
  });
});

describe('bands', () => {
  it('10 guests is small, 40 is large', () => {
    expect(partySizeBand(10)).toContain('small');
    expect(partySizeBand(40)).toContain('large');
  });
  it('8 dishes is extensive', () => {
    expect(dishCountBand(8)).toContain('extensive');
  });
});

// ── 3. Deterministic signals ────────────────────────────────────────────────
describe('deterministicSignals', () => {
  it('an event 3 days out is short notice', () => {
    const s = deterministicSignals(row({ event_date: isoDate(3) }), NOW);
    expect(s.shortNotice).toBe(true);
    expect(s.daysUntil).toBe(3);
  });

  it('an event 10 days out is not', () => {
    expect(deterministicSignals(row({ event_date: isoDate(10) }), NOW).shortNotice).toBe(false);
  });

  it('40 guests / 8 dishes / 1 helper is a crew gap', () => {
    expect(
      crewGap({ guestCount: 40, dishesCount: 8, helpersCount: 1 }),
    ).toBe(true);
  });

  it('6 guests / 3 dishes / 1 helper is not', () => {
    expect(crewGap({ guestCount: 6, dishesCount: 3, helpersCount: 1 })).toBe(false);
  });

  it('a small dinner for two with no helpers is not a crew gap', () => {
    expect(crewGap({ guestCount: 2, dishesCount: 1, helpersCount: 0 })).toBe(false);
  });

  it('a 60-guest outdoor live grill with no helpers is', () => {
    expect(crewGap({ guestCount: 60, dishesCount: 8, helpersCount: 0 })).toBe(true);
  });
});

// ── 4. Badge thresholds ─────────────────────────────────────────────────────
function answers(over: Record<string, { type: string; noul?: number; score?: number; confidence?: number }>): TriageAnswersLike {
  return over as TriageAnswersLike;
}

const NO_GAP = deterministicSignals(row({ event_date: isoDate(10), guest_count: 6, dishes_count: 3, helpers_count: 1 }), NOW);
const GAP = deterministicSignals(row({ event_date: isoDate(10), guest_count: 40, dishes_count: 8, helpers_count: 1 }), NOW);

describe('toBadges', () => {
  it('allergy 0.91 fires the red badge and can fire alongside religious_or_ethical 0.88', () => {
    // "severe nut allergy, plus one vegan" — the case a single Choice would
    // have split probability across and shown nothing on.
    const badges = toBadges(
      answers({
        allergy: { type: 'noul', noul: 0.91 },
        religious_or_ethical: { type: 'noul', noul: 0.88 },
      }),
      NO_GAP,
    );
    const allergy = badges.find((b) => b.id === 'allergy');
    expect(allergy).toMatchObject({ label: 'Allergy stated', tone: 'danger' });
    expect(badges.some((b) => b.id === 'sourcing')).toBe(true);
  });

  it('allergy 0.12 ("prefer less spicy") shows no allergy badge', () => {
    const badges = toBadges(answers({ allergy: { type: 'noul', noul: 0.12 } }), NO_GAP);
    expect(badges.some((b) => b.id === 'allergy')).toBe(false);
  });

  it('allergy 0.40 shows the badge — the deliberate false-positive bias', () => {
    const badges = toBadges(answers({ allergy: { type: 'noul', noul: 0.4 } }), NO_GAP);
    expect(badges.some((b) => b.id === 'allergy')).toBe(true);
  });

  it('labour 2.7 with a crew gap shows "Crew looks short"; without one it does not', () => {
    const a = answers({
      labour_intensity: { type: 'score', score: 2.7, confidence: 0.8 },
    });
    expect(toBadges(a, GAP).some((b) => b.id === 'crew')).toBe(true);
    expect(toBadges(a, NO_GAP).some((b) => b.id === 'crew')).toBe(false);
  });

  it('labour below the composite floor suppresses the crew badge even with a gap', () => {
    const a = answers({
      labour_intensity: { type: 'score', score: 1.0, confidence: 0.9 },
    });
    expect(toBadges(a, GAP).some((b) => b.id === 'crew')).toBe(false);
  });

  it('budget_signal at confidence 0.31 renders no chip at all', () => {
    const badges = toBadges(
      answers({
        budget_signal: { type: 'score', score: 3.0, confidence: 0.31 },
      }),
      NO_GAP,
    );
    expect(badges.some((b) => b.id === 'premium')).toBe(false);
    expect(badges.some((b) => b.id === 'price_sensitive')).toBe(false);
  });

  it('budget_signal at 3.0 / confidence 0.9 is Premium', () => {
    const badges = toBadges(
      answers({ budget_signal: { type: 'score', score: 3.0, confidence: 0.9 } }),
      NO_GAP,
    );
    expect(badges.find((b) => b.id === 'premium')?.label).toBe('Premium');
  });

  it('score levels stand alone and cover the full 0-3 span', () => {
    expect(LABOUR_LEVELS).toHaveLength(4);
    expect(BUDGET_LEVELS).toHaveLength(4);
    expect(LABOUR_LEVELS[0]).not.toMatch(/worse|higher|previous/i);
    expect(BUDGET_LEVELS[3]).toMatch(/explicitly premium/i);
    expect(BUDGET_LEVELS[3]).not.toBe('high');
  });

  it('all thresholds sit inside toBadges — the composite floor is the documented 2.5', () => {
    expect(CREW_LABOUR_MIN).toBe(2.5);
  });
});

// ── 5. Question-set builder ─────────────────────────────────────────────────
describe('buildQuestions', () => {
  it('still asks labour_intensity when both texts are blank, and drops every text question', () => {
    const state = buildTriageState(row({ dietary_requirements: null, notes: '' }));
    const qs = buildQuestions(state);

    expect(Object.keys(qs)).toEqual(['labour_intensity']);
    for (const id of TEXT_QUESTION_IDS) {
      expect(qs[id]).toBeUndefined();
    }
    // And the state carries no health data for those questions to read.
    expect(JSON.stringify(state)).not.toContain('dietary_text');
    expect(JSON.stringify(state)).not.toContain('notes_text');
  });

  it('asks all six when either text is present', () => {
    expect(Object.keys(buildQuestions(buildTriageState(row()))).sort()).toEqual(
      Object.keys(TRIAGE_QUESTIONS).sort(),
    );
    expect(
      Object.keys(buildQuestions(buildTriageState(row({ dietary_requirements: null })))).sort(),
    ).toEqual(Object.keys(TRIAGE_QUESTIONS).sort());
  });
});

// ── 6. Client no-op ─────────────────────────────────────────────────────────
describe('runChefTriage without TYPESAFE_API_KEY', () => {
  it('resolves, writes nothing, throws nothing, and code-only badges still render', async () => {
    delete process.env.TYPESAFE_API_KEY;
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    const from = vi.fn();
    vi.mocked(createServiceRole).mockReturnValue({ from } as never);

    await expect(runChefTriage('11111111-1111-4111-8111-111111111111')).resolves.toEqual({
      ok: true,
      skipped: 'not_configured',
    });
    // Not even a read: dark means dark.
    expect(from).not.toHaveBeenCalled();

    const signals = deterministicSignals(
      row({ event_date: isoDate(2), guest_count: 40, dishes_count: 8, helpers_count: 1 }),
      NOW,
    );
    const ids = toBadges(null, signals).map((b) => b.id);
    expect(ids).toContain('short_notice');
    expect(ids).toContain('crew');
    // No model badge exists when there is no model.
    expect(ids).not.toContain('allergy');
  });
});

describe('runChefTriage with a key AND the Art. 9 DPA acknowledged', () => {
  const KEY_ROW = row();

  function mockDb(updateResult: { error: unknown } = { error: null }) {
    const update = vi.fn().mockResolvedValue(updateResult);
    const eq = vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockResolvedValue({ data: KEY_ROW, error: null }), then: undefined });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select, update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue(updateResult) }) });
    // update().eq() path
    from.mockImplementation((table: string) => {
      void table;
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: KEY_ROW, error: null }) }) }),
        update: () => ({ eq: async () => updateResult }),
      };
    });
    vi.mocked(createServiceRole).mockReturnValue({ from } as never);
    return { from };
  }

  it('persists only numeric answers — no customer text is stored back', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test';
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          model: 'jev-1.13.0',
          answers: { allergy: { type: 'noul', noul: 0.91 } },
        }),
      }),
    );

    const updates: Array<Record<string, unknown>> = [];
    vi.mocked(createServiceRole).mockReturnValue({
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: KEY_ROW, error: null }) }) }),
        update: (payload: Record<string, unknown>) => {
          updates.push(payload);
          return { eq: async () => ({ error: null }) };
        },
      }),
    } as never);

    await expect(runChefTriage('11111111-1111-4111-8111-111111111111')).resolves.toEqual({
      ok: true,
      written: true,
    });
    expect(updates).toHaveLength(1);
    const written = JSON.stringify(updates[0]);
    expect(written).not.toContain('anaphylactic');
    expect(written).not.toContain('70th');
    expect(updates[0].triage_model).toBe('jev-1.13.0');
  });

  it('returns ok:false without throwing when the call fails', async () => {
    process.env.TYPESAFE_API_KEY = 'ts_test';
    process.env.TYPESAFE_DPA_ACKNOWLEDGED = 'true';
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')));
    mockDb();
    await expect(runChefTriage('11111111-1111-4111-8111-111111111111')).resolves.toEqual({
      ok: false,
      error: 'ECONNRESET',
    });
  });
});
