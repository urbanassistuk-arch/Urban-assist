#!/usr/bin/env node

/**
 * Standalone Executable Test Runner for Urban Assist Pro Capacitor Android APK E2E Test Suite
 * Executes Tiers 1-4, compiles granular metrics, and reports per-tier pass/fail status.
 */

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');

// Parse CLI flags
const args = process.argv.slice(2);
let tierFilter = null;
let verbose = false;

for (const arg of args) {
  if (arg.startsWith('--tier=')) {
    tierFilter = arg.split('=')[1];
  } else if (arg === '-t' && args[args.indexOf(arg) + 1]) {
    tierFilter = args[args.indexOf(arg) + 1];
  } else if (arg === '--verbose' || arg === '-v') {
    verbose = true;
  }
}

const TIER_METADATA = {
  '1': {
    id: 'TIER-1',
    name: 'Feature Coverage (F01 - F35 in Isolation)',
    file: 'tier1-features.spec.ts',
    desc: 'Requirement contracts for Capacitor 6.x, Android Studio project, bridges, and build signing',
  },
  '2': {
    id: 'TIER-2',
    name: 'Boundary & Corner Cases',
    file: 'tier2-boundaries.spec.ts',
    desc: 'Haversine mathematical limits, GPS dynamic attenuation, OTP brute-force, vault corruption, outbox isolation',
  },
  '3': {
    id: 'TIER-3',
    name: 'Cross-Feature Combinations',
    file: 'tier3-cross-feature.spec.ts',
    desc: 'Push notification -> Lead modal -> Arrival geofence -> OTP handshake -> Camera PoW -> Outbox sync',
  },
  '4': {
    id: 'TIER-4',
    name: 'Real-World Application Scenarios',
    file: 'tier4-scenarios.spec.ts',
    desc: 'Urban high-rise shift, subterranean basement offline outbox durability, low-memory OS crash recovery',
  },
};

const filesToRun = tierFilter && TIER_METADATA[tierFilter]
  ? [path.join(__dirname, TIER_METADATA[tierFilter].file)]
  : [
      path.join(__dirname, 'tier1-features.spec.ts'),
      path.join(__dirname, 'tier2-boundaries.spec.ts'),
      path.join(__dirname, 'tier3-cross-feature.spec.ts'),
      path.join(__dirname, 'tier4-scenarios.spec.ts'),
    ];

console.log('================================================================================');
console.log('  URBAN ASSIST PRO — CAPACITOR ANDROID APK E2E TEST RUNNER');
console.log('  Package: uk.co.urbanassist.provider | Platform: Android SDK 34 / AGP 8.2.1');
console.log('  Target: Hardened Hosted Shell + Native Bridges & Offline Fallback');
console.log('================================================================================\n');

if (tierFilter) {
  console.log(`[Filter Active] Running only Tier ${tierFilter}: ${TIER_METADATA[tierFilter]?.name}\n`);
}

const configPath = path.join(__dirname, 'vitest.config.mts');
const vitestBin = path.join(projectRoot, 'node_modules/vitest/vitest.mjs');
const vitestArgs = [
  vitestBin,
  'run',
  ...filesToRun,
  '--config',
  configPath,
  '--reporter=json',
];

const child = spawn(process.execPath, vitestArgs, {
  cwd: projectRoot,
  shell: false,
  stdio: ['inherit', 'pipe', 'pipe'],
});

let stdoutData = '';
let stderrData = '';

child.stdout.on('data', (chunk) => {
  stdoutData += chunk.toString();
});

child.stderr.on('data', (chunk) => {
  stderrData += chunk.toString();
});

