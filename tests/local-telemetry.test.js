import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  MAX_WEEKS,
  REGISTERED_FEATURE_IDS,
  TELEMETRY_REPO,
  TELEMETRY_SCHEMA,
  TELEMETRY_SOURCE,
  TELEMETRY_STORAGE_KEY,
  applyFeatureEvent,
  buildDiagnosticsPayload,
  clearLocalTelemetry,
  isoWeekKey,
  readLocalTelemetry,
  recordLocalTelemetryEvent,
  sanitizeTelemetryState
} from '../src/shared/local-telemetry.js';
import { buildTranslationCacheKey } from '../src/shared/translator.js';

const ROOT_DIR = process.cwd();

test('isoWeekKey and applyFeatureEvent - weekly reducer, validation, and 26-week rolling cap', () => {
  assert.strictEqual(isoWeekKey(new Date('2026-12-26T12:00:00Z')), '2026-W52');
  assert.strictEqual(isoWeekKey(new Date('2026-01-01T00:00:00Z')), '2026-W01');
  assert.strictEqual(isoWeekKey(new Date('2025-12-29T00:00:00Z')), '2026-W01');

  let state = null;
  const now = new Date('2026-12-26T05:00:00.000Z');
  state = applyFeatureEvent(state, {
    repo: TELEMETRY_REPO,
    featureId: 'subtitle_overlay',
    kind: 'uses',
    version: '1.1.0',
    now
  });
  state = applyFeatureEvent(state, {
    repo: TELEMETRY_REPO,
    featureId: 'subtitle_overlay',
    kind: 'uses',
    version: '1.1.0',
    now
  });
  state = applyFeatureEvent(state, {
    repo: TELEMETRY_REPO,
    featureId: 'auto_enabler',
    kind: 'errors',
    version: '1.1.0',
    now
  });
  state = applyFeatureEvent(state, {
    repo: TELEMETRY_REPO,
    featureId: 'popup_presets',
    kind: 'exposures',
    version: '1.1.0',
    now
  });

  assert.strictEqual(state.schema, TELEMETRY_SCHEMA);
  assert.strictEqual(state.repo, TELEMETRY_REPO);
  assert.strictEqual(state.source, TELEMETRY_SOURCE);
  assert.strictEqual(state.updated_at, '2026-12-26');
  assert.strictEqual(state.weeks['2026-W52'].version, '1.1.0');
  assert.strictEqual(state.weeks['2026-W52'].active_users, 1);
  assert.strictEqual(state.weeks['2026-W52'].features.subtitle_overlay.uses, 2);
  assert.strictEqual(state.weeks['2026-W52'].features.subtitle_overlay.distinct_users, 1);
  assert.strictEqual(state.weeks['2026-W52'].features.subtitle_overlay.last_used_at, '2026-12-26');
  assert.strictEqual(state.weeks['2026-W52'].features.auto_enabler.errors, 1);
  assert.strictEqual(state.weeks['2026-W52'].features.popup_presets.exposures, 1);

  // Rejects invalid, unregistered, or unknown-kind feature events without mutating state
  assert.strictEqual(
    applyFeatureEvent(state, { repo: TELEMETRY_REPO, featureId: '<script>bad</script>', kind: 'uses', now }),
    state
  );
  assert.strictEqual(
    applyFeatureEvent(state, { repo: TELEMETRY_REPO, featureId: 'the-sopranos-s01e01', kind: 'uses', now }),
    state
  );
  assert.strictEqual(
    applyFeatureEvent(state, { repo: 'BAD REPO', featureId: 'subtitle_overlay', kind: 'uses', now }),
    state
  );
  assert.strictEqual(
    applyFeatureEvent(state, { repo: TELEMETRY_REPO, featureId: 'subtitle_overlay', kind: 'clicks', now }),
    state
  );

  // 26-week rolling cap retains only the newest 26 weeks
  let capped = null;
  const startMs = Date.UTC(2026, 0, 5, 12, 0, 0);
  for (let w = 0; w < 30; w++) {
    capped = applyFeatureEvent(capped, {
      repo: TELEMETRY_REPO,
      featureId: 'subtitle_overlay',
      kind: 'uses',
      version: '1.1.0',
      now: new Date(startMs + w * 7 * 86400000)
    });
  }
  const weekKeys = Object.keys(capped.weeks).sort();
  assert.strictEqual(weekKeys.length, MAX_WEEKS);
  assert.strictEqual(weekKeys[0], '2026-W06');
  assert.strictEqual(weekKeys[weekKeys.length - 1], '2026-W31');
});

