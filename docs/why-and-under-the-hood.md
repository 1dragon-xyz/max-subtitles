# Comparison, Architecture & Known Limits — Max Subtitles

Technical overview of how Max Subtitles captures, translates, and renders subtitles on HBO Max / Max.com, plus honest scope boundaries.

---

## 1. Detailed Comparison

| Criterion | **Max Subtitles (`v1.1.0`)** | Built-in Browser Translate | Paywalled Language-Learning Extensions |
| :--- | :--- | :--- | :--- |
| **HBO Max (`max.com` / `hbomax.com`) focus** | Purpose-built for Max's player &amp; ad breaks | Generic webpage DOM translation | Multi-site wrappers that often drift on Max |
| **Dual (Bilingual) subtitles** | Yes — translated primary + muted original line | No | Often locked behind paid subscription |
| **16 languages + RTL &amp; diacritics** | Yes (including Arabic `dir="auto"` &amp; Vietnamese line clearance) | Varies; frequently clips captions | Varies by plan |
| **UI cleanliness** | Compact cinema bar + toolbar popup only | Often alters episode titles &amp; player menus | Sidebars, pop-ups, vocab prompts |
| **Account, paywall &amp; telemetry** | **Zero account · Zero paywall · Zero remote telemetry** | Browser-managed | Account required + subscription + analytics |
| **Source transparency** | **MIT Open Source · Reproducible `.zip` + Sigstore** | Closed | Closed |

---

## 2. How Subtitle Capture & Resilience Work

1. **3-Layer Stream Interception:**
   - **Layer 1 (`MAIN`-world hook):** Intercepts `TextTrack.addCue`, `fetch`, and `XMLHttpRequest` WebVTT/TTML subtitle payloads directly before the player discards them.
   - **Layer 2 (`video.textTracks`):** Reads active HTML5 text track cues directly from the playing `<video>` element.
   - **Layer 3 (Filtered DOM fallback):** Captures rendered caption nodes while filtering out episode titles, UI labels, and player controls.
2. **Localized Auto-Hook &amp; Mid-Episode Horizon Refresh:**
   - Briefly activates the English caption track for ~1–2s across 16 localized Max caption menus, then restores clean playback so native captions do not collide with Translated mode.
   - Refreshes cue capture mid-episode so seeking ahead past buffered segments does not cause half-episode dropouts.
3. **Ad-Break &amp; Fullscreen Recovery:**
   - Continuously prefers the largest visible playing `<video>` element so ad breaks or next-episode transitions re-attach without reloading the tab.
   - Mounts inside the active fullscreen root so subtitles stay visible when entering or leaving fullscreen.
4. **Instant Replay Cache &amp; `429` Cooldown:**
   - Language-scoped LRU memory cache backed by `chrome.storage.local` with in-flight request deduplication.
   - Rewound lines render immediately from local cache with zero extra network calls, and temporary `HTTP 429` responses fall back cleanly to the original subtitle text.

---

## 3. Known Limits & Maintenance Posture

- **Desktop Chromium only:** Works on desktop Chrome, Microsoft Edge, Brave, Arc, and Vivaldi. Browser extensions cannot run inside native mobile or smart TV apps.
- **Machine translation quality:** Dialogue lines are translated via Google's public translation endpoint (`translate.googleapis.com`), which is fast and free without an API key, though idioms may be less nuanced than human-authored subtitles.
- **Source track dependency:** Requires the playing title on HBO Max / Max.com to offer a caption/subtitle track.
- **As-Is / One-Shot Open Source:** Released complete under the [MIT License](../LICENSE) with no ongoing SLA or active maintenance promise. Feedback is welcome in [GitHub Issues](https://github.com/1dragon-xyz/max-subtitles/issues); future updates will only be considered if meaningful community demand gathers there.
- **Privacy:** See [PRIVACY.md](../PRIVACY.md) for the full host-permission breakdown and zero-collection commitment.
