// Chef request triage — bounded, typed judgments over the two free-text fields
// that decide how the ops call should go (dietary_requirements, notes).
//
// Split of labour, deliberately:
//   code   — bands, day counts, headcount arithmetic, thresholds, badge copy
//   Jev    — six yes/no-or-score judgments the text makes and numbers cannot
// Nothing here asks the model for arithmetic, dates or counts (Jev 1.13's
// published failure modes). Nothing here lets the model write text.
//
// PII: buildTriageState is the only path to the wire and copies exactly the two
// text fields plus the structured event shape. Address, postcode, customer id,
// name, phone and email never enter it. `notes` is free text and can contain a
// name the customer typed; the mitigation is that nothing but these two fields
// and the event shape leaves the process, and nothing text is stored back.
import { createServiceRole } from '@urban-assist/db/server';
import { callSystemOne, isTypesafeConfigured } from '@urban-assist/integrations/typesafe';
import type { TypesafeAnswer, TypesafeQuestion } from '@urban-assist/integrations/typesafe';

// ── Thresholds — every cut-off in this feature lives here ────────────────────
// Allergy sits at 0.35 on purpose: a missed anaphylaxis is worse than a chip
// that appears on "prefer less spicy" and is dismissed in a glance.
export const ALLERGY_THRESHOLD = 0.35;
export const SOURCING_THRESHOLD = 0.5;
export const KITCHEN_THRESHOLD = 0.5;
export const EXTRA_SERVICE_THRESHOLD = 0.5;
/** Score answers carry their own confidence; below this, silence beats a chip. */
export const SCORE_CONFIDENCE_MIN = 0.5;
/** 0–3 Score scale: 2.5 is "leaning to the top level". */
export const PREMIUM_SCORE_MIN = 2.5;
export const PRICE_SENSITIVE_SCORE_MAX = 0.5;
/** Composite: model judges the work, code judges headcount. */
export const CREW_LABOUR_MIN = 2.5;
export const SHORT_NOTICE_DAYS = 3;

// ── Inputs ──────────────────────────────────────────────────────────────────
/**
 * The columns triage is allowed to read. Callers pass a wider row freely —
 * buildTriageState copies only these, which is what makes the PII test honest.
 */
export interface ChefBookingTriageInput {
  event_type: string;
  event_date: string;
  time_slot: string;
  guest_count: number;
  cuisine: string[] | null;
  dishes_count: number;
  venue_type: string;
  helpers_count: number;
  dietary_requirements: string | null;
  notes: string | null;
}

export interface TriageState {
  event: {
    occasion: string;
    cuisines: string[];
    venue: string;
    party_size_band: string;
    dish_count_band: string;
    crew: string;
  };
  dietary_text?: string;
  notes_text?: string;
}

// ── Deterministic signals: never asked of the model ──────────────────────────
export interface DeterministicSignals {
  daysUntil: number;
  shortNotice: boolean;
  crewGap: boolean;
  partySizeBand: string;
  dishCountBand: string;
}

/** Counts go to the model as semantic bands, never as raw integers (jev-1.13). */
export function partySizeBand(guests: number): string {
  if (guests <= 15) return 'small (1-15 guests)';
  if (guests <= 25) return 'medium (16-25 guests)';
  if (guests <= 60) return 'large (26-60 guests)';
  return 'very large (61+ guests)';
}

export function dishCountBand(dishes: number): string {
  if (dishes <= 3) return 'light (1-3 dishes)';
  if (dishes <= 6) return 'moderate (4-6 dishes)';
  if (dishes <= 10) return 'extensive (7-10 dishes)';
  return 'banquet (11+ dishes)';
}

/** Headcount is prose on the wire; the arithmetic stays here. */
export function crewProse(helpers: number): string {
  if (helpers <= 0) return 'one chef alone';
  if (helpers === 1) return 'one chef plus one helper';
  return `one chef plus ${helpers} helpers`;
}

export function daysUntil(eventDate: string, now: Date = new Date()): number {
  const [y, m, d] = eventDate.split('-').map(Number);
  if (!y || !m || !d) return Number.POSITIVE_INFINITY;
  const event = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((event - today) / 86_400_000);
}

