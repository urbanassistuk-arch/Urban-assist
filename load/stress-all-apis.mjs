#!/usr/bin/env node
/**
 * Complete API route breakpoint/stress test harness across customer (:3000),
 * provider (:3001), and admin (:3002).
 *
 * Safety-first execution order:
 *   1. Extract all forbidden external/prod hosts from apps/.env*
 *   2. Assert every target app origin & Supabase origin via load/target-guard.mjs BEFORE sockets open
 *   3. Verify 100% route parity between load/api-manifest.json and apps/{customer,provider,admin}/app/api
 *   4. Print the full API inventory table before running any load
 *   5. Run --dry-run (concurrency=1 verification) or step-ramp stress test with breakpoint detection
 *   6. Always clean up synthetic fixtures and stop managed servers in finally
 */

import autocannon from 'autocannon';
import { createHmac, randomUUID } from 'node:crypto';
import { spawn, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { assertLoadTarget } from './target-guard.mjs';
import {
  bootstrapFixtures,
  cleanupFixtures,
  LOCAL_SUPABASE_ANON_KEY,
  LOCAL_SUPABASE_SERVICE_ROLE_KEY,
  PNG_1X1,
  totpCode,
} from './bootstrap-fixtures.mjs';

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUTOCANNON_VERSION = require(path.join(REPO_ROOT, 'node_modules/autocannon/package.json')).version;
const Stripe = require(path.join(REPO_ROOT, 'apps/customer/node_modules/stripe'));

const DEFAULT_STEPS = [10, 25, 50, 100, 200, 350, 500, 750, 1000];
const DEFAULT_PORTS = { customer: 3000, provider: 3001, admin: 3002 };
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const LOCAL_SECRETS = {
  cronSecret: process.env.LOAD_CRON_SECRET || 'load-test-cron-secret-local-only',
  revalidateSecret: process.env.LOAD_REVALIDATE_SECRET || 'load-test-revalidate-secret-local-only',
  stripeWebhookSecret: process.env.LOAD_STRIPE_WEBHOOK_SECRET || 'whsec_load_test_local_secret_only',
  twilioAuthToken: process.env.LOAD_TWILIO_AUTH_TOKEN || 'load-test-twilio-auth-token-only',
  callBridgeNumber: process.env.LOAD_CALL_BRIDGE_NUMBER || '+447700900999',
};

function parseArgs(argv) {
  const get = (name, fallback = null) => {
    const idx = argv.indexOf(`--${name}`);
    return idx !== -1 && idx + 1 < argv.length ? argv[idx + 1] : fallback;
  };
  const has = (name) => argv.includes(`--${name}`);

  const app = get('app', 'all');
  if (!['customer', 'provider', 'admin', 'all'].includes(app)) {
    throw new Error(`Invalid --app "${app}". Expected customer|provider|admin|all.`);
  }

  const stepsRaw = get('steps', null);
  const steps = stepsRaw
    ? stepsRaw
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
    : DEFAULT_STEPS;
  if (!steps.length) {
    throw new Error('Invalid --steps: provide positive comma-separated integers.');
  }

  const stepDuration = Number(get('step-duration', 15));
  const cooldown = Number(get('cooldown', 5));
  const today = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve(
    REPO_ROOT,
    get('out-dir', path.join('docs', 'perf', `${today}-stress-all-apis`)),
  );

  return {
    app,
    only: get('only', null),
    readsOnly: has('reads-only'),
    dryRun: has('dry-run'),
    verifyOnly: has('verify-only'),
    manageServers: has('manage-servers'),
    build: has('build'),
    resume: has('resume'),
    steps,
    stepDuration,
    cooldown,
    outDir,
  };
}

/** Collect every external/prod URL hostname across all app env files to prevent accidental hits. */
function collectExtraForbiddenHosts() {
  const hosts = new Set();
  for (const app of ['customer', 'provider', 'admin']) {
    for (const file of ['.env', '.env.local', '.env.production']) {
      const full = path.join(REPO_ROOT, 'apps', app, file);
      if (!existsSync(full)) continue;
      const raw = readFileSync(full, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq === -1) continue;
        const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
        if (!/^https?:\/\//i.test(val)) continue;
        try {
          const host = new URL(val).hostname.toLowerCase();
          if (!LOCAL_HOSTS.has(host)) hosts.add(host);
        } catch {
          /* ignore non-url value */
        }
      }
    }
  }
  return Array.from(hosts);
}

function resolveAppOrigins(env = process.env) {
  const origins = {
    customer:
      env.LOAD_TARGET_ORIGIN_CUSTOMER ||
      env.LOAD_TARGET_ORIGIN ||
      `http://127.0.0.1:${DEFAULT_PORTS.customer}`,
    provider: env.LOAD_TARGET_ORIGIN_PROVIDER || `http://127.0.0.1:${DEFAULT_PORTS.provider}`,
    admin: env.LOAD_TARGET_ORIGIN_ADMIN || `http://127.0.0.1:${DEFAULT_PORTS.admin}`,
  };
  const extraForbiddenHosts = collectExtraForbiddenHosts();
  const validated = {};
  for (const [app, raw] of Object.entries(origins)) {
    validated[app] = assertLoadTarget(raw, { extraForbiddenHosts, env });
  }
  const supabaseTarget = assertLoadTarget(env.LOAD_SUPABASE_URL || 'http://127.0.0.1:54341', {
    extraForbiddenHosts,
    env,
  });
  return { targets: validated, supabaseTarget };
}

/** Scan Next.js App Router files on disk and assert 100% parity with load/api-manifest.json. */
function loadAndVerifyManifest() {
  const manifestPath = path.join(REPO_ROOT, 'load', 'api-manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const diskEndpoints = [];
  for (const app of ['customer', 'provider', 'admin']) {
    const apiRoot = path.join(REPO_ROOT, 'apps', app, 'app', 'api');
    const walk = (dir) => {
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          walk(full);
        } else if (ent.name === 'route.ts') {
          const rel = `/api${full.slice(apiRoot.length, -'/route.ts'.length).replace(/\\/g, '/')}`;
          const src = readFileSync(full, 'utf8');
          for (const method of HTTP_METHODS) {
            const re = new RegExp(`export\\s+(?:async\\s+)?(?:function|const)\\s+${method}\\b`);
            if (re.test(src)) {
              diskEndpoints.push(`${app} ${method} ${rel}`);
            }
          }
        }
      }
    };
    walk(apiRoot);
  }

  const manifestKeys = manifest.routes.map((r) => `${r.app} ${r.method} ${r.templatePath}`);
  const missing = diskEndpoints.filter((k) => !manifestKeys.includes(k));
  const extra = manifestKeys.filter((k) => !diskEndpoints.includes(k));
  const dupes = manifestKeys.filter((k, i) => manifestKeys.indexOf(k) !== i);

  if (missing.length || extra.length || dupes.length) {
    throw new Error(
      `Manifest mismatch vs disk: missing=[${missing.join(', ')}], extra=[${extra.join(', ')}], dupes=[${dupes.join(', ')}]`,
    );
  }
  return manifest;
}