child.on('close', (code) => {
  // Extract JSON payload from stdout (ignoring preceding Vite warnings)
  const jsonStart = stdoutData.indexOf('{"numTotalTestSuites"');
  if (jsonStart === -1) {
    console.error('Fatal: Failed to parse test results from test runner output.');
    if (stderrData) console.error(stderrData);
    if (stdoutData) console.log(stdoutData);
    process.exit(1);
  }

  let resultData;
  try {
    resultData = JSON.parse(stdoutData.slice(jsonStart));
  } catch (err) {
    console.error('Fatal: JSON parsing error:', err);
    console.log(stdoutData);
    process.exit(1);
  }

  let totalTests = 0;
  let totalPassed = 0;
  let totalFailed = 0;

  const tierReports = [];

  for (const testResult of resultData.testResults || []) {
    const filename = path.basename(testResult.name);
    let matchedTierKey = null;

    for (const [key, meta] of Object.entries(TIER_METADATA)) {
      if (meta.file === filename) {
        matchedTierKey = key;
        break;
      }
    }

    const tierInfo = matchedTierKey ? TIER_METADATA[matchedTierKey] : { id: 'TIER-?', name: filename };
    const assertions = testResult.assertionResults || [];
    const passedCount = assertions.filter(a => a.status === 'passed').length;
    const failedCount = assertions.filter(a => a.status === 'failed').length;
    const durationMs = Math.round(assertions.reduce((sum, a) => sum + (a.duration || 0), 0) * 10) / 10;

    totalTests += assertions.length;
    totalPassed += passedCount;
    totalFailed += failedCount;

    tierReports.push({
      tierKey: matchedTierKey,
      id: tierInfo.id,
      name: tierInfo.name,
      file: filename,
      passed: passedCount,
      failed: failedCount,
      total: assertions.length,
      durationMs,
      status: failedCount === 0 ? 'PASS' : 'FAIL',
      assertions,
    });
  }

  // Sort by tier number
  tierReports.sort((a, b) => (a.tierKey || '9').localeCompare(b.tierKey || '9'));

  // Print Granular Tier Breakdown
  for (const tr of tierReports) {
    const statusBadge = tr.status === 'PASS' ? '\x1b[32m[ PASS ]\x1b[0m' : '\x1b[31m[ FAIL ]\x1b[0m';
    console.log(`+-------------------------------------------------------------------------------+`);
    console.log(`| ${tr.id.padEnd(8)} | ${tr.name.padEnd(46)} | ${statusBadge} |`);
    console.log(`+-------------------------------------------------------------------------------+`);
    console.log(`  File:     ${tr.file}`);
    console.log(`  Tests:    ${tr.total} total | ${tr.passed} passed | ${tr.failed} failed`);
    console.log(`  Duration: ${tr.durationMs} ms\n`);

    if (verbose || tr.status === 'FAIL') {
      for (const a of tr.assertions) {
        const icon = a.status === 'passed' ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m';
        console.log(`    ${icon} ${a.fullName} (${Math.round((a.duration || 0) * 10) / 10}ms)`);
        if (a.failureMessages && a.failureMessages.length > 0) {
          for (const msg of a.failureMessages) {
            console.log(`      \x1b[31m${msg}\x1b[0m`);
          }
        }
      }
      console.log('');
    }
  }

  // Summary Matrix
  console.log('================================================================================');
  console.log('  E2E TEST SUITE EXECUTION SUMMARY');
  console.log('================================================================================');
  console.log('Tier                     Tests    Passed    Failed    Duration    Status');
  console.log('--------------------------------------------------------------------------------');

  for (const tr of tierReports) {
    const tierCol = `${tr.id} ${tr.name}`.slice(0, 24).padEnd(24);
    const testsCol = String(tr.total).padStart(5);
    const passCol = String(tr.passed).padStart(9);
    const failCol = String(tr.failed).padStart(9);
    const durCol = `${tr.durationMs}ms`.padStart(11);
    const statCol = tr.status === 'PASS' ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m';
    console.log(`${tierCol} ${testsCol} ${passCol} ${failCol} ${durCol}    ${statCol}`);
  }

  console.log('--------------------------------------------------------------------------------');
  const totalSummary = `TOTAL:                   ${String(totalTests).padStart(5)} ${String(totalPassed).padStart(9)} ${String(totalFailed).padStart(9)}`;
  console.log(totalSummary);
  console.log('================================================================================\n');

  if (totalFailed === 0) {
    console.log('\x1b[32m>>> ALL E2E REQUIREMENTS AND BRIDGE CONTRACTS VERIFIED (Exit Code: 0) <<<\x1b[0m\n');
    process.exit(0);
  } else {
    console.error(`\x1b[31m>>> VERIFICATION FAILED: ${totalFailed} test(s) failed (Exit Code: 1) <<<\x1b[0m\n`);
    process.exit(1);
  }
});