/**
 * Helper sufficiency from guests, dishes and helpers. One cook covers a small
 * menu; covers and dish count each push the hands required past one.
 */
export function crewGap(input: {
  guestCount: number;
  dishesCount: number;
  helpersCount: number;
}): boolean {
  const extraHandsForGuests = input.guestCount > 15 ? Math.ceil((input.guestCount - 15) / 20) : 0;
  const extraHandsForDishes = input.dishesCount > 4 ? Math.floor((input.dishesCount - 4) / 4) : 0;
  const required = 1 + extraHandsForGuests + extraHandsForDishes;
  const available = 1 + Math.max(0, input.helpersCount);
  return required > available;
}

export function deterministicSignals(
  row: ChefBookingTriageInput,
  now: Date = new Date(),
): DeterministicSignals {
  const days = daysUntil(row.event_date, now);
  return {
    daysUntil: days,
    shortNotice: days <= SHORT_NOTICE_DAYS,
    crewGap: crewGap({
      guestCount: row.guest_count,
      dishesCount: row.dishes_count,
      helpersCount: row.helpers_count,
    }),
    partySizeBand: partySizeBand(row.guest_count),
    dishCountBand: dishCountBand(row.dishes_count),
  };
}

// ── State builder (pure, PII-stripped) ──────────────────────────────────────
export function buildTriageState(row: ChefBookingTriageInput): TriageState {
  const dietary = (row.dietary_requirements ?? '').trim();
  const notes = (row.notes ?? '').trim();
  const state: TriageState = {
    event: {
      occasion: String(row.event_type ?? ''),
      cuisines: Array.isArray(row.cuisine) ? row.cuisine.map(String) : [],
      venue: String(row.venue_type ?? ''),
      party_size_band: partySizeBand(row.guest_count),
      dish_count_band: dishCountBand(row.dishes_count),
      crew: crewProse(row.helpers_count),
    },
  };
  // Blank text drops the keys entirely, so the state then carries no health
  // data at all. Never send empty strings for a special-category field.
  if (dietary) state.dietary_text = dietary;
  if (notes) state.notes_text = notes;
  return state;
}

// ── Questions ───────────────────────────────────────────────────────────────
/**
 * Four levels, 0-indexed. Each level is a concrete situation that stands alone —
 * the model never sees the numbers or the neighbouring levels.
 */
export const LABOUR_LEVELS = [
  'Minimal: simple plating, cold items, or a single make-ahead dish; one person can handle it alone',
  'Moderate: a few dishes cooked and served in one sitting; a single cook can manage it',
  'High: a full multi-dish menu cooked to time, or live cooking for a group; one cook would be stretched',
  'Very high: banquet-scale covers, an extensive multi-course service, or a live station run throughout the event',
] as const;

export const BUDGET_LEVELS = [
  'Price-conscious: the text asks to keep costs down, names a tight budget, or asks for the cheapest option',
  'Neutral: the text says nothing either way about willingness to spend',
  'Open: the text says the budget is flexible, or that quality matters more than cost',
  'Explicitly premium: the text names a large budget, marks a milestone occasion, or says money is not the constraint',
] as const;

