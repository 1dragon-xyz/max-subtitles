import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SAMPLE_ORIGINAL_CUE,
  SUPPORTED_LANGUAGES,
  getDefaultSettings,
  getLanguageMeta,
  normalizeSettings
} from '../src/shared/languages.js';
import {
  formatBackdropColor,
  formatDualSubtitleHtml
} from '../src/shared/overlay-helper.js';
import { buildTranslationCacheKey } from '../src/shared/translator.js';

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

test('service-worker runtime - hydrates v3 cache, purges legacy keys, and handles messages', async () => {
  const prevChrome = globalThis.chrome;
  const listeners = [];
  const removedKeys = [];
  const cachedKey = buildTranslationCacheKey('Hello world', 'en', 'vi');
  const localStore = {
    max_subtitles_cache_v3: [[cachedKey, 'Xin chào thế giới']]
  };
  const syncStore = {
    enabled: true,
    targetLang: 'ja',
    displayMode: 'dual',
    fontSize: 32
  };

  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({ ...localStore }),
        set: async (obj) => Object.assign(localStore, obj),
        remove: (keys, cb) => {
          removedKeys.push(...keys);
          if (typeof cb === 'function') {
            cb();
            return undefined;
          }
          return Promise.resolve();
        }
      },
      sync: {
        get: (_keys, cb) => cb({ ...syncStore })
      }
    },
    runtime: {
      onMessage: {
        addListener: (fn) => listeners.push(fn)
      }
    }
  };

  try {
    await import('../src/background/service-worker.js');
    // Allow startup hydrateCache() microtasks to settle
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(listeners.length, 1, 'service-worker must register an onMessage listener');
    const onMessage = listeners[0];

    assert.ok(
      removedKeys.includes('max_vietsub_cache_v1') && removedKeys.includes('max_vietsub_cache_v2'),
      'service-worker must purge legacy unscoped cache keys on startup'
    );

    // 1. GET_SETTINGS returns normalized settings from chrome.storage.sync
    const settingsResp = await new Promise((resolve) => {
      const keepOpen = onMessage({ type: 'GET_SETTINGS' }, {}, resolve);
      assert.equal(keepOpen, true);
    });
    assert.deepEqual(settingsResp.settings, normalizeSettings(syncStore));

    // 2. TRANSLATE_CUE resolves hydrated cache hit without outbound network call
    const translateResp = await new Promise((resolve) => {
      const keepOpen = onMessage(
        { type: 'TRANSLATE_CUE', text: 'Hello world', sourceLang: 'en', targetLang: 'vi' },
        {},
        resolve
      );
      assert.equal(keepOpen, true);
    });
    assert.equal(translateResp.translatedText, 'Xin chào thế giới');
    assert.equal(translateResp.cached, true);
    assert.equal(translateResp.targetLang, 'vi');

    // 3. Empty cue short-circuits synchronously
    let emptyResp = null;
    const emptyAsync = onMessage(
      { type: 'TRANSLATE_CUE', text: '   ', sourceLang: 'en', targetLang: 'vi' },
      {},
      (resp) => {
        emptyResp = resp;
      }
    );
    assert.equal(emptyAsync, false);
    assert.equal(emptyResp.cached, false);

    // 4. CLEAR_CACHE removes v3 + legacy storage keys
    const clearResp = await new Promise((resolve) => {
      const keepOpen = onMessage({ type: 'CLEAR_CACHE' }, {}, resolve);
      assert.equal(keepOpen, true);
    });
    assert.equal(clearResp.success, true);
    assert.ok(removedKeys.includes('max_subtitles_cache_v3'));

    // 5. Unknown message types are ignored cleanly
    assert.equal(onMessage({ type: 'UNKNOWN_MESSAGE' }, {}, () => {}), false);
  } finally {
    if (prevChrome === undefined) {
      delete globalThis.chrome;
    } else {
      globalThis.chrome = prevChrome;
    }
  }
});

