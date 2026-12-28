# DESIGN.md — Max Subtitles

> Single canonical 5-layer Brand-to-Growth trunk.

## 1. Brand Strategy & Positioning
- **Architecture Mode:** `invisible-umbrella` (product UI, extension manifest, store screenshots, and user-facing support copy present **Max Subtitles** standalone with zero parent-studio branding).
- **Surface Mode Firewall:**
  - `Operate` — Chrome toolbar popup (`src/popup/popup.html`) and live on-player subtitle overlay (`src/content/overlay.css`).
  - `Persuade` — Chrome Web Store promo tiles (`440×280`, `1400×560`), GitHub social card (`1280×640`), OG card (`1200×630`), and launch copy.
- **Category Triad:**
  - *Stated:* Dual and live subtitle extension for HBO Max.
  - *Actual:* Streaming subtitle translators and bilingual caption tools.
  - *Opportunity:* Cinema-first, zero-account, zero-paywall 16-language subtitle overlay built specifically for HBO Max, delivered as a self-contained one-shot open-source utility.
- **Audience:** Desktop Chrome viewers on `hbomax.com` and `max.com` — (1) international viewers missing native regional subtitles, (2) bilingual language learners wanting clean Dual subtitles without study-sidebar clutter, and (3) readability-focused viewers needing crisp high-contrast cinema caption bars.
- **Core Promise:** Press play on HBO Max and read clean translated or dual subtitles in 16 languages with zero account wall, zero credit limits, and instant local replay cache.
- **Refuses-to-Be:**
  - No user accounts, login prompts, credit paywalls, or remote telemetry.
  - No multi-platform bloat (Netflix, Disney+, YouTube) — stays single-purpose for HBO Max / Max.com.
  - No study-app sidebar clutter (flashcards, speaking drills, TTS voice-over dubbing).
  - No ongoing SLA or active maintenance promise — released honestly as a well-rounded one-shot open-source MIT tool unless community demand justifies future work.
- **Visual / Brand Anti-References:** HBO Max royal-blue/purple gradients (`#002be7 → #7928ca`), letter-in-a-colored-square logos, boxed SaaS KPI cards, fake mockup frames on CWS screenshots, and AI-ad superlatives.
- **Legal Guardrail:** Unofficial open-source tool. Never imitate HBO, Max, or Warner Bros. Discovery logos, colors, or trade dress; use strictly descriptive compatibility references (`"for HBO Max & Max.com"`) in descriptions and disclaimers.

## 2. Verbal Identity, Voice & Surface Matrix
- **Primary Locale:** `EN-first` with 16 Chrome `_locales` UI packages (`en, vi, es, pt_BR, fr, de, it, pl, nl, id, th, zh_CN, zh_TW, ja, ko, ar`). Verify Vietnamese stacked diacritics, CJK, Thai, and Arabic RTL (`dir="auto"`) rendering.
- **Tone-Axis Sliders (1–5):** Formality `2` · Energy `2` · Warmth `3` · Humor `1` · Technical Depth `3`.
- **Voice Boundaries (Is / Is Not):**
  - Quiet, cinema-plain, and factual — *not* hypey, exclamation-heavy, or salesy.
  - Transparent about scope and limits (desktop Chrome only, machine translation, as-is best-effort release) — *not* overpromising `"0ms latency"` or guaranteed uptime.
  - Idiomatic in every localized UI — *not* stiff literal word-for-word English translations.
- **Canonical Glossary Verbs:** See `GLOSSARY.md` (`Active / Paused`, `Translated / Dual`, `Target language`, `Size`, `Backdrop`, `Lift`, `Copy diagnostics`).
- **Before / After Copy Anchor:**
  - *Avoid:* "Unlock revolutionary AI subtitles with 0ms latency!"
  - *Use:* "Read translated or dual subtitles on HBO Max in 16 languages. Cached scenes replay instantaneously."
- **Banned Phrases:**
  - revolutionary AI, game-changing, seamless synergy, unlock the power of, supercharge, elevate your viewing, 0ms latency, Max VietSub

