import { isVietnameseText } from './cue-processor.js';
import { normalizeLanguageCode } from './languages.js';

/**
 * Builds a deterministic, language-scoped cache key so switching target languages
 * never returns stale translations from another language.
 * @param {string} text
 * @param {string} [sourceLang='auto']
 * @param {string} [targetLang='en']
 * @returns {string}
 */
export function buildTranslationCacheKey(text, sourceLang = 'auto', targetLang = 'en') {
  const normalizedText = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
  const sl = (sourceLang || 'auto').toLowerCase().trim();
  const tl = normalizeLanguageCode(targetLang).toLowerCase();
  return `${sl}:${tl}:${normalizedText}`;
}

/**
 * Checks whether two language codes refer to the same effective output language.
 * Keeps Simplified Chinese (zh-CN) and Traditional Chinese (zh-TW) distinct.
 * @param {string} sourceLang
 * @param {string} targetLang
 * @returns {boolean}
 */
export function isSameEffectiveLanguage(sourceLang, targetLang) {
  if (!sourceLang || !targetLang) return false;
  const sl = sourceLang.trim().replace(/_/g, '-').toLowerCase();
  if (sl === 'auto') return false;
  const tl = normalizeLanguageCode(targetLang).toLowerCase();

  if (sl === tl) return true;
  if (sl.startsWith('zh') && tl.startsWith('zh')) {
    return normalizeLanguageCode(sl).toLowerCase() === tl;
  }
  return sl.split('-')[0] === tl.split('-')[0];
}

/**
 * Script-based heuristic guarding against reverse-translating cues that are
 * already written in the target language's distinctive script.
 * @param {string} text
 * @param {string} targetLang
 * @returns {boolean}
 */
export function isLikelyTargetScript(text, targetLang) {
  if (!text || typeof text !== 'string') return false;
  const tl = normalizeLanguageCode(targetLang);

  if (tl === 'vi') return isVietnameseText(text);
  if (tl === 'ko') return /[\uAC00-\uD7AF\u1100-\u11FF]/.test(text);
  if (tl === 'ja') return /[\u3040-\u309F\u30A0-\u30FF]/.test(text);
  if (tl === 'th') return /[\u0E00-\u0E7F]/.test(text);
  if (tl === 'ar') return /[\u0600-\u06FF]/.test(text);
  return false;
}

/**
 * Determines whether a cue should skip outbound translation and render as-is.
 * @param {string} text
 * @param {string} sourceLang
 * @param {string} targetLang
 * @returns {boolean}
 */
export function shouldSkipTranslation(text, sourceLang = 'auto', targetLang = 'en') {
  if (!text || typeof text !== 'string' || !text.trim()) return true;
  if (isSameEffectiveLanguage(sourceLang, targetLang)) return true;
  if (isLikelyTargetScript(text, targetLang)) return true;
  return false;
}

/**
 * Google Translate single API URL builder.
 * @param {string} text Text to translate
 * @param {string} [sourceLang='auto'] Source language code
 * @param {string} [targetLang='en'] Target language code
 * @returns {string} Fully formatted URL
 */
export function buildGoogleTranslateUrl(text, sourceLang = 'auto', targetLang = 'en') {
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', sourceLang || 'auto');
  url.searchParams.set('tl', targetLang || 'en');
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', text);
  return url.toString();
}

/**
 * Parses the raw payload returned by the Google Translate API.
 * Expected structure: [[["Translated text", "Source text", ...], ...], ...]
 * @param {any} payload
 * @returns {string} Combined translated text
 */
export function parseGoogleTranslateResponse(payload) {
  if (
    !payload ||
    !Array.isArray(payload) ||
    !Array.isArray(payload[0]) ||
    payload[0].length === 0
  ) {
    throw new Error('Invalid translation payload');
  }

  const translatedSegments = payload[0].map((item) => {
    if (Array.isArray(item) && typeof item[0] === 'string') {
      return item[0];
    }
    return '';
  });

  return translatedSegments.join('');
}

/**
 * Translates text from source to target language with fallback to original text.
 * @param {string} text Text to translate
 * @param {object} [options={}] Options including fetchFn, sourceLang, targetLang, cache
 * @returns {Promise<string>} Translated text, or original text on failure
 */
