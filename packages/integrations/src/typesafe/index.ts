// TypeSafe System One (Jev) — typed judgments, not text generation.
// ponytail: plain fetch, no SDK — the whole surface we use is one POST.
// Absent TYPESAFE_API_KEY is a no-op, matching the Resend optional pattern,
// so CI, E2E and a fresh clone run without model credentials.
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
      skipped?: 'not_configured';
    }
  | { ok: false; error: string };

const ENDPOINT = 'https://api.typesafe.ai/v1/systemone';
const DEFAULT_MODEL = 'jev-latest';
/** One bounded judgment call. Anything slower is a fail-soft, not a slow page. */
const TIMEOUT_MS = 4000;

export function isTypesafeConfigured(): boolean {
  return Boolean(process.env.TYPESAFE_API_KEY);
}

export async function callSystemOne(
  state: string | object,
  questions: Record<string, TypesafeQuestion>,
  opts?: { model?: string },
): Promise<SystemOneResult> {
  const apiKey = process.env.TYPESAFE_API_KEY;
  if (!apiKey) return { ok: true, answers: null, model: null, skipped: 'not_configured' };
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
