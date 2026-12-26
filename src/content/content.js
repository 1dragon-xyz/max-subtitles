/**
 * Max Subtitles — Content Script
 * Multi-Language & Dual Subtitle Detector, Translator & Cinema Overlay for HBO Max / Max.com
 */

(async function initMaxSubtitles() {
  'use strict';

  // Opt-in diagnostics: localStorage.maxSubtitlesDebug = '1' (legacy maxVietSubDebug also honored)
  const debugEnabled = () => {
    try {
      return (
        localStorage.getItem('maxSubtitlesDebug') === '1' ||
        localStorage.getItem('maxVietSubDebug') === '1'
      );
    } catch (_) {
      return false;
    }
  };
  const dbg = (...args) => {
    if (debugEnabled()) console.info('[MaxSubtitles]', ...args);
  };

  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.getURL) {
    return;
  }

  // Load single-source shared modules (zero duplicated fallback logic)
  let cueModule, overlayModule, enablerModule, nativeModule, langModule, translatorModule;
  try {
    [cueModule, overlayModule, enablerModule, nativeModule, langModule, translatorModule] =
      await Promise.all([
        import(chrome.runtime.getURL('src/shared/cue-processor.js')),
        import(chrome.runtime.getURL('src/shared/overlay-helper.js')),
        import(chrome.runtime.getURL('src/shared/auto-enabler.js')),
        import(chrome.runtime.getURL('src/shared/native-caption.js')),
        import(chrome.runtime.getURL('src/shared/languages.js')),
        import(chrome.runtime.getURL('src/shared/translator.js'))
      ]);
  } catch (err) {
    dbg('shared module import failed', String(err));
    return;
  }

  const {
    cleanSubtitleText,
    isExcludedUIIdentifier,
    shouldSkipSubtitleText,
    findActiveCuesText
  } = cueModule;
  const { formatDualSubtitleHtml, formatBackdropColor } = overlayModule;
  const {
    captureAndTurnOffSubtitles,
    disableShowingTextTracks,
    isVideoReadyForSubtitles,
    getMaxCueEndTime,
    needsSubtitleHorizonRefresh,
    selectBestVideoElement
  } = enablerModule;
  const { findNativeCaptionElements } = nativeModule;
  const { getDefaultSettings, normalizeSettings } = langModule;
  const { shouldSkipTranslation } = translatorModule;

  const defaults = getDefaultSettings();

  // --- Runtime State ---
  const state = {
    enabled: defaults.enabled,
    targetLang: defaults.targetLang,
    displayMode: defaults.displayMode,
    fontSize: defaults.fontSize,
    backdropOpacity: defaults.backdropOpacity,
    bottomOffset: defaults.bottomOffset,
    detectedSourceLang: 'auto',
    currentCleanText: '',
    currentTranslatedText: '',
    lastSourceType: '',
    videoElement: null,
    videoCleanup: null,
    playerContainer: null,
    overlayElement: null,
    observedTracks: new WeakSet(),
    domObserver: null,
    interceptedCues: [],
    interceptedCueKeys: new Set(),
    localTranslations: new Map(),
    recentSourceCues: [],
    hiddenNativeCount: 0,
    videoFoundAt: 0,
    videoReadyAt: 0,
    lastCueSeenAt: 0,
    lastEnsureAt: 0,
    uiAttempts: 0,
    isCapturingSubtitles: false,
    overlaySessionRecorded: false,
    lastCoverageLogAt: 0,
    lastRateLimitedAt: 0
  };

  function recordFeatureTelemetry(featureId, kind = 'uses') {
    if (!chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') return;
    try {
      chrome.runtime.sendMessage({ type: 'RECORD_TELEMETRY', featureId, kind }, () => {
        void chrome.runtime.lastError;
      });
    } catch (_) {}
  }

  function getStorage() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      return chrome.storage.sync || chrome.storage.local;
    }
    return null;
  }

  // --- Listen to MAIN World Page Hook (Network VTT/TTML + addCue) ---
  window.addEventListener('message', (event) => {
    if (
      event.source !== window ||
      !event.data ||
      (event.data.source !== 'MAX_SUBTITLES_PAGE_HOOK' &&
        event.data.source !== 'MAX_VIETSUB_PAGE_HOOK')
    ) {
      return;
    }
    if (event.data.type === 'CUES_BATCH' && Array.isArray(event.data.cues)) {
      for (const cue of event.data.cues) {
        if (
          typeof cue.startTime === 'number' &&
          typeof cue.endTime === 'number' &&
          typeof cue.text === 'string'
        ) {
          const cleaned = cleanSubtitleText(cue.text);
          if (!cleaned || shouldSkipSubtitleText(cleaned)) continue;
          const key = `${cue.startTime.toFixed(2)}-${cue.endTime.toFixed(2)}-${cleaned}`;
          if (!state.interceptedCueKeys.has(key)) {
            state.interceptedCueKeys.add(key);
            state.interceptedCues.push({
              startTime: cue.startTime,
              endTime: cue.endTime,
              text: cleaned
            });
          }
        }
      }
      if (debugEnabled() && Date.now() - state.lastCoverageLogAt > 2000) {
        state.lastCoverageLogAt = Date.now();
        const maxEnd = getMaxCueEndTime(state.interceptedCues);
        const dur = state.videoElement ? state.videoElement.duration : NaN;
        dbg(
          `cues=${state.interceptedCues.length}, horizon=${maxEnd.toFixed(0)}s/${Number.isFinite(dur) ? dur.toFixed(0) : '?'}s (${event.data.sourceType})`
        );
      }
      prewarmUpcomingCues();
    }
  });

  function prewarmUpcomingCues() {
    if (!state.enabled || !state.videoElement || state.interceptedCues.length === 0) return;
    if (shouldSkipTranslation('sample', state.detectedSourceLang, state.targetLang)) return;

    const now = state.videoElement.currentTime || 0;
    const upcoming = state.interceptedCues
      .filter((c) => c.startTime >= now - 1 && c.startTime <= now + 30)
      .slice(0, 6);

    for (const c of upcoming) {
      if (
        !state.localTranslations.has(c.text) &&
        !shouldSkipTranslation(c.text, state.detectedSourceLang, state.targetLang)
      ) {
        sendTranslateMessage(c.text, () => {}, true);
      }
    }
  }

  // --- Settings Management ---
  function applyNormalizedSettings(nextSettings) {
    const prevTarget = state.targetLang;
    const norm = normalizeSettings(nextSettings);

    state.enabled = norm.enabled;
    state.targetLang = norm.targetLang;
    state.displayMode = norm.displayMode;
    state.fontSize = norm.fontSize;
    state.backdropOpacity = norm.backdropOpacity;
    state.bottomOffset = norm.bottomOffset;

    if (prevTarget !== state.targetLang) {
      state.localTranslations.clear();
      state.currentTranslatedText = '';
    }

    updateUIState();

    if (state.enabled && state.currentCleanText) {
      if (prevTarget !== state.targetLang || !state.currentTranslatedText) {
        translateAndRender(state.currentCleanText);
      } else {
        renderSubtitles(state.currentTranslatedText, state.currentCleanText);
      }
      prewarmUpcomingCues();
    }
  }

  function loadInitialSettings() {
    const storage = getStorage();
    if (storage) {
      storage.get(null, (items) => {
        applyNormalizedSettings(items);
      });
    } else {
      applyNormalizedSettings(defaults);
    }
  }

  function applyOverlayStyleTokens() {
    if (!state.overlayElement) return;
    state.overlayElement.style.fontSize = `${state.fontSize}px`;
    state.overlayElement.style.setProperty('--max-sub-bg', formatBackdropColor(state.backdropOpacity));
    state.overlayElement.style.setProperty('--max-sub-bottom', `${state.bottomOffset}%`);
    if (state.backdropOpacity <= 0) {
      state.overlayElement.setAttribute('data-backdrop-off', 'true');
    } else {
      state.overlayElement.removeAttribute('data-backdrop-off');
    }
  }

  function updateUIState() {
    if (state.enabled) {
      document.documentElement.classList.add('max-subtitles-active');
      document.body?.classList.add('max-subtitles-active');
      if (state.overlayElement) {
        applyOverlayStyleTokens();
        if (!state.currentCleanText) {
          state.overlayElement.classList.add('hidden');
        }
      }
      if (state.videoElement && isVideoReadyForSubtitles(state.videoElement)) {
        triggerAutoCaptureAndTurnOff();
      }
    } else {
      document.documentElement.classList.remove('max-subtitles-active');
      document.body?.classList.remove('max-subtitles-active');
      document
        .querySelectorAll('[data-max-subtitles-hidden]')
        .forEach((el) => el.removeAttribute('data-max-subtitles-hidden'));
      state.hiddenNativeCount = 0;
      if (state.overlayElement) {
        state.overlayElement.classList.add('hidden');
        state.overlayElement.innerHTML = '';
      }
    }
  }

  // --- Quick Keyboard Toggle (Alt+S, IME & Editable-Input Safe) ---
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!event.key || event.key.toLowerCase() !== 's') return;

    const target = event.target;
    if (
      target &&
      (target.isContentEditable ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    event.preventDefault();
    const nextEnabled = !state.enabled;
    const nextSettings = {
      enabled: nextEnabled,
      targetLang: state.targetLang,
      displayMode: state.displayMode,
      fontSize: state.fontSize,
      backdropOpacity: state.backdropOpacity,
      bottomOffset: state.bottomOffset
    };
    applyNormalizedSettings(nextSettings);
    recordFeatureTelemetry('hotkey_toggle', 'uses');
    const storage = getStorage();
    if (storage) {
      storage.set(nextSettings);
    }
  });

  // --- Hide Max's own native caption (found by matching its text, not obfuscated classes) ---
  function hideNativeCaptions() {
    if (!state.enabled || state.recentSourceCues.length === 0) return;
    const root = state.playerContainer || document.body;
    const skipTags = new Set(['BUTTON', 'A', 'VIDEO', 'SCRIPT', 'STYLE', 'INPUT']);
    const els = findNativeCaptionElements(
      root,
      state.recentSourceCues.join('\n'),
      (el) => el.id === 'max-subtitles-overlay' || skipTags.has(el.tagName)
    );
    for (const el of els) {
      if (el.getAttribute('data-max-subtitles-hidden') !== 'true') {
        el.setAttribute('data-max-subtitles-hidden', 'true');
      }
    }
    if (els.length !== state.hiddenNativeCount) {
      state.hiddenNativeCount = els.length;
      dbg(`hiding ${els.length} native caption element(s)`);
    }
  }

  // --- Brief Auto-Capture (1-2s) & Turn-Off ---
  function triggerAutoCaptureAndTurnOff() {
    if (!state.enabled || !state.videoElement || state.isCapturingSubtitles) return;

    const prevCount = state.interceptedCues.length;
    const prevMaxEnd = getMaxCueEndTime(state.interceptedCues);

    state.isCapturingSubtitles = true;
    state.lastEnsureAt = Date.now();
    state.uiAttempts++;

    captureAndTurnOffSubtitles(state.videoElement, document.body || state.playerContainer, {
      hasCapturedCues: () =>
        prevCount === 0
          ? state.interceptedCues.length > 0
          : state.interceptedCues.length > prevCount ||
            getMaxCueEndTime(state.interceptedCues) > prevMaxEnd + 5,
      minHoldMs: 1200,
      maxHoldMs: 2500,
      pollIntervalMs: 150,
      log: dbg
    })
      .then((ok) => {
        if (ok) {
          recordFeatureTelemetry('auto_enabler', 'uses');
        }
        dbg(
          `captureAndTurnOffSubtitles (attempt ${state.uiAttempts}) ->`,
          ok,
          `cues=${state.interceptedCues.length}, maxEnd=${getMaxCueEndTime(state.interceptedCues).toFixed(0)}s`
        );
      })
      .catch((err) => {
        dbg('captureAndTurnOffSubtitles error', String(err));
        recordFeatureTelemetry('auto_enabler', 'errors');
      })
      .finally(() => {
        state.isCapturingSubtitles = false;
      });
  }

  function maintainSourceSubtitles() {
    if (!state.enabled || !state.videoElement || state.isCapturingSubtitles) return;

    if (state.interceptedCues.length > 0) {
      disableShowingTextTracks(state.videoElement);
    }

    if (!isVideoReadyForSubtitles(state.videoElement)) {
      return;
    }

    const now = Date.now();
    if (!state.videoReadyAt) {
      state.videoReadyAt = now;
    }
    if (now - state.videoReadyAt < 2000) {
      return;
    }

    // Case 1: Initial capture on playback start/refresh
    if (state.interceptedCues.length === 0) {
      const spacing = state.uiAttempts < 3 ? 3500 : 20000;
      if (now - state.lastEnsureAt < spacing) return;
      triggerAutoCaptureAndTurnOff();
      return;
    }

    const t = state.videoElement.currentTime || 0;
    const dur = state.videoElement.duration || 0;

    // Case 2: Horizon refresh before buffered subtitle segment runs out
    if (needsSubtitleHorizonRefresh(state.interceptedCues, t, dur, 20)) {
      const spacing = 4000;
      if (now - state.lastEnsureAt < spacing) return;
      dbg(
        `horizon nearing (current=${t.toFixed(0)}s, maxEnd=${getMaxCueEndTime(state.interceptedCues).toFixed(0)}s); refreshing cues`
      );
      triggerAutoCaptureAndTurnOff();
      return;
    }

    // Case 3: Dialogue quiet-period fallback
    const idleMs = now - Math.max(state.lastCueSeenAt, state.videoReadyAt);
    const idleNeeded = state.lastCueSeenAt ? 15000 : 5000;
    if (idleMs < idleNeeded) return;

    if (state.interceptedCues.some((c) => c.endTime > t + 20)) return;

    const spacing = state.uiAttempts < 3 ? 4000 : 30000;
    if (now - state.lastEnsureAt < spacing) return;
    triggerAutoCaptureAndTurnOff();
  }

  // --- Runtime Messaging (Settings Sync + Privacy-Safe Diagnostics) ---
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || !message.type) return false;

      if (message.type === 'SETTINGS_CHANGED' && message.settings) {
        applyNormalizedSettings(message.settings);
        return false;
      }

      if (message.type === 'GET_DIAGNOSTICS') {
        const hasVideo = Boolean(state.videoElement && state.videoElement.isConnected);
        let status = 'waiting';
        if (!state.enabled) {
          status = 'paused';
        } else if (hasVideo && (state.interceptedCues.length > 0 || state.lastCueSeenAt > 0)) {
          status = 'active';
        }
        sendResponse({
          status,
          hasVideo,
          hookLayer: state.lastSourceType || (state.interceptedCues.length > 0 ? 'hook' : 'none'),
          cueCount: state.interceptedCues.length,
          targetLang: state.targetLang,
          displayMode: state.displayMode,
          detectedSourceLang: state.detectedSourceLang,
          rateLimitedRecently: Date.now() - state.lastRateLimitedAt < 30000,
          version: chrome.runtime.getManifest ? chrome.runtime.getManifest().version : '1.1.0'
        });
        return false;
      }

      return false;
    });
  }

  const SETTING_STORAGE_KEYS = [
    'enabled',
    'targetLang',
    'displayMode',
    'fontSize',
    'backdropOpacity',
    'bottomOffset'
  ];

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'sync' && areaName !== 'local') return;
      if (
        !changes ||
        !SETTING_STORAGE_KEYS.some((key) => Object.prototype.hasOwnProperty.call(changes, key))
      ) {
        return;
      }
      const merged = {
        enabled: changes.enabled !== undefined ? changes.enabled.newValue : state.enabled,
        targetLang: changes.targetLang !== undefined ? changes.targetLang.newValue : state.targetLang,
        displayMode: changes.displayMode !== undefined ? changes.displayMode.newValue : state.displayMode,
        fontSize: changes.fontSize !== undefined ? changes.fontSize.newValue : state.fontSize,
        backdropOpacity:
          changes.backdropOpacity !== undefined ? changes.backdropOpacity.newValue : state.backdropOpacity,
        bottomOffset:
          changes.bottomOffset !== undefined ? changes.bottomOffset.newValue : state.bottomOffset
      };
      applyNormalizedSettings(merged);
    });
  }

  // --- Overlay Element Creation & Fullscreen Resiliency ---
  function getOrCreateOverlay() {
    let overlay = document.getElementById('max-subtitles-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'max-subtitles-overlay';
      overlay.className = 'notranslate hidden';
      overlay.setAttribute('translate', 'no');
      overlay.setAttribute('aria-live', 'off');
    }
    state.overlayElement = overlay;
    applyOverlayStyleTokens();
    ensureOverlayAttachment();
    return overlay;
  }

  function findBestPlayerContainer() {
    if (!state.videoElement || !state.videoElement.isConnected) {
      state.videoElement = selectBestVideoElement(document.querySelectorAll('video'));
    }
    if (!state.videoElement) return null;

    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl && fsEl.contains(state.videoElement)) {
      return fsEl;
    }

    const containerSelectors = [
      '[data-testid="player-container"]',
      '[data-testid="video-player"]',
      '.default-player-container',
      'div[class*="PlayerContainer"]',
      'div[class*="video-player"]'
    ];

    for (const selector of containerSelectors) {
      const el = state.videoElement.closest(selector);
      if (el) return el;
    }

    return state.videoElement.parentElement || document.body;
  }

  function ensureOverlayAttachment() {
    const targetContainer = findBestPlayerContainer();
    if (!targetContainer || !state.overlayElement) return;

    if (state.overlayElement.parentElement !== targetContainer) {
      const computedPos = window.getComputedStyle(targetContainer).position;
      if (computedPos === 'static') {
        targetContainer.style.position = 'relative';
      }
      targetContainer.appendChild(state.overlayElement);
    }
  }

  function handleFullscreenChange() {
    ensureOverlayAttachment();
    applyOverlayStyleTokens();
  }

  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
  window.addEventListener('resize', ensureOverlayAttachment);

  // --- Subtitle Translation Pipeline ---
  function clearSubtitleOverlay() {
    state.currentCleanText = '';
    state.currentTranslatedText = '';
    if (state.overlayElement) {
      state.overlayElement.classList.add('hidden');
      state.overlayElement.innerHTML = '';
    }
  }

  function handleSubtitleDetected(rawText, sourceType = 'dom') {
    if (!state.enabled) return;

    const cleaned = cleanSubtitleText(rawText);

    if (!cleaned || shouldSkipSubtitleText(cleaned)) {
      if (!rawText || sourceType === state.lastSourceType || state.lastSourceType === 'dom') {
        clearSubtitleOverlay();
      }
      return;
    }

    if (sourceType !== state.lastSourceType) dbg('caption source:', sourceType);
    state.lastSourceType = sourceType;
    state.lastCueSeenAt = Date.now();
    state.uiAttempts = 0;

    if (state.recentSourceCues[state.recentSourceCues.length - 1] !== cleaned) {
      state.recentSourceCues.push(cleaned);
      if (state.recentSourceCues.length > 3) state.recentSourceCues.shift();
    }
    hideNativeCaptions();

    if (cleaned === state.currentCleanText) {
      return;
    }

    state.currentCleanText = cleaned;
    translateAndRender(cleaned);
  }

  function translateAndRender(cleaned) {
    // Skip outbound translation if source already matches target language/script
    if (shouldSkipTranslation(cleaned, state.detectedSourceLang, state.targetLang)) {
      state.currentTranslatedText = cleaned;
      renderSubtitles(cleaned, cleaned);
      return;
    }

    // Fast in-tab cache hit
    if (state.localTranslations.has(cleaned)) {
      const hit = state.localTranslations.get(cleaned);
      state.currentTranslatedText = hit;
      renderSubtitles(hit, cleaned);
      return;
    }

    const requestLang = state.targetLang;
    sendTranslateMessage(
      cleaned,
      (translatedText) => {
        if (requestLang !== state.targetLang) return;
        if (state.currentCleanText !== cleaned) return;
        if (state.enabled) {
          state.currentTranslatedText = translatedText;
          renderSubtitles(translatedText, cleaned);
        }
      },
      false
    );
  }

  function sendTranslateMessage(textToTranslate, callback, isPrewarm = false) {
    if (!chrome.runtime || !chrome.runtime.sendMessage) return;
    const requestedTarget = state.targetLang;

    chrome.runtime.sendMessage(
      {
        type: 'TRANSLATE_CUE',
        text: textToTranslate,
        sourceLang: state.detectedSourceLang || 'auto',
        targetLang: requestedTarget,
        isPrewarm
      },
      (response) => {
        if (chrome.runtime.lastError) return;
        if (response && response.rateLimited) {
          state.lastRateLimitedAt = Date.now();
        }
        if (response && response.translatedText && requestedTarget === state.targetLang) {
          state.localTranslations.set(textToTranslate, response.translatedText);
          callback(response.translatedText);
        }
      }
    );
  }

  function renderSubtitles(translatedText, originalText = '') {
    const overlay = getOrCreateOverlay();
    overlay.innerHTML = formatDualSubtitleHtml(translatedText, originalText, {
      displayMode: state.displayMode,
      targetLang: state.targetLang,
      sourceLang: state.detectedSourceLang
    });
    applyOverlayStyleTokens();
    overlay.classList.remove('hidden');
    if (!state.overlaySessionRecorded) {
      state.overlaySessionRecorded = true;
      recordFeatureTelemetry('subtitle_overlay', 'uses');
    }
  }

  // --- Layer 1 & 2: Sync with video.currentTime (Intercepted Cues + Native textTracks) ---
  function getActiveTextFromVideoTracks(video) {
    if (!video || !video.textTracks || video.textTracks.length === 0) return null;

    const tracks = Array.from(video.textTracks);
    const activeTracks = tracks.filter(
      (t) =>
        (t.kind === 'subtitles' || t.kind === 'captions') &&
        (t.mode === 'showing' || t.mode === 'hidden')
    );

    activeTracks.sort((a, b) => {
      const aEn = /^en/i.test(a.language || '') || /english/i.test(a.label || '') ? -1 : 0;
      const bEn = /^en/i.test(b.language || '') || /english/i.test(b.label || '') ? -1 : 0;
      return aEn - bEn;
    });

    for (const track of activeTracks) {
      if (track.language) {
        state.detectedSourceLang = track.language;
      }
      if (track.activeCues && track.activeCues.length > 0) {
        const text = Array.from(track.activeCues)
          .map((c) => c.text || '')
          .filter(Boolean)
          .join('\n');
        if (text.trim()) {
          return text;
        }
      }
    }

    return activeTracks.length > 0 ? '' : null;
  }

  function attachTrackListeners(video) {
    if (!video || !video.textTracks) return;

    function monitorTrack(track) {
      if (!track || state.observedTracks.has(track)) return;
      state.observedTracks.add(track);

      if (track.kind === 'subtitles' || track.kind === 'captions') {
        if (state.enabled && track.mode === 'disabled') {
          const lang = (track.language || '').toLowerCase();
          const label = (track.label || '').toLowerCase();
          if (lang.startsWith('en') || label.includes('english') || !lang) {
            try {
              track.mode = 'hidden';
            } catch (_) {}
          }
        }
        if (track.language && state.detectedSourceLang === 'auto') {
          state.detectedSourceLang = track.language;
        }
        track.addEventListener('cuechange', syncAllSubtitleSources);
      }
    }

    for (let i = 0; i < video.textTracks.length; i++) {
      monitorTrack(video.textTracks[i]);
    }

    video.textTracks.addEventListener('addtrack', (e) => {
      if (e.track) monitorTrack(e.track);
    });
  }

  // --- Layer 3: Smart DOM Caption Detection (Excluding Player Controls & Episode Titles) ---
  const EXCLUDED_TAGS = new Set([
    'BUTTON',
    'A',
    'NAV',
    'HEADER',
    'FOOTER',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    'INPUT',
    'SELECT',
    'UL',
    'LI',
    'SVG',
    'PATH'
  ]);

  const EXCLUDED_ROLES = new Set([
    'button',
    'menu',
    'menuitem',
    'menuitemradio',
    'menuitemcheckbox',
    'dialog',
    'tablist',
    'tab',
    'slider',
    'heading',
    'navigation',
    'toolbar'
  ]);

  function isExcludedDOMElement(el, stopContainer) {
    let curr = el;
    while (curr && curr !== stopContainer && curr !== document.body) {
      if (curr.id === 'max-subtitles-overlay') return true;
      if (EXCLUDED_TAGS.has(curr.tagName)) return true;

      const role = curr.getAttribute && curr.getAttribute('role');
      if (role && EXCLUDED_ROLES.has(role.toLowerCase())) return true;

      const className = typeof curr.className === 'string' ? curr.className : '';
      const testId = (curr.getAttribute && curr.getAttribute('data-testid')) || '';
      const id = curr.id || '';

      if (
        isExcludedUIIdentifier(className) ||
        isExcludedUIIdentifier(testId) ||
        isExcludedUIIdentifier(id)
      ) {
        return true;
      }

      curr = curr.parentElement;
    }
    return false;
  }

  const CAPTION_CONTAINER_SELECTORS = [
    '.shaka-text-container',
    '[data-testid="player-ux-text-track"]',
    '[data-testid="text-track-container"]',
    '[data-testid="caption-container"]',
    '[data-testid="captions-container"]',
    '[data-testid="subtitles-container"]',
    '[data-testid="cue-container"]',
    '[class^="Subtitle-Beam-Web"]',
    '[class*=" Subtitle-Beam-Web"]',
    '[class^="Subtitles-Beam-Web"]',
    '[class*=" Subtitles-Beam-Web"]',
    '[class^="Cue-Beam-Web"]',
    '[class*=" Cue-Beam-Web"]',
    '[class^="TextTrack-Beam-Web"]',
    '[class*=" TextTrack-Beam-Web"]',
    '[class^="Caption-Beam-Web"]',
    '[class*=" Caption-Beam-Web"]',
    '[class^="Captions-Beam-Web"]',
    '[class*=" Captions-Beam-Web"]',
    '.bmpui-ui-subtitle-overlay',
    '.vjs-text-track-display'
  ];

  function extractDOMCaptionText(container) {
    if (!container) return null;

    let foundValidContainer = false;
    const collectedLines = [];

    for (const sel of CAPTION_CONTAINER_SELECTORS) {
      const elements = container.querySelectorAll(sel);
      for (const el of elements) {
        if (isExcludedDOMElement(el, container)) continue;

        foundValidContainer = true;
        if (state.enabled && el.getAttribute('data-max-subtitles-hidden') !== 'true') {
          el.setAttribute('data-max-subtitles-hidden', 'true');
        }

        const raw = (el.innerText || el.textContent || '').trim();
        if (raw && !collectedLines.includes(raw)) {
          collectedLines.push(raw);
        }
      }
    }

    if (!foundValidContainer) return null;
    return collectedLines.join('\n');
  }

  function syncAllSubtitleSources() {
    if (!state.enabled || !state.videoElement) return;

    // 1. Intercepted cues from MAIN world page hook (VTTCue / network VTT & TTML)
    if (state.interceptedCues.length > 0) {
      const hookedText = findActiveCuesText(
        state.interceptedCues,
        state.videoElement.currentTime || 0
      );
      if (hookedText) {
        handleSubtitleDetected(hookedText, 'hook');
        return;
      }
    }

    // 2. Native HTML5 video.textTracks activeCues
    const trackText = getActiveTextFromVideoTracks(state.videoElement);
    if (trackText) {
      handleSubtitleDetected(trackText, 'track');
      return;
    }

    // 3. Filtered DOM caption containers (excluding episode titles & UI controls)
    const domText = extractDOMCaptionText(state.playerContainer || document.body);
    if (domText) {
      handleSubtitleDetected(domText, 'dom');
      return;
    }

    if (state.currentCleanText) {
      clearSubtitleOverlay();
    }
  }

  function setupDOMCaptionsObserver(container) {
    if (state.domObserver) {
      state.domObserver.disconnect();
    }

    state.domObserver = new MutationObserver(() => {
      hideNativeCaptions();
      syncAllSubtitleSources();
    });

    state.domObserver.observe(container, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  // --- Video Discovery & Ad-Break / Episode Swap Resilience ---
  let lastUrl = location.href;

  function discoverPlayer() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      state.interceptedCues = [];
      state.interceptedCueKeys.clear();
      state.recentSourceCues = [];
      state.detectedSourceLang = 'auto';
      state.lastCueSeenAt = 0;
      state.videoFoundAt = Date.now();
      state.videoReadyAt = 0;
      state.uiAttempts = 0;
      state.overlaySessionRecorded = false;
      clearSubtitleOverlay();
    }

    const video = selectBestVideoElement(document.querySelectorAll('video'));
    if (video && video !== state.videoElement) {
      if (typeof state.videoCleanup === 'function') {
        state.videoCleanup();
        state.videoCleanup = null;
      }

      state.videoElement = video;
      state.videoFoundAt = Date.now();
      state.videoReadyAt = 0;
      state.lastCueSeenAt = 0;
      state.uiAttempts = 0;
      state.overlaySessionRecorded = false;
      attachTrackListeners(video);

      const onSeeked = () => {
        syncAllSubtitleSources();
        prewarmUpcomingCues();
      };
      video.addEventListener('timeupdate', syncAllSubtitleSources);
      video.addEventListener('seeking', syncAllSubtitleSources);
      video.addEventListener('seeked', onSeeked);
      state.videoCleanup = () => {
        video.removeEventListener('timeupdate', syncAllSubtitleSources);
        video.removeEventListener('seeking', syncAllSubtitleSources);
        video.removeEventListener('seeked', onSeeked);
      };

      const container = findBestPlayerContainer();
      state.playerContainer = container;
      getOrCreateOverlay();

      if (container) {
        setupDOMCaptionsObserver(container);
      }
    }
  }

  const bodyObserver = new MutationObserver(() => {
    discoverPlayer();
    ensureOverlayAttachment();
  });

  bodyObserver.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true
  });

  setInterval(() => {
    discoverPlayer();
    ensureOverlayAttachment();
    syncAllSubtitleSources();
    hideNativeCaptions();
    maintainSourceSubtitles();
  }, 150);

  loadInitialSettings();
  discoverPlayer();
})();