test('popup preview pipeline - normalizes settings and renders Cinema Stage cues across locales', () => {
  const defaults = getDefaultSettings();
  assert.equal(defaults.enabled, true);
  assert.equal(SUPPORTED_LANGUAGES.length, 16);

  for (const lang of SUPPORTED_LANGUAGES) {
    const meta = getLanguageMeta(lang.code);
    const normalized = normalizeSettings({
      targetLang: lang.code,
      displayMode: 'dual',
      fontSize: 28,
      backdropOpacity: 0.72
    });
    const html = formatDualSubtitleHtml(meta.sampleCue, SAMPLE_ORIGINAL_CUE, {
      displayMode: normalized.displayMode,
      targetLang: normalized.targetLang,
      sourceLang: 'en'
    });
    assert.ok(html.includes('max-sub-line'), `Missing primary cue markup for ${lang.code}`);
    if (lang.code === 'en') {
      assert.equal(
        html.includes('max-sub-line--secondary'),
        false,
        'Identical source/target cue should deduplicate secondary line for en'
      );
    } else {
      assert.ok(
        html.includes('max-sub-line--secondary'),
        `Missing secondary dual-mode cue markup for ${lang.code}`
      );
    }
  }
  assert.equal(formatBackdropColor(0), 'transparent');
  assert.equal(formatBackdropColor(0.72), 'rgba(8, 10, 15, 0.72)');
});

test('page-hook runtime - intercepts TextTrack.addCue, WebVTT fetch, and TTML XHR', async () => {
  const prevWindow = globalThis.window;
  const prevTextTrack = globalThis.TextTrack;
  const prevXHR = globalThis.XMLHttpRequest;

  const postedMessages = [];
  const origAddCueCalls = [];

  class FakeTextTrack {}
  FakeTextTrack.prototype.addCue = function (cue) {
    origAddCueCalls.push(cue);
  };

  class FakeXHR {
    constructor() {
      this._listeners = {};
      this.responseType = 'text';
      this.responseText = '';
    }
    addEventListener(type, fn) {
      this._listeners[type] = this._listeners[type] || [];
      this._listeners[type].push(fn);
    }
    open() {}
    send() {
      for (const fn of this._listeners.load || []) {
        fn.call(this);
      }
    }
  }

  const vttPayload = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.500\n<b>Winter is coming</b>\n';
  const vttBuffer = new TextEncoder().encode(vttPayload).buffer;

  globalThis.TextTrack = FakeTextTrack;
  globalThis.XMLHttpRequest = FakeXHR;
  globalThis.window = {
    postMessage: (msg) => postedMessages.push(msg),
    fetch: async () => ({
      headers: { get: () => 'text/vtt' },
      clone: () => ({ arrayBuffer: async () => vttBuffer })
    })
  };

  try {
    await import('../src/content/page-hook.js');
    assert.equal(globalThis.window.__MAX_SUBTITLES_HOOK_INSTALLED__, true);

    // 1. TextTrack.prototype.addCue interception
    const track = new FakeTextTrack();
    track.addCue({ startTime: 2.0, endTime: 4.5, text: '<i>Hello &amp; welcome</i>' });
    assert.equal(origAddCueCalls.length, 1);

    // 2. window.fetch WebVTT interception
    await globalThis.window.fetch('https://cdn.max.com/subs/en.vtt');
    await new Promise((resolve) => setImmediate(resolve));

    // 3. XMLHttpRequest TTML interception
    const xhr = new FakeXHR();
    xhr.responseText =
      '<tt><body><div><p begin="00:00:05.000" end="00:00:07.500">Hold the door!</p></div></body></tt>';
    xhr.open('GET', 'https://cdn.max.com/subs/en.ttml');
    xhr.send();

    assert.equal(postedMessages.length, 3);
    assert.equal(postedMessages[0].source, 'MAX_SUBTITLES_PAGE_HOOK');
    assert.equal(postedMessages[0].sourceType, 'addCue');
    assert.deepEqual(postedMessages[0].cues, [{ startTime: 2.0, endTime: 4.5, text: 'Hello & welcome' }]);

    assert.equal(postedMessages[1].sourceType, 'network');
    assert.deepEqual(postedMessages[1].cues, [{ startTime: 1.0, endTime: 3.5, text: 'Winter is coming' }]);

    assert.equal(postedMessages[2].sourceType, 'network');
    assert.deepEqual(postedMessages[2].cues, [{ startTime: 5.0, endTime: 7.5, text: 'Hold the door!' }]);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevTextTrack === undefined) delete globalThis.TextTrack;
    else globalThis.TextTrack = prevTextTrack;
    if (prevXHR === undefined) delete globalThis.XMLHttpRequest;
    else globalThis.XMLHttpRequest = prevXHR;
  }
});

