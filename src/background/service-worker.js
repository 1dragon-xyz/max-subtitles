import { TranslationCache } from '../shared/translation-cache.js';
import { createGoogleTranslateAdapter } from '../shared/translator.js';
import { getDefaultSettings, normalizeSettings } from '../shared/languages.js';
import {
  clearLocalTelemetry,
  readLocalTelemetry,
  recordLocalTelemetryEvent
} from '../shared/local-telemetry.js';

// Initialize LRU memory cache with 1200-entry language-scoped capacity
const translationCache = new TranslationCache(1200);

// Clean provider adapter (in-flight dedupe + bounded concurrency + 429 cooldown)
const translatorAdapter = createGoogleTranslateAdapter({
  fetchFn: fetch,
  cache: translationCache,
  maxConcurrent: 4,
  rateLimitCooldownMs: 15000
});

// Storage keys (v3 is language-scoped: sl:tl:text; purge legacy unscoped v1/v2 keys)
const CACHE_STORAGE_KEY = 'max_subtitles_cache_v3';
const LEGACY_CACHE_KEYS = ['max_vietsub_cache_v1', 'max_vietsub_cache_v2'];
const TRANSLATION_TELEMETRY_INTERVAL_MS = 60000;
let lastTranslationTelemetryAt = 0;

function getExtensionVersion() {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getManifest === 'function') {
    return chrome.runtime.getManifest().version || 'dev';
  }
  return 'dev';
}

function recordTelemetry(featureId, kind = 'uses') {
  const localStore =
    typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
      ? chrome.storage.local
      : null;
  return recordLocalTelemetryEvent(localStore, {
    featureId,
    kind,
    version: getExtensionVersion()
  });
}

// Hydrate memory cache from chrome.storage.local on startup
async function hydrateCache() {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    return;
  }
  try {
    await chrome.storage.local.remove(LEGACY_CACHE_KEYS);
    const data = await chrome.storage.local.get([CACHE_STORAGE_KEY]);
    const savedEntries = data && data[CACHE_STORAGE_KEY];
    if (Array.isArray(savedEntries)) {
      for (const entry of savedEntries) {
        if (Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string' && typeof entry[1] === 'string') {
          translationCache.set(entry[0], entry[1]);
        }
      }
    }
  } catch (err) {
    console.warn('[MaxSubtitles ServiceWorker] Failed to hydrate cache:', err);
  }
}

// Debounced cache persistence to avoid thrashing storage
let persistTimeout = null;
function persistCacheDebounced() {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    return;
  }
  if (persistTimeout) clearTimeout(persistTimeout);
  persistTimeout = setTimeout(async () => {
    try {
      const entries = Array.from(translationCache.cache.entries()).slice(-400);
      await chrome.storage.local.set({ [CACHE_STORAGE_KEY]: entries });
    } catch (err) {
      console.warn('[MaxSubtitles ServiceWorker] Failed to persist cache:', err);
    }
  }, 3000);
}

hydrateCache();

// Message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) {
    return false;
  }

  // Handle subtitle translation request
  if (message.type === 'TRANSLATE_CUE' || message.type === 'TRANSLATE_TEXT') {
    const text = message.text;
    const sourceLang = message.sourceLang || 'auto';
    const targetLang = message.targetLang || 'en';
    const isPrewarm = message.isPrewarm === true;

    if (!text || typeof text !== 'string' || !text.trim()) {
      sendResponse({ translatedText: text, cached: false, targetLang });
      return false;
    }

    translatorAdapter
      .translate(text, { sourceLang, targetLang, isPrewarm })
      .then((result) => {
        if (!result.cached && !result.rateLimited && !result.failed) {
          persistCacheDebounced();
        }
        if (result.failed) {
          recordTelemetry('subtitle_translation', 'errors');
        } else if (!isPrewarm) {
          if (result.rateLimited) {
            recordTelemetry('subtitle_translation', 'timeouts');
          } else {
            const now = Date.now();
            if (now - lastTranslationTelemetryAt >= TRANSLATION_TELEMETRY_INTERVAL_MS) {
              lastTranslationTelemetryAt = now;
              recordTelemetry('subtitle_translation', 'uses');
            }
          }
        }
        sendResponse({
          translatedText: result.translatedText,
          cached: result.cached,
          rateLimited: result.rateLimited,
          targetLang
        });
      })
      .catch((err) => {
        console.warn('[MaxSubtitles ServiceWorker] Translation error, falling back:', err);
        recordTelemetry('subtitle_translation', 'errors');
        sendResponse({ translatedText: text, cached: false, targetLang, error: err.message });
      });

    return true;
  }

  // Handle settings retrieval
  if (message.type === 'GET_SETTINGS') {
    const storage = (chrome.storage && (chrome.storage.sync || chrome.storage.local)) || null;
    if (!storage) {
      sendResponse({ settings: getDefaultSettings() });
      return false;
    }
    storage.get(null, (stored) => {
      sendResponse({ settings: normalizeSettings(stored) });
    });
    return true;
  }

  // Handle cache clearance
  if (message.type === 'CLEAR_CACHE') {
    translationCache.clear();
    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove([CACHE_STORAGE_KEY, ...LEGACY_CACHE_KEYS], () => {
        if (message.resetTelemetry === true) {
          clearLocalTelemetry(chrome.storage.local).finally(() => sendResponse({ success: true }));
        } else {
          recordTelemetry('diagnostics_export', 'uses');
          sendResponse({ success: true });
        }
      });
      return true;
    }
    sendResponse({ success: true });
    return false;
  }

  // Handle local-only feature counter updates (zero PII, zero network calls)
  if (message.type === 'RECORD_TELEMETRY') {
    recordTelemetry(message.featureId, message.kind || 'uses').then((updated) => {
      sendResponse({ ok: Boolean(updated) });
    });
    return true;
  }

  // Handle local-only sanitized telemetry read for manual Diagnostics export
  if (message.type === 'GET_TELEMETRY') {
    const localStore =
      typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
        ? chrome.storage.local
        : null;
    readLocalTelemetry(localStore, { fallbackVersion: getExtensionVersion() }).then((telemetry) => {
      sendResponse({ telemetry });
    });
    return true;
  }

  return false;
});
