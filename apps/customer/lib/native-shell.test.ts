import { describe, it, expect, afterEach, vi } from 'vitest';
import { nativePushEnabled, resolveCustomerPushRoute, safeInternalPath } from './native-shell';

const UUID = '0b6f1c1e-6a8e-4c43-9a3e-2f1d7a9b5c11';

describe('resolveCustomerPushRoute', () => {
  it('routes booking pushes to the tracking page', () => {
    expect(resolveCustomerPushRoute({ type: 'booking.status_changed', booking_id: UUID })).toBe(`/bookings/${UUID}`);
  });

  it('routes messages to /messages even though they carry booking_id', () => {
    expect(resolveCustomerPushRoute({ type: 'message.new', booking_id: UUID })).toBe('/messages');
  });

  it('routes chef bookings to the chef page', () => {
    expect(resolveCustomerPushRoute({ chef_booking_id: UUID })).toBe(`/bookings/chef/${UUID}`);
    expect(resolveCustomerPushRoute({ type: 'chef.quote', booking_id: UUID })).toBe(`/bookings/chef/${UUID}`);
  });

  it('honours an in-app admin link only', () => {
    expect(resolveCustomerPushRoute({ type: 'admin.message', link: '/referrals' })).toBe('/referrals');
    expect(resolveCustomerPushRoute({ type: 'admin.message', link: 'https://evil.example' })).toBeNull();
    expect(resolveCustomerPushRoute({ type: 'admin.message', link: '//evil.example' })).toBeNull();
  });

  it('rejects ids that are not path-safe and never uses a raw url', () => {
    expect(resolveCustomerPushRoute({ booking_id: '../admin' })).toBeNull();
    expect(resolveCustomerPushRoute({ url: '/anything' })).toBeNull();
    expect(resolveCustomerPushRoute({})).toBeNull();
  });
});

describe('safeInternalPath', () => {
  it('keeps same-origin paths and rejects the rest', () => {
    expect(safeInternalPath('/book/abc?x=1')).toBe('/book/abc?x=1');
    expect(safeInternalPath('//evil.example')).toBe('/');
    expect(safeInternalPath('/\\evil.example')).toBe('/');
    expect(safeInternalPath('https://evil.example')).toBe('/');
    expect(safeInternalPath(null)).toBe('/');
  });
});

describe('nativePushEnabled', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('is on only for the literal "true"', () => {
    vi.stubEnv('NEXT_PUBLIC_CUSTOMER_NATIVE_PUSH', 'true');
    expect(nativePushEnabled()).toBe(true);
    vi.stubEnv('NEXT_PUBLIC_CUSTOMER_NATIVE_PUSH', '1');
    expect(nativePushEnabled()).toBe(false);
  });
});
