# User Guide, Controls & Developer Setup — Max Subtitles

Complete reference for Cinema Console controls, supported languages, manual `.zip` installation, Diagnostics troubleshooting, and developer build commands.

---

## 1. Cinema Console Controls & Keyboard Shortcut

Open the toolbar popup while watching any title on `max.com` or `hbomax.com`. Every setting updates the **16:9 Cinema Stage Preview** immediately and syncs via `chrome.storage.sync`:

| Control | Options / Behavior |
| :--- | :--- |
| **Active / Paused** | Master enable switch for the subtitle overlay (`Alt+S` toggles anytime during playback) |
| **Target language** | Choose any of the **16 supported languages** (matching localized popup UI via Chrome `_locales`) |
| **Display mode** | **Translated** (translated subtitle only, native HBO captions hidden) or **Dual** (translated primary line + muted original line below) |
| **Size** | Continuous slider (`16–44px`) plus quick stops (`S / M / L / XL`) |
| **Backdrop** | Rounded dark cinema bar opacity: `Off`, `Soft`, `Cinema`, `Solid` |
| **Lift** | Vertical clearance above the player scrubber bar: `Low`, `Mid`, `High` |
| **Diagnostics** | Copies a privacy-safe JSON snapshot (extension version, active hook layer, cue count — zero titles or account data) |

### Supported Languages (`16`)

English (`en`) · Vietnamese (`vi`) · Spanish (`es`) · Portuguese (Brazil, `pt_BR`) · French (`fr`) · German (`de`) · Italian (`it`) · Polish (`pl`) · Dutch (`nl`) · Indonesian (`id`) · Thai (`th`) · Chinese Simplified (`zh_CN`) · Chinese Traditional (`zh_TW`) · Japanese (`ja`) · Korean (`ko`) · Arabic (`ar`, automatic RTL `dir="auto"`).

---

## 2. Manual Install from `.zip` (5 Steps)

Prefer installing from a store? Use the **[Chrome Web Store](https://chromewebstore.google.com/detail/dgmgponbfdailblepokelhffggnfhanj)** or **[Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/ploknfljakbefpdhkecjafnljnpepdld)**. To load the release archive manually:

1. Download `max-subtitles-v1.1.0.zip` from **[GitHub Releases](https://github.com/1dragon-xyz/max-subtitles/releases)** and **unzip it** into a permanent folder (for example `Downloads/max-subtitles` — keep the folder intact while using the extension).
2. Open desktop Google Chrome or Microsoft Edge and go to `chrome://extensions/` (or `edge://extensions/`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the **unzipped folder** (not the `.zip` file).
5. Open any title on `max.com` or `hbomax.com`, press play, and click the Max Subtitles toolbar icon to choose your language and mode.

---

## 3. Troubleshooting & Diagnostics

- **Subtitles did not appear automatically:** Open Max's built-in audio/caption menu and switch English captions **ON** once. Max Subtitles will catch the track and hide duplicate native captions automatically in Translated mode.
- **Original text shows instead of translated text:** If your connection drops or `translate.googleapis.com` temporarily rate-limits requests (`HTTP 429`), the extension enters a short cooldown and displays the original subtitle line cleanly instead of freezing or blanking out.
- **No caption track on the title:** Max Subtitles translates existing caption tracks provided by the stream; titles without any source captions on Max cannot be translated.
- **Filing a bug report:** Click **Diagnostics** in the popup and paste the JSON block into a new issue at **[GitHub Issues](https://github.com/1dragon-xyz/max-subtitles/issues)** (the output contains zero video titles, URLs, or personal info).

---

## 4. Developer Setup & Verification

```bash
git clone https://github.com/1dragon-xyz/max-subtitles.git
cd max-subtitles

# Run automated test suite (node:test)
npm test

# Build deterministic, byte-reproducible store package -> dist/max-subtitles-v1.1.0.zip
npm run build

# Run full release verification gate
npm run verify:release
```

### Chrome Web Store API v2 (Manual Publish Only)

```bash
export CWS_PUBLISHER_ID="your_publisher_id"
export CWS_ITEM_ID="your_item_id"

npm run cws:upload
npm run cws:status
npm run cws:publish
```
