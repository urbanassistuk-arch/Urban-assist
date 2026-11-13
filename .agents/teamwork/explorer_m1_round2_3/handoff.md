# Milestone 1 Round 2 Investigation: Firestore Status Stream Guard & Android Sync Script DEP0190

## Observation

### 1. Unshielded Firestore Status Stream in `job-detail-client.tsx`
Inspection of `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx` at lines 507-523 reveals the following Firestore listener implementation:

```tsx
        const { subscribeToBookingStatus } = await import(
          '@urban-assist/integrations/firebase/status-client'
        );
        unsubscribe = await subscribeToBookingStatus({
          bookingId: id,
          customToken: payload.token,
          participant: 'provider_id',
          onEvents(events) {
            const latest = events.at(-1);
            if (latest && active) {
              setBooking((current: Record<string, unknown> | null) => ({
                ...(current ?? {}),
                status: latest.status,
              }));
            }
          },
        });
```

By comparison, the Supabase Realtime channel in the same component at lines 453-469 implements an optimistic state guard:

```tsx
        (p) => {
          const next = p.new as any;
          if (!next || typeof next.status !== 'string') return;
          const target = pendingTargetRef.current;
          if (target && !isAtOrPastStatus(next.status, target)) {
            // Discard older incoming status from slow replication: retain local optimistic status and queued badge
            setBooking((cur: any) => ({ ...cur, ...next, status: cur.status, queued: true }));
            return;
          }
          // Server caught up or passed local target: clear target and mark unqueued
          pendingTargetRef.current = null;
          setBooking((cur: any) => ({ ...cur, ...next, queued: false }));
        },
```

In `job-detail-client.tsx:514-522`, `onEvents` directly applies `status: latest.status` without checking `pendingTargetRef.current` and without calling `isAtOrPastStatus`.

### 2. Adversarial Test in `tests/e2e-provider-apk/adversarial-milestone1.test.ts`
Inspection of lines 498-548 of `tests/e2e-provider-apk/adversarial-milestone1.test.ts` shows the audit test verifying this exact regression:

```ts
  it('3.2 - VULNERABILITY AUDIT: Firestore subscribeToBookingStatus onEvents unshielded status regression', () => {
    let bookingState: { status: string; queued: boolean } = {
      status: 'arrived', // Optimistic status
      queued: true,
    };
    const pendingTarget = 'arrived';

    function firestoreOnEventsUnshielded(events: { status: string }[]) {
      const latest = events.at(-1);
      if (latest) {
        bookingState = { ...bookingState, status: latest.status };
      }
    }

    firestoreOnEventsUnshielded([{ status: 'on_the_way' }]);
    const statusWasClobbered = bookingState.status === 'on_the_way';
    expect(statusWasClobbered).toBe(true);

    function firestoreOnEventsShielded(events: { status: string }[]) {
      const latest = events.at(-1);
      if (latest) {
        if (pendingTarget && !isAtOrPastStatus(latest.status, pendingTarget)) {
          return;
        }
        bookingState = { ...bookingState, status: latest.status, queued: false };
      }
    }

    bookingState = { status: 'arrived', queued: true };
    firestoreOnEventsShielded([{ status: 'on_the_way' }]);
    expect(bookingState.status).toBe('arrived');
  });
```

Running `pnpm vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts` succeeds with 9 passing tests in 8ms.

### 3. Node DEP0190 Deprecation Warning in `apps/provider/scripts/sync-android.mjs`
Inspection of `apps/provider/scripts/sync-android.mjs` lines 12-17 shows:

```javascript
const child = spawn('npx', ['cap', 'sync', 'android'], {
  cwd: providerRoot,
  env: { ...process.env, CAPACITOR_ENV: env },
  stdio: 'inherit',
  shell: true,
});
```

Executing `node apps/provider/scripts/sync-android.mjs` in PowerShell outputs:

