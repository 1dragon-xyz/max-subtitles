/**
 * Max Subtitles — Canonical Language Registry & Settings Normalizer
 * Single source of truth for the 16 curated global & Max-territory languages.
 */

export const SAMPLE_ORIGINAL_CUE = 'We have one chance to get this right.';

export const SUPPORTED_LANGUAGES = Object.freeze([
  Object.freeze({
    code: 'en',
    cwsLocale: 'en',
    nativeName: 'English',
    englishName: 'English',
    rtl: false,
    sampleCue: 'We have one chance to get this right.'
  }),
  Object.freeze({
    code: 'vi',
    cwsLocale: 'vi',
    nativeName: 'Tiếng Việt',
    englishName: 'Vietnamese',
    rtl: false,
    sampleCue: 'Chúng ta chỉ có một cơ hội để làm đúng.'
  }),
  Object.freeze({
    code: 'es',
    cwsLocale: 'es',
    nativeName: 'Español',
    englishName: 'Spanish',
    rtl: false,
    sampleCue: 'Solo tenemos una oportunidad de hacerlo bien.'
  }),
  Object.freeze({
    code: 'pt-BR',
    cwsLocale: 'pt_BR',
    nativeName: 'Português (Brasil)',
    englishName: 'Portuguese (Brazil)',
    rtl: false,
    sampleCue: 'Só temos uma chance de fazer isso direito.'
  }),
  Object.freeze({
    code: 'fr',
    cwsLocale: 'fr',
    nativeName: 'Français',
    englishName: 'French',
    rtl: false,
    sampleCue: "Nous n'avons qu'une seule chance de réussir."
  }),
  Object.freeze({
    code: 'de',
    cwsLocale: 'de',
    nativeName: 'Deutsch',
    englishName: 'German',
    rtl: false,
    sampleCue: 'Wir haben nur eine Chance, es richtig zu machen.'
  }),
  Object.freeze({
    code: 'it',
    cwsLocale: 'it',
    nativeName: 'Italiano',
    englishName: 'Italian',
    rtl: false,
    sampleCue: 'Abbiamo una sola possibilità di farlo bene.'
  }),
  Object.freeze({
    code: 'pl',
    cwsLocale: 'pl',
    nativeName: 'Polski',
    englishName: 'Polish',
    rtl: false,
    sampleCue: 'Mamy tylko jedną szansę, żeby to dobrze zrobić.'
  }),
  Object.freeze({
    code: 'nl',
    cwsLocale: 'nl',
    nativeName: 'Nederlands',
    englishName: 'Dutch',
    rtl: false,
    sampleCue: 'We hebben maar één kans om dit goed te doen.'
  }),
  Object.freeze({
    code: 'id',
    cwsLocale: 'id',
    nativeName: 'Bahasa Indonesia',
    englishName: 'Indonesian',
    rtl: false,
    sampleCue: 'Kita hanya punya satu kesempatan untuk melakukannya.'
  }),
  Object.freeze({
    code: 'th',
    cwsLocale: 'th',
    nativeName: 'ไทย',
    englishName: 'Thai',
    rtl: false,
    sampleCue: 'เรามีโอกาสเพียงครั้งเดียวที่จะทำให้ถูกต้อง'
  }),
  Object.freeze({
    code: 'zh-CN',
    cwsLocale: 'zh_CN',
    nativeName: '简体中文',
    englishName: 'Chinese (Simplified)',
    rtl: false,
    sampleCue: '我们只有一次机会把它做好。'
  }),
  Object.freeze({
    code: 'zh-TW',
    cwsLocale: 'zh_TW',
    nativeName: '繁體中文',
    englishName: 'Chinese (Traditional)',
    rtl: false,
    sampleCue: '我們只有一次機會把它做好。'
  }),
  Object.freeze({
    code: 'ja',
    cwsLocale: 'ja',
    nativeName: '日本語',
    englishName: 'Japanese',
    rtl: false,
    sampleCue: '正しくやり遂げるチャンスは一度きりだ。'
  }),
  Object.freeze({
    code: 'ko',
    cwsLocale: 'ko',
    nativeName: '한국어',
    englishName: 'Korean',
    rtl: false,
    sampleCue: '제대로 해낼 기회는 단 한 번뿐이야.'
  }),
  Object.freeze({
    code: 'ar',
    cwsLocale: 'ar',
    nativeName: 'العربية',
    englishName: 'Arabic',
    rtl: true,
    sampleCue: 'لدينا فرصة واحدة فقط لفعل ذلك بشكل صحيح.'
  })
]);

const LANG_BY_LOWER = new Map(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code.toLowerCase(), lang])
);

