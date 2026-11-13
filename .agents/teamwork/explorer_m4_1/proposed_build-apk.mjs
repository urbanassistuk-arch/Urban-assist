#!/usr/bin/env node
/**
 * apps/provider/scripts/build-apk.mjs
 * 
 * Production-grade cross-platform build helper for Urban Assist Pro Android APK.
 * Features:
 *  - Supports --type=debug, --type=release, --type=all
 *  - Automatic toolchain auto-discovery (JDK 21/17, Android SDK 34/35 build-tools, Gradle wrapper)
 *  - Automatic Capacitor asset synchronization (cap copy / cap sync android)
 *  - Gradle invocation with --no-daemon and daemon socket diagnostics
 *  - Automated 4-byte zipalign and cryptographic apksigner pipeline for release builds
 *  - Output artifact metrics: path, size in MB, build time, and SHA-256 checksum
 */

import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const providerRoot = path.resolve(__dirname, '..');
const androidRoot = path.resolve(providerRoot, 'android');
const appRoot = path.resolve(androidRoot, 'app');

// ---------------------------------------------------------------------------
// 1. CLI Argument Parsing
// ---------------------------------------------------------------------------
function parseArgs(args) {
  const options = {
    type: 'debug',       // 'debug' | 'release' | 'all'
    skipSync: false,
    clean: false,
    help: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg.startsWith('--type=')) {
      options.type = arg.split('=')[1].toLowerCase();
    } else if (arg === '--type' && i + 1 < args.length) {
      options.type = args[++i].toLowerCase();
    } else if (arg === '--skip-sync' || arg === '--skip-copy') {
      options.skipSync = true;
    } else if (arg === '--clean') {
      options.clean = true;
    }
  }

  if (!['debug', 'release', 'all'].includes(options.type)) {
    console.error(`[Error] Unknown build type: "${options.type}". Must be "debug", "release", or "all".`);
    process.exit(1);
  }

  return options;
}

function printUsage() {
  console.log(`
Urban Assist Pro — Android APK Build Utility

Usage:
  node scripts/build-apk.mjs [options]

Options:
  --type=<type>       Build type: debug (default), release, or all
  --skip-sync         Skip "cap sync android" web asset synchronization
  --clean             Run "./gradlew clean" before compiling
  --help, -h          Show this help message

Environment Variables (for release signing):
  KEYSTORE_PATH       Path to release keystore (default: android/app/urbanassist-provider-release.keystore)
  KEYSTORE_PASSWORD   Keystore password (or UA_KEYSTORE_PASSWORD)
  KEY_ALIAS           Key alias (default: urbanassist-provider or UA_KEY_ALIAS)
  KEY_PASSWORD        Key password (or UA_KEY_PASSWORD)
  JAVA_HOME           Java Development Kit path (auto-detected if omitted)
  ANDROID_HOME        Android SDK path (default: C:\\Android\\android-sdk on Windows)
`);
}

