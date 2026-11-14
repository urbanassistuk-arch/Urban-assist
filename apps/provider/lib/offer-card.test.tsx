// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, beforeAll } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OfferCard } from '../app/(app)/offer-card';

// Dialog methods are not implemented in jsdom by default
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

vi.mock('@urban-assist/db/browser', () => ({
  getSupabaseBrowser: vi.fn(() => ({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'prov-1' } } }),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { lat: 51.5, lng: -0.1 } }),
    })),
  })),
}));

// netFetch reads real headers, so stub with real Response objects.
const jsonRes = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('OfferCard', () => {
  const vibrateMock = vi.fn();

  beforeAll(() => {
    Object.defineProperty(navigator, 'vibrate', {
      value: vibrateMock,
      configurable: true,
      writable: true,
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const baseOffer = {
    id: 'offer-1',
    booking_id: 'book-1',
    status: 'pending',
    offered_at: '2026-09-08T12:00:00.000Z',
    responds_by: '2026-09-08T12:01:30.000Z', // 90 seconds
    commission_bps: 1500,
    booking: {
      id: 'book-1',
      price_pence: 10000,
      total_pence: 12000,
      notes: 'Please leave in porch',
      scheduled_at: '2026-09-08T15:00:00.000Z',
      category: { name: 'Plumbing' },
      address: {
        line1: '10 Downing St',
        postcode: 'SW1A 2AA',
        lat: 51.503,
        lng: -0.127,
      },
    },
  };

  it('aria-valuemax equals the row window', () => {
    render(<OfferCard offer={baseOffer} onResolved={vi.fn()} />);
    const progress = screen.getByRole('progressbar');
    expect(progress.getAttribute('aria-valuemax')).toBe('90');
  });

  it('notes renders and customer_notes does not', () => {
    const offerWithBoth = {
      ...baseOffer,
      booking: {
        ...baseOffer.booking,
        notes: 'Real notes field',
        customer_notes: 'Ghost notes field',
      },
    };
    render(<OfferCard offer={offerWithBoth} onResolved={vi.fn()} />);
    expect(screen.getByText('Real notes field')).toBeDefined();
    expect(screen.queryByText('Ghost notes field')).toBeNull();
  });

  it('Accept precedes Decline in DOM order and both have w-full', () => {
    render(<OfferCard offer={baseOffer} onResolved={vi.fn()} />);
    const acceptBtn = screen.getByRole('button', { name: /accept job/i });
    const declineBtn = screen.getByRole('button', { name: /decline/i });

    // Document position check: acceptBtn precedes declineBtn
    const position = acceptBtn.compareDocumentPosition(declineBtn);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(acceptBtn.className).toContain('w-full');
    expect(declineBtn.className).toContain('w-full');
  });

  it('navigator.vibrate (stubbed) called once after 200 accept and once after 200 decline, not called on 409', async () => {
    // 1. 200 accept
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonRes(200, { result: 'accepted' })),
    );
    const onResolvedAccept = vi.fn();
    const onAccepted = vi.fn();
    const { unmount: unmount1 } = render(
      <OfferCard offer={baseOffer} onResolved={onResolvedAccept} onAccepted={onAccepted} />,
    );

    const acceptBtn = screen.getByRole('button', { name: /accept job/i });
    await act(async () => {
      fireEvent.click(acceptBtn);
    });
    await waitFor(() => expect(onResolvedAccept).toHaveBeenCalled());
    // An accept hands the booking id up so the dashboard can open the job.
    expect(onAccepted).toHaveBeenCalledWith('book-1');
    expect(vibrateMock).toHaveBeenCalledTimes(1);

    unmount1();
    vibrateMock.mockClear();

    // 2. 200 decline
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonRes(200, { result: 'declined' })),
    );
    const onResolvedDecline = vi.fn();
    const { unmount: unmount2 } = render(
      <OfferCard offer={baseOffer} onResolved={onResolvedDecline} />,
    );

    const declineBtn = screen.getByRole('button', { name: /decline/i });
    await act(async () => {
      fireEvent.click(declineBtn);
    });
    await waitFor(() => expect(onResolvedDecline).toHaveBeenCalled());
    expect(vibrateMock).toHaveBeenCalledTimes(1);

    unmount2();
    vibrateMock.mockClear();

    // 3. 409 error
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonRes(409, { error: 'provider_schedule_conflict' })),
    );
    const onResolved409 = vi.fn();
    render(<OfferCard offer={baseOffer} onResolved={onResolved409} />);

    const acceptBtn409 = screen.getByRole('button', { name: /accept job/i });
    await act(async () => {
      fireEvent.click(acceptBtn409);
    });
    await waitFor(() => {
      expect(screen.getByText('You already have a job booked around this time.')).toBeDefined();
    });
    expect(onResolved409).not.toHaveBeenCalled();
    expect(vibrateMock).not.toHaveBeenCalled();
  });
});
