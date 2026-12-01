import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServer, createServiceRole } from '@urban-assist/db/server';
import { isUuid, readJson } from '@urban-assist/utils';
import { getRouteRole } from '@urban-assist/db/route-auth';

const Schema = z.object({
  completed: z.boolean(),
});

/**
 * Mark a training item done or undone for the signed-in provider.
 *
 * Service-role write: provider_training_completions grants clients SELECT only
 * (202608020004), so a provider cannot forge a completion row for someone else — or,
 * once completions gate anything, for themselves outside this route. provider_id is
 * always taken from the session, never the request body.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ itemId: string }> }) {
  const params = await props.params;
  if (!isUuid(params.itemId)) return NextResponse.json({ error: 'item_not_found' }, { status: 404 });
  const db = await getSupabaseServer();
  const { user, denied } = await getRouteRole(db, 'provider');
  if (!user) return denied;

  const json = await readJson(req);
  if (!json.ok) return json.response;
  const parsed = Schema.safeParse(json.body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const admin = createServiceRole();

  const { data: item } = await admin
    .from('training_items')
    .select('id, pass_score, gates_category, category_id')
    .eq('id', params.itemId)
    .eq('is_active', true)
    .maybeSingle();
  if (!item) return NextResponse.json({ error: 'item_not_found' }, { status: 404 });

  if (parsed.data.completed) {
    // Quiz modules cannot be self-attested — must go through /quiz.
    // Even if active questions have not been published yet, pass_score != null
    // means this module requires passing a quiz and must never self-certify.
    if (item.pass_score != null) {
      const { count } = await admin
        .from('training_quiz_questions')
        .select('id', { count: 'exact', head: true })
        .eq('item_id', params.itemId)
        .eq('is_active', true);
      return NextResponse.json(
        { error: (count ?? 0) > 0 ? 'quiz_required' : 'quiz_not_ready' },
        { status: 400 },
      );
    }

    const { error } = await admin.from('provider_training_completions').upsert(
      {
        provider_id: user.id,
        item_id: params.itemId,
        score: null,
        source: 'self_attested',
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'provider_id,item_id' },
    );
    if (error) {
      console.error('[training/complete] upsert failed:', error);
      return NextResponse.json({ error: 'training_update_failed' }, { status: 400 });
    }
  } else {
    const { error } = await admin
      .from('provider_training_completions')
      .delete()
      .eq('provider_id', user.id)
      .eq('item_id', params.itemId);
    if (error) {
      console.error('[training/complete] delete failed:', error);
      return NextResponse.json({ error: 'training_update_failed' }, { status: 400 });
    }
  }

  // Refresh soft eligibility snapshot (no hard job gating yet).
  await admin.rpc('refresh_provider_training_eligibility', {
    p_provider_id: user.id,
  });

  return NextResponse.json({ ok: true, completed: parsed.data.completed });
}
