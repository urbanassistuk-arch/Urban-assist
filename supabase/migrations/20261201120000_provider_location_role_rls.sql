-- Defense-in-depth on provider_location: only providers may insert, update, or
-- delete their own GPS row directly via PostgREST, matching /api/location.
drop policy if exists "provider location self insert" on public.provider_location;
drop policy if exists "provider location self update" on public.provider_location;
drop policy if exists "provider location self delete" on public.provider_location;

create policy "provider location self insert"
  on public.provider_location
  for insert
  to authenticated
  with check (
    provider_id = (select auth.uid())
    and (select public.user_role()) = 'provider'::public.user_role
  );

create policy "provider location self update"
  on public.provider_location
  for update
  to authenticated
  using (
    provider_id = (select auth.uid())
    and (select public.user_role()) = 'provider'::public.user_role
  )
  with check (
    provider_id = (select auth.uid())
    and (select public.user_role()) = 'provider'::public.user_role
  );

create policy "provider location self delete"
  on public.provider_location
  for delete
  to authenticated
  using (
    provider_id = (select auth.uid())
    and (select public.user_role()) = 'provider'::public.user_role
  );
