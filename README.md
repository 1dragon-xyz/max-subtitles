<p align="center">
  <img src="./assets/brand/mark.svg" alt="Max Subtitles — Unofficial dual and translated subtitle extension icon for HBO Max" width="84" height="84" />
</p>

<h1 align="center">Max Subtitles — Dual &amp; Translated Subtitles for HBO Max</h1>

<p align="center">
  <strong>Unofficial open-source browser extension for HBO Max &amp; Max.com (Manifest V3) · MIT License</strong><br/>
  16 languages · Dual &amp; Translated modes · Chrome &amp; Edge · Zero account · Zero remote telemetry
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj"><strong>Chrome Web Store</strong></a> ·
  <a href="https://microsoftedge.microsoft.com/addons/detail/ploknfljakbefpdhkecjafnljnpepdld"><strong>Microsoft Edge</strong></a> ·
  <a href="#install-in-10-seconds">Install</a> ·
  <a href="./docs/guide.md">Guide &amp; Controls</a> ·
  <a href="./docs/why-and-under-the-hood.md">Comparison &amp; Architecture</a> ·
  <a href="./PRIVACY.md">Privacy</a>
</p>

---

> **What is Max Subtitles?** An unofficial, MIT-licensed browser extension for **Google Chrome and Microsoft Edge** that renders clean translated or **dual (bilingual) subtitles in 16 languages** directly inside the **HBO Max / Max.com** player — with a live Cinema Console preview, instant local replay caching, zero login wall, zero subscription caps, and zero remote telemetry.

<p align="center">
  <a href="https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj">
    <img src="./store-assets/screenshot1-player.png" alt="Max Subtitles v1.1.0 dual subtitles rendered cleanly on HBO Max playback" width="760" />
  </a>
</p>

## Why Max Subtitles

- **16 Languages, Translated or Dual Mode** — Watch in English, Vietnamese, Spanish, Portuguese (Brazil), French, German, Italian, Polish, Dutch, Indonesian, Thai, Chinese (Simplified & Traditional), Japanese, Korean, or Arabic (with automatic right-to-left rendering), either translated-only or paired with the muted original line below.
- **Zero Account, Zero Paywall, Zero Clutter** — No signup prompts, no daily credit limits, and no study-app sidebars covering the movie.
- **Cinema Console & Instant Replay Cache** — Tune font size (`16–44px`), backdrop opacity (`Off / Soft / Cinema / Solid`), and vertical lift (`Low / Mid / High`) against a live 16:9 stage preview, toggle anytime with **`Alt+S`**, and rewind scenes without re-fetching cached lines.
- **Built for Real HBO Max Playback** — Automatically hooks captions across 16 localized Max interfaces, stays aligned across mid-episode seeks and ad breaks, and mounts cleanly in fullscreen.

## Install in 10 Seconds