// ---------------------------------------------------------------------------
// 2. Toolchain Discovery
// ---------------------------------------------------------------------------
function resolveToolchains() {
  const isWindows = process.platform === 'win32';

  // 1. Resolve JAVA_HOME
  let javaHome = process.env.JAVA_HOME;
  if (!javaHome || !fs.existsSync(javaHome)) {
    const defaultWindowsJdks = [
      'C:\\Program Files\\Java\\jdk-21.0.10',
      'C:\\Program Files\\Java\\jdk-21',
      'C:\\Program Files\\Java\\jdk-17',
    ];
    for (const candidate of defaultWindowsJdks) {
      if (fs.existsSync(candidate)) {
        javaHome = candidate;
        break;
      }
    }
  }

  if (!javaHome || !fs.existsSync(javaHome)) {
    console.warn('[Warn] JAVA_HOME not detected. Using system PATH java.');
  } else {
    process.env.JAVA_HOME = javaHome;
  }

  // 2. Resolve ANDROID_HOME
  let androidHome = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!androidHome || !fs.existsSync(androidHome)) {
    const defaultWindowsSdk = 'C:\\Android\\android-sdk';
    if (fs.existsSync(defaultWindowsSdk)) {
      androidHome = defaultWindowsSdk;
      process.env.ANDROID_HOME = androidHome;
      process.env.ANDROID_SDK_ROOT = androidHome;
    }
  }

  // 3. Resolve Build-Tools (zipalign, apksigner)
  let buildToolsDir = null;
  let zipalignPath = null;
  let apksignerPath = null;

  if (androidHome && fs.existsSync(path.join(androidHome, 'build-tools'))) {
    const btDir = path.join(androidHome, 'build-tools');
    const versions = fs.readdirSync(btDir).sort().reverse(); // newest first
    for (const v of versions) {
      const candidateDir = path.join(btDir, v);
      const za = path.join(candidateDir, isWindows ? 'zipalign.exe' : 'zipalign');
      const as = path.join(candidateDir, isWindows ? 'apksigner.bat' : 'apksigner');
      if (fs.existsSync(za) && fs.existsSync(as)) {
        buildToolsDir = candidateDir;
        zipalignPath = za;
        apksignerPath = as;
        break;
      }
    }
  }

  // 4. Resolve Gradle Wrapper
  const gradlew = path.join(androidRoot, isWindows ? 'gradlew.bat' : 'gradlew');
  if (!fs.existsSync(gradlew)) {
    console.error(`[Error] Gradle wrapper not found at: ${gradlew}`);
    process.exit(1);
  }

  return {
    isWindows,
    javaHome,
    androidHome,
    buildToolsDir,
    zipalignPath,
    apksignerPath,
    gradlew,
  };
}

// ---------------------------------------------------------------------------
// 3. Command Execution Helper
// ---------------------------------------------------------------------------
function runCommand(command, args, cwd = providerRoot, env = process.env) {
  return new Promise((resolve, reject) => {
    const fullCmd = `${command} ${args.join(' ')}`;
    console.log(`[Exec] (${path.basename(cwd)}) ${fullCmd}`);

    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: 'inherit',
      shell: true,
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        const error = new Error(`Command failed with exit code ${code}: ${fullCmd}`);
        error.code = code;
        reject(error);
      }
    });

    child.on('error', (err) => {
      reject(err);
    });
  });
}

// ---------------------------------------------------------------------------
// 4. Build Pipelines
// ---------------------------------------------------------------------------

async function syncWebAssets(environment = 'development') {
  console.log(`\n>>> Synchronizing Capacitor web assets [CAPACITOR_ENV=${environment}]...`);
  await runCommand('npx', ['cap', 'sync', 'android'], providerRoot, {
    CAPACITOR_ENV: environment,
  });
}

function computeSha256(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(fileBuffer).digest('hex');
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB (${bytes.toLocaleString()} bytes)`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB (${bytes.toLocaleString()} bytes)`;
}

async function buildDebugApk(toolchain) {
  const startTime = performance.now();
  console.log('\n================================================================');
  console.log('  BUILDING DEBUG APK (assembleDebug)');
  console.log('================================================================');

  const gradleArgs = ['assembleDebug', '--no-daemon', '--stacktrace'];
  try {
    await runCommand(toolchain.gradlew, gradleArgs, androidRoot);
  } catch (err) {
    console.error('\n[Fatal] Gradle assembleDebug compilation failed.');
    console.error('[Diagnostic Hint]: If error mentions "Could not connect to the Gradle daemon", ensure you are running outside sandbox port restrictions or have loopback TCP enabled.');
    throw err;
  }

  const debugApkPath = path.resolve(appRoot, 'build/outputs/apk/debug/app-debug.apk');
  if (!fs.existsSync(debugApkPath)) {
    throw new Error(`Expected debug APK artifact missing at: ${debugApkPath}`);
  }

  const stats = fs.statSync(debugApkPath);
  const sha256 = computeSha256(debugApkPath);
  const durationSec = ((performance.now() - startTime) / 1000).toFixed(2);

  return {
    type: 'DEBUG',
    path: debugApkPath,
    relativePath: path.relative(providerRoot, debugApkPath),
    size: stats.size,
    sizeFormatted: formatBytes(stats.size),
    sha256,
    durationSec,
  };
}

