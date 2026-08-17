-- Refuse to approve a provider who has no documents on file.
--
-- Approval used to be reachable without anyone seeing a document at all. Two
-- routes led there. The application one is closed in the same change as this
-- migration: verifyProviderDocuments (packages/domain/.../kyc-service.ts) counted
-- uploaded doc_types and wrote kyc_status = 'approved' itself with the
-- service-role client, so a provider approved their own KYC by uploading two
-- files of any kind. The other route is this RPC, which had no such check: while
-- the admin KYC screen was showing an empty document list (a separate RLS fault,
-- fixed in 202608170004/0005), Approve stayed clickable and would have succeeded.
--
-- A guard here is the one that cannot be bypassed by a future caller, so it goes
-- next to the write rather than in the route handler.
--
-- Deliberately narrow. This asserts a document EXISTS; it cannot assert the
-- document is genuine, legible, or actually a government ID — that is the human
-- review this function records. 'reject' and 'request_documents' are untouched:
-- refusing to let an admin reject a provider who uploaded nothing would strand
-- exactly the rows that most need clearing.
--
-- Body is otherwise byte-identical to the definition it replaces (verified
-- against pg_get_functiondef before writing) — only the guard below is new.

create or replace function public.admin_set_provider_vetting(
  p_provider_id uuid,
  p_action text,
  p_reason text,
  p_actor_user_id uuid,
  p_ip_address inet default null::inet,
  p_user_agent text default null::text
)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_previous_status text;
  v_new_status text;
  v_actor_role text;
begin
  if not (
    public.has_admin_role(p_actor_user_id, 'super_admin')
    or public.has_admin_role(p_actor_user_id, 'ops_admin')
  ) then raise exception 'forbidden'; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and auth.uid() is distinct from p_actor_user_id then
    raise exception 'actor_mismatch';
  end if;
  if p_action not in ('approve', 'reject', 'request_documents') then
    raise exception 'invalid_vetting_action';
  end if;
  if p_action in ('reject', 'request_documents')
    and length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'vetting_reason_required';
  end if;

  -- New: approving sight-unseen is not a thing an admin can do by accident.
  if p_action = 'approve'
    and not exists (
      select 1 from public.provider_documents
      where provider_id = p_provider_id
    ) then
    raise exception 'no_documents_uploaded';
  end if;

  select kyc_status::text into v_previous_status
  from public.profiles
  where id = p_provider_id and role = 'provider'
  for update;
  if not found then raise exception 'provider_not_found'; end if;

  v_new_status := case when p_action = 'approve' then 'approved'
    when p_action = 'reject' then 'rejected' else 'pending' end;
  update public.profiles
  set kyc_status = v_new_status::public.kyc_status
  where id = p_provider_id;

  if p_action in ('reject', 'request_documents') then
    insert into public.provider_admin_notes (provider_id, admin_user_id, note)
    values (
      p_provider_id,
      p_actor_user_id,
      case when p_action = 'reject' then 'Vetting rejected: '
        else 'More documents requested: ' end || btrim(p_reason)
    );
  end if;

  select ar.code into v_actor_role
  from public.admin_user_roles aur
  join public.admin_roles ar on ar.id = aur.role_id
  where aur.user_id = p_actor_user_id and ar.code in ('super_admin', 'ops_admin')
  order by case ar.code when 'super_admin' then 1 else 2 end
  limit 1;

  insert into audit.admin_action_logs (
    actor_user_id, actor_role_code, action_type, entity_type, entity_id,
    context, ip_address, user_agent
  ) values (
    p_actor_user_id, v_actor_role,
    case p_action
      when 'approve' then 'APPROVE_PROVIDER'
      when 'reject' then 'REJECT_PROVIDER'
      else 'REQUEST_PROVIDER_DOCUMENTS'
    end,
    'provider', p_provider_id,
    jsonb_build_object(
      'previous_vetting_status', v_previous_status,
      'vetting_status', v_new_status,
      'reason', nullif(btrim(p_reason), '')
    ),
    p_ip_address, p_user_agent
  );

  insert into public.notifications (profile_id, type, payload)
  values (
    p_provider_id,
    'provider.vetting_updated',
    jsonb_build_object('status', v_new_status, 'action', p_action)
  );
  insert into public.notification_delivery_outbox (
    profile_id, channel, template_code, payload
  ) values (
    p_provider_id,
    'email',
    'provider_vetting_updated',
    jsonb_build_object(
      'status', v_new_status,
      'action', p_action,
      'reason', nullif(btrim(p_reason), '')
    )
  );
  return v_new_status;
end;
$function$;
