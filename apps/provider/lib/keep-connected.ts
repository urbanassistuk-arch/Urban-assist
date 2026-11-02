/**
 * Keep a Firestore listener alive. The SDK rides out network blips itself, but
 * a failed token fetch or a terminated listener (expired auth, permission
 * error) used to end realtime for the rest of the visit. Retries with backoff
 * (5s doubling, 60s cap); returns a stop function for effect cleanup.
 */
export function keepConnected(
  label: string,
  connect: (drop: (error?: unknown) => void) => Promise<(() => void) | undefined>,
): () => void {
  let stopped = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe: (() => void) | undefined;
  const drop = (error?: unknown) => {
    if (stopped) return;
    if (error) console.warn(label, error);
    unsubscribe?.();
    unsubscribe = undefined;
    clearTimeout(timer);
    timer = setTimeout(run, Math.min(60_000, 5_000 * 2 ** attempt++));
  };
  const run = async () => {
    if (stopped) return;
    try {
      const next = await connect(drop);
      if (stopped) return next?.();
      if (!next) return drop();
      unsubscribe = next;
      attempt = 0;
    } catch (error) {
      drop(error);
    }
  };
  void run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsubscribe?.();
  };
}
