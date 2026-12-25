#!/usr/bin/env node
/**
 * Max Subtitles - Live E2E Login & Subtitle Verification Runner
 * Uses MAX_USER and MAX_PASSWORD environment variables to authenticate and verify subtitles.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_MAX_LOGIN_URL,
  DEFAULT_MAX_WATCH_URL,
  getMaxCredentials,
  performMaxLogin
} from '../src/shared/e2e-credentials.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_ROOT = path.resolve(__dirname, '..');

async function main() {
  const creds = getMaxCredentials(process.env);
  if (!creds.isConfigured) {
    console.error(
      '[MaxSubtitles E2E] Missing MAX_USER or MAX_PASSWORD environment variables.\n' +
        'Run with:\n' +
        '  MAX_USER="your_email" MAX_PASSWORD="your_password" npm run test:e2e'
    );
    process.exitCode = 1;
    return;
  }

  const watchUrl = process.env.MAX_WATCH_URL || DEFAULT_MAX_WATCH_URL;
  console.log(`[MaxSubtitles E2E] Credentials detected for user: ${creds.user.slice(0, 3)}***`);
  console.log(`[MaxSubtitles E2E] Extension path: ${EXTENSION_ROOT}`);
  console.log(`[MaxSubtitles E2E] Target watch URL: ${watchUrl}`);

  let playwright;
  try {
    playwright = await import('playwright');
  } catch (_) {
    console.error(
      '[MaxSubtitles E2E] Playwright runtime not installed locally; install Playwright before running live E2E.'
    );
    process.exitCode = 1;
    return;
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'max-subtitles-e2e-'));
  fs.chmodSync(userDataDir, 0o700);
  let context;
  try {
    context = await playwright.chromium.launchPersistentContext(userDataDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${EXTENSION_ROOT}`,
        `--load-extension=${EXTENSION_ROOT}`
      ]
    });
    const page = await context.newPage();
    await performMaxLogin(page, process.env, { loginUrl: DEFAULT_MAX_LOGIN_URL });
    await page.goto(watchUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#max-subtitles-overlay', { timeout: 30000 });
    console.log('[MaxSubtitles E2E] #max-subtitles-overlay mounted and verified.');
  } finally {
    try {
      if (context) {
        await context.close();
      }
    } finally {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error('[MaxSubtitles E2E] Error:', err.message);
  process.exitCode = 1;
});