test('sanitizeTelemetryState and buildDiagnosticsPayload - strips PII/junk and preserves prune schema', () => {
  const dirty = {
    schema: 'wrong',
    weeks: {
      'not-a-week': { version: '1.1.0', features: { subtitle_overlay: { uses: 99 } } },
      '2026-W52': {
        version: '1.1.0',
        active_users: 999,
        extraLeak: 'secret',
        features: {
          subtitle_overlay: {
            uses: 4.9,
            errors: -3,
            timeouts: 0,
            aborts: 0,
            distinct_users: 1,
            last_used_at: '2026-12-26T05:00:00.000Z',
            videoTitle: 'The Sopranos S01E01',
            url: 'https://play.max.com/video/12345'
          },
          auto_enabler: {
            uses: 1,
            last_used_at: 'Watching Sopranos 5'
          },
          'the-sopranos-s01e01': { uses: 5 },
          'INVALID KEY!': { uses: 100 }
        }
      }
    }
  };

  const clean = sanitizeTelemetryState(dirty);
  assert.strictEqual(clean.schema, TELEMETRY_SCHEMA);
  assert.strictEqual(clean.repo, TELEMETRY_REPO);
  assert.strictEqual(clean.source, TELEMETRY_SOURCE);
  assert.deepStrictEqual(Object.keys(clean.weeks), ['2026-W52']);
  assert.deepStrictEqual(Object.keys(clean.weeks['2026-W52'].features).sort(), ['auto_enabler', 'subtitle_overlay']);
  assert.strictEqual(clean.weeks['2026-W52'].active_users, 1);
  assert.strictEqual(clean.weeks['2026-W52'].features.subtitle_overlay.uses, 4);
  assert.strictEqual(clean.weeks['2026-W52'].features.subtitle_overlay.errors, 0);
  assert.strictEqual(clean.weeks['2026-W52'].features.subtitle_overlay.last_used_at, '2026-12-26');
  assert.strictEqual('last_used_at' in clean.weeks['2026-W52'].features.auto_enabler, false);
  assert.strictEqual('videoTitle' in clean.weeks['2026-W52'].features.subtitle_overlay, false);
  assert.strictEqual('url' in clean.weeks['2026-W52'].features.subtitle_overlay, false);
  assert.strictEqual('extraLeak' in clean.weeks['2026-W52'], false);

  const diag = buildDiagnosticsPayload(
    {
      schema: 'spoofed.schema',
      repo: 'spoofed-repo',
      url: 'https://play.max.com/video/secret',
      videoTitle: 'Secret Episode',
      status: 'active',
      hasVideo: true,
      hookLayer: 'hook',
      cueCount: 24,
      targetLang: 'vi',
      displayMode: 'dual',
      version: '1.1.0'
    },
    clean
  );
  assert.strictEqual(diag.schema, TELEMETRY_SCHEMA);
  assert.strictEqual(diag.repo, TELEMETRY_REPO);
  assert.strictEqual(diag.source, TELEMETRY_SOURCE);
  assert.strictEqual('url' in diag, false);
  assert.strictEqual('videoTitle' in diag, false);
  assert.strictEqual(diag.status, 'active');
  assert.strictEqual(diag.cueCount, 24);
  assert.strictEqual(diag.version, '1.1.0');
  assert.strictEqual(diag.weeks['2026-W52'].features.subtitle_overlay.uses, 4);
});