export const TRIAGE_QUESTIONS = {
  allergy: {
    type: 'noul',
    instructions:
      'Does the dietary or notes text describe a medical allergy or intolerance that could cause a harmful reaction if the ingredient is served?',
    criteria: {
      true: 'A medical allergy or intolerance: nuts, shellfish, gluten, lactose, anaphylaxis, coeliac and the like',
      false:
        'A taste preference ("prefer less spicy"), a religious rule, or a lifestyle diet with no medical reaction',
    },
  },
  religious_or_ethical: {
    type: 'noul',
    instructions:
      'Does the dietary or notes text state a religious or ethical requirement that constrains sourcing or preparation?',
    criteria: {
      true: 'Halal, kosher, Jain, strict vegan, or another rule that constrains what may be bought or how it may be prepared',
      false: 'No religious or ethical sourcing or preparation constraint is stated',
    },
  },
  labour_intensity: {
    type: 'score',
    instructions:
      'How much hands-on cooking labour do the described menu, cuisines and venue imply?',
    criteria: LABOUR_LEVELS as unknown as string[],
  },
  budget_signal: {
    type: 'score',
    instructions: 'What does the notes text say about willingness to spend?',
    criteria: BUDGET_LEVELS as unknown as string[],
  },
  kitchen_constraint: {
    type: 'noul',
    instructions:
      'Does the notes text say the cooking space is limited, improvised, or lacking normal facilities?',
    criteria: {
      true: 'No oven, outdoor only, no power or water, a shared hall kitchen, a galley kitchen, or similar',
      false: 'A normal domestic or commercial kitchen, or nothing is said about the space',
    },
  },
  extra_service_request: {
    type: 'noul',
    instructions:
      'Does the notes text ask for something beyond cooking — serving staff, waiting, equipment hire, crockery, a cake, a live station, or cleanup beyond the kitchen?',
    criteria: {
      true: 'Serving staff, waiting, equipment hire, crockery, a cake, a live station, or cleanup beyond the kitchen is requested',
      false: 'Only cooking and serving the food itself is asked for',
    },
  },
} satisfies Record<string, TypesafeQuestion>;

export type TriageQuestionId = keyof typeof TRIAGE_QUESTIONS;

/** Judged from the free text; dropped when there is no text to judge. */
export const TEXT_QUESTION_IDS: TriageQuestionId[] = [
  'allergy',
  'religious_or_ethical',
  'budget_signal',
  'kitchen_constraint',
  'extra_service_request',
];

/**
 * labour_intensity is judged from cuisines, venue and the dish band — all always
 * present — so a 60-guest outdoor live grill with no helpers is still scored on
 * an empty form. The text questions are omitted entirely when both text fields
 * are blank, which also keeps the request free of health data.
 */
export function buildQuestions(state: TriageState): Record<string, TypesafeQuestion> {
  const hasText = Boolean(state.dietary_text || state.notes_text);
  const out: Record<string, TypesafeQuestion> = {};
  for (const [id, q] of Object.entries(TRIAGE_QUESTIONS) as Array<[TriageQuestionId, TypesafeQuestion]>) {
    if (!hasText && TEXT_QUESTION_IDS.includes(id)) continue;
    out[id] = q;
  }
  return out;
}

// ── Badges (pure, all thresholds live above) ────────────────────────────────
export type TriageBadgeId =
  | 'allergy'
  | 'sourcing'
  | 'crew'
  | 'premium'
  | 'price_sensitive'
  | 'kitchen'
  | 'extra_service'
  | 'short_notice';

export interface TriageBadge {
  id: TriageBadgeId;
  label: string;
  tone: 'danger' | 'accent' | 'success' | 'pending';
}

/** The narrow shape toBadges needs — the API returns more, that is fine. */
export interface NoulLike {
  type?: string;
  noul?: number;
}
export interface ScoreLike {
  type?: string;
  score?: number;
  confidence?: number;
}
export type TriageAnswersLike = Partial<Record<TriageQuestionId, NoulLike | ScoreLike>> | null;

function noulOf(a: NoulLike | ScoreLike | undefined): number | null {
  if (!a || typeof (a as NoulLike).noul !== 'number') return null;
  return (a as NoulLike).noul as number;
}
function scoreOf(a: NoulLike | ScoreLike | undefined): { score: number; confidence: number } | null {
  const s = a as ScoreLike | undefined;
  if (!s || typeof s.score !== 'number') return null;
  return { score: s.score, confidence: typeof s.confidence === 'number' ? s.confidence : 0 };
}

function shortNoticeLabel(days: number): string {
  if (days <= 0) return 'Short notice (today)';
  return `Short notice (${days} day${days === 1 ? '' : 's'})`;
}

/**
 * Additive only: every badge is advisory and sits beside the raw text.
 * `answers` is null when the processor is off or the call failed — in that case
 * the model badges simply do not exist and the code-only ones still render.
 */