function printInventoryTable(routes) {
  console.log('\n=== PHASE 1: COMPLETE API ROUTE INVENTORY (' + routes.length + ' endpoints) ===');
  const header =
    '#'.padStart(3) +
    ' | ' +
    'App'.padEnd(8) +
    ' | ' +
    'Method'.padEnd(6) +
    ' | ' +
    'Path'.padEnd(56) +
    ' | ' +
    'Auth'.padEnd(10) +
    ' | ' +
    'Category'.padEnd(8) +
    ' | ' +
    'Status';
  console.log(header);
  console.log('-'.repeat(header.length + 12));
  routes.forEach((r, i) => {
    const mode = r.skipReason
      ? `SKIP (${r.skipReason.slice(0, 42)}...)`
      : `expect ${r.expectedSuccessStatus}${r.singleShot ? ' [1-shot]' : ''}`;
    console.log(
      String(i + 1).padStart(3) +
        ' | ' +
        r.app.padEnd(8) +
        ' | ' +
        r.method.padEnd(6) +
        ' | ' +
        r.path.padEnd(56) +
        ' | ' +
        r.authRole.padEnd(10) +
        ' | ' +
        r.category.padEnd(8) +
        ' | ' +
        mode,
    );
  });
  console.log('');
}

function sanitizedNextEnv(app, origin, supabaseUrl) {
  return {
    ...process.env,
    NODE_ENV: 'production',
    NODE_OPTIONS: '--max-old-space-size=6144',
    NEXT_TELEMETRY_DISABLED: '1',
    PORT: String(new URL(origin).port || DEFAULT_PORTS[app]),
    HOSTNAME: '127.0.0.1',
    NEXT_PUBLIC_APP_ID: app,
    NEXT_PUBLIC_ENV: 'local',
    NEXT_PUBLIC_SITE_URL: origin,
    NEXT_PUBLIC_CUSTOMER_APP_URL: `http://127.0.0.1:${DEFAULT_PORTS.customer}`,
    NEXT_PUBLIC_PROVIDER_APP_URL: `http://127.0.0.1:${DEFAULT_PORTS.provider}`,
    NEXT_PUBLIC_ADMIN_APP_URL: `http://127.0.0.1:${DEFAULT_PORTS.admin}`,
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.LOAD_SUPABASE_ANON_KEY || LOCAL_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY:
      process.env.LOAD_SUPABASE_SERVICE_ROLE_KEY || LOCAL_SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_DB_PASSWORD: '',
    SUPABASE_DB_URL: '',
    CRON_SECRET: LOCAL_SECRETS.cronSecret,
    REVALIDATE_SECRET: LOCAL_SECRETS.revalidateSecret,
    STRIPE_WEBHOOK_SECRET: LOCAL_SECRETS.stripeWebhookSecret,
    STRIPE_CONNECT_CLIENT_ID: '',
    TWILIO_AUTH_TOKEN: LOCAL_SECRETS.twilioAuthToken,
    CALL_BRIDGE_NUMBER: LOCAL_SECRETS.callBridgeNumber,
    TWILIO_VOICE_WEBHOOK_URL: `http://127.0.0.1:${DEFAULT_PORTS.customer}/api/voice/inbound`,
    // Disable ALL live third-party services so production build & runtime never leak traffic
    STRIPE_SECRET_KEY: '',
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: '',
    UPSTASH_REDIS_REST_URL: '',
    UPSTASH_REDIS_REST_TOKEN: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    OPS_SUPPORT_EMAIL: '',
    OPS_FROM_EMAIL: '',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
    NEXT_PUBLIC_FIREBASE_API_KEY: '',
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: '',
    NEXT_PUBLIC_FIREBASE_APP_ID: '',
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '',
    NEXT_PUBLIC_FIREBASE_VAPID_KEY: '',
    SENTRY_DSN: '',
    NEXT_PUBLIC_SENTRY_DSN: '',
    SENTRY_AUTH_TOKEN: '',
    SENTRY_ORG: '',
    SENTRY_PROJECT: '',
    SENTRY_ENV: '',
    NEXT_PUBLIC_SENTRY_ENV: '',
    NEXT_PUBLIC_POSTHOG_KEY: '',
    NEXT_PUBLIC_POSTHOG_HOST: '',
    POSTCODE_LOOKUP_API_KEY: '',
    TYPESAFE_API_KEY: '',
    OPENAI_API_KEY: '',
    ANTHROPIC_API_KEY: '',
    TWILIO_ACCOUNT_SID: '',
    TWILIO_MESSAGE_SERVICE_SID: '',
    VERCEL_ENV: '',
    VERCEL: '',
  };
}

