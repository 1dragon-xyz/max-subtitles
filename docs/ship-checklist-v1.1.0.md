# Max Subtitles `v1.1.0` — Ship Checklist (Playbook `v3.0`)

> Instantiated from `/home/anhdhnguyen/code/onedragon/state/SHIP_PLAYBOOK_TEMPLATE.md` (`v3.0`) on `2026-12-21`.
> **Posture:** Well-rounded **One-Shot As-Is MIT Freeware** (`ADR-02`). Zero ongoing maintenance promise unless organic GitHub Issue demand triggers the automated Re-Activation Gate.

---

## 0. Project Instantiation Block

| Field | Instantiated Value |
| :--- | :--- |
| **Product & Repo** | `Max Subtitles` · `/home/anhdhnguyen/code/max-subtitles` (`https://github.com/1dragon-xyz/max-subtitles`) · Target `v1.1.0` |
| **Live Store Item** | Chrome Web Store `dgmgponbfdailblepokelhffggnfhanj` (`v1.1.0`, live `2026-12-22`) & Microsoft Edge Add-ons `ploknfljakbefpdhkecjafnljnpepdld` (`v1.1.0`, live `2026-12-25`) |
| **Archetype / `surfaces`** | `chrome-ext` (`Operate`: `src/popup/popup.html` + `src/content/overlay.css`; `Persuade`: CWS listing, `store-assets/`, GitHub) |
| **Opt-In `capabilities`** | `public_distribution`, `store_package` *(no `mor_billing`, `multi_tenant_saas`, `ai_native`, or `ml_weights`)* |
| **Brand Mode & Posture** | `invisible-umbrella` · `One-Shot As-Is` (`MIT`, free) |
| **Auto-Monitored Trigger** | `ship_gate.py register-release --repo max-subtitles --version v1.1.0 --posture one-shot` (`7d` retro + `>= 5` distinct GitHub issue authors Re-Activation) |
| **Taste & DX Trunk** | `DESIGN.md` (5-layer Brand-to-Growth trunk) + `GLOSSARY.md` |
| **Build & Parity Contract** | `version_files`: `manifest.json`, `package.json` · `test_cmd`: `npm test` · `build_cmd`: `npm run build` · `artifact_glob`: `dist/max-subtitles-v1.1.0.zip` |
| **Custom Backwards RATS** | `(1) 57 unit/i18n/cache/caption/cws tests == 0 fail (npm test)` · `(2) Reproducible 37-file ZIP + 16 _locales CWS length limits + zero dev/secret/remote-code leaks (npm run verify:release)` · `(3) design-gate spec/static/assets == 0 crit/major/fail (ship_gate.py check --tag v1.1.0)` · `(4) Clean-profile Chrome MV3 unpacked load + Cinema Console controls + 16px dark/light toolbar contrast >= 16:1 (0 runtime errors)` |
| **Support & Outbox Wall** | Single channel `https://github.com/1dragon-xyz/max-subtitles/issues` · Channel-separated Outbox cards (`max-subtitles-v1.1.0-github`, `max-subtitles-v1.1.0-cws`) via `guardrails.py stage` |

---

## `G0` — Structural Kill, Policy & Scope Gate

- [x] **1. Lived Friction & Competitor Wedge:** Documented in `docs/launch-kit-v1.1.0.md` and `DESIGN.md` (regional HBO Max subtitle gaps, Chrome page-translate breaking player UI, paywalled study sidebars).
- [x] **2. Platform, Trademark, ToS & License Clearance:** `MIT` license (`LICENSE`), minimal MV3 permissions (`storage`, `*.max.com`, `*.hbomax.com`, `translate.googleapis.com`; zero `<all_urls>`), `ADR-01` removes `"HBO Max"` from primary `extName`, non-affiliation disclaimers in `README.md`, `PRIVACY.md`, and `CHROMEWEBSTORE.md`. *(Owner-accepted residual risks: WBD ToS & unofficial Google Translate endpoint — logged in `onedragon/reviews/max-subtitles-readiness.md`.)*
- [x] **3. MoR & Spend Ceilings:** `N/A` (free MIT client-side extension; `$0` cloud/API spend).
- [x] **4. 4-Bucket Assumption Audit & `DO NOT BUILD` Kill List:** Locked in `DESIGN.md` (Refuses-to-Be) and `GLOSSARY.md` (`ADR-01`..`ADR-03`).
- [x] **5. Maintenance Posture Locked:** Explicitly declared **One-Shot As-Is MIT Freeware** across `README.md`, `PRIVACY.md`, `CHROMEWEBSTORE.md`, `docs/launch-kit-v1.1.0.md`, and `docs/bot-directive.md`.

