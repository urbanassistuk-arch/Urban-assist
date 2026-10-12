-- PR2 (admin 16-module plan, phase 1 — audit unification).
--
-- get_admin_action_logs gains p_entity_id so the ticket timeline, the staff
-- workload count and the /audit page can read audit.admin_action_logs for one
-- entity instead of the legacy trigger table public.audit_log. Trailing param
-- with a default: every caller uses named args, so nothing breaks; the
-- signature change still needs drop + create. Grants restated as they stand
-- after 20260831123324 (service_role only — the admin app reads through the
-- service role, and anon/authenticated were revoked there).

drop function if exists public.get_admin_action_logs(
  uuid, text, text, uuid, timestamptz, timestamptz, integer, integer
);

create or replace function public.get_admin_action_logs(
  p_actor_user_id uuid,
  p_action_type text default null,
  p_entity_type text default null,
  p_actor_filter uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 50,
  p_offset integer default 0,
  p_entity_id uuid default null
)
returns table (
  id bigint,
  actor_user_id uuid,
  actor_role_code text,
  action_type text,
  entity_type text,
  entity_id uuid,
  context jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin_user(p_actor_user_id) then raise exception 'forbidden'; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and auth.uid() is distinct from p_actor_user_id then
    raise exception 'actor_mismatch';
  end if;

  return query
  select
    aal.id, aal.actor_user_id, aal.actor_role_code, aal.action_type,
    aal.entity_type, aal.entity_id, aal.context, aal.ip_address,
    aal.user_agent, aal.created_at
  from audit.admin_action_logs aal
  where (p_action_type is null or aal.action_type = p_action_type)
    and (p_entity_type is null or aal.entity_type = p_entity_type)
    and (p_entity_id is null or aal.entity_id = p_entity_id)
    and (p_actor_filter is null or aal.actor_user_id = p_actor_filter)
    and (p_from is null or aal.created_at >= p_from)
    and (p_to is null or aal.created_at <= p_to)
  order by aal.created_at desc, aal.id desc
  limit least(greatest(p_limit, 1), 10000)
  offset greatest(p_offset, 0);
end;
$$;

revoke all on function public.get_admin_action_logs(
  uuid, text, text, uuid, timestamptz, timestamptz, integer, integer, uuid
) from public, anon, authenticated;
grant execute on function public.get_admin_action_logs(
  uuid, text, text, uuid, timestamptz, timestamptz, integer, integer, uuid
) to service_role;

-- The existing (entity_type, entity_id) index cannot serve an entity_id-only
-- lookup; the timeline asks by id alone (a ticket and its booking).
create index if not exists admin_action_logs_entity_id_created_idx
  on audit.admin_action_logs (entity_id, created_at desc)
  where entity_id is not null;
