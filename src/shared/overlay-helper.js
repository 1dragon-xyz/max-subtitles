import { isRtlLanguage } from './languages.js';

/**
 * Computes the CSS backdrop color for a numeric opacity stop.
 * @param {number} [opacity=0.8]
 * @returns {string}
 */
export function formatBackdropColor(opacity = 0.8) {
  const num = Number(opacity);
  if (!Number.isFinite(num) || num <= 0) return 'transparent';
  const clamped = Math.max(0, Math.min(1, num));
  return `rgba(8, 10, 15, ${clamped})`;
}

/**
 * Generates style properties for subtitle overlay display.
 * @param {object} [options={}]
 * @param {number|string} [options.fontSize=24] Font size in pixels or CSS value
 * @param {string} [options.textColor='#ffffff'] Subtitle text color
 * @param {string} [options.backgroundColor='rgba(0, 0, 0, 0.75)'] Overlay backdrop color
 * @param {number|string} [options.bottomOffsetPercent=8] Bottom offset percentage
 * @returns {object} Object with CSS style properties
 */
export function generateOverlayStyles(options = {}) {
  const {
    fontSize = 24,
    textColor = '#ffffff',
    backgroundColor = 'rgba(0, 0, 0, 0.75)',
    bottomOffsetPercent = 8
  } = options;

  const resolvedFontSize =
    typeof fontSize === 'number' ? `${fontSize}px` : fontSize;
  const resolvedBottom =
    typeof bottomOffsetPercent === 'number'
      ? `${bottomOffsetPercent}%`
      : bottomOffsetPercent;

  return {
    position: 'absolute',
    bottom: resolvedBottom,
    fontSize: resolvedFontSize,
    color: textColor,
    backgroundColor: backgroundColor
  };
}

/**
 * Escapes unsafe HTML characters to prevent XSS attacks when rendering subtitles.
 * @param {string} text
 * @returns {string} Sanitized string
 */
export function sanitizeText(text) {
  if (typeof text !== 'string') return '';

  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Converts multi-line subtitle text into structured HTML spans with line breaks.
 * @param {string} text Raw or translated subtitle text
 * @param {string} [lineClass='max-sub-line']
 * @returns {string} Formatted HTML snippet
 */
export function formatSubtitleHtml(text, lineClass = 'max-sub-line') {
  if (!text || typeof text !== 'string') return '';

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return '';

  return lines
    .map((line) => `<span class="${lineClass}">${sanitizeText(line)}</span>`)
    .join('<br>');
}

/**
 * Renders either pure translated subtitles or Dual (bilingual) subtitle blocks
 * with automatic RTL directionality support.
 * @param {string} translatedText
 * @param {string} [originalText='']
 * @param {{ displayMode?: 'translated'|'dual', targetLang?: string, sourceLang?: string }} [options]
 * @returns {string}
 */
export function formatDualSubtitleHtml(translatedText, originalText = '', options = {}) {
  const { displayMode = 'translated', targetLang = 'en', sourceLang = 'auto' } = options;

  const primaryHtml = formatSubtitleHtml(translatedText, 'max-sub-line');
  if (!primaryHtml) return '';

  const primaryDir = isRtlLanguage(targetLang) ? 'rtl' : 'auto';
  const primaryBlock = `<div class="max-sub-group max-sub-primary" dir="${primaryDir}">${primaryHtml}</div>`;

  if (displayMode !== 'dual' || !originalText || typeof originalText !== 'string') {
    return primaryBlock;
  }

  const normTranslated = translatedText.trim().replace(/\s+/g, ' ').toLowerCase();
  const normOriginal = originalText.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!normOriginal || normOriginal === normTranslated) {
    return primaryBlock;
  }

  const secondaryHtml = formatSubtitleHtml(originalText, 'max-sub-line max-sub-line--secondary');
  const secondaryDir = sourceLang && sourceLang !== 'auto' && isRtlLanguage(sourceLang) ? 'rtl' : 'auto';
  const secondaryBlock = `<div class="max-sub-group max-sub-secondary" dir="${secondaryDir}">${secondaryHtml}</div>`;

  return `${primaryBlock}${secondaryBlock}`;
}
