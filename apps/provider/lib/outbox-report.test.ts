import { describe, expect, it, vi } from 'vitest';

const captureMessage = vi.fn();
const addBreadcrumb = vi.fn();
vi.mock('@sentry/nextjs', () => ({ captureMessage, addBreadcrumb }));

const { reportReplay, SLOW_SYNC_REPORT_MS } = await import('../components/outbox-replayer');
const { createOutbox, memoryStore } = await import('./outbox');

const base = { applied: [], needsAttention: [], authRequired: false, halted: false, retryAt: null, maxAppliedAgeMs: 0, duplicates: 0 };

describe('replay telemetry (no ids, no PII)', () => {
  it('reports a stopped update with only its error code', () => {
    captureMessage.mockClear();
    reportReplay({ ...base, needsAttention: [{ booking_id: 'b-secret', entry_id: 'e-secret', error: 'invalid_start_code' }] });
    expect(captureMessage).toHaveBeenCalledWith('provider_outbox_needs_attention', {
      level: 'warning',
      tags: { outbox_error: 'invalid_start_code' },
    });
    expect(JSON.stringify(captureMessage.mock.calls)).not.toContain('secret');
  });

  it('flags an update that waited over an hour on the device', () => {
    captureMessage.mockClear();
    reportReplay({ ...base, applied: ['b1'], maxAppliedAgeMs: SLOW_SYNC_REPORT_MS + 1 });
    expect(captureMessage).toHaveBeenCalledWith('provider_outbox_slow_sync', expect.objectContaining({ level: 'info' }));
    expect(addBreadcrumb).toHaveBeenCalled();
  });

  it('the outbox measures wait time and lost-response duplicates', async () => {
    const box = createOutbox(memoryStore());
    const created = new Date(Date.now() - 90 * 60_000).toISOString();
    await box.enqueue({ id: 'a', kind: 'cash', booking_id: 'b1', occurred_at: created, created_at: created });
    const report = await box.replay(async () => 'duplicate');
    expect(report.duplicates).toBe(1);
    expect(report.maxAppliedAgeMs).toBeGreaterThanOrEqual(90 * 60_000 - 1000);
  });
});
