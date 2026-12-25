import {
  SAMPLE_ORIGINAL_CUE,
  SUPPORTED_LANGUAGES,
  getDefaultSettings,
  getLanguageMeta,
  normalizeSettings
} from '../shared/languages.js';
import {
  formatBackdropColor,
  formatDualSubtitleHtml
} from '../shared/overlay-helper.js';
import {
  buildDiagnosticsPayload,
  readLocalTelemetry,
  recordLocalTelemetryEvent
} from '../shared/local-telemetry.js';

/**
 * Resolves a localized string from chrome.i18n with graceful fallback for
 * standalone browser preview/tests.
 */
function msg(key, fallback) {
  if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getMessage === 'function') {
    const translated = chrome.i18n.getMessage(key);
    if (translated) return translated;
  }
  return fallback;
}

function hydrateI18n() {
  if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
    const uiLang = chrome.i18n.getUILanguage();
    if (uiLang) {
      document.documentElement.lang = uiLang;
      if (uiLang.toLowerCase().startsWith('ar')) {
        document.documentElement.dir = 'rtl';
      }
    }
  }

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const text = msg(key, el.textContent);
    if (text) el.textContent = text;
  });

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria');
    const text = msg(key, el.getAttribute('aria-label') || '');
    if (text) el.setAttribute('aria-label', text);
  });

  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    const text = msg(key, el.getAttribute('title') || '');
    if (text) el.setAttribute('title', text);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  hydrateI18n();

  const toggleEnabled = document.getElementById('toggle-enabled');
  const statusIndicator = document.getElementById('status-indicator');
  const statusText = document.getElementById('status-text');
  const cinemaStage = document.getElementById('cinema-stage');
  const stageCueAnchor = document.getElementById('stage-cue-anchor');
  const previewText = document.getElementById('preview-text');
  const stagePausedNote = document.getElementById('stage-paused-note');
  const targetLangSelect = document.getElementById('target-lang');
  const modeGroup = document.getElementById('mode-group');
  const modeButtons = Array.from(document.querySelectorAll('.segment-btn'));
  const fontSizeInput = document.getElementById('font-size');
  const fontSizeValue = document.getElementById('font-size-value');
  const presetButtons = Array.from(document.querySelectorAll('.preset-btn'));
  const backdropButtons = Array.from(document.querySelectorAll('.backdrop-btn'));
  const liftButtons = Array.from(document.querySelectorAll('.lift-btn'));
  const diagBtn = document.getElementById('btn-diagnostics');
  const versionLabel = document.getElementById('version-label');

  // Populate 16 curated languages with native script + English reference
  if (targetLangSelect) {
    targetLangSelect.innerHTML = '';
    for (const lang of SUPPORTED_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = lang.code;
      opt.textContent =
        lang.nativeName === lang.englishName
          ? lang.nativeName
          : `${lang.nativeName} · ${lang.englishName}`;
      targetLangSelect.appendChild(opt);
    }
  }

  if (versionLabel && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) {
    versionLabel.textContent = `v${chrome.runtime.getManifest().version}`;
  }

  const storage =
    typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync
      ? chrome.storage.sync
      : typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
        ? chrome.storage.local
        : null;

  let currentSettings = getDefaultSettings();

  function updateSliderFill(size) {
    if (!fontSizeInput) return;
    const min = Number(fontSizeInput.min) || 16;
    const max = Number(fontSizeInput.max) || 44;
    const pct = Math.max(0, Math.min(100, ((size - min) / (max - min)) * 100));
    fontSizeInput.style.setProperty('--slider-pct', `${pct.toFixed(1)}%`);
  }

  function applySettingsToUI(rawSettings) {
    const s = normalizeSettings(rawSettings);
    currentSettings = s;

    if (toggleEnabled) toggleEnabled.checked = s.enabled;
    if (targetLangSelect) targetLangSelect.value = s.targetLang;

    if (statusIndicator && statusText) {
      statusIndicator.classList.toggle('disabled', !s.enabled);
      statusText.textContent = s.enabled
        ? msg('statusActive', 'Active')
        : msg('statusPaused', 'Paused');
    }

    if (modeGroup) {
      modeGroup.setAttribute('data-active', s.displayMode);
    }
    modeButtons.forEach((btn) => {
      const isActive = btn.getAttribute('data-mode') === s.displayMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-checked', String(isActive));
    });

    if (fontSizeInput) {
      fontSizeInput.value = String(s.fontSize);
      updateSliderFill(s.fontSize);
    }
    if (fontSizeValue) {
      fontSizeValue.textContent = `${s.fontSize}px`;
    }

    presetButtons.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.getAttribute('data-size')) === s.fontSize);
    });

    backdropButtons.forEach((btn) => {
      btn.classList.toggle(
        'active',
        Math.abs(Number(btn.getAttribute('data-opacity')) - s.backdropOpacity) < 0.02
      );
    });

    liftButtons.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.getAttribute('data-offset')) === s.bottomOffset);
    });

    // Update live 16:9 Cinema Stage preview
    if (cinemaStage && previewText) {
      const langMeta = getLanguageMeta(s.targetLang);
      const previewScalePx = Math.round(11 + ((s.fontSize - 16) / 28) * 7);

      cinemaStage.classList.toggle('is-paused', !s.enabled);
      cinemaStage.style.setProperty('--stage-sub-bg', formatBackdropColor(s.backdropOpacity));
      if (s.backdropOpacity <= 0) {
        cinemaStage.setAttribute('data-backdrop-off', 'true');
      } else {
        cinemaStage.removeAttribute('data-backdrop-off');
      }

      if (stageCueAnchor) {
        const liftShiftPx = s.bottomOffset === 20 ? -18 : s.bottomOffset === 14 ? -9 : 0;
        stageCueAnchor.style.setProperty('--stage-lift-y', `${liftShiftPx}px`);
      }

      previewText.style.fontSize = `${previewScalePx}px`;
      previewText.innerHTML = formatDualSubtitleHtml(langMeta.sampleCue, SAMPLE_ORIGINAL_CUE, {
        displayMode: s.displayMode,
        targetLang: s.targetLang,
        sourceLang: 'en'
      });

      if (stagePausedNote) {
        stagePausedNote.hidden = s.enabled;
      }
    }
  }

  function commitSettings(partial) {
    const next = normalizeSettings({ ...currentSettings, ...partial });
    applySettingsToUI(next);

    if (storage) {
      storage.set(next, () => {
        broadcastSettings(next);
      });
    } else {
      broadcastSettings(next);
    }
  }

  function broadcastSettings(settings) {
    if (typeof chrome === 'undefined' || !chrome.tabs) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs.length > 0 && tabs[0].id !== undefined) {
        chrome.tabs
          .sendMessage(tabs[0].id, {
            type: 'SETTINGS_CHANGED',
            settings
          })
          .catch(() => {});
      }
    });
  }

  function getExtensionVersion() {
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getManifest === 'function') {
      return chrome.runtime.getManifest().version || '1.1.0';
    }
    return '1.1.0';
  }

  function recordPopupTelemetry(featureId, kind = 'uses') {
    const version = getExtensionVersion();
    const localStore =
      typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
        ? chrome.storage.local
        : null;

    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
      return new Promise((resolve) => {
        let settled = false;
        const finish = (val) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };
        const fallback = () =>
          recordLocalTelemetryEvent(localStore, { featureId, kind, version }).then(finish, () => finish(null));
        try {
          const ret = chrome.runtime.sendMessage({ type: 'RECORD_TELEMETRY', featureId, kind }, (resp) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              fallback();
              return;
            }
            finish(resp || { ok: true });
          });
          if (ret && typeof ret.then === 'function') {
            ret.then((resp) => finish(resp || { ok: true }), fallback);
          }
        } catch (_) {
          fallback();
        }
      });
    }
    return recordLocalTelemetryEvent(localStore, { featureId, kind, version });
  }

  function loadPopupTelemetry() {
    const localStore =
      typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
        ? chrome.storage.local
        : null;
    return readLocalTelemetry(localStore, { fallbackVersion: getExtensionVersion() });
  }

  // Query active tab for privacy-safe live hook status (optional; works without activeTab permission on Max tabs)
  async function queryTabDiagnostics() {
    const fallbackSnapshot = {
      status: currentSettings.enabled ? 'open_max_tab' : 'paused',
      targetLang: currentSettings.targetLang,
      displayMode: currentSettings.displayMode,
      fontSize: currentSettings.fontSize,
      backdropOpacity: currentSettings.backdropOpacity,
      bottomOffset: currentSettings.bottomOffset,
      version:
        typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest
          ? chrome.runtime.getManifest().version
          : '1.1.0'
    };

    if (typeof chrome === 'undefined' || !chrome.tabs) return fallbackSnapshot;

    return new Promise((resolve) => {
      try {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (!tabs || tabs.length === 0 || tabs[0].id === undefined) {
            resolve(fallbackSnapshot);
            return;
          }
          chrome.tabs.sendMessage(tabs[0].id, { type: 'GET_DIAGNOSTICS' }, (resp) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve(fallbackSnapshot);
              return;
            }
            resolve(resp || fallbackSnapshot);
          });
        });
      } catch (_) {
        resolve(fallbackSnapshot);
      }
    });
  }

  // Event Listeners
  if (toggleEnabled) {
    toggleEnabled.addEventListener('change', () => {
      commitSettings({ enabled: toggleEnabled.checked });
    });
  }

  if (targetLangSelect) {
    targetLangSelect.addEventListener('change', () => {
      commitSettings({ targetLang: targetLangSelect.value });
    });
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      commitSettings({ displayMode: btn.getAttribute('data-mode') });
      recordPopupTelemetry('popup_presets', 'uses');
    });
  });

  if (fontSizeInput) {
    fontSizeInput.addEventListener('input', () => {
      commitSettings({ fontSize: Number(fontSizeInput.value) });
    });
    fontSizeInput.addEventListener('change', () => {
      recordPopupTelemetry('popup_presets', 'uses');
    });
  }

  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      commitSettings({ fontSize: Number(btn.getAttribute('data-size')) });
      recordPopupTelemetry('popup_presets', 'uses');
    });
  });

  backdropButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      commitSettings({ backdropOpacity: Number(btn.getAttribute('data-opacity')) });
      recordPopupTelemetry('popup_presets', 'uses');
    });
  });

  liftButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      commitSettings({ bottomOffset: Number(btn.getAttribute('data-offset')) });
      recordPopupTelemetry('popup_presets', 'uses');
    });
  });

  if (diagBtn) {
    diagBtn.addEventListener('click', async () => {
      await recordPopupTelemetry('diagnostics_export', 'uses');
      const [snapshot, telemetry] = await Promise.all([
        queryTabDiagnostics(),
        loadPopupTelemetry()
      ]);
      const payload = buildDiagnosticsPayload(snapshot, telemetry);
      const text = JSON.stringify(payload, null, 2);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        }
      } catch (_) {}
      diagBtn.textContent = msg('diagCopied', 'Copied');
      diagBtn.classList.add('is-copied');
      setTimeout(() => {
        diagBtn.textContent = msg('diagCopy', 'Diagnostics');
        diagBtn.classList.remove('is-copied');
      }, 1600);
    });
  }

  // Initial load from storage (supports URL ?lang=&mode= overrides for deterministic preview capture)
  const params = new URLSearchParams(window.location.search);
  const urlOverrides = {};
  if (params.has('lang')) urlOverrides.targetLang = params.get('lang');
  if (params.has('mode')) urlOverrides.displayMode = params.get('mode');
  if (params.has('size')) urlOverrides.fontSize = Number(params.get('size'));
  if (params.has('opacity')) urlOverrides.backdropOpacity = Number(params.get('opacity'));
  if (params.has('offset')) urlOverrides.bottomOffset = Number(params.get('offset'));

  function finishInitialHydration(items) {
    applySettingsToUI({ ...(items || {}), ...urlOverrides });
    recordPopupTelemetry('popup_presets', 'exposures');
    // Flush layout before re-enabling transitions so initial render opens cleanly settled
    void document.body.offsetHeight;
    requestAnimationFrame(() => {
      document.body.classList.remove('is-hydrating');
    });
  }

  if (storage) {
    storage.get(null, (items) => {
      finishInitialHydration(items);
    });
  } else {
    finishInitialHydration(getDefaultSettings());
  }
});
