import { describe, expect, it } from 'vitest';
import { MessageSchema, describeSegment, segmentFromForm } from './admin-notifications';

describe('MessageSchema', () => {
  it('accepts a title and body, trims, and treats an empty link as absent', () => {
    expect(MessageSchema.parse({ title: '  Hi ', body: ' body ', link: '' })).toEqual({
      title: 'Hi',
      body: 'body',
      link: undefined,
    });
  });

  it('only allows in-app paths as links', () => {
    expect(MessageSchema.safeParse({ title: 't', body: 'b', link: '/bookings' }).success).toBe(true);
    expect(MessageSchema.safeParse({ title: 't', body: 'b', link: 'https://evil.example' }).success).toBe(false);
    expect(MessageSchema.safeParse({ title: 't', body: 'b', link: '//evil.example' }).success).toBe(false);
    // Browsers read '\\' as '/' and strip tabs, so these are off-site too (Aikido 25).
    for (const link of ['/\\evil.example', '/\t/evil.example', '/\n/evil.example', '/ok\\x']) {
      expect(MessageSchema.safeParse({ title: 't', body: 'b', link }).success).toBe(false);
    }
    expect(MessageSchema.safeParse({ title: 't', body: 'b', link: '/bookings/1?x=y#z' }).success).toBe(true);
  });

  it('rejects empty or oversized text', () => {
    expect(MessageSchema.safeParse({ title: '', body: 'b' }).success).toBe(false);
    expect(MessageSchema.safeParse({ title: 't', body: 'x'.repeat(1001) }).success).toBe(false);
  });
});

describe('segmentFromForm', () => {
  it('drops blank fields so the SQL resolver sees only real filters', () => {
    expect(segmentFromForm({ role: '', kyc_status: '', city: '  ', has_booking_since: '' })).toEqual({});
    expect(
      segmentFromForm({ role: 'provider', kyc_status: 'approved', city: ' London ', has_booking_since: '2026-01-01' }),
    ).toEqual({ role: 'provider', kyc_status: 'approved', city: 'London', has_booking_since: '2026-01-01' });
  });

  it('rejects values outside the enums', () => {
    expect(() => segmentFromForm({ role: 'admin' })).toThrow();
    expect(() => segmentFromForm({ has_booking_since: 'yesterday' })).toThrow();
  });
});

describe('describeSegment', () => {
  it('reads as a sentence', () => {
    expect(describeSegment({})).toBe('Everyone');
    expect(describeSegment({ role: 'customer', city: 'Leeds', has_booking_since: '2026-09-01' })).toBe(
      'Customers · in Leeds · booked since 2026-09-01',
    );
    expect(describeSegment({ role: 'provider', kyc_status: 'pending' })).toBe('Providers · KYC pending');
  });
});
