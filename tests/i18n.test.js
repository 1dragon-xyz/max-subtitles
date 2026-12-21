import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SUPPORTED_LANGUAGES } from '../src/shared/languages.js';

const ROOT_DIR = process.cwd();
const LOCALES_DIR = path.join(ROOT_DIR, '_locales');

test('_locales - all 16 supported CWS locales exist with aligned keys and CWS length limits', () => {
  const enPath = path.join(LOCALES_DIR, 'en', 'messages.json');
  assert.equal(fs.existsSync(enPath), true, '_locales/en/messages.json must exist');

  const enMsgs = JSON.parse(fs.readFileSync(enPath, 'utf-8'));
  const expectedKeys = Object.keys(enMsgs).sort();
  assert.ok(expectedKeys.length >= 25, 'en messages should contain all popup and manifest keys');

  for (const lang of SUPPORTED_LANGUAGES) {
    const filePath = path.join(LOCALES_DIR, lang.cwsLocale, 'messages.json');
    assert.equal(fs.existsSync(filePath), true, `Missing locale file: ${lang.cwsLocale}`);

    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    const keys = Object.keys(parsed).sort();

    assert.deepEqual(keys, expectedKeys, `Key mismatch in locale ${lang.cwsLocale}`);

    for (const k of keys) {
      assert.equal(typeof parsed[k].message, 'string', `${lang.cwsLocale}.${k} must have string message`);
      assert.ok(parsed[k].message.trim().length > 0, `${lang.cwsLocale}.${k} must be non-empty`);
    }

    assert.ok(
      parsed.extName.message.startsWith('Max Subtitles'),
      `${lang.cwsLocale}.extName must start with Max Subtitles`
    );
    assert.ok(
      parsed.extName.message.length <= 45,
      `${lang.cwsLocale}.extName exceeds 45 chars (${parsed.extName.message.length})`
    );
    assert.ok(
      parsed.extDescription.message.length <= 132,
      `${lang.cwsLocale}.extDescription exceeds 132 chars (${parsed.extDescription.message.length})`
    );
    assert.equal(
      /max vietsub|0ms/i.test(raw),
      false,
      `${lang.cwsLocale} must not contain legacy Max VietSub or 0ms hype copy`
    );
  }
});
