'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CartProvider } from '../components/cart-context';
import { AppStatus, Toaster, ServiceWorkerRegistrar } from '@urban-assist/ui';
import { getSupabaseBrowser } from '@urban-assist/db/browser';
import {
  clearSessionVault,
  isNativePlatform,
  mirrorSessionToVault,
  rehydrateSessionFromVault,
  setupHardwareBackButton,
} from '@urban-assist/native';
import { safeInternalPath } from '../lib/native-shell';

// Inlined at build by next.config.js; 0 in dev/tests, which AppStatus treats as "never nag".
const BUILD_TIME = Number(process.env.NEXT_PUBLIC_BUILD_TIME ?? 0);

/**
 * Native shell only (plain web does nothing here): mirrors the Supabase session
 * into the Capacitor Preferences vault and, once per page load, restores it on
 * a cold boot whose WebView cookies were evicted. An empty vault is a no-op, so
 * guest browsing and guest checkout are unaffected.
 */
function NativeAuthSync({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const rehydrationAttempted = React.useRef(false);

  React.useEffect(() => {
    // Plain web keeps its cookie session only; never copy tokens to localStorage.
    if (!isNativePlatform()) return;
    const sb = getSupabaseBrowser();

    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange(async (event, session) => {
      // INITIAL_SESSION fires with null on a cold boot with evicted cookies;
      // wiping the vault then would defeat the restore below.
      if (event === 'INITIAL_SESSION' && !session) return;
      if (event === 'SIGNED_OUT' || !session) await clearSessionVault();
      else await mirrorSessionToVault(session);
    });

    if (!rehydrationAttempted.current) {
      rehydrationAttempted.current = true;
      const params = new URLSearchParams(window.location.search);
      const error = params.get('error');
      // wrong_app / suspended sign out server-side, so SIGNED_OUT never fires here;
      // restoring the vaulted token would loop back to the same bounce.
      const purge = error === 'wrong_app' || error === 'suspended';
      if (error) {
        if (purge) void clearSessionVault();
      } else {
        sb.auth
          .getSession()
          .then(async ({ data: { session } }) => {
            if (session) return;
            const tokens = await rehydrateSessionFromVault();
            if (!tokens) return;
            const { data, error: setError } = await sb.auth.setSession({
              access_token: tokens.access_token,
              refresh_token: tokens.refresh_token,
            });
            if (setError || !data.session) {
              await clearSessionVault();
              return;
            }
            if (window.location.pathname.startsWith('/login')) {
              router.replace(safeInternalPath(params.get('redirect')));
            } else {
              // Server components rendered as a guest; re-render with the cookie.
              router.refresh();
            }
          })
          .catch((err) => {
            console.warn('[SessionVault] Cold-boot restore failed:', err);
          });
      }
    }

    return () => subscription.unsubscribe();
  }, [router]);

  // Android hardware back: router.back() on sub-routes, exit on '/'. No-op on web.
  React.useEffect(() => setupHardwareBackButton(router), [router]);

  return <>{children}</>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
  }));
  return (
    <QueryClientProvider client={client}>
      <CartProvider>
        <NativeAuthSync>
          {children}
          <Toaster />
          <ServiceWorkerRegistrar />
          <AppStatus buildTime={BUILD_TIME} />
        </NativeAuthSync>
      </CartProvider>
    </QueryClientProvider>
  );
}
