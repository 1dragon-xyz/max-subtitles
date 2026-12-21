import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LANGUAGES,
  normalizeLanguageCode,
  getLanguageMeta,
  isRtlLanguage,
  detectDefaultTargetLang,
  normalizeSettings
} from '../src/shared/languages.js';

test('SUPPORTED_LANGUAGES - contains 16 unique curated languages with valid metadata', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 16);
  const codes = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));
  const cwsLocales = new Set(SUPPORTED_LANGUAGES.map((l) => l.cwsLocale));
  assert.equal(codes.size, 16);
  assert.equal(cwsLocales.size, 16);

  for (const lang of SUPPORTED_LANGUAGES) {
    assert.ok(lang.nativeName.length > 0);
    assert.ok(lang.englishName.length > 0);
    assert.ok(lang.sampleCue.length > 5);
    assert.equal(typeof lang.rtl, 'boolean');
  }
});

test('normalizeLanguageCode - maps regional variants and legacy codes cleanly', () => {
  assert.equal(normalizeLanguageCode('vi-VN'), 'vi');
  assert.equal(normalizeLanguageCode('es_419'), 'es');
  assert.equal(normalizeLanguageCode('pt'), 'pt-BR');
  assert.equal(normalizeLanguageCode('pt_PT'), 'pt-BR');
  assert.equal(normalizeLanguageCode('zh-HK'), 'zh-TW');
  assert.equal(normalizeLanguageCode('zh-Hant'), 'zh-TW');
  assert.equal(normalizeLanguageCode('zh-SG'), 'zh-CN');
  assert.equal(normalizeLanguageCode('zh'), 'zh-CN');
  assert.equal(normalizeLanguageCode('in-ID'), 'id');
  assert.equal(normalizeLanguageCode('ar-SA'), 'ar');
  assert.equal(normalizeLanguageCode('xx-UNKNOWN'), 'en');
  assert.equal(normalizeLanguageCode(''), 'en');
});

test('isRtlLanguage & getLanguageMeta - identifies Arabic RTL and falls back safely', () => {
  assert.equal(isRtlLanguage('ar'), true);
  assert.equal(isRtlLanguage('vi'), false);
  assert.equal(isRtlLanguage('ja'), false);
  assert.equal(getLanguageMeta('unknown').code, 'en');
  assert.equal(detectDefaultTargetLang('pt-BR'), 'pt-BR');
  assert.equal(detectDefaultTargetLang('vi-VN'), 'vi');
});

test('normalizeSettings - clamps ranges, snaps stops, and preserves defaults', () => {
  const norm = normalizeSettings(
    {
      enabled: false,
      targetLang: 'ja-JP',
      displayMode: 'dual',
      fontSize: 99,
      backdropOpacity: 0.5,
      bottomOffset: 15
    },
    'en'
  );

  assert.equal(norm.enabled, false);
  assert.equal(norm.targetLang, 'ja');
  assert.equal(norm.displayMode, 'dual');
  assert.equal(norm.fontSize, 44);
  assert.equal(norm.backdropOpacity, 0.55);
  assert.equal(norm.bottomOffset, 14);

  const fallback = normalizeSettings({ fontSize: 10, displayMode: 'invalid' }, 'vi-VN');
  assert.equal(fallback.enabled, true);
  assert.equal(fallback.targetLang, 'vi');
  assert.equal(fallback.displayMode, 'translated');
  assert.equal(fallback.fontSize, 16);
  assert.equal(fallback.backdropOpacity, 0.8);
  assert.equal(fallback.bottomOffset, 8);
});
