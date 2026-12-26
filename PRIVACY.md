# Privacy Policy for Max Subtitles

*Last updated: December 26, 2026*

**Max Subtitles** ("the Extension") is an independent, open-source Chrome extension for displaying translated and dual subtitles on HBO Max (`hbomax.com` and `max.com`).

---

## 1. Information Collection and Use

- **No Personal Data Collected:** The Extension does **not** collect, store, transmit, or sell personally identifiable information (PII), browsing history, video titles, account credentials, payment information, or remote analytics.
- **Local Browser Storage:** The Extension uses Chrome's `storage.sync` and `storage.local` APIs exclusively to:
  1. Save your display preferences (`enabled`, `targetLang`, `displayMode`, `fontSize`, `backdropOpacity`, `bottomOffset`).
  2. Maintain a local, language-scoped cache (`max_subtitles_cache_v3`) of recent translated dialogue lines on your device so rewound scenes display instantaneously without duplicate requests.
  3. Store compact, local-only weekly feature usage counters (`max_subtitles_telemetry_v1`, capped at 26 weeks) containing only schema metadata (`schema`, `repo`, `source`), extension `version`, ISO week keys (`YYYY-WNN`), allowlisted feature IDs, integer counts (`uses`, `errors`, `timeouts`, `aborts`, optional `exposures`, `distinct_users`), and UTC date-only stamps (`last_used_at`, `updated_at` as `YYYY-MM-DD`) — zero PII, zero video titles, and never transmitted over the network.
- **Subtitle Translation Requests:** When translation is needed, dialogue cue text is sent from the extension's background service worker to Google's translation endpoint (`https://translate.googleapis.com/`) solely to return the translated text in your chosen language. No cookies, user identifiers, or streaming account details are sent with these requests.
- **Manual Diagnostics Export:** Clicking **Diagnostics** in the popup copies a small JSON status object (`schema`, `repo`, `source`, `version`, `status`, `hasVideo`, `hookLayer`, `cueCount`, `targetLang`, `displayMode`, `detectedSourceLang`, `rateLimitedRecently` — or style fields `fontSize`, `backdropOpacity`, `bottomOffset` when no Max tab is active — plus `updated_at` and the sanitized local weekly counter summary `weeks`) to your clipboard locally. It never transmits data anywhere and contains zero video titles, URLs, or personal identifiers.

---

## 2. Permissions Justification

| Permission | Purpose |
| :--- | :--- |
| `storage` | Saves user display preferences, maintains the local language-scoped translation cache, and stores local-only weekly feature usage counters (`max_subtitles_telemetry_v1`, never transmitted). |
| `*://*.hbomax.com/*` & `*://*.max.com/*` | Detects video playback captions and mounts the custom subtitle overlay on HBO Max / Max.com. |
| `https://translate.googleapis.com/*` | Allows the background service worker to fetch machine translations of dialogue cues. |

---

## 3. Third-Party Services

- **Google Translate API (`translate.googleapis.com`):** Used solely to translate dialogue text on demand. Subject to [Google's Privacy Policy](https://policies.google.com/privacy).

---

## 4. Open Source & As-Is Notice

Max Subtitles is released open-source under the MIT License on an as-is, best-effort basis without active maintenance or SLA. You can inspect every network request and storage call directly in the repository.

---

## 5. Disclaimer & Contact

Max Subtitles is an independent, unofficial open-source extension and is not affiliated with, endorsed by, or sponsored by HBO Max, Max, or Warner Bros. Discovery.

Questions or privacy concerns can be submitted via [GitHub Issues](https://github.com/1dragon-xyz/max-subtitles/issues).