---

## `G1` — Taste Adaptation, Brand, CRO & Launch Kit Gate

- [x] **1. Project-Adapted 5-Layer `DESIGN.md`:** `Operate` vs `Persuade` firewall, obsidian/indigo tokens, typography, motion curves, and banned phrases locked in `DESIGN.md`.
- [x] **2. 2-Hypothesis Topology & Signature Moment:** Live 16:9 Cinema Stage Preview inside `340px` popup, `>= 24×24px` hit targets, settled initial hydration (`is-hydrating`), `prefers-reduced-motion`, zero HBO trade dress.
- [x] **3. Master SVG & Raw Store Asset Firewall:** 4-primitive `assets/brand/mark.svg` -> padded `128×128` store icon (`96×96` mark + `16px` pad) + 3 raw unframed `1280×800` RGB captures + promo/social tiles (`design-gate assets`: `8/8 PASS, 0 FAIL, 0 SKIP`).
- [x] **4. Deterministic Visual & Taste Sweep + 1-Pass Critic:** `design-gate check/motion/taste/assets` passed on `52bcb31` (`0` crit/major); `spec,static` + `assets` re-verified `PASS` on current `HEAD` (zero UI/CSS/asset edits since `52bcb31`).
- [x] **5. 9-Surface Launch Kit & Bot Guardrails:** `docs/launch-kit-v1.1.0.md`, `docs/bot-directive.md` (5 guardrails + 3 regression tests), `README.md` (5-step `.zip` install), `PRIVACY.md`, `CHROMEWEBSTORE.md`, and 16 `_locales/*/messages.json`.

---

## Automated Build, Quality, Security & Release Pipeline

- [x] **Tier-1 Portable CI Gate (`scripts/release-gate.py`):** `RELEASE_GATE_OK` — 40-char SHA-pinned `.github/workflows/ci.yml` & `release.yml`, top-level `permissions: contents: read`, `tag == manifest == package.json` (`1.1.0`), deterministic ZIP timestamps/modes (`37` files, `62.1 KB`), `SHA256SUMS.txt` + Sigstore attestation + `draft: true` GitHub Release (zero CWS auto-publish), zero `e2e-credentials.js`/`cws-api-v2.js`/secrets/remote-code in bundle.
- [x] **Tier-2 Pre-Outbox Studio Gate (`ship_gate.py check --tag v1.1.0`):** `SHIP_GATE_OK` (`57/57` tests PASS, reproducible `.zip` SHA-256 `972454cd5b848d9e9acf5270ecb187de5970abedd7903ea97c32031aa0960000`, `0` template drift, `design-gate` PASS).
- [x] **Scaled Security Waiver (`sec-audit`):** `origin/main..HEAD` spans `> 15` files, but full ~12-agent `sec-audit` is **explicitly waived by owner** for this one-shot client-side MV3 extension (zero backend, zero user auth, zero runtime npm dependencies; covered by Tier-1 Blue Argon remote-code + bundle-secret gates and `tests/`).

---

## `G2` — Release Candidate, 2-Min Rollback & Outbox Approval Gate

