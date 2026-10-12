import { describe, expect, it } from 'vitest';
import { ADMIN_STATUS_TRANSITIONS, RESCHEDULABLE_BY_ADMIN, canAdminTransition } from './admin-booking-ops';

describe('admin status transitions', () => {
  it('allows cancel from every pre-completion state and from disputed', () => {
    for (const from of ['pending_match', 'unmatched', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'disputed']) {
      expect(canAdminTransition(from, 'cancelled'), from).toBe(true);
    }
    expect(canAdminTransition('completed', 'cancelled')).toBe(false);
    expect(canAdminTransition('cancelled', 'cancelled')).toBe(false);
  });

  it('allows complete only once the provider has arrived (or a dispute is resolved)', () => {
    expect(canAdminTransition('arrived', 'completed')).toBe(true);
    expect(canAdminTransition('in_progress', 'completed')).toBe(true);
    expect(canAdminTransition('disputed', 'completed')).toBe(true);
    expect(canAdminTransition('assigned', 'completed')).toBe(false);
    expect(canAdminTransition('pending_match', 'completed')).toBe(false);
  });

  it('opens a dispute only on a completed booking and never re-opens matching', () => {
    expect(canAdminTransition('completed', 'disputed')).toBe(true);
    expect(canAdminTransition('in_progress', 'disputed')).toBe(false);
    expect(canAdminTransition('cancelled', 'pending_match')).toBe(false);
    expect(canAdminTransition('completed', 'assigned')).toBe(false);
  });

  it('exposes a closed list of targets and reschedulable states', () => {
    expect(Object.keys(ADMIN_STATUS_TRANSITIONS).sort()).toEqual(['cancelled', 'completed', 'disputed']);
    expect(RESCHEDULABLE_BY_ADMIN).toEqual(['pending_match', 'unmatched', 'assigned']);
  });
});
