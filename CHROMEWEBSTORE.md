# Chrome Web Store Listing — Max Subtitles

> Last Updated: 2026-12-21 · Release: `v1.1.0`

## Store Listing

**Extension Name** [REQUIRED] (`_locales/en/messages.json` -> `extName`, 37 chars)
Max Subtitles — Dual & Live Subtitles

**Short Description** [REQUIRED] (`_locales/en/messages.json` -> `extDescription`, 110 chars)
Clean translated and dual subtitles in 16 languages for HBO Max and Max.com. Zero login, instant replay cache.

**Detailed Description** [REQUIRED]
Max Subtitles adds clean, customizable translated and dual (bilingual) subtitles in 16 languages for movies and series on HBO Max and Max.com — with no account signup, no credit caps, and no study-sidebar clutter.

FEATURES
• 16 Languages Out of the Box — Translate subtitles into English, Vietnamese, Spanish, Portuguese (Brazil), French, German, Italian, Polish, Dutch, Indonesian, Thai, Chinese (Simplified & Traditional), Japanese, Korean, and Arabic (with automatic right-to-left rendering).
• Translated or Dual Mode — Watch with pure translated subtitles (native captions hidden) or switch to Dual mode to keep a smaller original line underneath for language learning.
• Cinema-First Styling — Preview changes live in the toolbar popup: font size (16–44px), backdrop opacity (Off, Soft, Cinema, Solid), vertical lift (Low, Mid, High), and Alt+S quick toggle.
• Reliable Playback Sync — Captures timed text tracks across windowed and fullscreen playback, refreshes buffered mid-episode segments automatically, and handles ad-break video swaps cleanly.
• Instant on Replay — Caches translated lines locally per language pair so rewound scenes display immediately without extra requests.

HOW TO USE
1. Click "Add to Chrome" to install Max Subtitles.
2. Open any movie or episode on hbomax.com or max.com and press play.
3. Click the Max Subtitles toolbar icon to choose your target language, switch between Translated and Dual mode, or tune size, backdrop, and height.
4. Press Alt+S anytime during playback to toggle subtitles on or off.

PRIVACY & PERMISSIONS
• Zero personal data collected: no viewing history, account credentials, cookies, or analytics.
• "storage" saves your display settings and keeps a local language-scoped cache of recent subtitle lines on your device.
• Access to hbomax.com and max.com is used solely to detect active playback captions and render the subtitle overlay.
• Dialogue lines are sent strictly to Google Translate (translate.googleapis.com) without user identifiers or cookies.

AS-IS OPEN-SOURCE NOTICE & FEEDBACK
Max Subtitles is released free and open-source under the MIT License on a best-effort, as-is basis without active maintenance or SLA. Desktop Chrome/Chromium only. To share feedback or report a player change, open an issue on GitHub: https://github.com/1dragon-xyz/max-subtitles/issues

Disclaimer: Max Subtitles is an independent, unofficial open-source extension and is not affiliated with, endorsed by, or sponsored by HBO Max, Max, or Warner Bros. Discovery.

**Category** [REQUIRED]
Accessibility

**Single Purpose** [REQUIRED]
Translates and renders customizable single or dual subtitles for video playback on HBO Max and Max.com.

**Primary Language & Localized Store Metadata** [REQUIRED]
Primary: English (`default_locale: "en"`). Localized `_locales/*/messages.json` bundled for 16 Chrome Web Store locales (`en, vi, es, pt_BR, fr, de, it, pl, nl, id, th, zh_CN, zh_TW, ja, ko, ar`).

---

## Graphics & Assets

| Asset | Dimensions | Profile | Filename |
| :--- | :--- | :--- | :--- |
| Store Icon [REQUIRED] | `128×128` RGBA PNG (`96×96` mark + `16px` pad) | `cws-icon` | `store-assets/store-icon-128.png` |
| Extension Icons | `16 / 32 / 48 / 128` RGBA PNG | `ext-icon` | `icons/icon{16,32,48,128}.png` |
| Screenshot 1 [REQUIRED] | `1280×800` RGB PNG (raw full-bleed player — Dual mode) | `cws-screenshot` | `store-assets/screenshot1-player.png` |
| Screenshot 2 | `1280×800` RGB PNG (raw full-bleed player + Cinema Console popup) | `cws-screenshot` | `store-assets/screenshot2-popup.png` |
| Screenshot 3 | `1280×800` RGB PNG (raw full-bleed multi-language showcase) | `cws-screenshot` | `store-assets/screenshot3-multilang.png` |
| Small Promo Tile | `440×280` RGB PNG | `cws-small-promo` | `store-assets/small-promo-440x280.png` |
| Marquee Promo Tile | `1400×560` RGB PNG | `cws-marquee` | `store-assets/marquee-promo-1400x560.png` |
| GitHub Social Card | `1280×640` RGB PNG | `github-social` | `store-assets/github-social-1280x640.png` |
| OG Link Card | `1200×630` RGB PNG | `og-image` | `store-assets/og-image-1200x630.png` |

---

## Permissions Justification

| Permission | Type | Justification |
| :--- | :--- | :--- |
| `storage` | permissions | Saves user display preferences (`enabled`, `targetLang`, `displayMode`, `fontSize`, `backdropOpacity`, `bottomOffset`) via `chrome.storage.sync`, stores a local language-scoped LRU cache of translated lines on the device to prevent duplicate requests on replay, and stores local-only weekly feature usage counters (`max_subtitles_telemetry_v1`, never transmitted). |
| `*://*.hbomax.com/*` | host_permissions | Required to detect video playback captions and mount the custom subtitle overlay on HBO Max. |
| `*://*.max.com/*` | host_permissions | Required to detect video playback captions and mount the custom subtitle overlay on Max.com. |
| `https://translate.googleapis.com/*` | host_permissions | Allows the background service worker to fetch machine translations of dialogue cues in the user's chosen language. |

---

## Privacy & Data Use

**Does the extension collect user data?** No

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
| :--- | :--- | :--- | :--- | :--- |
| Personally identifiable info | No | No | None | No |
| Health info | No | No | None | No |
| Financial info | No | No | None | No |
| Authentication info | No | No | None | No |
| Personal communications | No | No | None | No |
| Location | No | No | None | No |
| Web history | No | No | None | No |
| User activity | No | No | None | No |
| Website content | No | Only dialogue text | Subtitle translation | Sent strictly to Google Translate API for text translation |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

---

## Privacy Policy

**Privacy Policy URL** [REQUIRED]
https://github.com/1dragon-xyz/max-subtitles/blob/main/PRIVACY.md

---

## Distribution

- **Visibility:** Public
- **Regions:** All regions

## Version History

| Version | Date | Changes | Status |
| :--- | :--- | :--- | :--- |
| 1.0.0 | 2026-11-11 | Initial Vietnamese prototype | Superseded |
| 1.0.1 | 2026-12-21 | Local canary prep | Superseded |
| 1.1.0 | 2026-12-21 | One-shot global release: 16 target languages + 16 `_locales`, Dual/Translated mode, Cinema Console UI/motion, master SVG mark, raw-capture store assets, language-scoped cache + 429 guard, ad-break `<video>` resilience, privacy-safe diagnostics | Ready for Review |