test('recordLocalTelemetryEvent - serializes concurrent local writes with zero network calls', async () => {
  const prevFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls++;
    throw new Error('local telemetry must never perform network calls');
  };

  const backing = {};
  const asyncStorage = {
    get: async (keys) => {
      await new Promise((r) => setImmediate(r));
      const out = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        if (k in backing) out[k] = structuredClone(backing[k]);
      }
      return out;
    },
    set: async (obj) => {
      await new Promise((r) => setImmediate(r));
      Object.assign(backing, structuredClone(obj));
    },
    remove: async (keys) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        delete backing[k];
      }
    }
  };

  try {
    const now = new Date('2026-12-26T06:00:00.000Z');
    await Promise.all([
      recordLocalTelemetryEvent(asyncStorage, { featureId: 'subtitle_overlay', kind: 'uses', version: '1.1.0', now }),
      recordLocalTelemetryEvent(asyncStorage, { featureId: 'subtitle_overlay', kind: 'uses', version: '1.1.0', now }),
      recordLocalTelemetryEvent(asyncStorage, { featureId: 'popup_presets', kind: 'uses', version: '1.1.0', now }),
      recordLocalTelemetryEvent(asyncStorage, { featureId: 'auto_enabler', kind: 'uses', version: '1.1.0', now }),
      recordLocalTelemetryEvent(asyncStorage, { featureId: 'hotkey_toggle', kind: 'uses', version: '1.1.0', now })
    ]);

    const read = await readLocalTelemetry(asyncStorage);
    assert.strictEqual(fetchCalls, 0);
    assert.strictEqual(read.weeks['2026-W52'].features.subtitle_overlay.uses, 2);
    assert.strictEqual(read.weeks['2026-W52'].features.popup_presets.uses, 1);
    assert.strictEqual(read.weeks['2026-W52'].features.auto_enabler.uses, 1);
    assert.strictEqual(read.weeks['2026-W52'].features.hotkey_toggle.uses, 1);

    const cleared = await clearLocalTelemetry(asyncStorage);
    assert.strictEqual(cleared, true);
    assert.strictEqual(TELEMETRY_STORAGE_KEY in backing, false);
    const afterClear = await readLocalTelemetry(asyncStorage);
    assert.deepStrictEqual(afterClear.weeks, {});
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('service-worker runtime - handles RECORD_TELEMETRY, GET_TELEMETRY, and TRANSLATE_CUE counters locally', async () => {
  const prevChrome = globalThis.chrome;
  const listeners = [];
  const cachedKey = buildTranslationCacheKey('Good morning', 'en', 'vi');
  const localStore = {
    max_subtitles_cache_v3: [[cachedKey, 'Chào buổi sáng']]
  };

  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          if (!keys) return structuredClone(localStore);
          const list = Array.isArray(keys) ? keys : [keys];
          const out = {};
          for (const k of list) {
            if (k in localStore) out[k] = structuredClone(localStore[k]);
          }
          return out;
        },
        set: async (obj) => {
          Object.assign(localStore, structuredClone(obj));
        },
        remove: (keys, cb) => {
          for (const k of Array.isArray(keys) ? keys : [keys]) {
            delete localStore[k];
          }
          if (typeof cb === 'function') {
            cb();
            return undefined;
          }
          return Promise.resolve();
        }
      },
      sync: {
        get: (_k, cb) => cb({ enabled: true, targetLang: 'vi' })
      }
    },
    runtime: {
      getManifest: () => ({ version: '1.1.0' }),
      onMessage: {
        addListener: (fn) => listeners.push(fn)
      }
    }
  };

  try {
    await import(`../src/background/service-worker.js?telemetry-test=${Date.now()}`);
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(listeners.length, 1);
    const onMessage = listeners[0];

    const recResp = await new Promise((resolve) => {
      const keepOpen = onMessage({ type: 'RECORD_TELEMETRY', featureId: 'subtitle_overlay', kind: 'uses' }, {}, resolve);
      assert.strictEqual(keepOpen, true);
    });
    assert.strictEqual(recResp.ok, true);

    const trResp = await new Promise((resolve) => {
      const keepOpen = onMessage(
        { type: 'TRANSLATE_CUE', text: 'Good morning', sourceLang: 'en', targetLang: 'vi' },
        {},
        resolve
      );
      assert.strictEqual(keepOpen, true);
    });
    assert.strictEqual(trResp.translatedText, 'Chào buổi sáng');
    assert.strictEqual(trResp.cached, true);

    // CLEAR_CACHE without resetTelemetry must NOT miscount as diagnostics_export
    const clearCacheOnly = await new Promise((resolve) => {
      const keepOpen = onMessage({ type: 'CLEAR_CACHE' }, {}, resolve);
      assert.strictEqual(keepOpen, true);
    });
    assert.strictEqual(clearCacheOnly.success, true);

    const getResp = await new Promise((resolve) => {
      const keepOpen = onMessage({ type: 'GET_TELEMETRY' }, {}, resolve);
      assert.strictEqual(keepOpen, true);
    });
    const currentWeek = isoWeekKey(new Date());
    assert.strictEqual(getResp.telemetry.schema, TELEMETRY_SCHEMA);
    assert.strictEqual(getResp.telemetry.repo, TELEMETRY_REPO);
    assert.strictEqual(getResp.telemetry.weeks[currentWeek].features.subtitle_overlay.uses, 1);
    assert.strictEqual(getResp.telemetry.weeks[currentWeek].features.subtitle_translation.uses, 1);
    assert.strictEqual('diagnostics_export' in getResp.telemetry.weeks[currentWeek].features, false);

    const clearResp = await new Promise((resolve) => {
      const keepOpen = onMessage({ type: 'CLEAR_CACHE', resetTelemetry: true }, {}, resolve);
      assert.strictEqual(keepOpen, true);
    });
    assert.strictEqual(clearResp.success, true);
    assert.strictEqual(TELEMETRY_STORAGE_KEY in localStore, false);
  } finally {
    if (prevChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = prevChrome;
  }
});

