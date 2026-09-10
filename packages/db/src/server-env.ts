// Server-only env helpers — importing this module from a 'use client'
// component fails the build instead of shipping SUPABASE_SERVICE_ROLE_KEY
// to the browser.
//
// Split from ./env (which stays client-safe for readPublicEnv/authCookieName
// used by getSupabaseBrowser): a single shared module cannot carry both the
// service-role read and a client import graph.
import 'server-only';

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function readServerEnv() {
  const url = required('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL);
  const service = required('SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY);
  return { url, service };
}
