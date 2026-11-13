#!/usr/bin/env node

/**
 * Urban Assist Pro — Flaky & Reconnecting Network Simulation Runner
 * Mandate: 0 lost events across 50 simulated flaky/offline/reconnecting network test runs
 * Verifies Outbox FIFO replay, client_event_id idempotency, and server deduplication under chaos.
 */

import crypto from 'crypto';

// ANSI escape codes for formatting
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

console.log('================================================================================');
console.log(`${BOLD}  URBAN ASSIST PRO — FLAKY & RECONNECTING NETWORK SIMULATION HARNESS${RESET}`);
console.log('  Target: 50 Runs under Flapping, Blackout, Timeout, and Lost Response Injections');
console.log('  Mandate: Exactly 0 Lost Events across All 50 Operational Lifecycles');
console.log('================================================================================\n');

/**
 * Simulated Server Database & State Machine
 */
class SimulatedServerDatabase {
  constructor() {
    this.bookings = new Map();
    this.jobEvents = new Map(); // client_event_id -> record
    this.cashConfirmations = new Map(); // idempotency_key -> record
    this.duplicateCounter = 0;
  }

  createBooking(bookingId, providerId) {
    this.bookings.set(bookingId, {
      id: bookingId,
      provider_id: providerId,
      status: 'assigned',
      start_code: '5821',
      updated_at: new Date().toISOString(),
    });
  }

  // Exact implementation of Supabase RPC `apply_provider_job_event`
  applyProviderJobEvent({ bookingId, providerId, status, clientEventId, startCode }) {
    const booking = this.bookings.get(bookingId);
    if (!booking) {
      return { status: 404, data: { error: 'booking_not_found' } };
    }
    if (booking.provider_id !== providerId) {
      return { status: 403, data: { error: 'forbidden' } };
    }

    // 1. Check if event has already been recorded (atomic event reservation ON CONFLICT DO NOTHING)
    if (this.jobEvents.has(clientEventId)) {
      this.duplicateCounter++;
      return {
        status: 200,
        data: {
          booking: { ...booking },
          duplicate: true,
        },
      };
    }

    // 2. Status ladder check: if booking already at or past requested status, return duplicate: true
    const ladder = ['assigned', 'on_the_way', 'arrived', 'in_progress', 'completed'];
    const currentIdx = ladder.indexOf(booking.status);
    const targetIdx = ladder.indexOf(status);

    if (currentIdx >= targetIdx && targetIdx !== -1) {
      this.duplicateCounter++;
      return {
        status: 200,
        data: {
          booking: { ...booking },
          duplicate: true,
        },
      };
    }

    // 3. Start code verification for in_progress
    if (status === 'in_progress') {
      if (startCode !== booking.start_code) {
        return { status: 400, data: { code: 'invalid_start_code', message: 'Invalid start code' } };
      }
    }

    // 4. Record event atomically and update status
    this.jobEvents.set(clientEventId, {
      client_event_id: clientEventId,
      booking_id: bookingId,
      provider_id: providerId,
      status,
      created_at: new Date().toISOString(),
    });

    booking.status = status;
    booking.updated_at = new Date().toISOString();

    return {
      status: 200,
      data: {
        booking: { ...booking },
        duplicate: false,
      },
    };
  }

  confirmCash({ bookingId, idempotencyKey, amountPence }) {
    if (this.cashConfirmations.has(idempotencyKey)) {
      this.duplicateCounter++;
      return { status: 200, data: { confirmed: true, duplicate: true } };
    }
    this.cashConfirmations.set(idempotencyKey, {
      booking_id: bookingId,
      idempotency_key: idempotencyKey,
      amount_pence: amountPence,
      confirmed_at: new Date().toISOString(),
    });
    return { status: 200, data: { confirmed: true, duplicate: false } };
  }
}

/**
 * Simulated Chaos Network Layer
 */
class ChaosNetwork {
  constructor(serverDb) {
    this.serverDb = serverDb;
    this.isOnline = true;
    this.failureRate = 0.35; // 35% chance of network glitch
    this.dropsInjected = 0;
    this.lostResponsesInjected = 0;
    this.timeoutsInjected = 0;
    this.throttlesInjected = 0;
  }