test('popup runtime - tracks preset usage and copies prune-ready Diagnostics JSON with weekly counters', async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevChrome = globalThis.chrome;
  const prevNavigator = globalThis.navigator;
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
        }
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
      async dispatch(type) {
        for (const fn of listeners[type] || []) {
          await fn();
        }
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
  const modeButtons = [makeEl('', { 'data-mode': 'translated' }), makeEl('', { 'data-mode': 'dual' })];
  const presetButtons = [makeEl('', { 'data-size': '28' })];
  const backdropButtons = [makeEl('', { 'data-opacity': '0.94' })];
  const liftButtons = [makeEl('', { 'data-offset': '14' })];
  const docListeners = {};
  const localStore = {};
  let copiedText = '';

  globalThis.window = { location: { search: '' } };
  globalThis.requestAnimationFrame = (cb) => cb();
  globalThis.document = {
    documentElement: { lang: '', dir: 'ltr' },
    body,
    createElement: () => makeEl(),
    getElementById: (id) => elements[id] || null,
    querySelectorAll: (sel) => {
      if (sel === '.segment-btn') return modeButtons;
      if (sel === '.preset-btn') return presetButtons;
      if (sel === '.backdrop-btn') return backdropButtons;
      if (sel === '.lift-btn') return liftButtons;
      return [];
    },
    addEventListener: (type, fn) => {
      docListeners[type] = docListeners[type] || [];
      docListeners[type].push(fn);
    }
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      clipboard: {
        writeText: async (txt) => {
          copiedText = txt;
        }
      }
    },
    configurable: true,
    writable: true
  });
  globalThis.chrome = {
    i18n: { getUILanguage: () => 'en', getMessage: () => '' },
    runtime: { getManifest: () => ({ version: '1.1.0' }) },
    storage: {
      sync: {
        get: (_k, cb) => cb({ enabled: true, targetLang: 'vi', displayMode: 'translated', fontSize: 24 }),
        set: (_obj, cb) => {
          if (cb) cb();
        }
      },
      local: {
        get: async (keys) => {
          const out = {};
          for (const k of Array.isArray(keys) ? keys : [keys]) {
            if (k in localStore) out[k] = structuredClone(localStore[k]);
          }
          return out;
        },
        set: async (obj) => {
          Object.assign(localStore, structuredClone(obj));
        }
      }
    },
    tabs: {
      query: (_q, cb) => cb([{ id: 7 }]),
      sendMessage: (_tabId, msg, cb) => {
        if (msg.type === 'GET_DIAGNOSTICS' && typeof cb === 'function') {
          cb({
            status: 'active',
            hasVideo: true,
            hookLayer: 'hook',
            cueCount: 17,
            targetLang: 'vi',
            displayMode: 'dual',
            version: '1.1.0'
          });
          return undefined;
        }
        return Promise.resolve();
      }
    }
  };

  try {
    await import(`../src/popup/popup.js?telemetry-test=${Date.now()}`);
    for (const fn of docListeners.DOMContentLoaded || []) fn();

    await modeButtons[1].dispatch('click');
    await presetButtons[0].dispatch('click');
    await elements['btn-diagnostics'].dispatch('click');

    const parsed = JSON.parse(copiedText);
    const currentWeek = isoWeekKey(new Date());
    assert.strictEqual(parsed.schema, TELEMETRY_SCHEMA);
    assert.strictEqual(parsed.repo, TELEMETRY_REPO);
    assert.strictEqual(parsed.source, TELEMETRY_SOURCE);
    assert.strictEqual(parsed.status, 'active');
    assert.strictEqual(parsed.cueCount, 17);
    assert.strictEqual(parsed.version, '1.1.0');
    assert.strictEqual(parsed.weeks[currentWeek].features.popup_presets.exposures, 1);
    assert.strictEqual(parsed.weeks[currentWeek].features.popup_presets.uses, 2);
    assert.strictEqual(parsed.weeks[currentWeek].features.diagnostics_export.uses, 1);
    assert.strictEqual('url' in parsed, false);
    assert.strictEqual('videoTitle' in parsed, false);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = prevChrome;
    if (prevNavigator === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { value: prevNavigator, configurable: true, writable: true });
    if (prevRAF === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRAF;
  }
});

