// TypeSafe System One (Jev) — typed judgments, not text generation.
// ponytail: plain fetch, no SDK — the whole surface we use is one POST.
// Absent TYPESAFE_API_KEY is a no-op, matching the Resend optional pattern,
// so CI, E2E and a fresh clone run without model credentials.
//
// A MISSING KEY IS NOT A GATE. dietary_requirements is special-category health
// data under UK GDPR Art. 9, and the decision to keep this feature dark was
// enforced only by "nobody has set a key". That failed on 2026-09-25: the key
// was a literal in ~/.claude/settings.json, which the agent harness injects
// into every shell it spawns, so a local dev server inherited it and sent one
// booking's dietary text to the processor. Four layers can supply a key (.env,
// Vercel, the shell, an agent harness); only one can supply an explicit
// acknowledgement. Hence the second switch below, which is the actual gate.
//
// NEVER throws. Callers on the booking path (after()) depend on that: a model
// outage must not surface as a 500 on a request that already committed.
import 'server-only';

export type TypesafeQuestion =
  | {
      type: 'noul';
      instructions: string;
      criteria?: { true: string; false: string };
    }
  | {
      type: 'score';
      instructions: string;
      criteria: string[];
    }
  | {
      type: 'choice';
      instructions: string;
      criteria: Record<string, string | null>;
    };

export type TypesafeAnswer =
  | { type: 'noul'; noul: number }
  | {
      type: 'choice';
      choice: string;
      probabilities: Record<string, number>;
      confidence: number;
    }
  | {
      type: 'score';
      score: number;
      confidence: number;
      legend: Record<string, string | object>;
      probabilities: Record<string, number>;
    };

export type SystemOneResult =
  | {
      ok: true;
      answers: Record<string, TypesafeAnswer> | null;
      model: string | null;
      skipped?: 'not_configured' | 'dpa_not_acknowledged';
    }
  | { ok: false; error: string };

const ENDPOINT = 'https://api.typesafe.ai/v1/systemone';
const DEFAULT_MODEL = 'jev-latest';
/** One bounded judgment call. Anything slower is a fail-soft, not a slow page. */
const TIMEOUT_MS = 4000;

/**
 * Explicit, deliberate acknowledgement that a processor agreement covering
 * Art. 9 special-category data exists for TypeSafe. Exactly the string "true";
 * anything else (unset, "1", "yes", "TRUE") reads as not acknowledged, because
 * a gate this consequential should not be trippable by a loose truthy value.
 */
export function isTypesafeDpaAcknowledged(): boolean {
  return process.env.TYPESAFE_DPA_ACKNOWLEDGED === 'true';
}

/** A key alone is NOT enough — see the header. Both switches, or nothing goes out. */
export function isTypesafeConfigured(): boolean {
  return Boolean(process.env.TYPESAFE_API_KEY) && isTypesafeDpaAcknowledged();
}

export async function callSystemOne(
  state: string | object,
  questions: Record<string, TypesafeQuestion>,
  opts?: { model?: string },
): Promise<SystemOneResult> {
  const apiKey = process.env.TYPESAFE_API_KEY;
  if (!apiKey) return { ok: true, answers: null, model: null, skipped: 'not_configured' };
  // Deliberately AFTER the key check so the two are distinguishable in logs: a
  // key present without the acknowledgement is the dangerous state, not a
  // benign unconfigured one.
  if (!isTypesafeDpaAcknowledged()) {
    return { ok: true, answers: null, model: null, skipped: 'dpa_not_acknowledged' };
  }
  if (Object.keys(questions).length === 0) {
    return { ok: false, error: 'no_questions' };
  }

  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        state,
        model: opts?.model ?? DEFAULT_MODEL,
        questions,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const body = (await res.json().catch(() => null)) as
      | { model?: string; answers?: Record<string, TypesafeAnswer> }
      | null;

    if (!res.ok) {
      // Never echo the payload — state carries customer free text.
      return { ok: false, error: `typesafe_http_${res.status}` };
    }
    if (!body?.answers) return { ok: false, error: 'typesafe_empty_response' };
    return { ok: true, answers: body.answers, model: body.model ?? null };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      return { ok: false, error: 'typesafe_timeout' };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'typesafe_request_failed' };
  }
}