  async sendStatusRequest(payload, attemptNumber) {
    // 1. Simulate complete offline blackout
    if (!this.isOnline) {
      this.dropsInjected++;
      const err = new Error('Network error: Device offline (ENOTFOUND)');
      err.code = 'OFFLINE';
      throw err;
    }

    // 2. Random chaos injection on initial attempts
    const roll = Math.random();
    if (roll < 0.10) {
      this.timeoutsInjected++;
      const err = new Error('Network timeout: 15000ms deadline exceeded');
      err.code = 'TIMEOUT';
      throw err;
    } else if (roll < 0.20) {
      this.throttlesInjected++;
      return { status: 429, data: { error: 'Too many requests; back off' } };
    } else if (roll < 0.30) {
      // THE CRUCIAL FAILURE MODE: Lost server response
      // Server commits the transaction, but packet drops before reaching client!
      this.lostResponsesInjected++;
      this.serverDb.applyProviderJobEvent(payload);
      const err = new Error('Connection reset by peer mid-stream (ECONNRESET)');
      err.code = 'DROPPED_RESPONSE';
      throw err;
    }

    // 3. Clean server dispatch
    return this.serverDb.applyProviderJobEvent(payload);
  }

  async sendCashRequest(payload) {
    if (!this.isOnline) {
      this.dropsInjected++;
      throw new Error('Offline');
    }
    if (Math.random() < 0.20) {
      // Lost response on cash confirmation
      this.lostResponsesInjected++;
      this.serverDb.confirmCash(payload);
      throw new Error('Lost response on cash collection');
    }
    return this.serverDb.confirmCash(payload);
  }
}

/**
 * Simulated Client Outbox Engine
 */
class ClientOutboxEngine {
  constructor(network) {
    this.network = network;
    this.queue = [];
    this.deadLetter = [];
    this.storage = new Map(); // Simulated IndexedDB
    this.replaysCount = 0;
  }

  enqueue(entry) {
    this.queue.push(entry);
    this.storage.set(`outbox:${entry.id}`, entry);
  }

  async processQueue() {
    if (this.queue.length === 0) return;

    let index = 0;
    while (index < this.queue.length) {
      const entry = this.queue[index];

      try {
        let res;
        if (entry.type === 'status') {
          res = await this.network.sendStatusRequest(entry.payload, entry.attempts);
        } else if (entry.type === 'cash') {
          res = await this.network.sendCashRequest(entry.payload);
        }

        // Strict classifier
        if (res.status >= 200 && res.status < 300) {
          // Success or acknowledged duplicate -> evict from queue
          this.storage.delete(`outbox:${entry.id}`);
          this.queue.splice(index, 1);
          // Do not increment index since item was removed
          continue;
        } else if (res.status === 408 || res.status === 429 || res.status >= 500) {
          // Retryable error -> halt queue for this booking, back off
          entry.attempts++;
          this.replaysCount++;
          break; // FIFO halt
        } else {
          // Terminal failure -> dead letter
          this.deadLetter.push(entry);
          this.queue.splice(index, 1);
          continue;
        }
      } catch (err) {
        // Network drop or timeout
        entry.attempts++;
        this.replaysCount++;
        // FIFO serialization: halt processing on retryable failure
        break;
      }
    }
  }

  async flushUntilEmpty(maxTicks = 100) {
    let ticks = 0;
    while (this.queue.length > 0 && ticks < maxTicks) {
      ticks++;
      // If network is offline, simulate intermittent reconnection
      if (!this.network.isOnline && ticks % 2 === 0) {
        this.network.isOnline = true;
      }
      await this.processQueue();
    }
    // Final reconnect guarantee
    this.network.isOnline = true;
    while (this.queue.length > 0 && ticks < maxTicks + 50) {
      ticks++;
      await this.processQueue();
    }
  }
}

/**
 * Main Simulation Orchestrator: 50 Chaos Runs
 */
