import { describe, expect, it, vi } from 'vitest';

vi.mock('./admin-audit', () => ({ logAdminAction: vi.fn(async () => 1) }));

const { canTicketTransition, isTicketOverdue, readTicketFilters, readTicketPaging } = await import('./admin-tickets');

describe('ticket transitions', () => {
  it('moves forward through the workflow and reopens from the end states', () => {
    expect(canTicketTransition('open', 'in_review')).toBe(true);
    expect(canTicketTransition('open', 'resolved')).toBe(true);
    expect(canTicketTransition('in_review', 'resolved')).toBe(true);
    expect(canTicketTransition('resolved', 'closed')).toBe(true);
    expect(canTicketTransition('resolved', 'open')).toBe(true);
    expect(canTicketTransition('closed', 'open')).toBe(true);
  });

  it('refuses skipping back into review from closed and unknown states', () => {
    expect(canTicketTransition('closed', 'in_review')).toBe(false);
    expect(canTicketTransition('closed', 'resolved')).toBe(false);
    expect(canTicketTransition('weird', 'open')).toBe(false);
    expect(canTicketTransition('open', 'weird')).toBe(false);
  });
});

describe('isTicketOverdue', () => {
  const now = Date.parse('2026-10-12T12:00:00Z');
  it('is overdue only while open/in_review with a past due date', () => {
    expect(isTicketOverdue('open', '2026-10-12T11:00:00Z', now)).toBe(true);
    expect(isTicketOverdue('in_review', '2026-10-12T11:00:00Z', now)).toBe(true);
    expect(isTicketOverdue('open', '2026-10-12T13:00:00Z', now)).toBe(false);
    expect(isTicketOverdue('resolved', '2026-10-12T11:00:00Z', now)).toBe(false);
    expect(isTicketOverdue('open', null, now)).toBe(false);
  });
});

describe('readTicketFilters', () => {
  it('keeps only known enum values and the me/unassigned/uuid assignee forms', () => {
    expect(readTicketFilters({ status: 'nope', priority: 'urgent', assignee: 'me', overdue: '1' })).toEqual({
      status: undefined,
      priority: 'urgent',
      assignee: 'me',
      category: undefined,
      q: undefined,
      overdue: true,
    });
    expect(readTicketFilters({ assignee: 'someone' }).assignee).toBeUndefined();
    expect(readTicketFilters({ assignee: 'unassigned' }).assignee).toBe('unassigned');
    expect(readTicketFilters({ status: 'in_review' }).status).toBe('in_review');
  });
});

describe('readTicketPaging', () => {
  it('shares the bookings page sizes', () => {
    expect(readTicketPaging({})).toEqual({ page: 1, pageSize: 50 });
    expect(readTicketPaging({ page: '2', limit: '25' })).toEqual({ page: 2, pageSize: 25 });
    expect(readTicketPaging({ limit: '9' }).pageSize).toBe(50);
  });
});