test('features.json - registers core, vital_rare, and optional features with valid existing paths', async () => {
  const raw = await fs.readFile(path.join(ROOT_DIR, 'features.json'), 'utf-8');
  const reg = JSON.parse(raw);

  assert.strictEqual(reg.schema, 'dragon.features.v1');
  assert.strictEqual(reg.posture, 'one-shot');
  assert.strictEqual(reg.strict_registry, true);
  assert.strictEqual(reg.features.subtitle_overlay.criticality, 'core');
  assert.strictEqual(reg.features.subtitle_translation.criticality, 'core');
  assert.strictEqual(reg.features.diagnostics_export.criticality, 'vital_rare');
  assert.strictEqual(reg.features.auto_enabler.criticality, 'optional');
  assert.strictEqual(reg.features.popup_presets.criticality, 'optional');
  assert.strictEqual(reg.features.hotkey_toggle.criticality, 'optional');
  assert.deepStrictEqual(Object.keys(reg.features).sort(), Array.from(REGISTERED_FEATURE_IDS).sort());

  for (const [fid, meta] of Object.entries(reg.features)) {
    assert.match(fid, /^[a-z0-9][a-z0-9._-]{0,63}$/);
    for (const relPath of meta.paths) {
      const stat = await fs.stat(path.join(ROOT_DIR, relPath));
      assert.strictEqual(stat.isFile(), true, `Expected registered path to exist: ${relPath}`);
    }
  }
});

test('local-telemetry storage wrappers - handle variadic callback-only chrome.storage.local bindings', async () => {
  const backing = {};
  const variadicStorage = {
    get(...args) {
      const [keys, cb] = args;
      const out = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        if (k in backing) out[k] = structuredClone(backing[k]);
      }
      cb(out);
    },
    set(...args) {
      const [items, cb] = args;
      Object.assign(backing, structuredClone(items));
      cb();
    },
    remove(...args) {
      const [keys, cb] = args;
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        delete backing[k];
      }
      cb();
    }
  };

  assert.strictEqual(variadicStorage.get.length, 0);
  const now = new Date('2026-12-26T06:30:00.000Z');
  await recordLocalTelemetryEvent(variadicStorage, {
    featureId: 'diagnostics_export',
    kind: 'uses',
    version: '1.1.0',
    now
  });
  const read = await readLocalTelemetry(variadicStorage);
  assert.strictEqual(read.weeks['2026-W52'].features.diagnostics_export.uses, 1);

  const cleared = await clearLocalTelemetry(variadicStorage);
  assert.strictEqual(cleared, true);
  assert.strictEqual(TELEMETRY_STORAGE_KEY in backing, false);
});

