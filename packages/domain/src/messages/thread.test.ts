import { describe, expect, it } from 'vitest';
import { mergeMessages, shouldShowThreadSkeleton, type DisplayMessage } from './thread';

const msg = (id: string, created_at: string, content = id): DisplayMessage => ({
  id,
  booking_id: 'b1',
  sender_id: 'u1',
  content,
  created_at,
});

describe('mergeMessages', () => {
  it('returns the incoming set when there is no current history', () => {
    const incoming = [msg('m1', '2026-08-01T10:00:00Z'), msg('m2', '2026-08-01T10:01:00Z')];
    expect(mergeMessages([], incoming)).toEqual(incoming);
  });

  it('keeps the current set when nothing new arrives', () => {
    const current = [msg('m1', '2026-08-01T10:00:00Z')];
    expect(mergeMessages(current, [])).toEqual(current);
  });

  it('dedupes by id, preferring the incoming copy on collision', () => {
    // The incoming snapshot is fresher — the realtime INSERT path and the
    // Firebase snapshot can deliver the same id twice, and the latter must win.
    const current = [msg('m1', '2026-08-01T10:00:00Z', 'older text')];
    const incoming = [msg('m1', '2026-08-01T10:00:00Z', 'fresher text')];
    const merged = mergeMessages(current, incoming);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.content).toBe('fresher text');
  });

  it('sorts the union by created_at ascending', () => {
    const current = [msg('m1', '2026-08-01T10:00:00Z'), msg('m3', '2026-08-01T10:02:00Z')];
    const incoming = [msg('m2', '2026-08-01T10:01:00Z'), msg('m0', '2026-08-01T09:59:00Z')];
    expect(mergeMessages(current, incoming).map((m) => m.id)).toEqual(['m0', 'm1', 'm2', 'm3']);
  });

  it('interleaves a realtime insert into existing history', () => {
    const current = [msg('a', '2026-08-01T10:00:00Z')];
    const fresh = [msg('b', '2026-08-01T10:00:30Z')];
    expect(mergeMessages(current, fresh).map((m) => m.id)).toEqual(['a', 'b']);
  });

  it('survives the same message arriving in both lists', () => {
    const current = [msg('a', '2026-08-01T10:00:00Z')];
    const incoming = [msg('a', '2026-08-01T10:00:00Z'), msg('b', '2026-08-01T10:01:00Z')];
    expect(mergeMessages(current, incoming)).toHaveLength(2);
  });
});

describe('shouldShowThreadSkeleton', () => {
  it('shows the skeleton only while pending and nothing has arrived', () => {
    expect(shouldShowThreadSkeleton(true, [])).toBe(true);
  });

  it('never skeletonizes messages that are already loaded', () => {
    // Selecting a thread whose history is already in state must not flash a
    // skeleton over real content while the realtime sync reconnects.
    expect(shouldShowThreadSkeleton(true, [msg('m1', '2026-08-01T10:00:00Z')])).toBe(false);
  });

  it('leaves the empty state alone once the fetch resolves with no messages', () => {
    expect(shouldShowThreadSkeleton(false, [])).toBe(false);
  });

  it('resolves to content once the fetch is done', () => {
    expect(shouldShowThreadSkeleton(false, [msg('m1', '2026-08-01T10:00:00Z')])).toBe(false);
  });
});
