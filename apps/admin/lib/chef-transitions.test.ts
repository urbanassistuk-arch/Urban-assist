import { describe, expect, it } from 'vitest';
import { canTransition } from './chef-transitions';

describe('chef booking status transitions', () => {
  it('never drags a confirmed booking back to quoted', () => {
    expect(canTransition('send_quote', 'confirmed')).toBe(false);
  });

  it('allows quoting and re-quoting before the customer accepts', () => {
    expect(canTransition('send_quote', 'requested')).toBe(true);
    expect(canTransition('send_quote', 'quoted')).toBe(true);
  });

  it('only completes a confirmed booking', () => {
    expect(canTransition('complete', 'requested')).toBe(false);
    expect(canTransition('complete', 'quoted')).toBe(false);
    expect(canTransition('complete', 'confirmed')).toBe(true);
  });

  it('leaves terminal states terminal', () => {
    for (const intent of ['send_quote', 'confirm', 'complete', 'cancel'] as const) {
      expect(canTransition(intent, 'completed')).toBe(false);
      expect(canTransition(intent, 'cancelled')).toBe(false);
    }
  });

  it('allows reopening cancelled requests back to requested', () => {
    expect(canTransition('reopen', 'cancelled')).toBe(true);
    expect(canTransition('reopen', 'completed')).toBe(false);
    expect(canTransition('reopen', 'requested')).toBe(false);
  });

  it('only requotes a confirmed booking (send_quote covers the earlier states)', () => {
    expect(canTransition('requote', 'confirmed')).toBe(true);
    expect(canTransition('requote', 'quoted')).toBe(false);
    expect(canTransition('requote', 'requested')).toBe(false);
    expect(canTransition('requote', 'completed')).toBe(false);
    expect(canTransition('requote', 'cancelled')).toBe(false);
  });
});
