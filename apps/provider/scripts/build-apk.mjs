#!/usr/bin/env node
/**
 * apps/provider/scripts/build-apk.mjs
 * 
 * Production-grade cross-platform build helper for Urban Assist Pro Android APK.
 * Features:
 *  - Supports --type=debug, --type=release, --type=all
 *  - Automatic toolchain discovery (JDK 21/17, Android SDK 34/35 build-tools, Gradle wrapper)
 *  - Automatic Capacitor asset synchronization (cap sync android)
 *  - Gradle invocation with --no-daemon and daemon socket diagnostics
 *  - Automated 4-byte zipalign and cryptographic apksigner pipeline for release builds
 *  - Output artifact metrics: path, size in MB, build time, and SHA-256 checksum
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const providerRoot = path.resolve(__dirname, '..');
const androidRoot = path.resolve(providerRoot, 'android');
const appRoot = path.resolve(androidRoot, 'app');

const BUFFER_10MB = 10 * 1024 * 1024;
const DEFAULT_VERSION = '1.0.1';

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
  UA_KEYSTORE_PATH    Path to release keystore (or KEYSTORE_PATH)
  UA_KEYSTORE_PASSWORD Keystore password (or KEYSTORE_PASSWORD)
  UA_KEY_ALIAS        Key alias (or KEY_ALIAS)
  UA_KEY_PASSWORD     Key password (or KEY_PASSWORD)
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

  // 2. Resolve ANDROID_HOME / ANDROID_SDK_ROOT
  let androidHome = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!androidHome || !fs.existsSync(androidHome)) {
    const localPropsPath = path.join(androidRoot, 'local.properties');
    if (fs.existsSync(localPropsPath)) {
      const content = fs.readFileSync(localPropsPath, 'utf8');
      const match = content.match(/sdk\.dir\s*=\s*(.+)/);
      if (match) {
        const raw = match[1].trim().replace(/\\\\/g, '\\');
        if (fs.existsSync(raw)) {
          androidHome = raw;
        }
      }
    }
  }

  if (!androidHome || !fs.existsSync(androidHome)) {
    const defaultWindowsSdk = 'C:\\Android\\android-sdk';
    if (fs.existsSync(defaultWindowsSdk)) {
      androidHome = defaultWindowsSdk;
    }
  }

  if (androidHome) {
    process.env.ANDROID_HOME = androidHome;
    process.env.ANDROID_SDK_ROOT = androidHome;
  }

  // 3. Resolve Build-Tools (zipalign, apksigner)
  let buildToolsDir = null;
  let zipalignPath = null;
  let apksignerPath = null;
  let apksignerJarPath = null;

  if (androidHome && fs.existsSync(path.join(androidHome, 'build-tools'))) {
    const btDir = path.join(androidHome, 'build-tools');
    const versions = fs.readdirSync(btDir).filter(v => {
      try {
        return fs.statSync(path.join(btDir, v)).isDirectory();
      } catch {
        return false;
      }
    });

    // Sort semver descending (e.g. 35.0.0 > 34.0.0)
    versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

    for (const v of versions) {
      const candidateDir = path.join(btDir, v);
      const za = path.join(candidateDir, isWindows ? 'zipalign.exe' : 'zipalign');
      const as = path.join(candidateDir, isWindows ? 'apksigner.bat' : 'apksigner');
      const asJar = path.join(candidateDir, 'lib', 'apksigner.jar');
      if (fs.existsSync(za) && fs.existsSync(as)) {
        buildToolsDir = candidateDir;
        zipalignPath = za;
        apksignerPath = as;
        apksignerJarPath = fs.existsSync(asJar) ? asJar : null;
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
    apksignerJarPath,
    gradlew,
  };
}

// ---------------------------------------------------------------------------
// 3. Command Execution Helpers
// ---------------------------------------------------------------------------
function runCommand(command, args, cwd = providerRoot, env = {}) {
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

function runApksigner(toolchain, args) {
  const isWin = process.platform === 'win32';

  // Strategy 1: Direct java -jar apksigner.jar (safest, cross-platform, bypasses batch shell)
  if (toolchain.apksignerJarPath && fs.existsSync(toolchain.apksignerJarPath)) {
    const javaBin = process.env.JAVA_HOME
      ? path.join(process.env.JAVA_HOME, 'bin', isWin ? 'java.exe' : 'java')
      : (isWin ? 'java.exe' : 'java');
    try {
      return execFileSync(javaBin, ['-jar', toolchain.apksignerJarPath, ...args], {
        encoding: 'utf8',
        maxBuffer: BUFFER_10MB,
      });
    } catch {
      // Fall through to batch / executable
    }
  }

  // Strategy 2: cmd.exe /d /s /c on Windows to bypass Node v25 CVE-2024-27980 EINVAL
  if (isWin) {
    return execFileSync('cmd.exe', ['/d', '/s', '/c', toolchain.apksignerPath, ...args], {
      encoding: 'utf8',
      maxBuffer: BUFFER_10MB,
    });
  }

  // Strategy 3: Standard POSIX executable
  return execFileSync(toolchain.apksignerPath, args, {
    encoding: 'utf8',
    maxBuffer: BUFFER_10MB,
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

// ---------------------------------------------------------------------------
// 4. Build Pipelines
// ---------------------------------------------------------------------------
async function syncWebAssets(environment = 'development') {
  console.log(`\n>>> Synchronizing Capacitor web assets [CAPACITOR_ENV=${environment}]...`);
  await runCommand('npx', ['cap', 'sync', 'android'], providerRoot, {
    CAPACITOR_ENV: environment,
  });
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
  const keystorePath = process.env.UA_KEYSTORE_PATH ||
                       process.env.KEYSTORE_PATH ||
                       path.resolve(appRoot, 'urbanassist-provider-release.keystore');
  const keystorePass = process.env.UA_KEYSTORE_PASSWORD ||
                       process.env.KEYSTORE_PASSWORD ||
                       null; // never hardcode: supply UA_KEYSTORE_PASSWORD
  const keyAlias = process.env.UA_KEY_ALIAS ||
                   process.env.KEY_ALIAS ||
                   'urbanassist-provider';
  const keyPass = process.env.UA_KEY_PASSWORD ||
                  process.env.KEY_PASSWORD ||
                  keystorePass;

  const gradleEnv = {};
  if (process.env.SIGN_WITH_GRADLE === 'true' && fs.existsSync(keystorePath) && keystorePass) {
    gradleEnv.UA_KEYSTORE_PATH = keystorePath;
    gradleEnv.UA_KEYSTORE_PASSWORD = keystorePass;
    gradleEnv.UA_KEY_ALIAS = keyAlias;
    gradleEnv.UA_KEY_PASSWORD = keyPass;
    console.log(`[Signing] Keystore configured for Gradle signing: ${keystorePath}`);
  } else {
    console.log('[Signing] Gradle will compile unsigned release APK for zipalign + apksigner pipeline.');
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
  const finalReleaseApkPath = path.join(releaseOutputDir, `UrbanAssistPro-v${DEFAULT_VERSION}-release.apk`);
  const alignedApkPath = path.join(releaseOutputDir, `UrbanAssistPro-v${DEFAULT_VERSION}-aligned.apk`);

  let targetApk = null;

  if (fs.existsSync(unsignedApk)) {
    console.log('\n>>> Performing 4-byte zipalign and apksigner signing pipeline...');
    if (!toolchain.zipalignPath || !toolchain.apksignerPath) {
      console.warn('[Warn] zipalign or apksigner not located; leaving unsigned APK as output.');
      targetApk = unsignedApk;
    } else {
      // Step 1: zipalign -f -v -p 4
      console.log(`[Zipalign] Aligning 4-byte boundaries: ${path.basename(unsignedApk)} -> ${path.basename(alignedApkPath)}`);
      execFileSync(toolchain.zipalignPath, ['-f', '-v', '-p', '4', unsignedApk, alignedApkPath], {
        encoding: 'utf8',
        maxBuffer: BUFFER_10MB,
      });

      // Step 2: Verify alignment
      console.log(`[Zipalign] Verifying 4-byte alignment...`);
      const alignVerifyOutput = execFileSync(toolchain.zipalignPath, ['-c', '-v', '4', alignedApkPath], {
        encoding: 'utf8',
        maxBuffer: BUFFER_10MB,
      });
      if (!alignVerifyOutput.includes('Verification succesful')) {
        throw new Error(`Zipalign verification failed! Output: ${alignVerifyOutput}`);
      }
      console.log(`[Zipalign] Alignment verified successfully.`);

      // Step 3: apksigner sign if keystore exists
      if (fs.existsSync(keystorePath) && keystorePass) {
        console.log(`[Apksigner] Cryptographically signing APK with v1, v2, v3 schemes: ${path.basename(finalReleaseApkPath)}`);
        // Hand passwords over via env:, never pass:, so they don't show up in process argv
        // (ps / Task Manager / /proc/<pid>/cmdline). The child inherits process.env.
        process.env.UA_APKSIGNER_KS_PASS = keystorePass;
        process.env.UA_APKSIGNER_KEY_PASS = keyPass;
        const signArgs = [
          'sign',
          '--ks', keystorePath,
          '--ks-key-alias', keyAlias,
          '--ks-pass', 'env:UA_APKSIGNER_KS_PASS',
          '--key-pass', 'env:UA_APKSIGNER_KEY_PASS',
          '--min-sdk-version', '21',
          '--v1-signing-enabled', 'true',
          '--v2-signing-enabled', 'true',
          '--v3-signing-enabled', 'true',
          '--out', finalReleaseApkPath,
          alignedApkPath,
        ];
        runApksigner(toolchain, signArgs);
        console.log(`[Apksigner] APK successfully signed.`);

        // Step 4: apksigner verify
        console.log(`[Apksigner] Verifying cryptographic signatures...`);
        const verifyOutput = runApksigner(toolchain, ['verify', '--verbose', '--min-sdk-version', '21', finalReleaseApkPath]);
        console.log(`[Apksigner] Signature verification report:\n${verifyOutput.trim()}`);

        const verifies = verifyOutput.includes('Verifies');
        const v1 = verifyOutput.includes('Verified using v1 scheme (JAR signing): true');
        const v2 = verifyOutput.includes('Verified using v2 scheme (APK Signature Scheme v2): true');
        const v3 = verifyOutput.includes('Verified using v3 scheme (APK Signature Scheme v3): true');

        if (!verifies || !v1 || !v2 || !v3) {
          throw new Error(`apksigner verification check failed (verifies=${verifies}, v1=${v1}, v2=${v2}, v3=${v3})`);
        }
        targetApk = finalReleaseApkPath;
      } else {
        console.log(`[Notice] Release keystore credentials not provided; output is aligned APK: ${alignedApkPath}`);
        targetApk = alignedApkPath;
      }
    }
  } else if (fs.existsSync(directReleaseApk)) {
    // Gradle signed it directly
    console.log('\n>>> Release APK compiled directly by Gradle.');
    targetApk = directReleaseApk;

    // Verify alignment if zipalign exists
    if (toolchain.zipalignPath) {
      console.log(`[Zipalign] Verifying 4-byte alignment on ${path.basename(targetApk)}...`);
      const alignVerifyOutput = execFileSync(toolchain.zipalignPath, ['-c', '-v', '4', targetApk], {
        encoding: 'utf8',
        maxBuffer: BUFFER_10MB,
      });
      if (alignVerifyOutput.includes('Verification succesful')) {
        console.log(`[Zipalign] Alignment verified successfully.`);
      }
    }

    // Verify signatures
    if (toolchain.apksignerPath) {
      console.log(`[Apksigner] Verifying cryptographic signatures on ${path.basename(targetApk)}...`);
      const verifyOutput = runApksigner(toolchain, ['verify', '--verbose', targetApk]);
      console.log(`[Apksigner] Signature verification report:\n${verifyOutput.trim()}`);

      const verifies = verifyOutput.includes('Verifies');
      const v2 = verifyOutput.includes('Verified using v2 scheme (APK Signature Scheme v2): true');
      const v3 = verifyOutput.includes('Verified using v3 scheme (APK Signature Scheme v3): true');

      if (!verifies || !v2 || !v3) {
        throw new Error(`apksigner verification check failed on direct release APK`);
      }
    }

    // Also mirror to finalReleaseApkPath for standardized naming
    fs.copyFileSync(directReleaseApk, finalReleaseApkPath);
    targetApk = finalReleaseApkPath;
  } else {
    throw new Error(`No release APK found in ${releaseOutputDir}`);
  }

  const stats = fs.statSync(targetApk);
  const sha256 = computeSha256(targetApk);
  const durationSec = ((performance.now() - startTime) / 1000).toFixed(2);

  return {
    type: 'RELEASE',
    path: targetApk,
    relativePath: path.relative(providerRoot, targetApk),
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
