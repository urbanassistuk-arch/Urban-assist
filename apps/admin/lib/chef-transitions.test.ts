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
});