export function toBadges(
  answers: TriageAnswersLike,
  signals: DeterministicSignals,
): TriageBadge[] {
  const badges: TriageBadge[] = [];
  const hadModel = answers != null;

  const allergy = noulOf(answers?.allergy);
  if (allergy != null && allergy >= ALLERGY_THRESHOLD) {
    badges.push({ id: 'allergy', label: 'Allergy stated', tone: 'danger' });
  }

  const sourcing = noulOf(answers?.religious_or_ethical);
  if (sourcing != null && sourcing >= SOURCING_THRESHOLD) {
    badges.push({ id: 'sourcing', label: 'Sourcing constraint', tone: 'accent' });
  }

  // Composite: the model judges the work, code judges headcount. Without model
  // answers the raw code signal stands alone, so the badge never disappears
  // just because the processor is dark.
  const labour = scoreOf(answers?.labour_intensity);
  const crewFires =
    signals.crewGap &&
    (!hadModel ||
      (labour != null &&
        labour.score >= CREW_LABOUR_MIN &&
        labour.confidence >= SCORE_CONFIDENCE_MIN));
  if (crewFires) {
    badges.push({ id: 'crew', label: 'Crew looks short', tone: 'accent' });
  }

  const budget = scoreOf(answers?.budget_signal);
  if (budget != null && budget.confidence >= SCORE_CONFIDENCE_MIN) {
    if (budget.score >= PREMIUM_SCORE_MIN) {
      badges.push({ id: 'premium', label: 'Premium', tone: 'success' });
    } else if (budget.score <= PRICE_SENSITIVE_SCORE_MAX) {
      badges.push({ id: 'price_sensitive', label: 'Price-sensitive', tone: 'pending' });
    }
  }

  const kitchen = noulOf(answers?.kitchen_constraint);
  if (kitchen != null && kitchen >= KITCHEN_THRESHOLD) {
    badges.push({ id: 'kitchen', label: 'Kitchen constraint', tone: 'accent' });
  }

  const extra = noulOf(answers?.extra_service_request);
  if (extra != null && extra >= EXTRA_SERVICE_THRESHOLD) {
    badges.push({ id: 'extra_service', label: 'Extra service', tone: 'accent' });
  }

  // Never stored — recomputed per render so the day count cannot go stale.
  if (signals.shortNotice) {
    badges.push({
      id: 'short_notice',
      label: shortNoticeLabel(signals.daysUntil),
      tone: 'accent',
    });
  }

  return badges;
}

// ── Orchestration ───────────────────────────────────────────────────────────
export interface ChefTriageRunResult {
  ok: boolean;
  skipped?: 'not_configured';
  written?: boolean;
  error?: string;
}

const TRIAGE_COLUMNS =
  'id, event_type, event_date, time_slot, guest_count, cuisine, dishes_count, venue_type, helpers_count, dietary_requirements, notes';

/**
 * Fetch row → build PII-stripped state → one System One call → persist the raw
 * judgments. Runs in after() on the booking path: never throws, never blocks,
 * and with no TYPESAFE_API_KEY does not touch the database at all.
 *
 * `triage` stores answers only. Badges are derived at render so a threshold
 * change re-applies to old rows and the short-notice day count stays live.
 */
export async function runChefTriage(bookingId: string): Promise<ChefTriageRunResult> {
  try {
    if (!isTypesafeConfigured()) return { ok: true, skipped: 'not_configured' };

    const db = createServiceRole();
    const { data: row, error } = await db
      .from('chef_bookings')
      .select(TRIAGE_COLUMNS)
      .eq('id', bookingId)
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!row) return { ok: false, error: 'not_found' };

    const state = buildTriageState(row as unknown as ChefBookingTriageInput);
    const questions = buildQuestions(state);
    const res = await callSystemOne(state, questions);
    if (!res.ok) return { ok: false, error: res.error };
    if (res.skipped === 'not_configured') return { ok: true, skipped: 'not_configured' };

    const { error: writeError } = await db
      .from('chef_bookings')
      .update({
        triage: { answers: res.answers ?? {} },
        triage_model: res.model,
        triage_at: new Date().toISOString(),
      })
      .eq('id', bookingId);
    if (writeError) return { ok: false, error: writeError.message };
    return { ok: true, written: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'triage_failed' };
  }
}

export type { TypesafeAnswer };
