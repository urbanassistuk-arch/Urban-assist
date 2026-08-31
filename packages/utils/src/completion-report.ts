/**
 * `bookings.completion_report` is a JSON *string*, not a JSON column, so every
 * consumer has to parse it. The obvious `typeof v === 'string' ? v : v?.notes`
 * shortcut is wrong in the worst place: the string branch always wins, and the
 * provider invoice printed `{"notes":"…","storage_path":"…jpg"}` verbatim on a
 * money document.
 */
export type CompletionReport = {
  notes: string;
  storage_path: string | null;
};

export function parseCompletionReport(value: unknown): CompletionReport | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = JSON.parse(value) as Partial<CompletionReport>;
    if (typeof parsed.notes !== 'string') return null;
    // `!= null` deliberately, not `!== null`: the completion route always writes
    // the key, but an absent one should degrade to "no photo" rather than throw
    // the notes away too. A wrong *type* is still a reject.
    if (parsed.storage_path != null && typeof parsed.storage_path !== 'string') return null;
    return { notes: parsed.notes, storage_path: parsed.storage_path ?? null };
  } catch {
    return null;
  }
}