```
[Capacitor Sync] Target Environment: CAPACITOR_ENV=development
(node:24732) [DEP0190] DeprecationWarning: Passing args to a child process with shell option true can lead to security vulnerabilities, as the arguments are not escaped, only concatenated.
(Use `node --trace-deprecation ...` to show where the warning was created)
[warn] The bundledWebRuntime configuration option has been deprecated. Can be safely deleted.
√ Copying web assets from public to android\app\src\main\assets\public in 380.92ms
...
[Capacitor Sync] Sync completed successfully.
```

Direct execution tests revealed:
1. Spawning with `shell: false` on Windows using batch names like `npx.cmd` (`spawn('npx.cmd', ['cap', 'sync', 'android'], { shell: false })`) fails immediately with `Error: spawn EINVAL` (code -4071, syscall: 'spawn') due to Node's CVE-2024-27980 security restriction on spawning batch scripts without a shell.
2. `execFileSync('npx.cmd', ['cap', 'sync', 'android'], { shell: false })` fails with `Error: spawnSync npx.cmd EINVAL`.
3. `execFileSync('npx.cmd', ['cap', 'sync', 'android'], { shell: true })` emits `[DEP0190] DeprecationWarning`.
4. Spawning a single command string with `shell: true` (`spawn('npx cap sync android', { cwd: providerRoot, shell: true, stdio: 'inherit' })`) exits with code 0 and emits zero deprecation warnings.
5. Resolving the JavaScript entry point of `@capacitor/cli` (`apps/provider/node_modules/@capacitor/cli/bin/capacitor`) and spawning it directly via `process.execPath` without a shell (`spawn(process.execPath, [capBin, 'sync', 'android'], { cwd: providerRoot, stdio: 'inherit' })`) exits with code 0, emits zero warnings, and completely bypasses batch files and shell execution.

## Logic Chain

### 1. Root Cause and Consequence of Unshielded Firestore Stream
In `job-detail-client.tsx`, when a provider performs a status swipe while offline or on a weak connection, the UI immediately applies the target status optimistically and sets `pendingTargetRef.current` to that target status (e.g. `'arrived'`), displaying the "Queued — sends when online" badge.
Supabase Realtime listens to PostgreSQL updates and explicitly tests whether incoming server statuses are behind `pendingTargetRef.current` using `isAtOrPastStatus`. If an incoming event is behind the target, it retains `cur.status` and `queued: true`.
However, `job-detail-client.tsx:514-522` connects to Firebase Firestore via `subscribeToBookingStatus`. When reconnecting or receiving an initial snapshot, Firestore emits the latest recorded status. In lines 517-520, `setBooking` blindly writes `status: latest.status`.
When a delayed or pre-swipe event arrives over Firestore, the UI immediately snaps backwards (e.g. from `'arrived'` back to `'on_the_way'`), clobbering the optimistic transition and violating the requirement in `ORIGINAL_REQUEST.md:22` that realtime status listeners must ignore incoming events older than pending local outbox entries.

### 2. Alignment with Supabase Realtime Guard
In `job-detail-client.tsx:514-522`, `isAtOrPastStatus` is already imported from `../../../../lib/outbox` at line 44, and `pendingTargetRef` is in component scope at line 321.
Guarding `onEvents` requires:
If `target && !isAtOrPastStatus(latest.status, target)`, retain `cur?.status` and ensure `queued: true`, returning without updating `pendingTargetRef`.
If server reaches or exceeds target, clear `pendingTargetRef.current = null` and set `queued: false` with `status: latest.status`.
This mirrors lines 459-468 and provides consistent dual-channel idempotency across both Supabase and Firestore streams.

### 3. Resolution of DEP0190 in `sync-android.mjs`
Node DEP0190 specifically deprecates passing an `args` array to `spawn` or `spawnSync` when `options.shell` is true. The vulnerability stems from array concatenation without shell escaping.
On Windows, setting `shell: false` when calling `npx` or `npx.cmd` fails with `EINVAL` because Node intentionally blocks direct execution of `.cmd` files.
Therefore, two clean, cross-platform mechanisms resolve this:
Solution A passes the command as a single string to `spawn`: `spawn('npx cap sync android', { cwd: providerRoot, env: { ...process.env, CAPACITOR_ENV: env }, stdio: 'inherit', shell: true })`. Because no `args` array is passed, Node does not trigger DEP0190, and the command runs through the native shell (`cmd.exe` on Windows, `/bin/sh` on Unix).
Solution B resolves `@capacitor/cli/bin/capacitor` through Node's module resolution from `apps/provider/package.json` and invokes it via `process.execPath` (the running Node executable) with `shell: false`. This avoids shells entirely, eliminates command injection attack surfaces, avoids batch file security traps, and ensures that the project's exact installed Capacitor version runs deterministically.