export async function translateTextWithFallback(text, options = {}) {
  const {
    fetchFn = typeof fetch !== 'undefined' ? fetch : globalThis.fetch,
    sourceLang = 'auto',
    targetLang = 'vi',
    cache = null
  } = options;

  if (shouldSkipTranslation(text, sourceLang, targetLang)) {
    return text;
  }

  const cacheKey = buildTranslationCacheKey(text, sourceLang, targetLang);

  if (cache && typeof cache.has === 'function' && cache.has(cacheKey)) {
    const cached = cache.get(cacheKey);
    if (cached !== null && cached !== undefined) {
      return cached;
    }
  }

  try {
    const url = buildGoogleTranslateUrl(text, sourceLang, targetLang);
    const response = await fetchFn(url);

    if (!response || !response.ok) {
      return text;
    }

    const data = await response.json();
    const translated = parseGoogleTranslateResponse(data);

    if (cache && typeof cache.set === 'function' && translated) {
      cache.set(cacheKey, translated);
    }

    return translated || text;
  } catch (_) {
    // Graceful fallback to original text on network, parsing, or timeout failure
    return text;
  }
}

/**
 * Creates a clean provider-adapter instance with in-flight request deduplication,
 * concurrency throttling, and HTTP 429 cooldown protection.
 * @param {object} [config]
 */
export function createGoogleTranslateAdapter(config = {}) {
  const {
    fetchFn = typeof fetch !== 'undefined' ? fetch : globalThis.fetch,
    cache = null,
    maxConcurrent = 4,
    rateLimitCooldownMs = 15000,
    nowFn = () => Date.now()
  } = config;

  const inFlight = new Map();
  const queue = [];
  let activeCount = 0;
  let cooldownUntil = 0;

  function drainQueue() {
    while (activeCount < maxConcurrent && queue.length > 0) {
      const next = queue.shift();
      next();
    }
  }

  function runWithSlot(taskFn) {
    return new Promise((resolve) => {
      const execute = () => {
        activeCount++;
        Promise.resolve()
          .then(taskFn)
          .then(resolve)
          .catch(() => resolve(null))
          .finally(() => {
            activeCount--;
            drainQueue();
          });
      };
      if (activeCount < maxConcurrent) {
        execute();
      } else {
        queue.push(execute);
      }
    });
  }

  return {
    name: 'google-translate-gtx',

    /**
     * @param {string} text
     * @param {{ sourceLang?: string, targetLang?: string, isPrewarm?: boolean }} [opts]
     * @returns {Promise<{ translatedText: string, cached: boolean, rateLimited: boolean, failed: boolean }>}
     */
    async translate(text, opts = {}) {
      const sourceLang = opts.sourceLang || 'auto';
      const targetLang = normalizeLanguageCode(opts.targetLang || 'en');
      const isPrewarm = opts.isPrewarm === true;

      if (shouldSkipTranslation(text, sourceLang, targetLang)) {
        return { translatedText: text, cached: false, rateLimited: false, failed: false };
      }

      const cacheKey = buildTranslationCacheKey(text, sourceLang, targetLang);

      if (cache && typeof cache.has === 'function' && cache.has(cacheKey)) {
        const hit = cache.get(cacheKey);
        if (hit !== null && hit !== undefined) {
          return { translatedText: hit, cached: true, rateLimited: false, failed: false };
        }
      }

      // During a 429 cooldown window, skip low-priority prewarm bursts to avoid IP throttling
      if (isPrewarm && nowFn() < cooldownUntil) {
        return { translatedText: text, cached: false, rateLimited: true, failed: false };
      }

      // Deduplicate identical concurrent in-flight requests
      if (inFlight.has(cacheKey)) {
        return inFlight.get(cacheKey);
      }

      const promise = runWithSlot(async () => {
        try {
          const url = buildGoogleTranslateUrl(text, sourceLang, targetLang);
          const response = await fetchFn(url);

          if (!response) {
            return { translatedText: text, cached: false, rateLimited: false, failed: true };
          }
          if (response.status === 429) {
            cooldownUntil = nowFn() + rateLimitCooldownMs;
            return { translatedText: text, cached: false, rateLimited: true, failed: false };
          }
          if (!response.ok) {
            return { translatedText: text, cached: false, rateLimited: false, failed: true };
          }

          const data = await response.json();
          const translated = parseGoogleTranslateResponse(data);
          if (cache && typeof cache.set === 'function' && translated) {
            cache.set(cacheKey, translated);
          }
          return { translatedText: translated || text, cached: false, rateLimited: false, failed: false };
        } catch (_) {
          return { translatedText: text, cached: false, rateLimited: false, failed: true };
        }
      }).finally(() => {
        inFlight.delete(cacheKey);
      });

      inFlight.set(cacheKey, promise);
      return promise;
    }
  };
}