## 3. Visual World, Locked Tokens & Brand Packaging
- **Signature Tactile/Visual Moment (`Operate`):** Live letterboxed **16:9 Cinema Stage Preview** anchored at the top of the `340px` projection console — subtle optical vignette over theater obsidian rendering the real `.max-sub-line` subtitle bar(s) that react instantaneously as language, Dual/Translated mode, font size, backdrop opacity, or vertical lift changes.
- **Locked Palette & Area-Share Ratios (`src/popup/popup.css`, `src/content/overlay.css`):**
  - `--bg-ground`: `#0b0d12` (`~62%` theater obsidian ground)
  - `--bg-surface`: `#121620` (`~24%` elevated console & cinema frame)
  - `--bg-control`: `#1a2030` (`~6%` interactive stop fills)
  - `--border-hairline`: `rgba(255, 255, 255, 0.08)` (unboxed hairline structure; zero stacked bordered card monotony)
  - `--ink-primary`: `#f4f6fb` (`>= 15:1` on ground)
  - `--ink-secondary`: `#9ca6bc` (`>= 7.5:1` on ground; AA verified)
  - `--accent`: `#6366f1` / `--accent-soft`: `#a5b4fc` (`<= 8%` restrained optical indicator — active switch, active segment, slider fill)
  - `--status-active`: `#34d399` · `--status-idle`: `#64748b`
  - **Signature Subtitle Bar Motif:** `#ffffff` translated line (plus `#cbd5e1` secondary Dual original line at `0.78em`) on `rgba(8, 10, 15, 0.80)` rounded cinema bars (`border-radius: 5px`).
- **Typography (`<= 2` families, `<= 3` body sizes):**
  - UI & Overlay Sans: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", sans-serif` (`tabular-nums` on readouts, sentence-case labels, `>= 13px` controls, `1.45` overlay line-height for VN/Thai/Arabic diacritic clearance).
  - Mono (Hotkey & Diagnostic Readout): `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`.
- **Master Mark (`assets/brand/mark.svg`):**
  - Single geometric source (`4` primitives, `~23%` squircle on `128×128` viewBox, `#121622` body, `#3b466b` outer keyline for dark Chrome toolbars, subtle upper cinema frame `#1b2236`, two crisp staggered subtitle bars `#f4f6fb` and `#818cf8`; zero drop shadow, zero letter-in-a-box).
  - Exports: full-bleed `icons/icon{16,32,48,128}.png`; padded `store-assets/store-icon-128.png` (`96×96` centered mark, `16px` transparent padding).
- **Store & Marketing Asset Rules (Hard CWS Firewall):**
  - `cws-screenshot` (`1280×800`, flat no-alpha): 100% raw full-bleed live captures (square corners, zero mockup frames or overlay banners) captured in headless Chromium running the real extension UI/overlay over self-created open-cinema HTML5 scenes.
  - `cws-small-promo` (`440×280`), `cws-marquee` (`1400×560`), `github-social` (`1280×640`), `og-image` (`1200×630`): art-directed dark cinema stagecraft built from the master SVG mark and real subtitle bars; validated via `design-gate assets` (`0` FAIL, `0` SKIP).

## 4. Motion & Video/Demo Direction
- **UI Motion (`src/popup/popup.css`, `src/content/overlay.css`):**
  - Curves: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (`140ms` feedback, `180ms` mode/cue settle), compositor-only (`transform`, `opacity`), **never** `transition: all`, `@media (hover: hover) and (pointer: fine)`.
  - Reduced Motion: `@media (prefers-reduced-motion: reduce)` snaps transitions instantaneously (`0.01ms`) and removes transforms. Verified via `design-gate motion --frames 5`.
- **30s Launch Video Grammar (`docs/launch-kit-v1.1.0.md`):**
  - 6-shot close/wide/close editorial storyboard (`3.0s` macro friction hook -> hard cuts on motion -> `16:9` + `9:16` safe zones `250/640/65/176px`), 3 lived-friction hooks, `-14 LUFS`, WCAG 1.2 `.vtt` captions, captured over self-created open-cinema footage.

## 5. Distribution, As-Is Posture & Growth Loop
- **Readiness Stage:** `one-shot public release` (`v1.1.0`) — released complete and unmaintained by default (as-is MIT freeware); future updates are reconsidered only if meaningful community feedback accumulates via GitHub Issues.
- **Native Channels:** Chrome Web Store localized search listings (16 locales, `$0` organic SEO), GitHub MIT release + 5-step `.zip` quickstart, and single feedback link (`github.com/1dragon-xyz/max-subtitles/issues`).
- **Growth Accounting & Approval Wall:** Track `Reach -> Attempts -> Confirmed Completions` (`unknown` stays `unknown`; zero fabricated reviews or metrics). Require explicit interactive owner chat `APPROVE` before any external push, CWS/Edge upload or publish, or public post.
- **Umbrella Conventions:** See `/home/anhdhnguyen/code/onedragon/design/design-system.md`.
