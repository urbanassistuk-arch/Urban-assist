import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localSupabaseEnv, localSupabaseUrl, signInWithTestOtp } from '../../../test-support/local-supabase';

// PR9: hidden reviews vanish from public reads and from the rating aggregate
// (and come back on unhide); customers read only replies on their own
// tickets; reports are own-insert/own-read only.
const LOCAL_URL = localSupabaseUrl();
const ANON_KEY = localSupabaseEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');
const SERVICE_KEY = localSupabaseEnv('SUPABASE_SERVICE_ROLE_KEY');

// Seeded 5★ review by customer 0003 on provider 0001 (seed.sql).
const REVIEW_ID = 'f4000000-0000-4000-8000-000000000001';
const PROVIDER_ID = 'a0000000-0000-4000-8000-000000000001';
const CUSTOMER_ID = 'a0000000-0000-4000-8000-000000000003';
const CUSTOMER_PHONE = '447700900003';

async function localSupabaseReachable(): Promise<boolean> {
  if (!ANON_KEY || !SERVICE_KEY) return false;
  try {
    const res = await fetch(`${LOCAL_URL}/auth/v1/health`, {
      headers: { apikey: ANON_KEY },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const reachable = await localSupabaseReachable();

describe.skipIf(!reachable)('moderation + ticket messages (PR9)', () => {
  let anon: SupabaseClient;
  let customer: SupabaseClient;
  let service: SupabaseClient;
  let ticketId: string | null = null;

  const unhide = () =>
    service.from('reviews').update({ hidden_at: null, hidden_by: null, hidden_reason: null }).eq('id', REVIEW_ID);

  beforeAll(async () => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    anon = createClient(LOCAL_URL, ANON_KEY!, opts);
    customer = createClient(LOCAL_URL, ANON_KEY!, opts);
    service = createClient(LOCAL_URL, SERVICE_KEY!, opts);
    await signInWithTestOtp(customer, CUSTOMER_PHONE);
    await unhide();
  });

  afterAll(async () => {
    await unhide();
    if (ticketId) await service.from('support_tickets').delete().eq('id', ticketId);
    await service.from('user_reports').delete().eq('reporter_id', CUSTOMER_ID).eq('target_id', REVIEW_ID);
    await customer?.auth.signOut({ scope: 'local' }).catch(() => {});
  });

  it('hiding a review removes it from public reads and the aggregate; unhiding restores both', async () => {
    const before = await service.from('profiles').select('rating_avg, rating_count').eq('id', PROVIDER_ID).single();
    expect(before.data!.rating_count).toBeGreaterThan(0);

    const { error } = await service
      .from('reviews')
      .update({ hidden_at: new Date().toISOString(), hidden_reason: 'db test' })
      .eq('id', REVIEW_ID);
    expect(error).toBeNull();

    const pub = await anon.from('reviews').select('id').eq('id', REVIEW_ID);
    expect(pub.data).toEqual([]);
    // The author still sees their own review (the reviews page shows a "hidden" chip).
    const own = await customer.from('reviews').select('id, hidden_at').eq('id', REVIEW_ID);
    expect(own.data?.length).toBe(1);
    expect(own.data?.[0]?.hidden_at).not.toBeNull();

    const hidden = await service.from('profiles').select('rating_avg, rating_count').eq('id', PROVIDER_ID).single();
    expect(hidden.data!.rating_count).toBe(before.data!.rating_count - 1);

    await unhide();
    const after = await service.from('profiles').select('rating_avg, rating_count').eq('id', PROVIDER_ID).single();
    expect(after.data!.rating_count).toBe(before.data!.rating_count);
    expect(Number(after.data!.rating_avg)).toBeCloseTo(Number(before.data!.rating_avg), 2);
    const pubAgain = await anon.from('reviews').select('id').eq('id', REVIEW_ID);
    expect(pubAgain.data?.length).toBe(1);
  });

  it('customers see replies on their own tickets, never notes, and cannot write messages', async () => {
    const { data: ticket, error } = await service
      .from('support_tickets')
      .insert({ raised_by: CUSTOMER_ID, category: 'db_test', description: 'PR9 message visibility test' })
      .select('id')
      .single();
    if (error) throw error;
    ticketId = ticket.id;

    const { error: insErr } = await service.from('support_ticket_messages').insert([
      { ticket_id: ticket.id, kind: 'note', body: 'internal only' },
      { ticket_id: ticket.id, kind: 'reply', body: 'hello customer' },
    ]);
    expect(insErr).toBeNull();

    const seen = await customer.from('support_ticket_messages').select('kind, body').eq('ticket_id', ticket.id);
    expect(seen.error).toBeNull();
    expect(seen.data).toEqual([{ kind: 'reply', body: 'hello customer' }]);

    const write = await customer
      .from('support_ticket_messages')
      .insert({ ticket_id: ticket.id, kind: 'reply', body: 'forged' });
    expect(write.error?.code).toBe('42501');

    const anonRead = await anon.from('support_ticket_messages').select('id').limit(1);
    expect(anonRead.error?.code).toBe('42501');
  });

  it('reports: own insert + own read only, one per target, nothing for anon', async () => {
    await service.from('user_reports').delete().eq('reporter_id', CUSTOMER_ID).eq('target_id', REVIEW_ID);
    const ok = await customer
      .from('user_reports')
      .insert({ reporter_id: CUSTOMER_ID, target_type: 'review', target_id: REVIEW_ID, reason: 'db test report' });
    expect(ok.error).toBeNull();

    const dup = await customer
      .from('user_reports')
      .insert({ reporter_id: CUSTOMER_ID, target_type: 'review', target_id: REVIEW_ID, reason: 'again' });
    expect(dup.error?.code).toBe('23505');

    const forged = await customer
      .from('user_reports')
      .insert({ reporter_id: PROVIDER_ID, target_type: 'review', target_id: REVIEW_ID, reason: 'not me' });
    expect(forged.error).not.toBeNull();

    const mine = await customer.from('user_reports').select('id, status').eq('target_id', REVIEW_ID);
    expect(mine.data?.length).toBe(1);
    expect(mine.data?.[0]?.status).toBe('open');

    const upd = await customer.from('user_reports').update({ status: 'resolved' }).eq('target_id', REVIEW_ID).select('id');
    if (upd.error) expect(upd.error.code).toBe('42501');
    else expect(upd.data).toEqual([]);

    const anonRead = await anon.from('user_reports').select('id').limit(1);
    expect(anonRead.error?.code).toBe('42501');
  });
});
