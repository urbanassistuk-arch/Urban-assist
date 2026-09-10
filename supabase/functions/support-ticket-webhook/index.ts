import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.40.0'

const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const EDGE_FUNCTION_SECRET = Deno.env.get('EDGE_FUNCTION_SECRET') ?? '';

// Constant-time string compare: no early exit on first mismatch.
function timingSafeEqual(a, b) {
  if (!a || !b) return false;
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i++) {
    diff |= a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length);
  }
  return diff === 0;
}

serve(async (req) => {
  // Only the Postgres trigger may invoke this; it bears the shared
  // EDGE_FUNCTION_SECRET (same scheme as notification-dispatch/match-cascade).
  // The service-role key is also accepted for manual/legacy invocation.
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const authorized =
    (EDGE_FUNCTION_SECRET && timingSafeEqual(bearer, EDGE_FUNCTION_SECRET)) ||
    (SERVICE_ROLE_KEY && timingSafeEqual(bearer, SERVICE_ROLE_KEY));
  if (!authorized) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const payload = await req.json();
    
    // The payload comes from the pg_net trigger, which passes the NEW record in payload.record
    const ticket = payload.record;
    
    // We can fetch the user email from the DB using a service role key.
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    
    let email = 'Unknown User';
    if (ticket?.raised_by) {
      const { data: userData } = await supabaseClient.auth.admin.getUserById(ticket.raised_by);
      if (userData?.user?.email) {
        email = userData.user.email;
      }
    }

    const hook = Deno.env.get('SUPPORT_NOTIFICATION_WEBHOOK');
    if (hook) {
      const res = await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticket: ticket,
          user: email,
        }),
      });
      
      if (!res.ok) {
        // Status only: the body can echo the ticket payload (PII).
        console.error(`Webhook failed: ${res.status}`);
        return new Response(JSON.stringify({ error: 'Webhook delivery failed' }), { status: 502, headers: { 'Content-Type': 'application/json' } });
      }
    }

    return new Response(JSON.stringify({ success: true }), { headers: { 'Content-Type': 'application/json' } })
  } catch (error: any) {
    // Message only: the error object can carry the ticket record.
    console.error('Edge function error', error?.message ?? error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }
})
