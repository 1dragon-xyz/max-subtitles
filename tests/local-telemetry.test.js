import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  MAX_WEEKS,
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
  assert.strictEqual(state.updated_at, '2026-12-26T05:00:00.000Z');
  assert.strictEqual(state.weeks['2026-W52'].version, '1.1.0');
  assert.strictEqual(state.weeks['2026-W52'].active_users, 1);
  assert.strictEqual(state.weeks['2026-W52'].features.subtitle_overlay.uses, 2);
  assert.strictEqual(state.weeks['2026-W52'].features.subtitle_overlay.distinct_users, 1);
  assert.strictEqual(state.weeks['2026-W52'].features.auto_enabler.errors, 1);
  assert.strictEqual(state.weeks['2026-W52'].features.popup_presets.exposures, 1);

  // Rejects invalid feature IDs, repo names, and event kinds without mutating state
  assert.strictEqual(
    applyFeatureEvent(state, { repo: TELEMETRY_REPO, featureId: '<script>bad</script>', kind: 'uses', now }),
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
  assert.deepStrictEqual(Object.keys(clean.weeks['2026-W52'].features), ['subtitle_overlay']);
  assert.strictEqual(clean.weeks['2026-W52'].active_users, 1);
  assert.strictEqual(clean.weeks['2026-W52'].features.subtitle_overlay.uses, 4);
  assert.strictEqual(clean.weeks['2026-W52'].features.subtitle_overlay.errors, 0);
  assert.strictEqual('videoTitle' in clean.weeks['2026-W52'].features.subtitle_overlay, false);
  assert.strictEqual('url' in clean.weeks['2026-W52'].features.subtitle_overlay, false);
  assert.strictEqual('extraLeak' in clean.weeks['2026-W52'], false);

  const diag = buildDiagnosticsPayload(
    {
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

    const getResp = await new Promise((resolve) => {
      const keepOpen = onMessage({ type: 'GET_TELEMETRY' }, {}, resolve);
      assert.strictEqual(keepOpen, true);
    });
    const currentWeek = isoWeekKey(new Date());
    assert.strictEqual(getResp.telemetry.schema, TELEMETRY_SCHEMA);
    assert.strictEqual(getResp.telemetry.repo, TELEMETRY_REPO);
    assert.strictEqual(getResp.telemetry.weeks[currentWeek].features.subtitle_overlay.uses, 1);
    assert.strictEqual(getResp.telemetry.weeks[currentWeek].features.subtitle_translation.uses, 1);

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

  for (const [fid, meta] of Object.entries(reg.features)) {
    assert.match(fid, /^[a-z0-9][a-z0-9._-]{0,63}$/);
    for (const relPath of meta.paths) {
      const stat = await fs.stat(path.join(ROOT_DIR, relPath));
      assert.strictEqual(stat.isFile(), true, `Expected registered path to exist: ${relPath}`);
    }
  }
});
