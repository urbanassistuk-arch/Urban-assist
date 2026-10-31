#!/usr/bin/env node
/**
 * apps/customer/scripts/build-apk.mjs
 *
 * Build helper for the Urban Assist customer Android shell.
 *  - --type=debug | release | all
 *  - Re-runs `cap sync android` with CAPACITOR_ENV before EACH Gradle variant:
 *    cap sync writes one shared capacitor.config.json, so the origin baked into
 *    the APK is whatever the last sync chose (debug -> development, release ->
 *    production). NODE_ENV is never used to pick the origin.
 *  - Release: zipalign + apksigner, only when every signing value comes from env.
 *    No keystore default path, no password fallbacks. Missing values => the
 *    aligned APK is left unsigned.
 *  - Prints path, size, SHA-256 and duration for each artifact.
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const customerRoot = path.resolve(__dirname, '..');
const androidRoot = path.resolve(customerRoot, 'android');
const appRoot = path.resolve(androidRoot, 'app');

const BUFFER_10MB = 10 * 1024 * 1024;
const VERSION = '1.0.0';
const ARTIFACT_BASENAME = `UrbanAssist-v${VERSION}`;

// ---------------------------------------------------------------------------
// 1. CLI
// ---------------------------------------------------------------------------
function parseArgs(args) {
  const options = { type: 'debug', skipSync: false, clean: false, help: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg.startsWith('--type=')) options.type = arg.split('=')[1].toLowerCase();
    else if (arg === '--type' && i + 1 < args.length) options.type = args[++i].toLowerCase();
    else if (arg === '--skip-sync') options.skipSync = true;
    else if (arg === '--clean') options.clean = true;
  }
  if (!['debug', 'release', 'all'].includes(options.type)) {
    console.error(`[Error] Unknown build type: "${options.type}". Must be "debug", "release", or "all".`);
    process.exit(1);
  }
  return options;
}

function printUsage() {
  console.log(`
Urban Assist (customer) - Android APK build

Usage:
  node scripts/build-apk.mjs [options]

Options:
  --type=<type>   debug (default), release, or all
  --skip-sync     Skip the per-variant "cap sync android" (origin may then be wrong)
  --clean         Run "gradlew clean" first
  --help, -h      Show this help

Release signing (all four required, env only; otherwise output stays unsigned):
  UA_CUSTOMER_KEYSTORE_PATH       Absolute path to the upload keystore (outside the repo)
  UA_CUSTOMER_KEYSTORE_PASSWORD
  UA_CUSTOMER_KEY_ALIAS
  UA_CUSTOMER_KEY_PASSWORD

Toolchain:
  JAVA_HOME       auto-detected if omitted
  ANDROID_HOME    default C:\\Android\\android-sdk on Windows
`);
}

// ---------------------------------------------------------------------------
// 2. Toolchain discovery
// ---------------------------------------------------------------------------
function resolveToolchains() {
  const isWindows = process.platform === 'win32';

  let javaHome = process.env.JAVA_HOME;
  if (!javaHome || !fs.existsSync(javaHome)) {
    for (const candidate of [
      'C:\\Program Files\\Java\\jdk-21.0.10',
      'C:\\Program Files\\Java\\jdk-21',
      'C:\\Program Files\\Java\\jdk-17',
    ]) {
      if (fs.existsSync(candidate)) {
        javaHome = candidate;
        break;
      }
    }
  }
  if (javaHome && fs.existsSync(javaHome)) process.env.JAVA_HOME = javaHome;
  else console.warn('[Warn] JAVA_HOME not detected. Using system PATH java.');

  let androidHome = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!androidHome || !fs.existsSync(androidHome)) {
    const localPropsPath = path.join(androidRoot, 'local.properties');
    if (fs.existsSync(localPropsPath)) {
      const match = fs.readFileSync(localPropsPath, 'utf8').match(/sdk\.dir\s*=\s*(.+)/);
      if (match) {
        const raw = match[1].trim().replace(/\\\\/g, '\\').replace(/\\:/g, ':');
        if (fs.existsSync(raw)) androidHome = raw;
      }
    }
  }
  if ((!androidHome || !fs.existsSync(androidHome)) && fs.existsSync('C:\\Android\\android-sdk')) {
    androidHome = 'C:\\Android\\android-sdk';
  }
  if (androidHome) {
    process.env.ANDROID_HOME = androidHome;
    process.env.ANDROID_SDK_ROOT = androidHome;
  }

  let buildToolsDir = null;
  let zipalignPath = null;
  let apksignerPath = null;
  let apksignerJarPath = null;
  const btDir = androidHome ? path.join(androidHome, 'build-tools') : null;
  if (btDir && fs.existsSync(btDir)) {
    const versions = fs
      .readdirSync(btDir)
      .filter((v) => {
        try {
          return fs.statSync(path.join(btDir, v)).isDirectory();
        } catch {
          return false;
        }
      })
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) {
      const dir = path.join(btDir, v);
      const za = path.join(dir, isWindows ? 'zipalign.exe' : 'zipalign');
      const as = path.join(dir, isWindows ? 'apksigner.bat' : 'apksigner');
      const asJar = path.join(dir, 'lib', 'apksigner.jar');
      if (fs.existsSync(za) && fs.existsSync(as)) {
        buildToolsDir = dir;
        zipalignPath = za;
        apksignerPath = as;
        apksignerJarPath = fs.existsSync(asJar) ? asJar : null;
        break;
      }
    }
  }

  const gradlew = path.join(androidRoot, isWindows ? 'gradlew.bat' : 'gradlew');
  if (!fs.existsSync(gradlew)) {
    console.error(`[Error] Gradle wrapper not found at: ${gradlew}`);
    process.exit(1);
  }

  return { isWindows, javaHome, androidHome, buildToolsDir, zipalignPath, apksignerPath, apksignerJarPath, gradlew };
}

// ---------------------------------------------------------------------------
// 3. Helpers
// ---------------------------------------------------------------------------
function runCommand(command, args, cwd = customerRoot, env = {}) {
  return new Promise((resolve, reject) => {
    const fullCmd = `${command} ${args.join(' ')}`;
    console.log(`[Exec] (${path.basename(cwd)}) ${fullCmd}`);
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit', shell: true });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(Object.assign(new Error(`Command failed with exit code ${code}: ${fullCmd}`), { code }));
    });
    child.on('error', reject);
  });
}

function runApksigner(toolchain, args) {
  const isWin = process.platform === 'win32';
  if (toolchain.apksignerJarPath) {
    const javaBin = process.env.JAVA_HOME
      ? path.join(process.env.JAVA_HOME, 'bin', isWin ? 'java.exe' : 'java')
      : isWin
        ? 'java.exe'
        : 'java';
    try {
      return execFileSync(javaBin, ['-jar', toolchain.apksignerJarPath, ...args], { encoding: 'utf8', maxBuffer: BUFFER_10MB });
    } catch {
      // fall through
    }
  }
  if (isWin) {
    return execFileSync('cmd.exe', ['/d', '/s', '/c', toolchain.apksignerPath, ...args], { encoding: 'utf8', maxBuffer: BUFFER_10MB });
  }
  return execFileSync(toolchain.apksignerPath, args, { encoding: 'utf8', maxBuffer: BUFFER_10MB });
}

function computeSha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB (${bytes.toLocaleString()} bytes)`;
  return `${(kb / 1024).toFixed(2)} MB (${bytes.toLocaleString()} bytes)`;
}

function describe(type, apkPath, startTime) {
  const { size } = fs.statSync(apkPath);
  return {
    type,
    path: apkPath,
    relativePath: path.relative(customerRoot, apkPath),
    size,
    sizeFormatted: formatBytes(size),
    sha256: computeSha256(apkPath),
    durationSec: ((performance.now() - startTime) / 1000).toFixed(2),
  };
}

/** Signing material from env only. Returns null unless every value is present. */
function resolveSigning() {
  const keystorePath = process.env.UA_CUSTOMER_KEYSTORE_PATH;
  const keystorePass = process.env.UA_CUSTOMER_KEYSTORE_PASSWORD;
  const keyAlias = process.env.UA_CUSTOMER_KEY_ALIAS;
  const keyPass = process.env.UA_CUSTOMER_KEY_PASSWORD;
  if (!keystorePath || !keystorePass || !keyAlias || !keyPass) return null;
  if (!fs.existsSync(keystorePath)) {
    throw new Error(`UA_CUSTOMER_KEYSTORE_PATH does not exist: ${keystorePath}`);
  }
  return { keystorePath, keystorePass, keyAlias, keyPass };
}

