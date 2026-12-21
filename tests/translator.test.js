import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleTranslateUrl,
  buildTranslationCacheKey,
  createGoogleTranslateAdapter,
  isSameEffectiveLanguage,
  parseGoogleTranslateResponse,
  shouldSkipTranslation,
  translateTextWithFallback
} from '../src/shared/translator.js';
import { TranslationCache } from '../src/shared/translation-cache.js';

test('buildGoogleTranslateUrl - builds valid URL with proper query params', () => {
  const url = buildGoogleTranslateUrl('Hello world', 'en', 'vi');
  const parsed = new URL(url);

  assert.equal(parsed.origin, 'https://translate.googleapis.com');
  assert.equal(parsed.pathname, '/translate_a/single');
  assert.equal(parsed.searchParams.get('client'), 'gtx');
  assert.equal(parsed.searchParams.get('sl'), 'en');
  assert.equal(parsed.searchParams.get('tl'), 'vi');
  assert.equal(parsed.searchParams.get('dt'), 't');
  assert.equal(parsed.searchParams.get('q'), 'Hello world');
});

test('parseGoogleTranslateResponse - handles single and multi-segment payloads', () => {
  const single = [[['Xin chào thế giới', 'Hello world', null, null, 10]], null, 'en'];
  assert.equal(parseGoogleTranslateResponse(single), 'Xin chào thế giới');

  const multi = [
    [
      ['Có chuyện gì thế? ', "What's going on? ", null, null, 10],
      ['Tôi không biết nữa.', "I don't know.", null, null, 10]
    ],
    null,
    'en'
  ];
  assert.equal(parseGoogleTranslateResponse(multi), 'Có chuyện gì thế? Tôi không biết nữa.');
});

test('parseGoogleTranslateResponse - throws on invalid structure', () => {
  assert.throws(() => parseGoogleTranslateResponse(null), /Invalid translation payload/);
  assert.throws(() => parseGoogleTranslateResponse([]), /Invalid translation payload/);
  assert.throws(() => parseGoogleTranslateResponse([[]]), /Invalid translation payload/);
});

test('buildTranslationCacheKey - isolates translations across target languages', async () => {
  const cache = new TranslationCache(20);
  const kVi = buildTranslationCacheKey('Hello world', 'en', 'vi');
  const kEs = buildTranslationCacheKey('Hello world', 'en', 'es');
  assert.notEqual(kVi, kEs);

  const mockFetch = async (url) => {
    const tl = new URL(url).searchParams.get('tl');
    const map = { vi: 'Xin chào thế giới', es: 'Hola mundo' };
    return { ok: true, json: async () => [[[map[tl], 'Hello world']]] };
  };

  const viRes = await translateTextWithFallback('Hello world', {
    fetchFn: mockFetch,
    sourceLang: 'en',
    targetLang: 'vi',
    cache
  });
  const esRes = await translateTextWithFallback('Hello world', {
    fetchFn: mockFetch,
    sourceLang: 'en',
    targetLang: 'es',
    cache
  });

  assert.equal(viRes, 'Xin chào thế giới');
  assert.equal(esRes, 'Hola mundo');
});

test('shouldSkipTranslation - skips same-language and native-script cues without reverse-translating', async () => {
  assert.equal(isSameEffectiveLanguage('en-US', 'en'), true);
  assert.equal(isSameEffectiveLanguage('zh-CN', 'zh-TW'), false);
  assert.equal(shouldSkipTranslation('Mở Đầu', 'en', 'vi'), true);
  assert.equal(shouldSkipTranslation('こんにちは', 'auto', 'ja'), true);
  assert.equal(shouldSkipTranslation('안녕하세요', 'auto', 'ko'), true);
  assert.equal(shouldSkipTranslation('สวัสดี', 'auto', 'th'), true);
  assert.equal(shouldSkipTranslation('مرحبا', 'auto', 'ar'), true);
  assert.equal(shouldSkipTranslation('Hello there', 'en', 'en'), true);
  assert.equal(shouldSkipTranslation('Hello there', 'en', 'es'), false);

  let fetchCalled = false;
  const result = await translateTextWithFallback('Mở Đầu', {
    fetchFn: async () => {
      fetchCalled = true;
      return { ok: true, json: async () => [[['Open Head', 'Mở Đầu']]] };
    },
    sourceLang: 'en',
    targetLang: 'vi'
  });
  assert.equal(result, 'Mở Đầu');
  assert.equal(fetchCalled, false);
});

test('createGoogleTranslateAdapter - deduplicates concurrent in-flight requests and handles 429 cooldown', async () => {
  let fetchCount = 0;
  let now = 1000;
  const cache = new TranslationCache(50);

  const adapter = createGoogleTranslateAdapter({
    cache,
    maxConcurrent: 2,
    rateLimitCooldownMs: 10000,
    nowFn: () => now,
    fetchFn: async (url) => {
      fetchCount++;
      const q = new URL(url).searchParams.get('q');
      if (q === 'RATE_LIMIT_ME') {
        return { ok: false, status: 429 };
      }
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true, status: 200, json: async () => [[[`ES:${q}`, q]]] };
    }
  });

  // Two simultaneous identical requests -> only 1 outbound fetch
  const [a, b] = await Promise.all([
    adapter.translate('Good evening', { sourceLang: 'en', targetLang: 'es' }),
    adapter.translate('Good evening', { sourceLang: 'en', targetLang: 'es' })
  ]);
  assert.equal(a.translatedText, 'ES:Good evening');
  assert.equal(b.translatedText, 'ES:Good evening');
  assert.equal(fetchCount, 1);

  // Subsequent call hits cache with 0 network calls
  const c = await adapter.translate('Good evening', { sourceLang: 'en', targetLang: 'es' });
  assert.equal(c.cached, true);
  assert.equal(fetchCount, 1);

  // HTTP 429 triggers cooldown: low-priority prewarm skips fetch and falls back gracefully
  const rl = await adapter.translate('RATE_LIMIT_ME', { sourceLang: 'en', targetLang: 'es' });
  assert.equal(rl.rateLimited, true);
  assert.equal(rl.translatedText, 'RATE_LIMIT_ME');
  assert.equal(fetchCount, 2);

  const prewarm = await adapter.translate('Next line', {
    sourceLang: 'en',
    targetLang: 'es',
    isPrewarm: true
  });
  assert.equal(prewarm.rateLimited, true);
  assert.equal(prewarm.translatedText, 'Next line');
  assert.equal(fetchCount, 2, 'Prewarm during cooldown must not fire extra fetch');

  // After cooldown expires, requests resume normally
  now += 11000;
  const resumed = await adapter.translate('Next line', {
    sourceLang: 'en',
    targetLang: 'es',
    isPrewarm: true
  });
  assert.equal(resumed.rateLimited, false);
  assert.equal(resumed.translatedText, 'ES:Next line');
  assert.equal(fetchCount, 3);
});
