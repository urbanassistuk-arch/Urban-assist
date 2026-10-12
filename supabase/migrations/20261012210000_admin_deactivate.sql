-- PR14 (admin 16-module plan, phase 5 — module 6, roles lifecycle).
--
-- set_admin_user_roles refuses an empty role list, so there was no way to
-- remove an admin at all. admin_deactivate_user strips every role, demotes
-- the profile to 'customer' (so is_admin_user() is false and the proxy
-- bounces them), ends their sessions, and audits — in one transaction.
-- The admin app additionally bans the auth user (lib/admin-ban.ts) so a
-- sign-in attempt is refused outright.

create or replace function public.admin_deactivate_user(
  p_target_user_id uuid,
  p_actor_user_id uuid,
  p_ip_address inet default null,
  p_user_agent text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_roles text[];
  v_super_count integer;
  v_revoked integer;
begin
  if not public.has_admin_role(p_actor_user_id, 'super_admin') then
    raise exception 'forbidden';
  end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and auth.uid() is distinct from p_actor_user_id then
    raise exception 'actor_mismatch';
  end if;
  if p_target_user_id = p_actor_user_id then
    raise exception 'cannot_deactivate_self';
  end if;

  select array_agg(ar.code order by ar.code) into v_old_roles
  from public.admin_user_roles aur
  join public.admin_roles ar on ar.id = aur.role_id
  where aur.user_id = p_target_user_id;
  if coalesce(cardinality(v_old_roles), 0) = 0 then
    raise exception 'admin_not_found';
  end if;

  if 'super_admin' = any(v_old_roles) then
    select count(distinct aur.user_id) into v_super_count
    from public.admin_user_roles aur
    join public.admin_roles ar on ar.id = aur.role_id
    where ar.code = 'super_admin';
    if v_super_count <= 1 then
      raise exception 'cannot_remove_last_super_admin';
    end if;
  end if;

  delete from public.admin_user_roles where user_id = p_target_user_id;
  update public.profiles set role = 'customer' where id = p_target_user_id;
  v_revoked := public.admin_revoke_user_sessions(p_target_user_id);

  insert into audit.admin_action_logs (
    actor_user_id, actor_role_code, action_type, entity_type, entity_id,
    context, ip_address, user_agent
  ) values (
    p_actor_user_id, 'super_admin', 'ADMIN_DEACTIVATE', 'admin_user', p_target_user_id,
    jsonb_build_object('previous_roles', to_jsonb(v_old_roles), 'sessions_revoked', v_revoked),
    p_ip_address, p_user_agent
  );
  return v_revoked;
end;
$$;

revoke all on function public.admin_deactivate_user(uuid, uuid, inet, text) from public, anon, authenticated;
grant execute on function public.admin_deactivate_user(uuid, uuid, inet, text) to service_role;