// ---------------------------------------------------------------------------
// 4. Pipelines
// ---------------------------------------------------------------------------
async function syncWebAssets(environment) {
  console.log(`\n>>> cap sync android [CAPACITOR_ENV=${environment}]`);
  await runCommand('npx', ['cap', 'sync', 'android'], customerRoot, { CAPACITOR_ENV: environment });
}

async function buildDebugApk(toolchain) {
  const startTime = performance.now();
  console.log('\n=== BUILDING DEBUG APK (assembleDebug) ===');
  await runCommand(toolchain.gradlew, ['assembleDebug', '--no-daemon', '--stacktrace'], androidRoot);

  const debugApkPath = path.resolve(appRoot, 'build/outputs/apk/debug/app-debug.apk');
  if (!fs.existsSync(debugApkPath)) throw new Error(`Expected debug APK missing at: ${debugApkPath}`);
  return describe('DEBUG', debugApkPath, startTime);
}

async function buildReleaseApk(toolchain) {
  const startTime = performance.now();
  console.log('\n=== BUILDING RELEASE APK (assembleRelease + zipalign + apksigner) ===');

  const signing = resolveSigning();
  const outDir = path.resolve(appRoot, 'build/outputs/apk/release');
  // Drop artifacts from earlier runs so a stale signed APK is never reported as current.
  fs.rmSync(outDir, { recursive: true, force: true });
  // Gradle signs in-build only when the same env vars are present (see app/build.gradle).
  // Otherwise it emits app-release-unsigned.apk and we align (and sign, if possible) here.
  await runCommand(toolchain.gradlew, ['assembleRelease', '--no-daemon', '--stacktrace'], androidRoot);

  const unsignedApk = path.join(outDir, 'app-release-unsigned.apk');
  const gradleSignedApk = path.join(outDir, 'app-release.apk');
  const alignedApk = path.join(outDir, `${ARTIFACT_BASENAME}-release-unsigned-aligned.apk`);
  const signedApk = path.join(outDir, `${ARTIFACT_BASENAME}-release.apk`);

  if (fs.existsSync(gradleSignedApk)) {
    fs.copyFileSync(gradleSignedApk, signedApk);
  } else if (fs.existsSync(unsignedApk)) {
    if (!toolchain.zipalignPath || !toolchain.apksignerPath) {
      console.warn('[Warn] zipalign/apksigner not found; leaving unsigned APK as output.');
      return describe('RELEASE (unsigned, unaligned)', unsignedApk, startTime);
    }
    execFileSync(toolchain.zipalignPath, ['-f', '-p', '4', unsignedApk, alignedApk], { encoding: 'utf8', maxBuffer: BUFFER_10MB });
    const alignOut = execFileSync(toolchain.zipalignPath, ['-c', '-v', '4', alignedApk], { encoding: 'utf8', maxBuffer: BUFFER_10MB });
    if (!/Verification succes/i.test(alignOut)) throw new Error('zipalign verification failed');
    console.log('[Zipalign] Alignment verified.');

    if (!signing) {
      console.log('[Notice] UA_CUSTOMER_* signing env not set; output is the aligned, UNSIGNED APK.');
      return describe('RELEASE (unsigned)', alignedApk, startTime);
    }
    runApksigner(toolchain, [
      'sign',
      '--ks', signing.keystorePath,
      '--ks-key-alias', signing.keyAlias,
      // Passed via env: keeps passwords out of the process argument list.
      '--ks-pass', 'env:UA_CUSTOMER_KEYSTORE_PASSWORD',
      '--key-pass', 'env:UA_CUSTOMER_KEY_PASSWORD',
      '--out', signedApk,
      alignedApk,
    ]);
  } else {
    throw new Error(`No release APK found in ${outDir}`);
  }

  const verifyOut = runApksigner(toolchain, ['verify', '--verbose', signedApk]);
  console.log(`[Apksigner] ${verifyOut.trim()}`);
  if (!verifyOut.includes('Verifies')) throw new Error('apksigner verify failed');
  return describe('RELEASE (signed)', signedApk, startTime);
}

