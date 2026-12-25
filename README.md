# Max Subtitles

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Manifest V3](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-blue.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)

A quiet, open-source Chrome & Microsoft Edge extension (Manifest V3) that displays clean translated and dual (bilingual) subtitles in **16 languages** on **HBO Max** (`hbomax.com` and `max.com`) — with zero login wall, zero subscription caps, and instant replay caching.

> **Release & Maintenance Notice (As-Is / One-Shot Freeware):** Max Subtitles is published complete under the MIT License as a free, self-contained utility built from real viewing friction. It is **not actively maintained**, carries no SLA, and does not solicit ongoing pull requests. If you hit a problem or want to share feedback, leave a note on [GitHub Issues](https://github.com/1dragon-xyz/max-subtitles/issues) — future updates will only be considered if meaningful community demand gathers there.

---

## Features

- **16 Target Languages & Localized UI:** Supports English, Vietnamese, Spanish, Portuguese (Brazil), French, German, Italian, Polish, Dutch, Indonesian, Thai, Chinese (Simplified & Traditional), Japanese, Korean, and Arabic (with automatic RTL `dir="auto"` rendering), plus matching Chrome `_locales` popup UI.
- **Translated or Dual (Bilingual) Mode:** Switch with one click between pure translated subtitles (hiding native captions) and Dual mode (translated primary line with a muted original line underneath).
- **Cinema Console Controls:** Live 16:9 stage preview in the toolbar popup to adjust font size (`16–44px` + `S / M / L / XL`), backdrop opacity (`Off / Soft / Cinema / Solid`), and vertical lift (`Low / Mid / High`), plus **`Alt+S`** quick toggle.
- **3-Layer Stream Interception:** Captures cues from (1) `MAIN`-world `TextTrack.addCue`, `fetch`, and `XMLHttpRequest` WebVTT/TTML payloads, (2) HTML5 `video.textTracks`, and (3) filtered DOM containers that leave episode metadata and player controls untouched.
- **Resilient Playback Handling:** Brief 1–2s track auto-hook across 16 localized Max interfaces, mid-video horizon refresh to prevent half-episode dropouts, largest-visible `<video>` selection for ad-break recovery, and fullscreen-safe mounting.
- **Instant on Replay Cache:** Language-scoped LRU memory cache backed by `chrome.storage.local` with in-flight request deduplication and HTTP `429` cooldown protection. Rewound scenes display instantaneously without extra network calls.
- **Privacy-First & Zero Account:** No user accounts, telemetry, or viewing history collected. Includes a 1-click **Diagnostics** copy button (version, active hook layer, cue count — zero titles or account data).

---

## Install

- **Chrome Web Store:** [Install for Google Chrome](https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj)
- **Microsoft Edge Add-ons:** [Install for Microsoft Edge](https://microsoftedge.microsoft.com/addons/detail/ploknfljakbefpdhkecjafnljnpepdld)

### Manual Install from `.zip` (Non-Developer 5-Step Guide)

1. Download `max-subtitles-v1.1.0.zip` from [GitHub Releases](https://github.com/1dragon-xyz/max-subtitles/releases) and **unzip it** into a permanent folder (for example `Downloads/max-subtitles` — do not delete that folder while using the extension).
2. Open Google Chrome or Microsoft Edge on desktop and navigate to `chrome://extensions/` (or `edge://extensions/`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** (top-left) and choose the **unzipped folder** (not the `.zip` file).
5. Open any title on `max.com` or `hbomax.com`, press play, and click the toolbar icon to pick your language or switch between **Translated** and **Dual** mode. *(If auto-capture ever misses a future Max UI change, simply turn on English captions once in Max's player — the overlay still catches and styles them.)*

---

## Developer Setup & Verification

```bash
git clone https://github.com/1dragon-xyz/max-subtitles.git
cd max-subtitles

# Run automated test suite (node:test)
npm test

# Build clean Chrome Web Store package -> dist/max-subtitles-v1.1.0.zip
npm run build
```

### Chrome Web Store API v2 (Manual Publish Only)

```bash
export CWS_PUBLISHER_ID="your_publisher_id"
export CWS_ITEM_ID="your_item_id"

npm run cws:upload
npm run cws:status
npm run cws:publish
```

---

## Known Limits

- **Desktop Chrome / Chromium only:** Browser extensions do not run on native mobile or smart TV apps.
- **Machine translation:** Dialogue lines are translated via Google's public translation endpoint (`translate.googleapis.com`). If offline or temporarily rate-limited, subtitles fall back cleanly to the original track text.
- **Source track dependency:** Requires the playing title on Max to provide a caption/subtitle track.

---

## Disclaimer

Max Subtitles is an independent, unofficial open-source extension and is not affiliated with, endorsed by, or sponsored by HBO Max, Max, or Warner Bros. Discovery.

## License

Licensed under the [MIT License](LICENSE).
