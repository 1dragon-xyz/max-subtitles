# Max Subtitles Security Context (`org-context.cjs` Native)
Tier: S1

## Manifest, Permissions & Supply Chain
Signals: manifest, permissions, release_gate, workflow, supply_chain, packaging
Crown-Jewels: manifest.json, scripts/package.py, scripts/release-gate.py, scripts/cws-publish-v2.js, .github/workflows/**, SECURITY.md, PRIVACY.md
`manifest.json` enforces Chrome MV3 minimal permissions (`storage` only) and narrows host permissions to `max.com`, `hbomax.com`, and `translate.googleapis.com`. `scripts/package.py` builds deterministic reproducible ZIP archives excluding `src/shared/e2e-credentials.js` and `src/shared/cws-api-v2.js`. GitHub Actions workflows pin third-party actions to full 40-character commit SHAs and run `scripts/release-gate.py` before release packaging.

## Content Script, MAIN-World Hook & Overlay XSS Boundary
Signals: page_hook, content_script, postmessage, overlay, xss, innerhtml, sanitization
Crown-Jewels: src/content/page-hook.js, src/content/content.js, src/shared/overlay-helper.js
`src/content/page-hook.js` intercepts VTT/TTML subtitle responses and `TextTrack.prototype.addCue` in the page MAIN world and posts cue batches via `window.postMessage`. `src/content/content.js` validates `event.source === window` and `event.data.source`, mounts `#max-subtitles-overlay`, and escapes all dialogue strings through `formatDualSubtitleHtml` / `sanitizeText` in `src/shared/overlay-helper.js` before updating `innerHTML`.

## Background Translation Worker & Local Cache
Signals: service_worker, translator, storage, cache, rate_limit, privacy
Crown-Jewels: src/background/service-worker.js, src/shared/translator.js, src/popup/popup.js
`src/background/service-worker.js` mediates outbound translation requests to `https://translate.googleapis.com/translate_a/single` with bounded concurrency, in-flight deduplication, 429 cooldowns, and language-scoped LRU caching (`max_subtitles_cache_v3`) while purging legacy unscoped keys. `src/popup/popup.js` renders escaped Cinema Stage previews and exports privacy-safe diagnostics without cookies, URLs, or video titles.
