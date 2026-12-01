// @vitest-environment jsdom
import * as React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WrongAppForm } from '../app/wrong-app/wrong-app-form';

describe('WrongAppForm interstitial', () => {
  afterEach(() => vi.restoreAllMocks());

  it('renders a POST form to /api/auth/wrong-app and auto-submits once', () => {
    const submitSpy = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});

    const { container } = render(
      <WrongAppForm redirectTo="/bookings" description="Signing out..." />,
    );

    const form = container.querySelector('form');
    expect(form?.getAttribute('method')).toBe('POST');
    expect(form?.getAttribute('action')).toBe('/api/auth/wrong-app');
    const hidden = container.querySelector('input[name="redirect"]') as HTMLInputElement | null;
    expect(hidden?.value).toBe('/bookings');
    expect(screen.getByRole('button', { name: 'Continue to sign in' })).toBeTruthy();
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });
});