test('popup runtime - hydrates controls, updates Cinema Stage preview, and broadcasts settings', async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevChrome = globalThis.chrome;
  const prevRAF = globalThis.requestAnimationFrame;

  const makeEl = (id = '', attrs = {}) => {
    const classes = new Set();
    const listeners = {};
    const styleProps = {};
    const children = [];
    return {
      id,
      attrs: { ...attrs },
      children,
      value: '',
      checked: false,
      hidden: false,
      textContent: '',
      innerHTML: '',
      min: '16',
      max: '44',
      offsetHeight: 100,
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        toggle: (c, force) => {
          const on = force === undefined ? !classes.has(c) : Boolean(force);
          if (on) classes.add(c);
          else classes.delete(c);
        },
        contains: (c) => classes.has(c)
      },
      style: {
        setProperty: (k, v) => {
          styleProps[k] = v;
        },
        getPropertyValue: (k) => styleProps[k] || ''
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      getAttribute(k) {
        return this.attrs[k] ?? null;
      },
      removeAttribute(k) {
        delete this.attrs[k];
      },
      appendChild(child) {
        children.push(child);
        return child;
      },
      addEventListener(type, fn) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      dispatch(type) {
        for (const fn of listeners[type] || []) fn();
      }
    };
  };

  const elements = {
    'toggle-enabled': makeEl('toggle-enabled'),
    'status-indicator': makeEl('status-indicator'),
    'status-text': makeEl('status-text'),
    'cinema-stage': makeEl('cinema-stage'),
    'stage-cue-anchor': makeEl('stage-cue-anchor'),
    'preview-text': makeEl('preview-text'),
    'stage-paused-note': makeEl('stage-paused-note'),
    'target-lang': makeEl('target-lang'),
    'mode-group': makeEl('mode-group'),
    'font-size': makeEl('font-size'),
    'font-size-value': makeEl('font-size-value'),
    'btn-diagnostics': makeEl('btn-diagnostics'),
    'version-label': makeEl('version-label')
  };
  const body = makeEl('body');
  body.classList.add('is-hydrating');
  const modeButtons = [
    makeEl('', { 'data-mode': 'translated' }),
    makeEl('', { 'data-mode': 'dual' })
  ];
  const docListeners = {};
  const savedSettings = [];
  const tabMessages = [];

  globalThis.window = { location: { search: '' } };
  globalThis.requestAnimationFrame = (cb) => cb();
  globalThis.document = {
    documentElement: { lang: '', dir: 'ltr' },
    body,
    createElement: () => makeEl(),
    getElementById: (id) => elements[id] || null,
    querySelectorAll: (sel) => (sel === '.segment-btn' ? modeButtons : []),
    addEventListener: (type, fn) => {
      docListeners[type] = docListeners[type] || [];
      docListeners[type].push(fn);
    }
  };
  globalThis.chrome = {
    i18n: { getUILanguage: () => 'en', getMessage: () => '' },
    runtime: { getManifest: () => ({ version: '1.1.0' }) },
    storage: {
      sync: {
        get: (_k, cb) => cb({ enabled: true, targetLang: 'vi', displayMode: 'dual', fontSize: 28 }),
        set: (obj, cb) => {
          savedSettings.push(obj);
          if (cb) cb();
        }
      }
    },
    tabs: {
      query: (_q, cb) => cb([{ id: 42 }]),
      sendMessage: (tabId, msg) => {
        tabMessages.push({ tabId, msg });
        return Promise.resolve();
      }
    }
  };

  try {
    await import('../src/popup/popup.js');
    for (const fn of docListeners.DOMContentLoaded || []) fn();

    assert.equal(elements['target-lang'].children.length, 16);
    assert.equal(elements['version-label'].textContent, 'v1.1.0');
    assert.equal(elements['status-text'].textContent, 'Active');
    assert.equal(elements['font-size-value'].textContent, '28px');
    assert.equal(body.classList.contains('is-hydrating'), false);
    assert.ok(elements['preview-text'].innerHTML.includes('max-sub-line--secondary'));

    // Switching language persists normalized settings and broadcasts SETTINGS_CHANGED
    elements['target-lang'].value = 'ja';
    elements['target-lang'].dispatch('change');
    assert.equal(savedSettings.at(-1).targetLang, 'ja');
    assert.equal(tabMessages.at(-1).tabId, 42);
    assert.equal(tabMessages.at(-1).msg.type, 'SETTINGS_CHANGED');
    assert.equal(tabMessages.at(-1).msg.settings.targetLang, 'ja');

    // Pausing updates stage paused state and status text
    elements['toggle-enabled'].checked = false;
    elements['toggle-enabled'].dispatch('change');
    assert.equal(elements['cinema-stage'].classList.contains('is-paused'), true);
    assert.equal(elements['status-text'].textContent, 'Paused');
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = prevChrome;
    if (prevRAF === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRAF;
  }
});