async function buildProductionApp(app, targets, supabaseUrl) {
  const appDir = path.join(REPO_ROOT, 'apps', app);
  const nextBin = path.join(appDir, 'node_modules', 'next', 'dist', 'bin', 'next');
  console.log(`[build] Building ${app} with sanitized local env...`);
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin, 'build'], {
      cwd: appDir,
      env: sanitizedNextEnv(app, targets[app].origin, supabaseUrl),
      stdio: 'inherit',
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`next build failed for ${app} with exit code ${code}`));
    });
    child.on('error', reject);
  });
}

function healthProbeSpec(app, origin) {
  if (app === 'admin') {
    return {
      url: `${origin}/api/monitoring`,
      init: { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } },
      okStatuses: new Set([200, 204]),
    };
  }
  return {
    url: `${origin}/api/platform-status`,
    init: { method: 'GET' },
    okStatuses: new Set([200]),
  };
}

async function probeHealth(app, origin, timeoutMs = 5000) {
  const probe = healthProbeSpec(app, origin);
  const t0 = performance.now();
  try {
    const res = await fetch(probe.url, { ...probe.init, signal: AbortSignal.timeout(timeoutMs) });
    return {
      ok: probe.okStatuses.has(res.status),
      status: res.status,
      latencyMs: Math.round((performance.now() - t0) * 10) / 10,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      latencyMs: Math.round((performance.now() - t0) * 10) / 10,
    };
  }
}

function readPidMemoryMb(pid) {
  if (!pid) return null;
  try {
    if (process.platform === 'win32') {
      const out = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (!out || /no tasks/i.test(out)) return null;
      const cols = out.split('","').map((s) => s.replace(/^"|"$/g, ''));
      const memStr = cols[4] || '';
      const kb = Number(memStr.replace(/[^\d]/g, ''));
      return Number.isFinite(kb) && kb > 0 ? Math.round((kb / 1024) * 10) / 10 : null;
    }
    const rssKb = Number(execSync(`ps -o rss= -p ${pid}`, { encoding: 'utf8' }).trim());
    return Number.isFinite(rssKb) && rssKb > 0 ? Math.round((rssKb / 1024) * 10) / 10 : null;
  } catch {
    return null;
  }
}

class LocalServerManager {
  constructor(apps, targets, supabaseUrl) {
    this.apps = apps;
    this.targets = targets;
    this.supabaseUrl = supabaseUrl;
    this.procs = new Map();
    this.logs = new Map();
  }

  async startAll() {
    for (const app of this.apps) {
      await this.startApp(app);
    }
  }

  async startApp(app) {
    await this.stopApp(app);
    const appDir = path.join(REPO_ROOT, 'apps', app);
    const nextBin = path.join(appDir, 'node_modules', 'next', 'dist', 'bin', 'next');
    const buildIdPath = path.join(appDir, '.next', 'BUILD_ID');
    if (!existsSync(buildIdPath)) {
      throw new Error(
        `Missing production build for apps/${app} (${buildIdPath}). Build it with NODE_ENV=production first.`,
      );
    }

    const origin = this.targets[app].origin;
    const port = String(new URL(origin).port || DEFAULT_PORTS[app]);
    const child = spawn(process.execPath, [nextBin, 'start', '-p', port, '-H', '127.0.0.1'], {
      cwd: appDir,
      env: sanitizedNextEnv(app, origin, this.supabaseUrl),
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const ring = [];
    const appendLog = (chunk) => {
      for (const line of String(chunk).split(/\r?\n/)) {
        if (!line) continue;
        ring.push(line);
        if (ring.length > 80) ring.shift();
      }
    };
    child.stdout.on('data', appendLog);
    child.stderr.on('data', appendLog);
    this.procs.set(app, child);
    this.logs.set(app, ring);

    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(
          `next start exited early for ${app} (code=${child.exitCode}):\n${ring.slice(-20).join('\n')}`,
        );
      }
      const health = await probeHealth(app, origin, 2000);
      if (health.ok) {
        console.log(`[server] ${app} ready on ${origin} (pid=${child.pid})`);
        return;
      }
      await sleep(400);
    }
    throw new Error(`Timed out waiting for ${app} on ${origin}:\n${ring.slice(-20).join('\n')}`);
  }