- [x] **1. Green Tier-2 Receipt on Exact `HEAD`:** `ship_gate.py check --repo /home/anhdhnguyen/code/max-subtitles --tag v1.1.0` exited `0` (`dirty=0`) with reproducible `dist/max-subtitles-v1.1.0.zip` SHA-256 `972454cd5b848d9e9acf5270ecb187de5970abedd7903ea97c32031aa0960000`.
- [x] **2. Clean-Profile Smoke Check (`2026-12-21`):** Loaded exact unzipped `dist/max-subtitles-v1.1.0.zip` in a clean Google Chrome `159` profile via CDP `Extensions.loadUnpacked`. Verified: MV3 service worker registered cleanly, `manifest.version === "1.1.0"`, `i18n` resolved, all `16` target languages loaded, Dual mode + Vietnamese diacritics + Size (`30px`) + Backdrop (`Solid`) + Lift (`Mid`) + Active/Pause toggle persisted to `chrome.storage.sync`, Diagnostics copied cleanly, `16px` icon contrast verified (`16.1:1` on dark Chrome toolbar `#202124`, `18.01:1` on light toolbar `#f1f3f4`), **`0` console/runtime errors**. *(Explicitly waived: live `max.com` video playback test — owner has no active HBO Max subscription per `ADR-02`.)*
- [x] **3. 2-Minute Rollback Path Confirmed:**
  - **GitHub:** `release.yml` creates a **Draft** release (`draft: true`); hold/delete Draft, delete tag (`git push origin :refs/tags/v1.1.0`), or revert `main` to `6e81647` if needed.
  - **Chrome Web Store (`dgmgponbfdailblepokelhffggnfhanj`):** Cancel pending review in CWS Developer Dashboard before approval, or unpublish / push a `v1.1.1` hotfix `.zip` if already live.
- [x] **4. Live Release Channels & Safe Ordering (Completed — Outbox Retired):**
  1. **GitHub Release `v1.1.0` (Published `2026-12-22`):** `v1.1.0` live on GitHub with `.zip`, `SHA256SUMS.txt`, Sigstore attestation, and release notes; Outbox retired in favor of Two-Wall interactive chat `APPROVE`.
  2. **Chrome Web Store (`dgmgponbfdailblepokelhffggnfhanj`, Live `2026-12-22`):** `v1.1.0` uploaded, listing metadata/assets updated, approved, and published.
  3. **Microsoft Edge Add-ons (`ploknfljakbefpdhkecjafnljnpepdld`, Live `2026-12-25`):** `v1.1.0` approved and published; AlternativeTo submitted `2026-12-25` (awaiting listing approval).
  4. **Portfolio Sync & Stealth Posture:** `1dragon.xyz` updated with live CWS and Edge URLs; X and LinkedIn drafts remain held per Stealth Organic Discovery posture (see `onedragon/design/max-subtitles/launch-v1.1.0/wave-b-runbook.md`).
- [x] **5. Automated Post-Ship Watchers Armed (`release_gates.json`):**
  Verified active: `max-subtitles-v1.1.0-7d-retro` (due `2026-12-29`), `max-subtitles-v1.1.0-cws-users`, `max-subtitles-v1.1.0-cws-ratings`, `max-subtitles-v1.1.0-edge-users`, `max-subtitles-v1.1.0-edge-ratings`, and `max-subtitles-v1.1.0-reactivation` (`max-subtitles-v1.1.0-edge-live` and `max-subtitles-v1.1.0-edge-followup` acked `2026-12-25`).

---

## Launch Observations & Ratchet Notes (`v1.1.0`)

1. **CWS API v2 Upload vs. Publish Split:** `dgmgponbfdailblepokelhffggnfhanj` is already live at `v1.0.0` with old branding/icon/copy. Chaining `cws:upload && cws:publish` in one Outbox action would submit v1.1.0 code under stale v1.0.0 store copy & assets. Always stage **GitHub push (`PRIVACY.md`) -> CWS draft upload -> manual Dashboard asset/copy update -> CWS submit**.
2. **Enhanced Safe Browsing Banner (`v1.0.0` Screenshot):** Chrome displays `"This extension is not trusted by Enhanced Safe Browsing"` on `dgmgponbfdailblepokelhffggnfhanj`. This is expected for new/low-history CWS developer accounts and clears only after months of clean, policy-compliant CWS history — keep minimal permissions and stable host scope rather than chasing code workarounds.
3. **Post-`v1.1.0` `main` Drift & Firefox AMO Deferral (`2026-12-26`):** The `8` commits on `main` after tag `v1.1.0` (local-only `dragon.telemetry.v1` counters, `storage.onChanged` loop guard, `S1` gates, and README/docs refresh) are intentionally held on `main` without cutting `v1.1.1` yet per One-Shot posture until `T1`/`T2` triggers or a real user bug report arrives. `Firefox AMO` is deferred to `T1` (`>= 25` users + live HBO Max playback test) rather than shipping an untested MV3 port (`background.scripts`, `browser_specific_settings.gecko`, optional `host_permissions` prompt).
