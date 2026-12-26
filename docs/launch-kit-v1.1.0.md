# Max Subtitles `v1.1.0` — One-Shot Brand, Launch & Growth Kit

> **Posture:** Well-rounded **one-shot public release** (`MIT`, free, as-is / unmaintained by default). Zero ongoing maintenance burden unless organic community comments/issues show real demand.
> **Quarantine Rule:** Outbox retired; every external action below (GitHub push, CWS/Edge publish, `1dragon.xyz` deploy, or social share) follows the Two-Wall Safety Contract (`LEDGER.md`) and requires explicit interactive chat `APPROVE`.

---

## 1. Canonical Release Brief (Single Source for All Surfaces)

- **Product & Version:** `Max Subtitles` (`Max Subtitles — Dual & Live Subtitles`) · `v1.1.0` · Stage: **One-Shot Public Release**.
- **Target Viewers:** Desktop Chrome users watching HBO Max / Max.com who hit missing regional subtitle tracks, want clean Dual (bilingual) subtitles without study-app clutter, or want readable cinema caption bars with zero account wall.
- **Lived Friction Solved:** On HBO Max, subtitle availability varies sharply by country; Chrome's built-in page translate corrupts player labels (turning episode UI text into gibberish) and ignores video cues; manual `.srt` extensions force hunting and syncing files; paid learning extensions cap free viewing or crowd the screen with sidebars.
- **First Observable Value:** Install from CWS (or 5-step `.zip`), play a show on `max.com`, and read clean translated or dual subtitles in any of 16 languages within seconds — then press `Alt+S` or adjust size/backdrop/lift live from the toolbar Cinema Console.
- **Honest Limits:** Desktop Chrome/Chromium only (not TV/mobile apps); relies on Google's public translation endpoint (falls back gracefully to original text if offline or rate-limited); released **as-is / unmaintained** unless community feedback in GitHub Issues warrants future work.
- **Single Feedback Channel:** `https://github.com/1dragon-xyz/max-subtitles/issues`
- **Primary Organic Channel (`$0` CAC):** Localized Chrome Web Store listings in **16 locales** capturing native search queries (`"HBO Max subtitles"`, `"phụ đề HBO Max"`, `"subtítulos HBO Max"`, `"legendas HBO Max"`, `"HBO Max 字幕"`, `"HBO Max 자막"`, etc.).

---

## 2. Ready-to-Stage Copy (Lived-Friction, Anti-AI-Ad)

### A. GitHub `v1.1.0` Release Notes
```markdown
## Max Subtitles v1.1.0 — 16 Languages, Dual Subtitles & Cinema Console

Built to fix a concrete viewing annoyance on HBO Max: missing regional subtitles, broken browser-translate overlays, and cluttered paywalled extensions.

### What's included
- **16 target languages + localized UI (`_locales`):** English, Vietnamese, Spanish, Portuguese (Brazil), French, German, Italian, Polish, Dutch, Indonesian, Thai, Chinese (Simplified & Traditional), Japanese, Korean, and Arabic (RTL `dir="auto"`).
- **Translated & Dual modes:** Pure translated subtitles or bilingual Dual mode (translated line + muted original line below).
- **Cinema Console popup:** Live 16:9 stage preview, size (`16–44px`), backdrop opacity (`Off / Soft / Cinema / Solid`), vertical lift (`Low / Mid / High`), `Alt+S` toggle, and privacy-safe Diagnostics copy.
- **Playback resilience:** Language-scoped local replay cache (`v3`), in-flight request deduplication with HTTP 429 cooldown, localized auto-hook across 16 Max interfaces, and largest-visible `<video>` selection across ad breaks.

### Install
- **Chrome Web Store:** `https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj` *(live `2026-12-22`)*
- **Microsoft Edge Add-ons:** `https://microsoftedge.microsoft.com/addons/detail/ploknfljakbefpdhkecjafnljnpepdld` *(live `2026-12-25`)*
- **Manual `.zip` (5 steps):** Download `max-subtitles-v1.1.0.zip` below -> unzip to a permanent folder -> open `chrome://extensions/` -> enable **Developer mode** -> click **Load unpacked** and choose the unzipped folder.