export const ALLOWED_OPACITIES = Object.freeze([0, 0.55, 0.8, 0.94]);
export const ALLOWED_OFFSETS = Object.freeze([8, 14, 20]);
export const ALLOWED_MODES = Object.freeze(['translated', 'dual']);

/**
 * Normalizes any browser locale or language tag to one of the 16 canonical codes.
 * @param {string} [raw]
 * @returns {string}
 */
export function normalizeLanguageCode(raw) {
  if (!raw || typeof raw !== 'string') return 'en';
  const cleaned = raw.trim().replace(/_/g, '-').toLowerCase();
  if (!cleaned) return 'en';

  if (LANG_BY_LOWER.has(cleaned)) {
    return LANG_BY_LOWER.get(cleaned).code;
  }

  // Handle Chinese script & regional variants cleanly
  if (cleaned.startsWith('zh')) {
    if (
      cleaned.includes('tw') ||
      cleaned.includes('hk') ||
      cleaned.includes('mo') ||
      cleaned.includes('hant')
    ) {
      return 'zh-TW';
    }
    return 'zh-CN';
  }

  // Handle Portuguese variants
  if (cleaned === 'pt' || cleaned.startsWith('pt-')) {
    return 'pt-BR';
  }

  // Handle Indonesian legacy code
  if (cleaned === 'in' || cleaned.startsWith('in-')) {
    return 'id';
  }

  const base = cleaned.split('-')[0];
  if (LANG_BY_LOWER.has(base)) {
    return LANG_BY_LOWER.get(base).code;
  }

  return 'en';
}

/**
 * Returns metadata for a supported language code (falls back to English).
 * @param {string} code
 */
export function getLanguageMeta(code) {
  const normalized = normalizeLanguageCode(code);
  return LANG_BY_LOWER.get(normalized.toLowerCase()) || SUPPORTED_LANGUAGES[0];
}

/**
 * @param {string} code
 * @returns {boolean}
 */
export function isRtlLanguage(code) {
  return getLanguageMeta(code).rtl === true;
}

/**
 * Resolves the default subtitle target language from the browser UI locale.
 * @param {string} [uiLocale]
 * @returns {string}
 */
export function detectDefaultTargetLang(uiLocale) {
  if (typeof uiLocale === 'string' && uiLocale.trim()) {
    return normalizeLanguageCode(uiLocale);
  }
  if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
    return normalizeLanguageCode(chrome.i18n.getUILanguage());
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return normalizeLanguageCode(navigator.language);
  }
  return 'en';
}

/**
 * Picks the closest numeric option from an allowed set.
 * @param {number} value
 * @param {readonly number[]} allowed
 * @param {number} fallback
 */
function snapToAllowed(value, allowed, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  let best = allowed[0];
  let bestDist = Math.abs(num - best);
  for (let i = 1; i < allowed.length; i++) {
    const dist = Math.abs(num - allowed[i]);
    if (dist < bestDist) {
      best = allowed[i];
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Returns default settings for a given UI locale.
 * @param {string} [uiLocale]
 */
export function getDefaultSettings(uiLocale) {
  return {
    enabled: true,
    targetLang: detectDefaultTargetLang(uiLocale),
    displayMode: 'translated',
    fontSize: 24,
    backdropOpacity: 0.8,
    bottomOffset: 8
  };
}

/**
 * Validates and clamps any partial/legacy settings object.
 * @param {object} [raw]
 * @param {string} [uiLocale]
 */
export function normalizeSettings(raw = {}, uiLocale) {
  const defaults = getDefaultSettings(uiLocale);
  const src = raw && typeof raw === 'object' ? raw : {};

  const rawSize = Number(src.fontSize);
  const clampedSize = Number.isFinite(rawSize)
    ? Math.max(16, Math.min(44, Math.round(rawSize / 2) * 2))
    : defaults.fontSize;

  return {
    enabled: src.enabled !== false,
    targetLang: src.targetLang ? normalizeLanguageCode(src.targetLang) : defaults.targetLang,
    displayMode: ALLOWED_MODES.includes(src.displayMode) ? src.displayMode : defaults.displayMode,
    fontSize: clampedSize,
    backdropOpacity:
      src.backdropOpacity !== undefined
        ? snapToAllowed(src.backdropOpacity, ALLOWED_OPACITIES, defaults.backdropOpacity)
        : defaults.backdropOpacity,
    bottomOffset:
      src.bottomOffset !== undefined
        ? snapToAllowed(src.bottomOffset, ALLOWED_OFFSETS, defaults.bottomOffset)
        : defaults.bottomOffset
  };
}