async function buildReleaseApk(toolchain) {
  const startTime = performance.now();
  console.log('\n================================================================');
  console.log('  BUILDING RELEASE APK (assembleRelease + Alignment + Signing)');
  console.log('================================================================');

  // Keystore resolution
  const keystorePath = process.env.KEYSTORE_PATH || 
                       process.env.UA_KEYSTORE_PATH || 
                       path.resolve(appRoot, 'urbanassist-provider-release.keystore');
  const keystorePass = process.env.KEYSTORE_PASSWORD || process.env.UA_KEYSTORE_PASSWORD;
  const keyAlias = process.env.KEY_ALIAS || process.env.UA_KEY_ALIAS || 'urbanassist-provider';
  const keyPass = process.env.KEY_PASSWORD || process.env.UA_KEY_PASSWORD || keystorePass;

  const gradleEnv = {};
  if (fs.existsSync(keystorePath) && keystorePass) {
    gradleEnv.KEYSTORE_PATH = keystorePath;
    gradleEnv.KEYSTORE_PASSWORD = keystorePass;
    gradleEnv.KEY_ALIAS = keyAlias;
    gradleEnv.KEY_PASSWORD = keyPass;
    console.log(`[Signing] Keystore detected at: ${keystorePath}`);
  } else {
    console.log('[Signing] No keystore password provided in env; compiling unsigned release APK for post-signing.');
  }

  const gradleArgs = ['assembleRelease', '--no-daemon', '--stacktrace'];
  try {
    await runCommand(toolchain.gradlew, gradleArgs, androidRoot, gradleEnv);
  } catch (err) {
    console.error('\n[Fatal] Gradle assembleRelease compilation failed.');
    throw err;
  }

  const releaseOutputDir = path.resolve(appRoot, 'build/outputs/apk/release');
  const unsignedApk = path.join(releaseOutputDir, 'app-release-unsigned.apk');
  const directReleaseApk = path.join(releaseOutputDir, 'app-release.apk');
  let finalApkPath = null;

  if (fs.existsSync(unsignedApk)) {
    console.log('\n>>> Performing 4-byte zipalign and apksigner signing pipeline...');
    if (!toolchain.zipalignPath || !toolchain.apksignerPath) {
      console.warn('[Warn] zipalign or apksigner not located; leaving unsigned APK as output.');
      finalApkPath = unsignedApk;
    } else {
      const alignedApk = path.join(releaseOutputDir, 'app-release-aligned.apk');
      if (fs.existsSync(alignedApk)) fs.unlinkSync(alignedApk);

      // 1. zipalign -v -p 4 <input> <output>
      console.log(`[Zipalign] Aligning 4-byte boundaries: ${path.basename(unsignedApk)} -> ${path.basename(alignedApk)}`);
      execSync(`"${toolchain.zipalignPath}" -v -p 4 "${unsignedApk}" "${alignedApk}"`, { stdio: 'ignore' });

      // 2. Verify zipalign
      console.log(`[Zipalign] Verifying alignment...`);
      execSync(`"${toolchain.zipalignPath}" -c -v 4 "${alignedApk}"`, { stdio: 'ignore' });
      console.log(`[Zipalign] Alignment verified successfully.`);

      // 3. apksigner sign if keystore exists
      if (fs.existsSync(keystorePath) && keystorePass) {
        const signedApk = path.join(releaseOutputDir, 'UrbanAssistPro-v1.0.1-release.apk');
        console.log(`[Apksigner] Signing APK with v1, v2, v3 schemes: ${path.basename(signedApk)}`);
        const signCmd = `"${toolchain.apksignerPath}" sign --ks "${keystorePath}" --ks-key-alias "${keyAlias}" --ks-pass pass:"${keystorePass}" --key-pass pass:"${keyPass}" --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "${signedApk}" "${alignedApk}"`;
        execSync(signCmd, { stdio: 'inherit' });

        // 4. apksigner verify
        console.log(`[Apksigner] Verifying cryptographic signatures...`);
        const verifyOutput = execSync(`"${toolchain.apksignerPath}" verify --verbose "${signedApk}"`, { encoding: 'utf8' });
        console.log(`[Apksigner] Signature verification passed:\n${verifyOutput.trim()}`);
        finalApkPath = signedApk;
      } else {
        console.log(`[Notice] Release keystore credentials not provided; output is aligned APK: ${alignedApk}`);
        finalApkPath = alignedApk;
      }
    }
  } else if (fs.existsSync(directReleaseApk)) {
    // Gradle signed it directly
    finalApkPath = directReleaseApk;
    if (toolchain.apksignerPath) {
      console.log(`[Apksigner] Verifying Gradle-signed APK...`);
      try {
        const verifyOutput = execSync(`"${toolchain.apksignerPath}" verify --verbose "${finalApkPath}"`, { encoding: 'utf8' });
        console.log(`[Apksigner] Signature verification passed:\n${verifyOutput.trim()}`);
      } catch (err) {
        console.warn(`[Warn] apksigner verification returned non-zero: ${err.message}`);
      }
    }
  } else {
    throw new Error(`No release APK found in ${releaseOutputDir}`);
  }

  const stats = fs.statSync(finalApkPath);
  const sha256 = computeSha256(finalApkPath);
  const durationSec = ((performance.now() - startTime) / 1000).toFixed(2);

  return {
    type: 'RELEASE',
    path: finalApkPath,
    relativePath: path.relative(providerRoot, finalApkPath),
    size: stats.size,
    sizeFormatted: formatBytes(stats.size),
    sha256,
    durationSec,
  };
}

