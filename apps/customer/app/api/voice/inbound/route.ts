// Twilio Voice webhook for the masked call bridge.
//
// Point the bridge number's "A call comes in" webhook (HTTP POST) at
//   https://<customer-app-domain>/api/voice/inbound
// Twilio sends application/x-www-form-urlencoded with From/To/CallSid and signs the
// request with X-Twilio-Signature over the exact public URL, so TWILIO_VOICE_WEBHOOK_URL
// must match what Twilio was given (proxies rewrite req.url).
//
// Env: TWILIO_AUTH_TOKEN, CALL_BRIDGE_NUMBER (E.164), TWILIO_VOICE_WEBHOOK_URL.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceRole } from '@urban-assist/db/server';
import { resolveCallTarget, twimlDial, twimlSay, verifyTwilioSignature } from '@urban-assist/domain';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Twilio posts application/x-www-form-urlencoded. Only From is read (To and
// CallSid are accepted and ignored so a rotated Twilio payload stays visible
// to the signature check rather than failing closed on a new field).
const InboundSchema = z.object({
  From: z.string().trim().min(1).max(32),
  To: z.string().trim().max(32).optional(),
  CallSid: z.string().trim().max(64).optional(),
});

function xml(body: string, status = 200) {
  return new NextResponse(body, { status, headers: { 'content-type': 'text/xml; charset=utf-8' } });
}

const SAY: Record<'no_profile' | 'no_active_booking' | 'no_counterpart', string> = {
  no_profile: 'This number is not registered with Urban Assist. Please call from the phone on your account.',
  no_active_booking: 'You have no booking in progress right now, so we cannot connect this call. For help, use the app.',
  no_counterpart: 'We could not reach the other party right now. Please message them in the app.',
};

export async function POST(req: Request) {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const bridge = process.env.CALL_BRIDGE_NUMBER;
  if (!authToken || !bridge) return NextResponse.json({ error: 'voice_bridge_not_configured' }, { status: 503 });

  const form = await req.formData();
  const params: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === 'string') params[k] = v;

  const url = process.env.TWILIO_VOICE_WEBHOOK_URL ?? req.url;
  if (!verifyTwilioSignature(authToken, url, params, req.headers.get('x-twilio-signature'))) {
    return NextResponse.json({ error: 'bad_signature' }, { status: 403 });
  }

  const bodyParsed = InboundSchema.safeParse(params);
  // A malformed (but correctly signed) payload gets the same no-profile
  // message as an unknown caller — never a JSON error Twilio would retry.
  if (!bodyParsed.success) return xml(twimlSay(SAY.no_profile));

  const result = await resolveCallTarget(createServiceRole(), bodyParsed.data.From);
  if (result.kind !== 'dial') return xml(twimlSay(SAY[result.kind]));
  return xml(twimlDial(result.target, bridge));
}
