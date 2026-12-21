import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

test('manifest.json - conforms to MV3, i18n default_locale, and minimal permissions', () => {
  const manifestPath = path.join(ROOT_DIR, 'manifest.json');
  assert.equal(fs.existsSync(manifestPath), true, 'manifest.json must exist');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  const enLocale = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, '_locales/en/messages.json'), 'utf-8')
  );

  assert.equal(manifest.manifest_version, 3, 'manifest_version must be 3');
  assert.equal(manifest.default_locale, 'en', 'default_locale must be en');
  assert.equal(manifest.name, '__MSG_extName__', 'manifest.name must use i18n token');
  assert.equal(manifest.description, '__MSG_extDescription__', 'manifest.description must use i18n token');
  assert.ok(enLocale.extName.message.startsWith('Max Subtitles'));
  assert.ok(enLocale.extDescription.message.includes('HBO Max'));
  assert.equal(manifest.version, '1.1.0');

  assert.equal(manifest.background.service_worker, 'src/background/service-worker.js');
  assert.equal(manifest.background.type, 'module');

  assert.ok(manifest.permissions.includes('storage'));
  assert.equal(manifest.permissions.includes('activeTab'), false);

  const hosts = manifest.host_permissions;
  assert.ok(hosts.some((h) => h.includes('max.com')));
  assert.ok(hosts.some((h) => h.includes('hbomax.com')));
  assert.ok(hosts.some((h) => h.includes('translate.googleapis.com')));

  const cs = manifest.content_scripts[0];
  assert.ok(cs.js.includes('src/content/content.js'));
  assert.ok(cs.css.includes('src/content/overlay.css'));

  assert.equal(manifest.action.default_popup, 'src/popup/popup.html');
  for (const sz of ['16', '32', '48', '128']) {
    assert.ok(fs.existsSync(path.join(ROOT_DIR, manifest.icons[sz])), `Missing icon ${sz}`);
  }
});

test('popup UI files - Cinema Console controls, motion hygiene, and zero HBO trade dress', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'src/popup/popup.html'), 'utf-8');
  const js = fs.readFileSync(path.join(ROOT_DIR, 'src/popup/popup.js'), 'utf-8');
  const css = fs.readFileSync(path.join(ROOT_DIR, 'src/popup/popup.css'), 'utf-8');

  assert.ok(html.includes('id="toggle-enabled"'));
  assert.ok(html.includes('id="target-lang"'));
  assert.ok(html.includes('id="mode-group"'));
  assert.ok(html.includes('id="font-size"'));
  assert.ok(html.includes('id="btn-diagnostics"'));
  assert.ok(html.includes('popup.css'));
  assert.ok(html.includes('popup.js'));

  assert.ok(js.includes('chrome.storage') || js.includes('storage'));
  assert.ok(js.includes('SUPPORTED_LANGUAGES'));
  assert.ok(js.includes('GET_DIAGNOSTICS'));

  // Zero banned patterns or HBO royal-blue/purple trade dress
  assert.equal(css.includes('#002be7'), false, 'popup.css must not imitate HBO blue');
  assert.equal(css.includes('#7928ca'), false, 'popup.css must not imitate HBO purple');
  assert.equal(/transition:\s*all\b/i.test(css), false, 'popup.css must never use transition: all');
  assert.ok(css.includes('prefers-reduced-motion: reduce'), 'popup.css must honor reduced motion');
});

test('overlay.css - hides native HBO captions safely and supports Dual & reduced motion', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'src/content/overlay.css'), 'utf-8');
  assert.ok(css.includes('::cue'));
  assert.ok(css.includes('#max-subtitles-overlay'));
  assert.ok(css.includes('.max-sub-line'));
  assert.ok(css.includes('.max-sub-line--secondary'));
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
  assert.equal(css.includes('.max-subtitles-active [data-testid*="subtitle"]'), false);
  assert.equal(css.includes('.max-subtitles-active div[class*="subtitle"]'), false);
  assert.match(css, /(^|\n)\[data-max-subtitles-hidden="true"\]\s*\{[^}]*visibility:\s*hidden/);
});

test('service-worker.js, page-hook.js, and content.js - single-source modules & clean architecture', () => {
  const swContent = fs.readFileSync(path.join(ROOT_DIR, 'src/background/service-worker.js'), 'utf-8');
  const contentJs = fs.readFileSync(path.join(ROOT_DIR, 'src/content/content.js'), 'utf-8');
  const pageHookJs = fs.readFileSync(path.join(ROOT_DIR, 'src/content/page-hook.js'), 'utf-8');

  assert.ok(swContent.includes('chrome.runtime.onMessage'));
  assert.ok(swContent.includes('TRANSLATE_CUE'));
  assert.ok(swContent.includes('max_subtitles_cache_v3'));
  assert.ok(swContent.includes('createGoogleTranslateAdapter'));

  assert.ok(contentJs.includes('max-subtitles-overlay'));
  assert.ok(contentJs.includes('notranslate'));
  assert.ok(contentJs.includes('captureAndTurnOffSubtitles'));
  assert.ok(contentJs.includes('selectBestVideoElement'));
  assert.ok(contentJs.includes('findNativeCaptionElements'));
  assert.ok(contentJs.includes('GET_DIAGNOSTICS'));
  assert.ok(contentJs.includes('maxSubtitlesDebug'));

  assert.ok(pageHookJs.includes('MAX_SUBTITLES_PAGE_HOOK'));
});

test('CHROMEWEBSTORE.md - conforms to CWS listing, privacy, disclaimer, and as-is notice', () => {
  const content = fs.readFileSync(path.join(ROOT_DIR, 'CHROMEWEBSTORE.md'), 'utf-8');
  assert.ok(content.includes('## Store Listing'));
  assert.ok(content.includes('Single Purpose'));
  assert.ok(content.includes('## Permissions Justification'));
  assert.ok(content.includes('## Privacy & Data Use'));
  assert.ok(content.includes('chrome.storage.sync'));
  assert.ok(content.includes('Disclaimer:'));
  assert.equal(/0ms latency/i.test(content), false, 'Must not overpromise 0ms latency');
});
