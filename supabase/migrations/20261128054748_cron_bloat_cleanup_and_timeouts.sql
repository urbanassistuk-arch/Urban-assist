-- Phase 1: Reclaim pg_cron job_run_details bloat, establish daily retention,
-- halve vault decryption reads in invoke_scheduled_edge_function(), harden role
-- transaction/statement timeouts, and refresh planner statistics.

-- 1. Single-query Vault secret lookup for scheduled Edge Function triggers.
-- Preserves existing function signature, SECURITY DEFINER, search_path='',
-- and existing EXECUTE privileges.
CREATE OR REPLACE FUNCTION public.invoke_scheduled_edge_function(p_path text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  base_url text;
  edge_secret text;
begin
  select
    max(case when name = 'edge_function_url' then decrypted_secret end),
    max(case when name = 'edge_function_secret' then decrypted_secret end)
  into base_url, edge_secret
  from vault.decrypted_secrets
  where name in ('edge_function_url', 'edge_function_secret');

  if base_url is null or base_url = '' then
    base_url := current_setting('app.settings.edge_function_url', true);
  end if;

  if base_url is null or base_url = '' or edge_secret is null or edge_secret = '' then
    return;
  end if;

  perform net.http_post(
    url := base_url || p_path,
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || edge_secret
    )
  );
end;
$function$;

-- 2. Batched pg_cron run-history retention helper (default 7 days).
CREATE OR REPLACE FUNCTION public.prune_cron_job_run_details(p_keep_days integer DEFAULT 7)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
declare
  v_deleted integer := 0;
  v_batch integer := 0;
begin
  if p_keep_days is null or p_keep_days < 1 then
    raise exception 'p_keep_days must be >= 1';
  end if;

  if to_regclass('cron.job_run_details') is null then
    return 0;
  end if;

  loop
    execute $sql$
      with victim as (
        select runid
        from cron.job_run_details
        where coalesce(end_time, start_time) < now() - make_interval(days => $1)
        order by runid
        limit 25000
      )
      delete from cron.job_run_details d
      using victim v
      where d.runid = v.runid
    $sql$
    using p_keep_days;

    get diagnostics v_batch = row_count;
    v_deleted := v_deleted + v_batch;
    exit when v_batch < 25000;
  end loop;

  return v_deleted;
end;
$function$;

REVOKE ALL ON FUNCTION public.prune_cron_job_run_details(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_cron_job_run_details(integer) TO service_role;

-- Prune existing >7-day cron run history and ensure the daily maintenance job is registered.
do $$
begin
  if to_regclass('cron.job_run_details') is not null then
    perform public.prune_cron_job_run_details(7);
  end if;

  if to_regclass('cron.job') is not null then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'prune-cron-job-run-details';

    perform cron.schedule(
      'prune-cron-job-run-details',
      '23 4 * * *',
      $cron$select public.prune_cron_job_run_details(7);$cron$
    );
  end if;
exception
  when undefined_table or invalid_schema_name or insufficient_privilege then
    raise notice 'Skipping pg_cron maintenance setup: %', sqlerrm;
end
$$;

-- 3. Guarded role timeout hardening: prevent idle transactions from pinning pool slots
-- and cap service_role read queries well below the 120s database ceiling.
do $$
begin
  alter role anon set idle_in_transaction_session_timeout = '30s';
  alter role authenticated set idle_in_transaction_session_timeout = '30s';
  alter role authenticator set idle_in_transaction_session_timeout = '30s';
  alter role service_role set idle_in_transaction_session_timeout = '30s';
  alter role service_role set statement_timeout = '20s';
exception
  when undefined_object or insufficient_privilege then
    raise notice 'Skipping role timeout alteration: %', sqlerrm;
end
$$;

-- 4. Refresh optimizer statistics across application tables (VACUUM must run outside
-- a migration transaction and is executed separately on cron.job_run_details).
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename
    from pg_tables
    where schemaname in ('public', 'audit')
  loop
    execute format('analyze %I.%I', r.schemaname, r.tablename);
  end loop;
end
$$;