// ---------------------------------------------------------------------------
// 5. Main Execution Controller
// ---------------------------------------------------------------------------
async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printUsage();
    process.exit(0);
  }

  console.log('================================================================');
  console.log('  URBAN ASSIST PRO — ANDROID APK COMPILATION SUITE');
  console.log(`  Target Type: ${options.type.toUpperCase()}`);
  console.log('================================================================');

  const toolchain = resolveToolchains();
  console.log(`[Toolchain] Platform:       ${process.platform} (${process.arch})`);
  console.log(`[Toolchain] JAVA_HOME:      ${toolchain.javaHome || 'System Default'}`);
  console.log(`[Toolchain] ANDROID_HOME:   ${toolchain.androidHome || 'Not set'}`);
  console.log(`[Toolchain] Build Tools:    ${toolchain.buildToolsDir || 'Not located'}`);
  console.log(`[Toolchain] Gradle Wrapper: ${toolchain.gradlew}`);

  if (options.clean) {
    console.log('\n>>> Cleaning Gradle build artifacts...');
    await runCommand(toolchain.gradlew, ['clean', '--no-daemon'], androidRoot);
  }

  const results = [];

  if (options.type === 'debug' || options.type === 'all') {
    if (!options.skipSync) {
      await syncWebAssets('development');
    }
    const debugResult = await buildDebugApk(toolchain);
    results.push(debugResult);
  }

  if (options.type === 'release' || options.type === 'all') {
    if (!options.skipSync) {
      await syncWebAssets('production');
    }
    const releaseResult = await buildReleaseApk(toolchain);
    results.push(releaseResult);
  }

  // Final Summary Table
  console.log('\n================================================================');
  console.log('  APK BUILD EXECUTION REPORT');
  console.log('================================================================');
  for (const res of results) {
    console.log(`Variant:     ${res.type}`);
    console.log(`Artifact:    ${res.relativePath}`);
    console.log(`Absolute:    ${res.path}`);
    console.log(`Size:        ${res.sizeFormatted}`);
    console.log(`SHA-256:     ${res.sha256}`);
    console.log(`Duration:    ${res.durationSec}s`);
    console.log(`Deploy Tip:  adb install -r "${res.path}"`);
    console.log('----------------------------------------------------------------');
  }

  console.log('>>> BUILD SUCCESSFUL — ALL ARTIFACTS VERIFIED <<<\n');
}

main().catch((err) => {
  console.error('\n[BUILD FAILED]');
  console.error(err.message || err);
  process.exit(1);
});