## Caveats

1. The customer application (`apps/customer/app/(dashboard)/bookings/[id]/booking-detail.tsx:202-210`) also connects to `subscribeToBookingStatus`, but customers do not execute provider outbox status transitions (such as arrival or start codes) and do not maintain an optimistic `pendingTargetRef`.
2. In `apps/provider/scripts/build-apk.mjs:204`, a generic helper `runCommand(command, args, cwd, env)` uses `spawn(command, args, { shell: true })`. While out of scope for the sync command objective, the same pattern of passing command strings or invoking Node directly can be applied there if DEP0190 is to be eliminated repo-wide.
3. In `tests/e2e-provider-apk/adversarial-milestone1.test.ts:498-548`, the test audits the vulnerability using self-contained inline closures rather than mounting `job-detail-client.tsx`. Updating `job-detail-client.tsx` fixes the real application code without failing `adversarial-milestone1.test.ts`. An additional test in `apps/provider/lib/job-detail.test.tsx` can mock `subscribeToBookingStatus` to fire stale events and verify component-level immunity.

## Conclusion

1. For `apps/provider/app/(app)/jobs/[id]/job-detail-client.tsx:514-522`:
Replace lines 514-522:

```tsx
          onEvents(events) {
            const latest = events.at(-1);
            if (!latest || !active || typeof latest.status !== 'string') return;
            const target = pendingTargetRef.current;
            if (target && !isAtOrPastStatus(latest.status, target)) {
              // Discard older incoming status from slow replication: retain local optimistic status and queued badge
              setBooking((cur: any) => ({
                ...(cur ?? {}),
                status: cur?.status,
                queued: true,
              }));
              return;
            }
            // Server caught up or passed local target: clear target and mark unqueued
            pendingTargetRef.current = null;
            setBooking((current: any) => ({
              ...(current ?? {}),
              status: latest.status,
              queued: false,
            }));
          },
```

2. For `apps/provider/scripts/sync-android.mjs:12-17`:
Recommended minimal fix (Solution A):
Change:
```javascript
const child = spawn('npx', ['cap', 'sync', 'android'], {
  cwd: providerRoot,
  env: { ...process.env, CAPACITOR_ENV: env },
  stdio: 'inherit',
  shell: true,
});
```
To:
```javascript
const child = spawn('npx cap sync android', {
  cwd: providerRoot,
  env: { ...process.env, CAPACITOR_ENV: env },
  stdio: 'inherit',
  shell: true,
});
```
Or architectural zero-shell fix (Solution B):
```javascript
import { createRequire } from 'node:module';

const require = createRequire(path.join(providerRoot, 'package.json'));
const capBin = require.resolve('@capacitor/cli/bin/capacitor');

const child = spawn(process.execPath, [capBin, 'sync', 'android'], {
  cwd: providerRoot,
  env: { ...process.env, CAPACITOR_ENV: env },
  stdio: 'inherit',
});
```

## Verification Method

1. Verify Android sync script:
Run `node apps/provider/scripts/sync-android.mjs`
Success criteria: Sync completes with exit code 0 and stdout contains no `[DEP0190] DeprecationWarning`.

2. Verify Milestone 1 adversarial suite:
Run `pnpm vitest run --config tests/e2e-provider-apk/vitest.config.mts tests/e2e-provider-apk/adversarial-milestone1.test.ts`
Success criteria: All 9 test cases pass.

3. Verify provider job detail unit tests:
Run `pnpm vitest run apps/provider/lib/job-detail.test.tsx`
Success criteria: All 9 test cases pass.

4. Verify TypeScript type-checking:
Run `pnpm --filter @urban-assist/provider typecheck`
Success criteria: Zero TypeScript diagnostics.
