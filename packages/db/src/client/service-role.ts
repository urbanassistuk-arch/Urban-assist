// Build-time guard: importing this module from a 'use client' component fails
// the build instead of shipping the service-role key to the browser.
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { readServerEnv } from '../server-env';

export function createServiceRole() {
  const { url, service } = readServerEnv();
  return createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
