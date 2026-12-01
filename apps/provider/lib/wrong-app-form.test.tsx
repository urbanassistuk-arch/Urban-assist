// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { WrongAppForm } from '../app/wrong-app/wrong-app-form';

describe('provider WrongAppForm', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('auto-submits a POST form to /api/auth/wrong-app with valid card tokens and disables repeat submits', () => {
    const submitSpy = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});

    const { container } = render(
      <WrongAppForm redirectTo="/jobs" description="Signed in as customer." />,
    );

    const form = container.querySelector('form') as HTMLFormElement;
    expect(form.getAttribute('method')).toBe('POST');
    expect(form.getAttribute('action')).toBe('/api/auth/wrong-app');

    const hidden = form.querySelector('input[type="hidden"][name="redirect"]') as HTMLInputElement;
    expect(hidden?.value).toBe('/jobs');

    const card = container.querySelector('.rounded-xl') as HTMLElement;
    expect(card.className).toContain('border-hairline');
    expect(card.className).toContain('bg-white');
    expect(card.className).toContain('shadow-card');
    expect(card.className).not.toContain('border-line');
    expect(card.className).not.toContain('bg-surface');

    expect(submitSpy).toHaveBeenCalledTimes(1);
    const btn = screen.getByRole('button', { name: 'Continue to sign in' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });
});