  async stopApp(app) {
    const child = this.procs.get(app);
    if (!child) return;
    this.procs.delete(app);
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await sleep(500);
      if (child.exitCode === null && process.platform === 'win32') {
        try {
          execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
        } catch {
          /* ignore */
        }
      }
    }
  }

  async stopAll() {
    for (const app of Array.from(this.procs.keys())) {
      await this.stopApp(app);
    }
  }

  sample(app) {
    const child = this.procs.get(app);
    if (!child) return { pid: null, alive: false, rssMb: null };
    const alive = child.exitCode === null && !child.killed;
    return {
      pid: child.pid,
      alive,
      rssMb: alive ? readPidMemoryMb(child.pid) : null,
    };
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function buildMultipartBody(fields) {
  const boundary = '----UrbanAssistLoadBoundary99990000';
  const chunks = [];
  for (const [name, rawVal] of Object.entries(fields)) {
    if (rawVal === '__PNG_1X1__') {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="load.png"\r\nContent-Type: image/png\r\n\r\n`,
          'utf8',
        ),
      );
      chunks.push(PNG_1X1);
      chunks.push(Buffer.from('\r\n', 'utf8'));
    } else {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${String(rawVal)}\r\n`,
          'utf8',
        ),
      );
    }
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    body: Buffer.concat(chunks),
  };
}

function signTwilioForm(authToken, fullUrl, params) {
  const sortedData =
    fullUrl +
    Object.keys(params)
      .sort()
      .map((k) => `${k}${params[k]}`)
      .join('');
  return createHmac('sha1', authToken).update(sortedData).digest('base64');
}

function signStripeWebhook(rawPayload, secret) {
  const stripeClient = new Stripe('sk_test_placeholder', {
    apiVersion: '2026-10-28.endive',
    typescript: true,
  });
  return stripeClient.webhooks.generateTestHeaderString({
    payload: rawPayload,
    secret,
  });
}

let bookingTimeOffsetSeq = 0;
let staffEmailSeq = 0;
let stripeEventSeq = 0;

function createRequestConfig(route, origin, fixtures) {
  const headers = {};
  if (route.authScope && fixtures.auth[route.authScope]) {
    headers.cookie = fixtures.auth[route.authScope];
  } else if (route.authScope === 'cronBearer') {
    headers.authorization = `Bearer ${LOCAL_SECRETS.cronSecret}`;
  } else if (route.authScope === 'revalidateBearer') {
    headers.authorization = `Bearer ${LOCAL_SECRETS.revalidateSecret}`;
  }

  let body;
  if (route.method !== 'GET' && route.samplePayload !== null && route.samplePayload !== undefined) {
    if (route.contentType === 'multipart/form-data') {
      const mp = buildMultipartBody(route.samplePayload);
      headers['content-type'] = mp.contentType;
      body = mp.body;
    } else if (route.contentType === 'application/x-www-form-urlencoded') {
      const formBody = new URLSearchParams(route.samplePayload).toString();
      headers['content-type'] = 'application/x-www-form-urlencoded';
      if (route.authScope === 'twilioVoice') {
        const signUrl =
          process.env.LOAD_TWILIO_VOICE_WEBHOOK_URL || `${origin}${route.path}`;
        headers['x-twilio-signature'] = signTwilioForm(
          LOCAL_SECRETS.twilioAuthToken,
          signUrl,
          route.samplePayload,
        );
      }
      body = formBody;
    } else {
      headers['content-type'] = 'application/json';
      let payload = structuredClone(route.samplePayload);
      if (
        route.app === 'provider' &&
        route.templatePath === '/api/training/[itemId]/quiz' &&
        route.method === 'POST' &&
        fixtures.quizAnswers?.length
      ) {
        payload = { answers: fixtures.quizAnswers };
      }
      body = JSON.stringify(payload);
    }
  }

  let setupRequest;
  if (route.dynamicMode) {
    setupRequest = (reqData) => {
      if (route.dynamicMode === 'stripeWebhook') {
        stripeEventSeq += 1;
        const evt = {
          ...route.samplePayload,
          id: `evt_load_${Date.now()}_${stripeEventSeq}_${randomUUID().slice(0, 8)}`,
        };
        const raw = JSON.stringify(evt);
        reqData.body = raw;
        reqData.headers['content-type'] = 'application/json';
        reqData.headers['stripe-signature'] = signStripeWebhook(
          raw,
          LOCAL_SECRETS.stripeWebhookSecret,
        );
      } else if (route.dynamicMode === 'totp') {
        reqData.body = JSON.stringify({
          factor_id: fixtures.auth.adminMfaMeta.factorId,
          code: totpCode(fixtures.auth.adminMfaMeta.totpSecret),
        });
      } else if (route.dynamicMode === 'futureBookingTime') {
        bookingTimeOffsetSeq += 1;
        reqData.body = JSON.stringify({
          ...route.samplePayload,
          scheduled_at: new Date(Date.now() + (60 + bookingTimeOffsetSeq) * 86_400_000).toISOString(),
        });
      } else if (route.dynamicMode === 'uniqueStaffEmail') {
        staffEmailSeq += 1;
        reqData.body = JSON.stringify({
          ...route.samplePayload,
          email: `load.staff.${Date.now()}.${staffEmailSeq}@example.com`,
        });
      }
      return reqData;
    };
  }

  return {
    method: route.method,
    path: route.path,
    headers,
    ...(body !== undefined ? { body } : {}),
    ...(setupRequest ? { setupRequest } : {}),
  };
}

