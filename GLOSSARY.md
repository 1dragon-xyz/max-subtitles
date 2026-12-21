# GLOSSARY.md — Max Subtitles Domain Language & ADRs

## Canonical UI & Domain Terms

| Term | Exact Meaning | Avoid / Legacy |
| :--- | :--- | :--- |
| **Max Subtitles** | Official product name (`Max Subtitles — Dual & Live Subtitles`) | `Max VietSub`, `HBO Maxer` |
| **Active / Paused** | Live on/off state of the custom subtitle overlay | `Đang bật / Tạm tắt` hardcoded |
| **Target language** | Output language subtitles are translated into (`16` supported ISO codes) | `Vietnamese only` |
| **Translated** | Pure single-language subtitle display mode (hides native captions) | `Pure Vietnamese` |
| **Dual** | Bilingual subtitle display mode (translated primary line + subtle original cue underneath) | `Bilingual overlap` |
| **Size** | Subtitle font size in pixels (`16–44px`; stops `S / M / L / XL`) | `Scale` |
| **Backdrop** | Background bar opacity behind subtitle lines (`0 / 0.55 / 0.80 / 0.94`) | `Box color` |
| **Lift** | Vertical distance from bottom of player (`8% / 14% / 20%`) | `Margin` |
| **Cinema Stage** | Live 16:9 interactive preview viewport inside the popup | `Preview card` |
| **Instant on replay** | Honest description of cached cues from LRU + `chrome.storage.local` | `0ms latency` |
| **Copy diagnostics** | Privacy-safe JSON status snapshot (version, hook layer, cue count — zero titles/PII) | `Debug dump` |

## Shared Settings Schema (`chrome.storage.sync` -> fallback `chrome.storage.local`)

| Key | Type | Default | Range / Values |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | `true \| false` |
| `targetLang` | `string` | Auto from browser UI locale (`en` fallback) | One of 16 codes in `src/shared/languages.js` |
| `displayMode` | `string` | `'translated'` | `'translated' \| 'dual'` |
| `fontSize` | `number` | `24` | `16..44` (step `2`) |
| `backdropOpacity` | `number` | `0.8` | `0 \| 0.55 \| 0.8 \| 0.94` |
| `bottomOffset` | `number` | `8` | `8 \| 14 \| 20` (percent) |

## Short ADRs (Hard-to-Reverse Decisions)

1. **ADR-01 — Keep `Max Subtitles` Brand Name Without Duplicate Platform Trademark:** Retain `Max Subtitles` for repo/portfolio continuity and semantic meaning ("maximize subtitles"), while dropping `"HBO Max"` from the primary manifest title (`Max Subtitles — Dual & Live Subtitles`) and placing descriptive compatibility (`"for HBO Max & Max.com"`) + non-affiliation disclaimer in descriptions to reduce CWS automated trademark friction.
2. **ADR-02 — One-Shot As-Is MIT Release Posture:** Owner no longer subscribes to HBO Max for ongoing dogfooding. Ship `v1.1.0` complete, resilient, and self-contained with explicit "as-is / unmaintained unless community feedback warrants updates" notices across README, CWS listing, and support directive.
3. **ADR-03 — Language-Scoped Cache (`v3`) + Provider Adapter Boundary:** Namespace translation cache keys as `${sourceLang}:${targetLang}:${normalizedText}` under `max_subtitles_cache_v3` (auto-cleaning legacy `v1`/`v2`) and route requests through a thin `GoogleTranslateAdapter` interface so future optional providers can plug in without rewriting content or cache code.