| Browser / Method | Where to Install |
| :--- | :--- |
| **Google Chrome, Brave, Arc, Vivaldi** | **[Chrome Web Store — Max Subtitles v1.1.0](https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj)** |
| **Microsoft Edge** | **[Microsoft Edge Add-ons — Max Subtitles v1.1.0](https://microsoftedge.microsoft.com/addons/detail/ploknfljakbefpdhkecjafnljnpepdld)** |
| **Manual `.zip` (Developer Mode)** | Download `max-subtitles-v1.1.0.zip` from **[GitHub Releases](https://github.com/1dragon-xyz/max-subtitles/releases/tag/v1.1.0)** -> follow the **[5-step guide](./docs/guide.md#2-manual-install-from-zip-5-steps)** |

### Build & Verify with an AI Agent (Claude Code / Codex / Cursor / Antigravity)

Paste this prompt to build and verify a clean unpacked package from source:

```text
Clone https://github.com/1dragon-xyz/max-subtitles, run `npm test && npm run build`, verify `dist/max-subtitles-v1.1.0.zip` passes `npm run verify:release`, and report the unpacked directory path for chrome://extensions or edge://extensions.
```

<details>
<summary><strong>Agent Setup Contract (Build &amp; Verification)</strong></summary>

1. Verify `node` (`>= 18`) and `python3` are available; **never** run `sudo` or modify system browser binaries.
2. Run `git clone https://github.com/1dragon-xyz/max-subtitles.git && cd max-subtitles && npm test && npm run build`.
3. Verify `npm run verify:release` exits `0` (`RELEASE_GATE_OK`) and confirm `dist/max-subtitles-v1.1.0.zip` is generated cleanly.
4. Direct the user to load the repo folder (or unzipped `dist/max-subtitles-v1.1.0.zip`) via `chrome://extensions/` or `edge://extensions/` -> **Developer mode** -> **Load unpacked**.
5. Never read `.env*`, browser profiles, or user credentials.
</details>

---

## Interface & Quick Comparison

<p align="center">
  <img src="./store-assets/screenshot2-popup.png" alt="Max Subtitles Cinema Console toolbar popup with live 16:9 subtitle preview and dual controls" width="680" />
</p>

| Approach for HBO Max Subtitles | Dual (Bilingual) Mode | Account / Paywall | Player Cleanliness | Privacy &amp; Open Source |
| :--- | :--- | :--- | :--- | :--- |
| **Max Subtitles (`v1.1.0`)** | **Yes (16 languages + RTL)** | **None (100% free)** | **Cinema bar only** | **MIT · Zero remote telemetry** |
| Built-in Browser Page Translate | No (mangles menus) | None | Often breaks player UI | Closed / browser-managed |
| Paywalled Study Extensions | Usually paid tier | Login + monthly fee | Sidebars &amp; popups | Closed source + tracking |

## Detailed Documentation (Read as Needed)

- **[User Guide, Controls, Manual Install &amp; Developer CLI](./docs/guide.md)** — Cinema Console controls, `Alt+S` shortcut, full 16-language list, 5-step `.zip` install, Diagnostics troubleshooting, and `npm` / CWS API v2 commands.
- **[Comparison, 3-Layer Architecture &amp; Known Limits](./docs/why-and-under-the-hood.md)** — How cue capture works across `max.com` / `hbomax.com`, replay caching, `429` cooldown, and honest platform boundaries.
- **[Privacy Policy (PRIVACY.md)](./PRIVACY.md)** — Zero accounts, zero viewing history collection, and minimal host permissions (`hbomax.com`, `max.com`, `translate.googleapis.com`).
- **[Feedback &amp; Bug Reports (GitHub Issues)](https://github.com/1dragon-xyz/max-subtitles/issues)** &amp; **[Q&amp;A / Language Requests (GitHub Discussions)](https://github.com/1dragon-xyz/max-subtitles/discussions)** — Paste the privacy-safe **Diagnostics** output from the popup if a stream fails to capture.

## Frequently Asked Questions (FAQ)

<details>
<summary><strong>Does Max Subtitles work on both Google Chrome and Microsoft Edge?</strong></summary>

Yes. Install directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj) (works on Chrome, Brave, Arc, and Vivaldi) or [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/ploknfljakbefpdhkecjafnljnpepdld). Desktop browsers only — browser extensions do not run on mobile or smart TV apps.
</details>

<details>
<summary><strong>Do I need an account, API key, or subscription?</strong></summary>

No. Max Subtitles works out of the box with zero signup, zero credit caps, and zero remote telemetry. Dialogue lines are translated on the fly via Google's public translation endpoint (`translate.googleapis.com`) and cached locally per language so rewound scenes display immediately.
</details>

<details>
<summary><strong>What if subtitles don't appear automatically on a title?</strong></summary>

Turn on English captions once inside HBO Max's built-in player menu — the overlay still captures, hides duplicate native text in Translated mode, and styles the subtitles. If a player change breaks capture, click **Diagnostics** in the toolbar popup and open a note on [GitHub Issues](https://github.com/1dragon-xyz/max-subtitles/issues).
</details>

<details>
<summary><strong>Tóm tắt tiếng Việt — Max Subtitles là gì?</strong></summary>

**Max Subtitles** là tiện ích mở rộng mã nguồn mở (MIT) miễn phí cho **Google Chrome và Microsoft Edge**, hỗ trợ **phụ đề dịch và phụ đề song ngữ (Dual) 16 ngôn ngữ** (bao gồm **tiếng Việt** hiển thị rõ dấu) trực tiếp trên **HBO Max / Max.com**. Không cần đăng nhập, không giới hạn lượt dịch, không thu thập dữ liệu, có bộ nhớ đệm xem lại tức thì và phím tắt `Alt+S`.
</details>

---

<sub>
  <strong>License, As-Is Notice &amp; Disclaimer:</strong> Licensed under the <a href="./LICENSE">MIT License</a> as a self-contained, one-shot open-source utility (not actively maintained; no SLA — future updates are considered only if community demand gathers in <a href="https://github.com/1dragon-xyz/max-subtitles/issues">GitHub Issues</a>). Max Subtitles is an independent, unofficial project and is not affiliated with, endorsed by, or sponsored by HBO Max, Max, or Warner Bros. Discovery.
</sub>