// ---------------------------------------------------------------------------
// 5. Main
// ---------------------------------------------------------------------------
async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    process.exit(0);
  }

  console.log(`=== URBAN ASSIST (CUSTOMER) ANDROID BUILD: ${options.type.toUpperCase()} ===`);
  const toolchain = resolveToolchains();
  console.log(`[Toolchain] JAVA_HOME:    ${toolchain.javaHome || 'System default'}`);
  console.log(`[Toolchain] ANDROID_HOME: ${toolchain.androidHome || 'Not set'}`);
  console.log(`[Toolchain] Build tools:  ${toolchain.buildToolsDir || 'Not located'}`);

  if (options.clean) await runCommand(toolchain.gradlew, ['clean', '--no-daemon'], androidRoot);

  const results = [];
  if (options.type === 'debug' || options.type === 'all') {
    if (!options.skipSync) await syncWebAssets('development');
    results.push(await buildDebugApk(toolchain));
  }
  if (options.type === 'release' || options.type === 'all') {
    if (!options.skipSync) await syncWebAssets('production');
    results.push(await buildReleaseApk(toolchain));
  }

  console.log('\n=== APK BUILD REPORT ===');
  for (const res of results) {
    console.log(`Variant:  ${res.type}`);
    console.log(`Artifact: ${res.path}`);
    console.log(`Size:     ${res.sizeFormatted}`);
    console.log(`SHA-256:  ${res.sha256}`);
    console.log(`Duration: ${res.durationSec}s`);
    console.log('------------------------------------------------');
  }
}

main().catch((err) => {
  console.error('\n[BUILD FAILED]');
  console.error(err.message || err);
  process.exit(1);
});
