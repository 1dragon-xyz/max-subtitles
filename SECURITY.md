# Security Policy & Vulnerability Disclosure

## Reporting a Vulnerability
Please report security issues privately via **GitHub Private Vulnerability Reporting** (`https://github.com/1dragon-xyz/max-subtitles/security/advisories/new`) or **`security@1dragon.xyz`** before public disclosure. Include reproduction steps, affected version/commit, and impact.

**Never attach HBO Max / Max.com session cookies, login credentials, Chrome profile directories, or Chrome Web Store OAuth tokens** to vulnerability reports or public issues.

## Non-Commercial Open-Source Boundary
This repository is maintained as a free, open-source project supplied outside a commercial activity under the [MIT License](./LICENSE) (`AS IS`, no SLA, no paid-only security patches). Commercial downstream integrators are responsible for their own regulatory compliance and vulnerability management.

## Security Boundaries (`Tier: S1`)
Max Subtitles is an unofficial Chrome Manifest V3 extension for displaying translated and dual subtitles on HBO Max (`hbomax.com` and `max.com`). Its security model enforces the following concrete boundaries:

- **Minimal Manifest V3 Permissions:** `manifest.json` requests only `storage` (no `activeTab`, `tabs`, `cookies`, `scripting`, or `<all_urls>`). Host permissions are restricted strictly to `*://*.max.com/*`, `*://*.hbomax.com/*`, and `https://translate.googleapis.com/*`.
- **MAIN-World Hook Isolation:** `src/content/page-hook.js` runs in `world: "MAIN"` strictly to observe WebVTT/TTML subtitle payloads and `TextTrack.prototype.addCue` calls, forwarding only sanitized cue arrays via `window.postMessage` (`source: 'MAX_SUBTITLES_PAGE_HOOK'`). `src/content/content.js` validates `event.source === window` and `event.data.source` before consuming cues.
- **XSS-Safe Subtitle Rendering:** All subtitle dialogue text rendered into the overlay (`#max-subtitles-overlay`) and popup preview passes through `sanitizeText` / `formatDualSubtitleHtml` in `src/shared/overlay-helper.js`, escaping `&`, `<`, `>`, `"`, and `'` before writing markup.
- **Language-Scoped Local Storage & Zero Remote Telemetry:** Per [PRIVACY.md](./PRIVACY.md), the extension stores only display settings (`chrome.storage.sync`), a bounded local translation cache (`max_subtitles_cache_v3` in `chrome.storage.local`, purging legacy unscoped keys on startup), and bounded local-only weekly feature counters (`max_subtitles_telemetry_v1`, 26-week cap, never transmitted). No cookies, account details, video titles, or remote analytics are collected or transmitted.
- **Reproducible Packaging & SHA-Pinned CI:** `scripts/package.py` excludes developer/E2E helpers (`src/shared/e2e-credentials.js`, `src/shared/cws-api-v2.js`) and emits deterministic ZIP archives verified by `scripts/release-gate.py`. GitHub Actions workflows pin all third-party actions to full 40-character commit SHAs with `permissions: contents: read`.
- **Fail-Closed E2E Harness:** `scripts/e2e-login-test.js` reads credentials strictly from `MAX_USER`/`MAX_PASSWORD` env vars, exits non-zero when credentials or Playwright are absent, allocates an isolated `0o700` temp browser profile via `fs.mkdtempSync`, and removes it unconditionally in `finally`.
