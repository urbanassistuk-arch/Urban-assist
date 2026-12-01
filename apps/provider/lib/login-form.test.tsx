// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
const signInWithOtp = vi.hoisted(() => vi.fn());
const verifyOtp = vi.hoisted(() => vi.fn());
const signOut = vi.hoisted(() => vi.fn());
const maybeSingle = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams('redirect=/jobs'),
}));

vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: () => ({
    auth: { signInWithOtp, verifyOtp, signOut },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle }),
      }),
    }),
  }),
}));

import { LoginForm } from '../app/login/login-form';

describe('provider LoginForm cross-role handling', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    signInWithOtp.mockResolvedValue({ error: null });
    verifyOtp.mockResolvedValue({ data: { user: { id: 'cust-1' } }, error: null });
    signOut.mockResolvedValue({ error: null });
    maybeSingle.mockResolvedValue({ data: { role: 'customer' }, error: null });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('/api/auth/start')) {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(null, { status: 303 });
    }) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
  });

  it('POSTs wrong-app with manual redirect, signs out locally, resets to phone phase, and updates URL', async () => {
    const { container } = render(<LoginForm />);

    const phoneInput = container.querySelector('#phone') as HTMLInputElement;
    expect(phoneInput).toBeTruthy();
    fireEvent.change(phoneInput, { target: { value: '07700900123' } });
    fireEvent.submit(phoneInput.closest('form')!);

    await waitFor(() => {
      expect(container.querySelector('#otp')).toBeTruthy();
    });

    const otpInput = container.querySelector('#otp') as HTMLInputElement;
    fireEvent.change(otpInput, { target: { value: '123456' } });
    fireEvent.submit(otpInput.closest('form')!);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/auth/wrong-app',
        expect.objectContaining({
          method: 'POST',
          redirect: 'manual',
        }),
      );
      expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(router.replace).toHaveBeenCalledWith('/login?error=wrong_app&redirect=%2Fjobs');
      expect(router.refresh).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(container.querySelector('#otp')).toBeNull();
      expect(container.querySelector('#phone')).toBeTruthy();
    });
  });
});
