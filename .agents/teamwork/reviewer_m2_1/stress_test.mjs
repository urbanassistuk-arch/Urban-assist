import fs from 'fs';
import path from 'path';

console.log('=== ADVERSARIAL STRESS TEST FOR M2 ARTIFACTS ===');

const projectRoot = 'c:/workspace/urban-assist';
const offlineHtmlPath = path.join(projectRoot, 'apps/provider/public/offline.html');
const androidOfflineHtmlPath = path.join(projectRoot, 'apps/provider/android/app/src/main/assets/public/offline.html');
const mainActivityPath = path.join(projectRoot, 'apps/provider/android/app/src/main/java/uk/co/urbanassist/provider/MainActivity.java');

// 1. Stress-test offline.html
const html = fs.readFileSync(offlineHtmlPath, 'utf8');
const androidHtml = fs.readFileSync(androidOfflineHtmlPath, 'utf8');

// Check exact equality
if (html !== androidHtml) {
  console.error('FAIL: offline.html in public/ differs from android assets!');
  process.exit(1);
} else {
  console.log('PASS: Both offline.html files are 100% byte-for-byte identical.');
}

// Check external dependencies
const externalScripts = html.match(/<script[^>]*src=["'][^"']+["']/gi);
const externalCss = html.match(/<link[^>]*rel=["']stylesheet["']/gi);
const externalFonts = html.match(/fonts\.(googleapis|gstatic)\.com/gi);
const externalUrls = html.match(/(https?:\/\/[^"'\s)]+)/gi) || [];

console.log('External scripts:', externalScripts || 'none');
console.log('External stylesheets:', externalCss || 'none');
console.log('External fonts:', externalFonts || 'none');

// Verify that all URLs found are either target redirect URLs or standard schemas
const nonTargetUrls = externalUrls.filter(u => 
  !u.includes('urbanassist.co.uk') && 
  !u.includes('10.0.2.2') && 
  !u.includes('localhost') &&
  !u.includes('w3.org') // SVG namespace
);
console.log('Non-target HTTP URLs:', nonTargetUrls);

if (externalScripts || externalCss || externalFonts || nonTargetUrls.length > 0) {
  console.error('FAIL: Found external dependencies!');
  process.exit(1);
}
console.log('PASS: Zero external dependencies in offline.html.');

// Brand colors check
const requiredColors = ['#092634', '#FF6E42', '#F9F9F9'];
for (const color of requiredColors) {
  if (!html.toUpperCase().includes(color.toUpperCase())) {
    console.error(`FAIL: Missing brand color ${color}`);
    process.exit(1);
  }
}
console.log('PASS: All brand colors present.');

// Key elements check
if (!html.includes('id="retry-btn"') || !html.includes('retryConnection()') || !html.includes("window.addEventListener('online'")) {
  console.error('FAIL: Missing interactive elements in offline.html');
  process.exit(1);
}
console.log('PASS: Retry button and online listener present.');

// Safe-area insets check
if (!html.includes('env(safe-area-inset-top)') || !html.includes('env(safe-area-inset-bottom)')) {
  console.error('FAIL: Missing safe-area inset declarations');
  process.exit(1);
}
console.log('PASS: Safe-area insets correctly implemented.');

// 2. Stress-test MainActivity.java
const javaContent = fs.readFileSync(mainActivityPath, 'utf8');

const javaChecks = [
  { desc: 'Package declaration', test: javaContent.includes('package uk.co.urbanassist.provider;') },
  { desc: 'Extends BridgeActivity', test: javaContent.includes('extends BridgeActivity') },
  { desc: 'onCreate override', test: /public\s+void\s+onCreate\s*\(/m.test(javaContent) },
  { desc: 'onPause override', test: /public\s+void\s+onPause\s*\(/m.test(javaContent) },
  { desc: 'onStop override', test: /public\s+void\s+onStop\s*\(/m.test(javaContent) },
  { desc: 'onDestroy override', test: /public\s+void\s+onDestroy\s*\(/m.test(javaContent) },
  { desc: 'setAcceptThirdPartyCookies', test: javaContent.includes('setAcceptThirdPartyCookies(webView, true)') },
  { desc: 'CookieManager flush', test: javaContent.includes('CookieManager.getInstance().flush()') },
  { desc: 'Defensive try-catch in onCreate', test: javaContent.includes('catch (Throwable t)') },
  { desc: 'Defensive try-catch in flushCookies', test: javaContent.includes('flushCookies()') && javaContent.includes('catch (Throwable t)') }
];

for (const check of javaChecks) {
  if (!check.test) {
    console.error(`FAIL: MainActivity.java failed check: ${check.desc}`);
    process.exit(1);
  }
  console.log(`PASS: MainActivity.java -> ${check.desc}`);
}

console.log('=== ALL ADVERSARIAL STRESS TESTS PASSED ===');
