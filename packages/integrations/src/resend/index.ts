// Transactional email via Resend's REST API.
// ponytail: plain fetch, no SDK — the whole surface we use is one POST.
// Absent RESEND_API_KEY is a no-op, matching the Sentry/Firebase optional pattern,
// so CI, E2E and a fresh clone run without email credentials.

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  /** At least one of html/text is required by Resend. */
  html?: string;
  text?: string;
  replyTo?: string;
  /** Overrides RESEND_FROM. Must be on a domain verified in Resend. */
  from?: string;
}

export type SendEmailResult =
  | { ok: true; id: string | null; skipped?: 'not_configured' }
  | { ok: false; error: string };

const ENDPOINT = 'https://api.resend.com/emails';
const REQUEST_TIMEOUT_MS = 10_000;

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = input.from ?? process.env.RESEND_FROM;

  if (!apiKey || !from) return { ok: true, id: null, skipped: 'not_configured' };
  if (!input.html && !input.text) return { ok: false, error: 'email_body_required' };

  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(input.to) ? input.to : [input.to],
        subject: input.subject,
        ...(input.html ? { html: input.html } : {}),
        ...(input.text ? { text: input.text } : {}),
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const body = (await res.json().catch(() => null)) as
      | { id?: string; message?: string; name?: string }
      | null;

    if (!res.ok) {
      // Resend returns { name, message }; never echo the payload — it carries recipient PII.
      return { ok: false, error: body?.message ?? `resend_http_${res.status}` };
    }
    return { ok: true, id: body?.id ?? null };
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return { ok: false, error: 'resend_timeout' };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'resend_request_failed' };
  }
}
