// @vitest-environment jsdom
// Implicit submission (Enter in a text field) clicks the form's first submit
// button. This pins that button to the hidden Save so Enter can never quote
// the booking and email the customer (test-report finding F1, 2026-09-27).
import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { DefaultSaveSubmit, QuoteFormActions, setFormIntent } from '../app/(app)/chef-requests/[id]/quote-client';

it('hidden Save is the first submit button and resets a stale intent on click', () => {
  const { container } = render(
    <form>
      <input type="hidden" name="intent" defaultValue="save" />
      <DefaultSaveSubmit />
      <input name="quoted_pounds" defaultValue="450" />
      <QuoteFormActions status="requested" goldBtnClass="x" />
    </form>,
  );
  const form = container.querySelector('form')!;
  const submits = form.querySelectorAll<HTMLButtonElement>('button[type="submit"]');
  expect(submits.length).toBeGreaterThan(1);
  expect(submits[0].textContent).toBe('Save');
  expect(submits[0].getAttribute('tabindex')).toBe('-1');

  setFormIntent(form, 'send_quote'); // a previous click left the intent dirty
  submits[0].click(); // what the browser does on Enter
  expect(form.querySelector<HTMLInputElement>('input[name="intent"]')!.value).toBe('save');
});
