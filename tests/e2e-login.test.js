import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  getMaxCredentials,
  performMaxLogin
} from '../src/shared/e2e-credentials.js';

test('getMaxCredentials - reads MAX_USER and MAX_PASSWORD from environment object', () => {
  const creds = getMaxCredentials({
    MAX_USER: 'test@example.com',
    MAX_PASSWORD: 'test-password-123'
  });
  assert.equal(creds.user, 'test@example.com');
  assert.equal(creds.password, 'test-password-123');
  assert.equal(creds.isConfigured, true);
});

test('getMaxCredentials - returns isConfigured=false when MAX_USER or MAX_PASSWORD is missing', () => {
  const emptyCreds = getMaxCredentials({});
  assert.equal(emptyCreds.isConfigured, false);

  const partialCreds = getMaxCredentials({ MAX_USER: 'only-user@example.com' });
  assert.equal(partialCreds.isConfigured, false);
});

test('performMaxLogin - fills email and password fields and submits login form via page driver', async () => {
  const actions = [];
  const mockPage = {
    goto: async (url) => actions.push(['goto', url]),
    fill: async (selector, val) => actions.push(['fill', selector, val]),
    click: async (selector) => actions.push(['click', selector]),
    waitForNavigation: async () => actions.push(['waitForNavigation'])
  };

  const ok = await performMaxLogin(mockPage, {
    MAX_USER: 'user@example.com',
    MAX_PASSWORD: 'pw-value'
  });

  assert.equal(ok, true);
  assert.equal(actions[0][0], 'goto');
  assert.equal(
    actions.some((a) => a[0] === 'fill' && a[2] === 'user@example.com'),
    true
  );
  assert.equal(
    actions.some((a) => a[0] === 'fill' && a[2] === 'pw-value'),
    true
  );
});

test('scripts/e2e-login-test.js - fails closed (exitCode != 0) when Playwright is absent and uses #max-subtitles-overlay', async () => {
  const scriptPath = path.join(process.cwd(), 'scripts', 'e2e-login-test.js');

  const missingCreds = spawnSync(process.execPath, [scriptPath], {
    encoding: 'utf-8',
    env: { PATH: process.env.PATH || '' }
  });
  assert.equal(missingCreds.status, 1, 'Missing credentials must exit non-zero');
  assert.match(missingCreds.stderr, /Missing MAX_USER or MAX_PASSWORD/);

  const missingPlaywright = spawnSync(process.execPath, [scriptPath], {
    encoding: 'utf-8',
    env: {
      PATH: process.env.PATH || '',
      MAX_USER: 'e2e-test@example.com',
      MAX_PASSWORD: 'dummy-test-password'
    }
  });
  assert.notEqual(
    missingPlaywright.status,
    0,
    'Missing Playwright runtime must fail closed with non-zero exit code'
  );
  assert.match(missingPlaywright.stderr, /Playwright runtime not installed/i);

  const src = await readFile(scriptPath, 'utf-8');
  const overlaySelectors = [...src.matchAll(/#(max-[a-z0-9-]+-overlay)/g)].map((m) => m[1]);
  assert.ok(overlaySelectors.length > 0, 'E2E script must wait for canonical overlay selector');
  assert.deepEqual([...new Set(overlaySelectors)], ['max-subtitles-overlay']);
  assert.equal(src.includes("'/tmp'"), false, 'E2E script must not hardcode predictable /tmp paths');
  assert.ok(src.includes('mkdtempSync'), 'E2E script must allocate an isolated temp profile via mkdtempSync');
  assert.ok(src.includes('rmSync(userDataDir'), 'E2E script must clean up temp profile in finally');
});
