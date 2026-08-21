// @vitest-environment jsdom
import * as React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field, Input } from '@urban-assist/ui';

describe('Field', () => {
  it('associates its visible label with the form control', () => {
    render(
      <Field label="Phone number" hint="Use a UK mobile number">
        <Input />
      </Field>,
    );

    const input = screen.getByLabelText('Phone number');
    expect(input.id).not.toBe('');
    expect(input.getAttribute('aria-describedby')).toBe(`${input.id}-hint`);
  });

  it('announces errors against the labelled control', () => {
    render(
      <Field label="Email" error="Enter a valid email address">
        <Input type="email" />
      </Field>,
    );

    const input = screen.getByLabelText('Email');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(`${input.id}-error`);
  });
});
