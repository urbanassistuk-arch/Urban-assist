import { describe, expect, it, vi } from 'vitest';
import { createOutbox, memoryStore, type OutboxEntry, type SendResult } from './outbox';

function status(id: string, booking_id: string, s: OutboxEntry['kind'] extends never ? never : 'on_the_way' | 'arrived'): OutboxEntry {
  return {
    id,
    kind: 'status',
    booking_id,
    status: s,
    occurred_at: '2026-09-09T10:00:00.000Z',
    created_at: '2026-09-09T10:00:00.000Z',
  };
}

describe('outbox replay', () => {
  it('sends FIFO per booking and removes applied entries', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'on_the_way'), status('a2', 'A', 'arrived')]));
    const seen: string[] = [];
    const report = await box.replay(async (e) => {
      seen.push(e.id);
      return 'applied';
    });
    expect(seen).toEqual(['a1', 'a2']);
    expect(report.applied).toEqual(['A']);
    expect(await box.list()).toEqual([]);
  });

  it('halts on a network failure and keeps every entry', async () => {
    const box = createOutbox(
      memoryStore([status('a1', 'A', 'on_the_way'), status('a2', 'A', 'arrived'), status('b1', 'B', 'on_the_way')]),
    );
    const send = vi.fn<(e: OutboxEntry) => Promise<SendResult>>(async () => ({ kind: 'network' }));
    const report = await box.replay(send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(report.halted).toBe(true);
    expect((await box.list()).map((e) => e.id)).toEqual(['a1', 'a2', 'b1']);
  });

  it('drops a rejected entry and its successors for that booking only', async () => {
    const box = createOutbox(
      memoryStore([status('a1', 'A', 'on_the_way'), status('a2', 'A', 'arrived'), status('b1', 'B', 'on_the_way')]),
    );
    const report = await box.replay(async (e) =>
      e.id === 'a1' ? { kind: 'rejected', error: 'invalid_status_transition' } : 'applied',
    );
    expect(report.rejected).toEqual([{ booking_id: 'A', error: 'invalid_status_transition' }]);
    expect(report.applied).toEqual(['B']);
    expect(await box.list()).toEqual([]);
  });

  it('treats duplicate as applied', async () => {
    const box = createOutbox(memoryStore([status('a1', 'A', 'on_the_way')]));
    const report = await box.replay(async () => 'duplicate');
    expect(report.applied).toEqual(['A']);
    expect(await box.list()).toEqual([]);
  });

  it('enqueue appends and remove deletes by id', async () => {
    const box = createOutbox(memoryStore());
    await box.enqueue(status('a1', 'A', 'on_the_way'));
    await box.enqueue(status('a2', 'A', 'arrived'));
    expect((await box.list()).map((e) => e.id)).toEqual(['a1', 'a2']);
    await box.remove('a1');
    expect((await box.list()).map((e) => e.id)).toEqual(['a2']);
  });
});
