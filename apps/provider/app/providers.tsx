'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AppStatus, Toaster, ServiceWorkerRegistrar } from '@urban-assist/ui';
import { getSupabaseBrowser } from '@urban-assist/db/browser';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import {
  mirrorSessionToVault,
  rehydrateSessionFromVault,
  clearSessionVault,
  isNativePlatform,
  setupHardwareBackButton,
} from '@urban-assist/native';
import { initStorage } from '@/lib/storage';

// Inlined at build by next.config.js; 0 in dev/tests, which AppStatus treats as "never nag".
const BUILD_TIME = Number(process.env.NEXT_PUBLIC_BUILD_TIME ?? 0);

/**
 * NativeAuthSyncProvider
 *
 * Synchronizes Supabase auth events with the native Android SharedPreferences vault.
 * On cold boot: if cookies were purged by OS WebView process eviction, recovers
 * tokens from native preferences and restores session before navigating user to the dashboard.
 */
export function NativeAuthSyncProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const rehydrationAttempted = useRef(false);

  useEffect(() => {
    // Plain web keeps its cookie session only; never copy tokens to localStorage.
    if (!isNativePlatform()) return;
    const sb = getSupabaseBrowser();

    // 1. Listen for auth changes to mirror tokens into native Preferences vault
    const { data: { subscription } } = sb.auth.onAuthStateChange(async (event, session) => {
      // Guard against cold boot race condition:
      // INITIAL_SESSION fires with null session on startup when cookies are evicted.
      // Do not wipe the native vault prematurely!
      if (event === 'INITIAL_SESSION' && !session) {
        return;
      }

      if (event === 'SIGNED_OUT' || !session) {
        await clearSessionVault();
      } else if (session) {
        await mirrorSessionToVault(session);
      }
    });

    // 2. Cold-boot rehydration check:
    if (!rehydrationAttempted.current) {
      rehydrationAttempted.current = true;
      // No unmount guard: the ref already makes this once-only, and a guard would
      // cancel it under StrictMode's double effect or an early navigation.
      // /api/auth/wrong-app signs out server-side, so SIGNED_OUT never fires here and
      // the vault still holds the wrong-role token. Restoring it would loop
      // login -> / -> wrong-app -> login on every cold boot.
      const wrongApp = new URLSearchParams(window.location.search).get('error') === 'wrong_app';
      sb.auth.getSession().then(async ({ data: { session } }) => {
        if (wrongApp) {
          await clearSessionVault();
        } else if (!session) {
          const tokens = await rehydrateSessionFromVault();
          if (tokens) {
            const restore = async (): Promise<void> => {
              const { data, error } = await sb.auth.setSession({
                access_token: tokens.access_token,
                refresh_token: tokens.refresh_token,
              });

              if (!error && data.session) {
                if (window.location.pathname.startsWith('/login')) {
                  router.replace('/');
                }
              } else if (error) {
                // A cold start with no signal used to land here and WIPE the
                // vault, logging the provider out for good. Only a definite
                // auth rejection (revoked/invalid refresh token) clears it; a
                // network failure keeps the tokens and retries when online.
                if (isAuthRetryableFetchError(error) || navigator.onLine === false) {
                  window.addEventListener('online', () => void restore(), { once: true });
                  return;
                }
                console.warn('[SessionVault] Failed to setSession from vault tokens:', error);
                await clearSessionVault();
              }
            };
            await restore();
          }
        }
      }).catch((err) => {
        console.warn('[SessionVault] Cold-boot getSession check error:', err);
      });
    }

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  // 3. Android hardware back button handler: traverses sub-route history or exits on dashboard
  useEffect(() => {
    const cleanupBack = setupHardwareBackButton(router);
    return () => {
      cleanupBack();
    };
  }, [router]);

  return <>{children}</>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [c] = React.useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } }));

  React.useEffect(() => {
    void initStorage();
  }, []);

  return (
    <QueryClientProvider client={c}>
      <NativeAuthSyncProvider>
        {children}
        <Toaster />
        <ServiceWorkerRegistrar />
        <AppStatus buildTime={BUILD_TIME} brand="Urban Assist Pro" />
      </NativeAuthSyncProvider>
    </QueryClientProvider>
  );
}
