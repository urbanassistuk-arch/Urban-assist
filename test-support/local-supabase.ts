import { readFileSync } from 'node:fs';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function fromLocalEnv(name: string): string | null {
  if (process.env[name]) return process.env[name] ?? null;

  try {
    const raw = readFileSync('apps/customer/.env.local', 'utf8');
    return raw.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]?.trim() ?? null;
  } catch {
    return null;
  }
}

/** Resolve the DB-test target and refuse every non-local Supabase host. */
export function localSupabaseUrl(): string {
  const raw = fromLocalEnv('NEXT_PUBLIC_SUPABASE_URL') ?? 'http://127.0.0.1:54321';
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`[db tests] Refusing invalid Supabase URL: ${raw}`);
  }

  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      `[db tests] Refusing non-local Supabase host ${url.hostname}. ` +
        'DB tests may only run against supabase start at 127.0.0.1/localhost.',
    );
  }

  return url.toString().replace(/\/$/, '');
}

export function localSupabaseEnv(name: string): string | null {
  return fromLocalEnv(name);
}