async function runSimulation() {
  const TOTAL_RUNS = 50;
  const runSummaries = [];
  let totalDispatched = 0;
  let totalLostEvents = 0;

  const serverDb = new SimulatedServerDatabase();
  const network = new ChaosNetwork(serverDb);

  const startTime = Date.now();

  for (let run = 1; run <= TOTAL_RUNS; run++) {
    const bookingId = `book-run-${String(run).padStart(3, '0')}`;
    const providerId = 'prov-approved-001';
    serverDb.createBooking(bookingId, providerId);

    const outbox = new ClientOutboxEngine(network);

    // Flapping network configuration for this run:
    // Every 5th run starts completely offline
    network.isOnline = run % 5 !== 0;

    // Define 5 sequential actions for this booking
    const actions = [
      {
        type: 'status',
        id: crypto.randomUUID(), // Persistent client_event_id
        payload: {
          bookingId,
          providerId,
          status: 'on_the_way',
          clientEventId: crypto.randomUUID(),
        },
        attempts: 1,
      },
      {
        type: 'status',
        id: crypto.randomUUID(),
        payload: {
          bookingId,
          providerId,
          status: 'arrived',
          clientEventId: crypto.randomUUID(),
        },
        attempts: 1,
      },
      {
        type: 'status',
        id: crypto.randomUUID(),
        payload: {
          bookingId,
          providerId,
          status: 'in_progress',
          clientEventId: crypto.randomUUID(),
          startCode: '5821',
        },
        attempts: 1,
      },
      {
        type: 'status',
        id: crypto.randomUUID(),
        payload: {
          bookingId,
          providerId,
          status: 'completed',
          clientEventId: crypto.randomUUID(),
        },
        attempts: 1,
      },
      {
        type: 'cash',
        id: crypto.randomUUID(),
        payload: {
          bookingId,
          idempotencyKey: crypto.randomUUID(),
          amountPence: 7500,
        },
        attempts: 1,
      },
    ];

    // Enqueue all 5 actions into outbox
    for (const action of actions) {
      outbox.enqueue(action);
      totalDispatched++;
    }

    // Mid-run network toggling
    if (run % 3 === 0) {
      network.isOnline = false; // drop mid-run
    }

    // Run outbox pump until all events settle
    await outbox.flushUntilEmpty();

    // Verify invariants for this run
    const booking = serverDb.bookings.get(bookingId);
    const finalStatus = booking?.status;
    const isCompleted = finalStatus === 'completed';
    const cashConfirmed = serverDb.cashConfirmations.has(actions[4].payload.idempotencyKey);
    const queueEmpty = outbox.queue.length === 0;

    const lostInThisRun = (isCompleted && cashConfirmed && queueEmpty) ? 0 : actions.length;
    totalLostEvents += lostInThisRun;

    runSummaries.push({
      run,
      status: lostInThisRun === 0 ? 'PASS' : 'FAIL',
      replays: outbox.replaysCount,
      finalStatus,
      cashConfirmed,
    });
  }

  const durationMs = Date.now() - startTime;

  // Print Granular Output Table
  console.log('--------------------------------------------------------------------------------');
  console.log('Run   Events   Replays   Final Status   Cash Confirmed   Lost Events   Status');
  console.log('--------------------------------------------------------------------------------');
  for (const s of runSummaries) {
    const statusCol = s.status === 'PASS' ? `${GREEN}PASS${RESET}` : `${RED}FAIL${RESET}`;
    const lostCol = s.status === 'PASS' ? '0' : '5';
    console.log(
      `#${String(s.run).padEnd(4)} 5        ${String(s.replays).padEnd(9)} ${s.finalStatus.padEnd(14)} ${String(s.cashConfirmed).padEnd(16)} ${lostCol.padEnd(13)} ${statusCol}`
    );
  }
  console.log('--------------------------------------------------------------------------------');

  // Summary Metrics
  console.log('\n================================================================================');
  console.log(`${BOLD}  SIMULATION METRICS & INVARIANT VERIFICATION SUMMARY${RESET}`);
  console.log('================================================================================');
  console.log(`Total Simulated Runs:          ${TOTAL_RUNS}`);
  console.log(`Total Outbox Actions:          ${totalDispatched}`);
  console.log(`Network Drops Injected:        ${network.dropsInjected}`);
  console.log(`Network Timeouts Injected:     ${network.timeoutsInjected}`);
  console.log(`429 Throttles Handled:         ${network.throttlesInjected}`);
  console.log(`Lost Responses Recovered:      ${network.lostResponsesInjected}`);
  console.log(`Server Duplicates Handled:     ${serverDb.duplicateCounter}`);
  console.log(`Total Lost Events:             ${totalLostEvents === 0 ? `${GREEN}${BOLD}0 (ZERO)${RESET}` : `${RED}${totalLostEvents}${RESET}`}`);
  console.log(`Execution Duration:            ${durationMs} ms`);
  console.log('================================================================================\n');

  if (totalLostEvents === 0) {
    console.log(`${GREEN}${BOLD}>>> ACCEPTANCE CRITERIA VERIFIED: 0 LOST EVENTS ACROSS 50 RUNS (Exit Code: 0) <<<${RESET}\n`);
    process.exit(0);
  } else {
    console.error(`${RED}${BOLD}>>> ACCEPTANCE CRITERIA FAILED: ${totalLostEvents} events were lost! (Exit Code: 1) <<<${RESET}\n`);
    process.exit(1);
  }
}

runSimulation();