test('service-worker runtime - records subtitle_translation errors on HTTP 500 and timeouts on HTTP 429', async () => {
  const prevChrome = globalThis.chrome;
  const prevFetch = globalThis.fetch;
  const listeners = [];
  const localStore = {};

  globalThis.fetch = async (url) => {
    const q = new URL(url).searchParams.get('q');
    if (q && q.startsWith('TRIGGER_500')) return { ok: false, status: 500 };
    if (q === 'TRIGGER_429') return { ok: false, status: 429 };
    return { ok: true, status: 200, json: async () => [[['Xin chào', q]]] };
  };
  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          const out = {};
          for (const k of Array.isArray(keys) ? keys : [keys]) {
            if (k in localStore) out[k] = structuredClone(localStore[k]);
          }
          return out;
        },
        set: async (obj) => Object.assign(localStore, structuredClone(obj)),
        remove: (_keys, cb) => {
          if (typeof cb === 'function') cb();
          return Promise.resolve();
        }
      }
    },
    runtime: {
      getManifest: () => ({ version: '1.1.0' }),
      onMessage: { addListener: (fn) => listeners.push(fn) }
    }
  };

  try {
    await import(`../src/background/service-worker.js?error-test=${Date.now()}`);
    await new Promise((r) => setImmediate(r));
    const onMessage = listeners[0];

    // Prewarm 500 FIRST must record zero errors (proves prewarm exclusion independently of 60s throttle)
    await new Promise((resolve) => {
      onMessage(
        { type: 'TRANSLATE_CUE', text: 'TRIGGER_500_PRE', sourceLang: 'en', targetLang: 'vi', isPrewarm: true },
        {},
        resolve
      );
    });
    const afterPrewarm = await new Promise((resolve) => {
      onMessage({ type: 'GET_TELEMETRY' }, {}, resolve);
    });
    assert.deepStrictEqual(afterPrewarm.telemetry.weeks, {});

    await new Promise((resolve) => {
      onMessage({ type: 'TRANSLATE_CUE', text: 'TRIGGER_500', sourceLang: 'en', targetLang: 'vi' }, {}, resolve);
    });
    // Second non-prewarm 500 within 60s must be throttled
    await new Promise((resolve) => {
      onMessage({ type: 'TRANSLATE_CUE', text: 'TRIGGER_500_B', sourceLang: 'en', targetLang: 'vi' }, {}, resolve);
    });
    await new Promise((resolve) => {
      onMessage({ type: 'TRANSLATE_CUE', text: 'TRIGGER_429', sourceLang: 'en', targetLang: 'vi' }, {}, resolve);
    });

    // Unregistered feature ID and foreign sender.id must be rejected
    const badFeat = await new Promise((resolve) => {
      onMessage({ type: 'RECORD_TELEMETRY', featureId: 'the-sopranos-s01e01', kind: 'uses' }, {}, resolve);
    });
    assert.strictEqual(badFeat.ok, false);

    globalThis.chrome.runtime.id = 'max-subtitles-ext-id';
    let foreignResp = null;
    onMessage(
      { type: 'RECORD_TELEMETRY', featureId: 'subtitle_overlay', kind: 'uses' },
      { id: 'other-extension-id' },
      (r) => {
        foreignResp = r;
      }
    );
    assert.strictEqual(foreignResp.ok, false);

    const getResp = await new Promise((resolve) => {
      onMessage({ type: 'GET_TELEMETRY' }, { id: 'max-subtitles-ext-id' }, resolve);
    });
    const currentWeek = isoWeekKey(new Date());
    const rec = getResp.telemetry.weeks[currentWeek].features.subtitle_translation;
    assert.strictEqual(rec.errors, 1);
    assert.strictEqual(rec.timeouts, 1);
    assert.strictEqual(rec.uses, 0);
    assert.strictEqual('the-sopranos-s01e01' in getResp.telemetry.weeks[currentWeek].features, false);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = prevChrome;
  }
});

