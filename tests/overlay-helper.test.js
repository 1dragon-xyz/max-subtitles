import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBackdropColor,
  formatDualSubtitleHtml,
  formatSubtitleHtml,
  generateOverlayStyles,
  sanitizeText
} from '../src/shared/overlay-helper.js';

test('generateOverlayStyles - calculates responsive font size and styling correctly', () => {
  const styles = generateOverlayStyles({
    fontSize: 24,
    textColor: '#ffffff',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    bottomOffsetPercent: 8
  });

  assert.equal(styles.fontSize, '24px');
  assert.equal(styles.color, '#ffffff');
  assert.equal(styles.backgroundColor, 'rgba(0, 0, 0, 0.75)');
  assert.equal(styles.bottom, '8%');
  assert.equal(styles.position, 'absolute');
});

test('sanitizeText - escapes HTML characters to prevent XSS', () => {
  const unsafe = '<img src=x onerror="alert(1)"> & "hello"';
  const safe = sanitizeText(unsafe);
  assert.equal(safe, '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &quot;hello&quot;');
});

test('formatSubtitleHtml - converts multi-line text to styled span blocks', () => {
  const text = 'Chào các bạn\nRất vui được gặp lại!';
  const html = formatSubtitleHtml(text);
  assert.equal(
    html,
    '<span class="max-sub-line">Chào các bạn</span><br><span class="max-sub-line">Rất vui được gặp lại!</span>'
  );
});

test('formatDualSubtitleHtml - supports Translated, Dual, RTL direction, and XSS escaping', () => {
  const translatedOnly = formatDualSubtitleHtml('Xin chào', 'Hello', {
    displayMode: 'translated',
    targetLang: 'vi'
  });
  assert.ok(translatedOnly.includes('max-sub-primary'));
  assert.equal(translatedOnly.includes('max-sub-secondary'), false);

  const dual = formatDualSubtitleHtml('Xin chào', 'Hello', {
    displayMode: 'dual',
    targetLang: 'vi',
    sourceLang: 'en'
  });
  assert.ok(dual.includes('Xin chào'));
  assert.ok(dual.includes('max-sub-line--secondary">Hello</span>'));

  // Deduplicates when translated === original
  const same = formatDualSubtitleHtml('Hello', 'hello', {
    displayMode: 'dual',
    targetLang: 'en'
  });
  assert.equal(same.includes('max-sub-secondary'), false);

  // Arabic sets dir="rtl" and escapes unsafe script tags
  const rtl = formatDualSubtitleHtml('مرحبا <script>', 'Hello', {
    displayMode: 'dual',
    targetLang: 'ar'
  });
  assert.ok(rtl.includes('dir="rtl"'));
  assert.ok(rtl.includes('&lt;script&gt;'));
});

test('formatBackdropColor - maps opacity stops cleanly', () => {
  assert.equal(formatBackdropColor(0), 'transparent');
  assert.equal(formatBackdropColor(0.8), 'rgba(8, 10, 15, 0.8)');
});
