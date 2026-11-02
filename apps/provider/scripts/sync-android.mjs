#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const providerRoot = path.resolve(__dirname, '..');

const env = process.argv[2] || process.env.CAPACITOR_ENV || 'development';
console.log(`[Capacitor Sync] Target Environment: CAPACITOR_ENV=${env}`);

const child = spawn('npx cap sync android', {
  cwd: providerRoot,
  env: { ...process.env, CAPACITOR_ENV: env },
  stdio: 'inherit',
  shell: true,
});

child.on('close', (code) => {
  if (code !== 0) {
    console.error(`[Capacitor Sync] Failed with exit code ${code}`);
    process.exit(code ?? 1);
  }
  console.log('[Capacitor Sync] Sync completed successfully.');
});