test('recordLocalTelemetryEvent - skips write on failed storage read so existing history is never erased', async () => {
  const prevChrome = globalThis.chrome;
  let setCalls = 0;

  // 1. Rejected Promise read must abort without writing
  const failingPromiseStorage = {
    get: async () => {
      throw new Error('Quota/IO read failure');
    },
    set: async () => {
      setCalls++;
    }
  };
  const res1 = await recordLocalTelemetryEvent(failingPromiseStorage, {
    featureId: 'subtitle_overlay',
    kind: 'uses',
    version: '1.1.0'
  });
  assert.strictEqual(res1, null);
  assert.strictEqual(setCalls, 0);

  // 2. Callback read with chrome.runtime.lastError must abort without writing
  globalThis.chrome = { runtime: { lastError: { message: 'Storage corrupted' } } };
  try {
    const failingCallbackStorage = {
      get: (_keys, cb) => cb({}),
      set: (_items, cb) => {
        setCalls++;
        cb();
      }
    };
    const res2 = await recordLocalTelemetryEvent(failingCallbackStorage, {
      featureId: 'subtitle_overlay',
      kind: 'uses',
      version: '1.1.0'
    });
    assert.strictEqual(res2, null);
    assert.strictEqual(setCalls, 0);
  } finally {
    if (prevChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = prevChrome;
  }
});

test('content.js runtime - emits subtitle_overlay once per video session and hotkey_toggle on Alt+S', async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevChrome = globalThis.chrome;
  const prevLocation = globalThis.location;
  const prevMutationObserver = globalThis.MutationObserver;
  const prevSetInterval = globalThis.setInterval;

  const intervals = [];
  const winListeners = {};
  const docListeners = {};
  const storageChangedListeners = [];
  const runtimeMessages = [];
  const overlayNodes = new Map();

  const makeNode = (tagName = 'DIV') => {
    const classes = new Set();
    const attrs = {};
    const children = [];
    const node = {
      tagName,
      id: '',
      className: '',
      innerHTML: '',
      isConnected: true,
      parentElement: null,
      children,
      style: {
        position: 'relative',
        fontSize: '',
        setProperty() {}
      },
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c)
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
      getAttribute(k) {
        return attrs[k] ?? null;
      },
      removeAttribute(k) {
        delete attrs[k];
      },
      appendChild(child) {
        child.parentElement = node;
        children.push(child);
        if (child.id) overlayNodes.set(child.id, child);
        return child;
      },
      querySelectorAll: () => [],
      closest: () => null,
      contains: () => false
    };
    return node;
  };

  const playerContainer = makeNode('DIV');
  const videoListeners = {};
  const fakeVideo = {
    isConnected: true,
    paused: false,
    readyState: 4,
    currentTime: 2.0,
    duration: 300,
    videoWidth: 1280,
    videoHeight: 720,
    parentElement: playerContainer,
    textTracks: { length: 0, addEventListener() {} },
    getBoundingClientRect: () => ({ width: 1280, height: 720 }),
    closest: () => playerContainer,
    addEventListener(type, fn) {
      videoListeners[type] = videoListeners[type] || [];
      videoListeners[type].push(fn);
    },
    removeEventListener() {}
  };

  const docEl = makeNode('HTML');
  const bodyEl = makeNode('BODY');

  globalThis.MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.setInterval = (fn, ms) => {
    const id = prevSetInterval(fn, ms);
    intervals.push(id);
    return id;
  };
  globalThis.location = { href: 'https://play.max.com/video/watch/test-episode' };
  globalThis.window = {
    addEventListener(type, fn) {
      winListeners[type] = winListeners[type] || [];
      winListeners[type].push(fn);
    },
    getComputedStyle: () => ({ position: 'relative' })
  };
  globalThis.document = {
    documentElement: docEl,
    body: bodyEl,
    fullscreenElement: null,
    webkitFullscreenElement: null,
    createElement: (tag) => makeNode(tag.toUpperCase()),
    getElementById: (id) => overlayNodes.get(id) || null,
    querySelectorAll: (sel) => (sel === 'video' ? [fakeVideo] : []),
    addEventListener(type, fn) {
      docListeners[type] = docListeners[type] || [];
      docListeners[type].push(fn);
    }
  };
  globalThis.chrome = {
    storage: {
      sync: {
        get: (_k, cb) => cb({ enabled: true, targetLang: 'vi', displayMode: 'dual', fontSize: 24 }),
        set: () => {}
      },
      onChanged: { addListener: (fn) => storageChangedListeners.push(fn) }
    },
    runtime: {
      getURL: (rel) => pathToFileURL(path.join(ROOT_DIR, rel)).href,
      getManifest: () => ({ version: '1.1.0' }),
      onMessage: { addListener: () => {} },
      sendMessage: (msg, cb) => {
        runtimeMessages.push(msg);
        if (msg.type === 'TRANSLATE_CUE' && typeof cb === 'function') {
          cb({ translatedText: `VI:${msg.text}`, cached: false, rateLimited: false, targetLang: msg.targetLang });
          return;
        }
        if (typeof cb === 'function') cb({ ok: true });
      }
    }
  };

  try {
    await import(`../src/content/content.js?telemetry-test=${Date.now()}`);
    await new Promise((r) => setTimeout(r, 30));

    // Deliver two cues via page-hook postMessage and render both on the same video session
    for (const fn of winListeners.message || []) {
      fn({
        source: globalThis.window,
        data: {
          source: 'MAX_SUBTITLES_PAGE_HOOK',
          type: 'CUES_BATCH',
          sourceType: 'network',
          cues: [
            { startTime: 1.0, endTime: 3.0, text: 'First cue' },
            { startTime: 4.0, endTime: 6.0, text: 'Second cue' }
          ]
        }
      });
    }
    for (const fn of videoListeners.timeupdate || []) fn();
    fakeVideo.currentTime = 5.0;
    for (const fn of videoListeners.timeupdate || []) fn();

    // Telemetry writes to chrome.storage.local must NOT re-trigger settings sync or auto-capture loop
    fakeVideo.textTracks = {
      length: 1,
      0: { kind: 'subtitles', language: 'en', label: 'English', mode: 'disabled' },
      addEventListener() {}
    };
    const msgCountBeforeStorageChange = runtimeMessages.length;
    for (const fn of storageChangedListeners) {
      fn({ [TELEMETRY_STORAGE_KEY]: { newValue: { schema: TELEMETRY_SCHEMA, weeks: {} } } }, 'local');
    }
    await new Promise((r) => setTimeout(r, 30));
    const autoEnablerAfterChange = runtimeMessages
      .slice(msgCountBeforeStorageChange)
      .filter((m) => m.type === 'RECORD_TELEMETRY' && m.featureId === 'auto_enabler');
    assert.strictEqual(autoEnablerAfterChange.length, 0, 'Telemetry storage changes must never trigger auto_enabler capture loop');

    // Press Alt+S to toggle subtitles off
    let prevented = false;
    for (const fn of docListeners.keydown || []) {
      fn({
        altKey: true,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        key: 's',
        isComposing: false,
        keyCode: 83,
        target: { tagName: 'DIV', isContentEditable: false },
        preventDefault: () => {
          prevented = true;
        }
      });
    }

    const telemMsgs = runtimeMessages.filter((m) => m.type === 'RECORD_TELEMETRY');
    const overlayEvents = telemMsgs.filter((m) => m.featureId === 'subtitle_overlay' && m.kind === 'uses');
    const hotkeyEvents = telemMsgs.filter((m) => m.featureId === 'hotkey_toggle' && m.kind === 'uses');
    assert.strictEqual(overlayEvents.length, 1, 'subtitle_overlay must record once per video session');
    assert.strictEqual(hotkeyEvents.length, 1, 'Alt+S must record hotkey_toggle uses');
    assert.strictEqual(prevented, true);
  } finally {
    for (const id of intervals) clearInterval(id);
    globalThis.setInterval = prevSetInterval;
    if (prevMutationObserver === undefined) delete globalThis.MutationObserver;
    else globalThis.MutationObserver = prevMutationObserver;
    if (prevLocation === undefined) delete globalThis.location;
    else globalThis.location = prevLocation;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevChrome === undefined) delete globalThis.chrome;
    else globalThis.chrome = prevChrome;
  }
});