### Honest expectations (As-Is Release)
Free and open-source under MIT, shipped complete as a one-shot utility without active maintenance or SLA. Desktop Chrome only. If enough viewers find it useful or want changes, drop feedback in [Issues](https://github.com/1dragon-xyz/max-subtitles/issues).
```

### B. Direct Optional Share Invite (2 Sentences — EN & Natural VN)
- **English:**
  > I just finished packaging **Max Subtitles v1.1.0** — a free, no-login Chrome extension that adds clean translated or dual subtitles in 16 languages on HBO Max (`max.com`) with live size/backdrop controls and local replay caching. It's released as-is under MIT, so if you watch Max on desktop Chrome and try it on an episode, drop any feedback or rough edges at `https://github.com/1dragon-xyz/max-subtitles/issues`.
- **Vietnamese (idiomatic):**
  > Mình vừa đóng gói xong **Max Subtitles v1.1.0** — tiện ích Chrome miễn phí, không cần đăng nhập, giúp xem HBO Max (`max.com`) với phụ đề dịch hoặc song ngữ 16 ngôn ngữ, chỉnh cỡ chữ/nền trực tiếp và tua lại không phải dịch lại. Bản này mình làm gọn một lần rồi mở mã nguồn MIT dùng tự do; bạn nào hay xem Max trên máy tính dùng thử thấy thiếu gì cứ để lại góp ý tại `https://github.com/1dragon-xyz/max-subtitles/issues` nhé.

### C. X Post (`259` chars — `<= 280` verified; URL goes in reply!)
```text
Watched HBO Max without native subtitles months ago and hated both broken page-translate and paywalled study sidebars.

Polished my old script into a one-shot MIT Chrome extension: 16 languages, pure or dual mode, zero login, local replay cache.

Link below.
```
*Reply (`1` link):* `Chrome Web Store + open-source MIT repo (as-is release, feedback welcome in Issues): https://github.com/1dragon-xyz/max-subtitles`

### D. LinkedIn Release Note (`178` char hook fold; zero engagement bait)
```text
Months ago I hacked together a quick Chrome script just to get readable subtitles on HBO Max without browser-translate mangling the player UI. Before archiving it, I finished it properly.

Today I'm shipping Max Subtitles v1.1.0 as a free, one-shot open-source release (MIT):
• 16 target languages + matching Chrome UI locales (including RTL Arabic)
• One-click switch between pure translated subtitles and Dual (bilingual) mode
• Quiet Cinema Console popup (size, backdrop opacity, vertical lift, Alt+S toggle)
• Zero accounts, zero remote telemetry, language-scoped local replay cache, and 429 request protection

One deliberate call: I no longer subscribe to HBO Max, so I'm stating upfront that this is released as-is rather than pretending there's a weekly maintenance roadmap. If real viewers use it and leave feedback in GitHub Issues, I'll revisit it.

Repo & 5-step install guide: https://github.com/1dragon-xyz/max-subtitles
```

### E. `1dragon.xyz` Portfolio Card Sync (Completed)
- Synced `1dragon-website` card with live Chrome Web Store (`https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj`), Microsoft Edge Add-ons (`https://microsoftedge.microsoft.com/addons/detail/ploknfljakbefpdhkecjafnljnpepdld`), GitHub repo URL, and honest copy: *"16-language translated & dual subtitles for HBO Max (one-shot MIT Chrome extension)."*

---

## 3. 30s Editorial Launch Video Storyboard (Optional Promo Over Self-Created Footage)

Built over copyright-free open-cinema footage (`assets/cinema/scene-noir.jpg` & `scene-amber.jpg` or self-recorded public-domain clip) via `open-capture` + `HyperFrames` (`-14 LUFS`, WCAG 1.2 `.vtt` captions, `16:9` + `9:16` safe zones `250px` top / `640px` bottom / `65px` left / `176px` right rail):

| # | Beat | Scale / Framing | Move | Cut | Length | VO / Caption (`<= 10` words) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Macro Hook** | Tight crop on mangled subtitle / missing language list (`0–3s`) | Gentle drift | — | `3.0s` | Watching HBO Max without your language breaks the scene. |
| 2 | **Wide Context** | Full `16:9` cinema frame with clean Dual subtitles (`3–7.5s`) | Smooth settle | Hard cut (`0s`) | `4.5s` | Max Subtitles translates live across sixteen languages on desktop. |
| 3 | **Close Proof** | Tight `1.5×` crop on Cinema Console mode & language switch (`7.5–11s`) | Live toggle click | Hard cut (`0s`) | `3.5s` | Switch languages or flip between pure and dual mode. |
| 4 | **Wide Proof** | Live size, backdrop opacity, and lift adjusting over scene (`11–16s`) | Calm cursor drag | Hard cut (`0s`) | `5.0s` | Tune size, backdrop, and lift without leaving playback. |
| 5 | **Close Payoff** | Rewind scrubber + instant cached Vietnamese/Spanish/Japanese line (`16–20.5s`) | Crisp cue lock | Hard cut (`0s`) | `4.5s` | Rewound lines replay instantly from local browser cache. |
| 6 | **Closing CTA** | Brand mark + clean dark lockup in central safe zone (`20.5–30s`) | Calm hold (`3s`) | Hard cut (`0s`) | `5.5s` | Free, zero login, MIT open source on Chrome Web Store. |

**3 Lived-Friction Hook Variants (`<= 10` words):**
1. *Physical/Time:* `Hunting .srt files mid-episode ruins movie night.`
2. *Messy-Middle:* `Chrome page-translate breaks HBO Max controls every time.`
3. *Contrarian:* `You don't need a $6/month sidebar just for subtitles.`

---

## 4. Passive Growth Accounting & Re-Activation Gate

Because this is a **one-shot release**, skip weekly maintenance sprints and check only on `48h` (broken links/CWS approval), `14d` (initial organic install & issue check), and `30d` (re-activation gate):

| Window | Version | Channel | Clicks / Reach | Attempts | Confirmed Completions | Issues / Comments | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Day 0 (Publish)** | `v1.1.0` | CWS (16 locales) + GitHub (`2026-12-22`) | `0` | `0` | `0` | `0` | Live on CWS & GitHub; Outbox retired (`Two-Wall` chat `APPROVE`) |
| **48h–4d Check** | `v1.1.0` | CWS + Edge (`2026-12-25`) + AlternativeTo (submitted `2026-12-25`) | `unknown` | `unknown` | `5` CWS users | `0` ratings, `0` issues | Edge live; AlternativeTo awaiting approval; `Firefox AMO` deferred to `T1`; `7d-retro` due `2026-12-29` |
| **14d / 30d Check** | `v1.1.0` | Organic CWS + GitHub Issues | `unknown` | `unknown` | `unknown` | `[count]` | Stay zero-maintenance unless **Re-Activation Gate** triggers (`>= 50` weekly active users OR `>= 5` distinct users requesting the same fix/feature) |
