'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { CartProvider } from '../components/cart-context';
import { AppStatus, Toaster, ServiceWorkerRegistrar } from '@urban-assist/ui';

// Inlined at build by next.config.js; 0 in dev/tests, which AppStatus treats as "never nag".
const BUILD_TIME = Number(process.env.NEXT_PUBLIC_BUILD_TIME ?? 0);

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
  }));
  return (
    <QueryClientProvider client={client}>
      <CartProvider>
        {children}
        <Toaster />
        <ServiceWorkerRegistrar />
        <AppStatus buildTime={BUILD_TIME} />
      </CartProvider>
    </QueryClientProvider>
  );
}