function buildFetchInit(route, origin, fixtures) {
  const spec = createRequestConfig(route, origin, fixtures);
  const reqObj = spec.setupRequest
    ? spec.setupRequest({
        method: spec.method,
        path: spec.path,
        headers: { ...spec.headers },
        body: spec.body,
      })
    : spec;

  return {
    method: reqObj.method,
    headers: reqObj.headers,
    body: reqObj.body,
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  };
}

async function runDryRun(routes, targets, fixtures, serverMgr) {
  console.log(`\n=== DRY RUN (${routes.length} routes at concurrency=1) ===`);
  const results = [];
  let failures = 0;

  for (const r of routes) {
    const origin = targets[r.app].origin;
    if (serverMgr) {
      const h = await probeHealth(r.app, origin, 3000);
      if (!h.ok) {
        await serverMgr.startApp(r.app);
      }
    }
    const init = buildFetchInit(r, origin, fixtures);
    const t0 = performance.now();
    let status = 0;
    let bodySnippet = '';
    let error = null;

    try {
      const res = await fetch(`${origin}${r.path}`, init);
      status = res.status;
      if (status !== r.expectedSuccessStatus) {
        bodySnippet = (await res.text().catch(() => '')).slice(0, 300);
      } else {
        await res.arrayBuffer().catch(() => {});
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }

    const durationMs = Math.round((performance.now() - t0) * 10) / 10;
    const passed = !error && status === r.expectedSuccessStatus;
    if (!passed) failures += 1;

    results.push({
      app: r.app,
      method: r.method,
      path: r.path,
      expectedStatus: r.expectedSuccessStatus,
      actualStatus: status,
      durationMs,
      passed,
      error,
      bodySnippet,
    });

    const tag = passed ? 'PASS' : 'FAIL';
    console.log(
      `[${tag}] ${r.app.padEnd(8)} ${r.method.padEnd(6)} ${r.path.padEnd(54)} ` +
        `status=${status} (expect ${r.expectedSuccessStatus}) ${durationMs}ms` +
        (bodySnippet ? ` body=${bodySnippet}` : '') +
        (error ? ` err=${error}` : ''),
    );
  }

  return { results, failures };
}

function classifyStepResult(result, route, postHealth, procSample) {
  const stats = result.statusCodeStats || {};
  const counts = {};
  let totalResponses = 0;
  let expectedCount = 0;
  let count429 = 0;
  let count5xx = 0;
  let count401_403 = 0;
  let count4xxOther = 0;
  let topUnexpectedCode = null;
  let topUnexpectedCount = 0;

  for (const [codeStr, info] of Object.entries(stats)) {
    const code = Number(codeStr);
    const c = info?.count ?? 0;
    counts[codeStr] = c;
    totalResponses += c;

    const isExpected =
      code === route.expectedSuccessStatus ||
      (route.expectedSuccessStatus === 200 && (code === 201 || code === 204));
    if (isExpected) {
      expectedCount += c;
    } else {
      if (c > topUnexpectedCount) {
        topUnexpectedCount = c;
        topUnexpectedCode = code;
      }
      if (code === 429) count429 += c;
      else if (code >= 500) count5xx += c;
      else if (code === 401 || code === 403) count401_403 += c;
      else count4xxOther += c;
    }
  }

  // Note: autocannon onTimeout increments both `errors` and `timeouts`
  const errors = result.errors || 0;
  const timeouts = result.timeouts || 0;
  const totalAttempts = Math.max(1, totalResponses + errors);
  const errorRate = errors / totalAttempts;
  const unexpectedResponses = totalResponses - expectedCount;
  const nonExpectedRate = (unexpectedResponses + errors) / totalAttempts;
  const p99Ms = result.latency?.p99 ?? 0;

  let breakpoint = false;
  let failureMode = null;

  if (!postHealth.ok || (procSample && !procSample.alive)) {
    breakpoint = true;
    failureMode = 'OOM/crash';
  } else if (errorRate > 0.05) {
    breakpoint = true;
    failureMode = timeouts >= errors / 2 && timeouts > 0 ? 'timeout' : 'socket/conn error';
  } else if (unexpectedResponses / Math.max(1, totalAttempts) > 0.05) {
    breakpoint = true;
    if (count429 >= count5xx && count429 >= count401_403 && count429 >= count4xxOther && count429 > 0) {
      failureMode = '429 rate-limit';
    } else if (count5xx >= count401_403 && count5xx >= count4xxOther && count5xx > 0) {
      failureMode = '500 DB/pool';
    } else if (count401_403 >= count4xxOther && count401_403 > 0) {
      failureMode = '401/403 auth failure';
    } else {
      failureMode = `${topUnexpectedCode ?? 'non-2xx'} state/validation`;
    }
  } else if (p99Ms > 5000) {
    breakpoint = true;
    failureMode = 'latency > 5s';
  }

  return {
    connections: result.connections,
    durationSec: result.duration,
    requestsAvg: Math.round((result.requests?.average || 0) * 100) / 100,
    totalSent: result.requests?.sent || 0,
    totalResponses,
    expectedCount,
    unexpectedResponses,
    errors,
    timeouts,
    errorRatePct: Math.round(errorRate * 10000) / 100,
    nonExpectedRatePct: Math.round(nonExpectedRate * 10000) / 100,
    latencyMs: {
      p50: result.latency?.p50 ?? null,
      p90: result.latency?.p90 ?? null,
      p99: result.latency?.p99 ?? null,
      max: result.latency?.max ?? null,
    },
    statusCodes: counts,
    postHealthOk: postHealth.ok,
    postHealthLatencyMs: postHealth.latencyMs ?? null,
    serverRssMb: procSample?.rssMb ?? null,
    harnessHeapMb: Math.round((process.memoryUsage().heapUsed / 1048576) * 10) / 10,
    breakpoint,
    failureMode,
  };
}

function buildAutoReport(summaryData) {
  const { meta, endpoints, skipped } = summaryData;
  const lines = [
    `# Urban Assist — Full API Stress & Breakpoint Report (${meta.date})`,
    '',
    'Literal measured output from `load/stress-all-apis.mjs` (`autocannon` v' +
      meta.autocannonVersion +
      ', Node ' +
      meta.nodeVersion +
      '). Zero invented targets.',
    '',
    '## Run Configuration',
    '',
    `- Targets: customer \`${meta.targets.customer}\`, provider \`${meta.targets.provider}\`, admin \`${meta.targets.admin}\``,
    `- Supabase Backend: \`${meta.supabaseUrl}\` (validated by \`load/target-guard.mjs\`)`,
    `- Concurrency Steps: \`[${meta.steps.join(', ')}]\``,
    `- Step Duration: \`${meta.stepDuration}s\` · Cooldown: \`${meta.cooldown}s\``,
    `- Total Manifest Routes: \`${meta.totalManifestRoutes}\` · Tested: \`${endpoints.length}\` · Skipped/Blocked: \`${skipped.length}\``,
    '',
    '## Summary Table',
    '',
    '| App | Method | Endpoint | Auth | Max Safe Concurrency | Peak req/s | Safe p99 (ms) | Breakpoint Concurrency | Failure Mode |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |',
  ];

  for (const ep of endpoints) {
    const safeC = ep.maxSafeConcurrency > 0 ? ep.maxSafeConcurrency : 0;
    const bpC = ep.breakpointConcurrency ?? `>${meta.steps[meta.steps.length - 1]}`;
    lines.push(
      `| ${ep.app} | ${ep.method} | \`${ep.templatePath}\` | ${ep.authRole} | ${safeC} | ${ep.peakReqPerSec} | ${ep.safeP99Ms ?? 'N/A'} | ${bpC} | ${ep.failureMode ?? 'none (passed max step)'} |`,
    );
  }

  lines.push('', '## Skipped / Blocked Routes', '', '| App | Method | Endpoint | Auth | Category | Reason |', '| --- | --- | --- | --- | --- | --- |');
  for (const s of skipped) {
    lines.push(`| ${s.app} | ${s.method} | \`${s.templatePath}\` | ${s.authRole} | ${s.category} | ${s.skipReason} |`);
  }

  // Rank bottlenecks preliminarily by lowest breakpoint concurrency, then highest p99 latency
  const broken = endpoints
    .filter((e) => e.breakpointConcurrency !== null)
    .sort((a, b) => {
      if (a.breakpointConcurrency !== b.breakpointConcurrency) {
        return a.breakpointConcurrency - b.breakpointConcurrency;
      }
      return (b.worstP99Ms || 0) - (a.worstP99Ms || 0);
    });

  lines.push('', '## Measured Breakpoints Ranked (Lowest Concurrency First)', '');
  for (const e of broken.slice(0, 20)) {
    lines.push(
      `- **${e.app} \`${e.method} ${e.templatePath}\`**: breakpoint @ \`${e.breakpointConcurrency}\` (${e.failureMode}), peak safe req/s=\`${e.peakReqPerSec}\`, max p99=\`${e.worstP99Ms}ms\``,
    );
  }

  return lines.join('\n') + '\n';
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { targets, supabaseTarget } = resolveAppOrigins();
  console.log('[load] Guard verified origins:', {
    customer: targets.customer.origin,
    provider: targets.provider.origin,
    admin: targets.admin.origin,
    supabase: supabaseTarget.origin,
  });

  const allLocal = ['customer', 'provider', 'admin'].every((a) =>
    LOCAL_HOSTS.has(targets[a].host),
  );
  if (!allLocal && !args.dryRun && !args.readsOnly && process.env.LOAD_ENABLE_MUTATIONS !== '1') {
    throw new Error(
      '[load] Refusing mutating stress run against non-local staging host without LOAD_ENABLE_MUTATIONS=1.',
    );
  }

  const manifest = loadAndVerifyManifest();
  console.log(`[load] Manifest parity OK: ${manifest.routes.length} routes match disk.`);

  const selectedApps =
    args.app === 'all' ? ['customer', 'provider', 'admin'] : [args.app];
  const filteredAll = manifest.routes.filter((r) => {
    if (!selectedApps.includes(r.app)) return false;
    if (args.only) {
      const needle = args.only.toLowerCase();
      const hay = `${r.app} ${r.method} ${r.path} ${r.templatePath}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  printInventoryTable(filteredAll);
  if (args.build) {
    if (!allLocal) {
      throw new Error('--build is only supported for localhost/127.0.0.1 targets.');
    }
    for (const app of selectedApps) {
      await buildProductionApp(app, targets, supabaseTarget.origin);
    }
  }
  if (args.verifyOnly) return;

  const skipped = [];
  const runnable = [];
  for (const r of filteredAll) {
    if (r.skipReason) {
      skipped.push(r);
    } else if (args.readsOnly && r.category !== 'read') {
      skipped.push({ ...r, skipReason: 'Skipped by --reads-only' });
    } else {
      runnable.push(r);
    }
  }

  if (!runnable.length) {
    throw new Error('[load] No runnable endpoints matched filter.');
  }

  let serverMgr = null;
  let fixtures = null;

  try {
    if (args.manageServers) {
      if (!allLocal) {
        throw new Error('--manage-servers is only supported for localhost/127.0.0.1 targets.');
      }
      serverMgr = new LocalServerManager(selectedApps, targets, supabaseTarget.origin);
      await serverMgr.startAll();
    } else {
      for (const app of selectedApps) {
        const h = await probeHealth(app, targets[app].origin, 5000);
        if (!h.ok) {
          throw new Error(
            `Target ${app} unreachable at ${targets[app].origin} (${h.error || h.status}). Start it or pass --manage-servers.`,
          );
        }
      }
    }

    console.log('[load] Bootstrapping synthetic Supabase fixtures & SSR cookies...');
    fixtures = await bootstrapFixtures();
    console.log(
      `[load] Fixtures ready (${Object.keys(fixtures.ids.users).length} users, ${Object.keys(fixtures.ids.bookings).length} bookings).`,
    );

    if (args.dryRun) {
      const { results, failures } = await runDryRun(runnable, targets, fixtures, serverMgr);
      mkdirSync(args.outDir, { recursive: true });
      writeFileSync(
        path.join(args.outDir, 'dry-run-results.json'),
        JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2),
      );
      if (failures > 0) {
        console.error(`\n[load] DRY RUN FAILED: ${failures}/${results.length} routes failed.`);
        process.exitCode = 1;
      } else {
        console.log(`\n[load] DRY RUN PASSED: ${results.length}/${results.length} routes returned expected status.`);
      }
      return;
    }

    mkdirSync(args.outDir, { recursive: true });
    const rawFile = path.join(args.outDir, 'raw-results.json');
    const endpointResults = [];
    const doneKeys = new Set();
    let startedAt = new Date().toISOString();
    if (args.resume && existsSync(rawFile)) {
      try {
        const prev = JSON.parse(readFileSync(rawFile, 'utf8'));
        for (const ep of prev.endpoints ?? []) {
          endpointResults.push(ep);
          doneKeys.add(`${ep.app} ${ep.method} ${ep.path}`);
        }
        if (prev.meta?.startedAt) startedAt = prev.meta.startedAt;
        console.log(`[load] Resuming: ${doneKeys.size} endpoints loaded from ${rawFile}`);
      } catch {
        /* ignore corrupt partial file */
      }
    }
    const summaryPayload = () => ({
      meta: {
        date: new Date().toISOString().slice(0, 10),
        startedAt,
        finishedAt: new Date().toISOString(),
        autocannonVersion: AUTOCANNON_VERSION,
        nodeVersion: process.version,
        steps: args.steps,
        stepDuration: args.stepDuration,
        cooldown: args.cooldown,
        supabaseUrl: supabaseTarget.origin,
        targets: {
          customer: targets.customer.origin,
          provider: targets.provider.origin,
          admin: targets.admin.origin,
        },
        totalManifestRoutes: manifest.routes.length,
      },
      endpoints: endpointResults,
      skipped,
    });

    for (let idx = 0; idx < runnable.length; idx += 1) {
      const route = runnable[idx];
      if (doneKeys.has(`${route.app} ${route.method} ${route.path}`)) {
        console.log(`[resume-skip ${idx + 1}/${runnable.length}] ${route.app} ${route.method} ${route.path}`);
        continue;
      }
      const origin = targets[route.app].origin;
      const reqSpec = createRequestConfig(route, origin, fixtures);

      if (serverMgr) {
        const preHealth = await probeHealth(route.app, origin, 5000);
        if (!preHealth.ok || !serverMgr.sample(route.app).alive) {
          console.warn(`[server] Restarting ${route.app} before ${route.method} ${route.path}`);
          await serverMgr.startApp(route.app);
        }
      }

      console.log(
        `\n[stress ${idx + 1}/${runnable.length}] ${route.app} ${route.method} ${route.path} (expect ${route.expectedSuccessStatus})`,
      );

      const stepsOut = [];
      let maxSafeConcurrency = 0;
      let peakReqPerSec = 0;
      let peakSafeReqPerSec = 0;
      let safeP99Ms = null;
      let worstP99Ms = 0;
      let breakpointConcurrency = null;
      let failureMode = null;

      for (let sIdx = 0; sIdx < args.steps.length; sIdx += 1) {
        const connections = args.steps[sIdx];
        const acResult = await autocannon({
          url: origin,
          connections,
          duration: args.stepDuration,
          timeout: 10,
          requests: [reqSpec],
        });

        const postHealth = await probeHealth(route.app, origin, 5000);
        const procSample = serverMgr ? serverMgr.sample(route.app) : null;
        const stepSummary = classifyStepResult(acResult, route, postHealth, procSample);
        stepsOut.push(stepSummary);

        peakReqPerSec = Math.max(peakReqPerSec, stepSummary.requestsAvg);
        if (stepSummary.latencyMs.p99 != null) {
          worstP99Ms = Math.max(worstP99Ms, stepSummary.latencyMs.p99);
        }

        const codesSummary = Object.entries(stepSummary.statusCodes)
          .map(([k, v]) => `${k}:${v}`)
          .join(',');
        console.log(
          `  c=${String(connections).padStart(4)} rps=${String(stepSummary.requestsAvg).padStart(7)} ` +
            `p50=${stepSummary.latencyMs.p50}ms p99=${stepSummary.latencyMs.p99}ms ` +
            `err=${stepSummary.errors} to=${stepSummary.timeouts} codes=[${codesSummary}]` +
            (procSample?.rssMb != null ? ` rss=${procSample.rssMb}MB` : '') +
            (stepSummary.breakpoint ? ` -> BREAK (${stepSummary.failureMode})` : ' -> OK'),
        );

        if (stepSummary.breakpoint) {
          breakpointConcurrency = connections;
          failureMode = stepSummary.failureMode;
          if (failureMode === 'OOM/crash' && serverMgr) {
            console.warn(
              `[server] ${route.app} crashed at c=${connections} on ${route.method} ${route.path}; restarting...`,
            );
            await serverMgr.startApp(route.app);
          }
          break;
        }

        maxSafeConcurrency = connections;
        peakSafeReqPerSec = Math.max(peakSafeReqPerSec, stepSummary.requestsAvg);
        safeP99Ms = stepSummary.latencyMs.p99;

        if (sIdx < args.steps.length - 1 && args.cooldown > 0) {
          await sleep(args.cooldown * 1000);
        }
      }

      endpointResults.push({
        app: route.app,
        method: route.method,
        path: route.path,
        templatePath: route.templatePath,
        authRole: route.authRole,
        category: route.category,
        expectedSuccessStatus: route.expectedSuccessStatus,
        singleShot: Boolean(route.singleShot),
        rateLimited: route.rateLimited ?? null,
        maxSafeConcurrency,
        peakReqPerSec: maxSafeConcurrency > 0 ? peakSafeReqPerSec : peakReqPerSec,
        peakAnyStepReqPerSec: peakReqPerSec,
        safeP99Ms,
        worstP99Ms,
        breakpointConcurrency,
        failureMode,
        steps: stepsOut,
      });

      // Checkpoint progress after each route
      const payload = summaryPayload();
      writeFileSync(path.join(args.outDir, 'raw-results.json'), JSON.stringify(payload, null, 2));
      writeFileSync(path.join(args.outDir, 'report.md'), buildAutoReport(payload));
    }

    console.log(`\n[load] Complete. Results written to ${args.outDir}`);
  } finally {
    if (serverMgr) {
      await serverMgr.stopAll();
    }
    if (fixtures || args.dryRun || !args.verifyOnly) {
      try {
        console.log('[load] Cleaning up synthetic fixtures...');
        await cleanupFixtures();
        console.log('[load] Cleanup complete.');
      } catch (err) {
        console.error('[load] Cleanup error:', err);
      }
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
