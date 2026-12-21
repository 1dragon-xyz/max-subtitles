/**
 * Max Subtitles — Automatic Subtitle Track Capture & Player Discovery Helper
 * Works across localized HBO Max / Max.com player interfaces (16 languages)
 * while prioritizing language-agnostic TextTrack APIs and data-testid attributes.
 */

const ENGLISH_OPTION_RE =
  /^(english|tiếng anh|inglés|ingles|inglês|anglais|englisch|inglese|angielski|engels|bahasa inggris|inggris|อังกฤษ|ภาษาอังกฤษ|英语|英語|영어|الإنجليزية)(\s*[[(-]?\s*(cc|sdh|original|gốc)\s*[\])]?)?$/i;

const OFF_OPTION_RE =
  /^(off|tắt|none|không|disabled?|desactivado|desactivada|desativado|desativada|désactivé|désactivée|aucun|aus|disattivati|disattivato|wyłączone|wyłącz|uit|mati|nonaktif|ปิด|关闭|關閉|オフ|끄기|إيقاف)$/i;

const SUBTITLE_HEADING_RE =
  /^(phụ đề|subtitles?|captions?|closed captions?|subtítulos|legendas|sous-titres|untertitel|sottotitoli|napisy|ondertiteling|ondertitels|คำบรรยาย|ซับไตเติล|字幕|자막|الترجمة|الترجمات)$/i;

const AUDIO_SUB_LABEL_RE =
  /(âm thanh|audio|sonido|áudio|ton|dźwięk|geluid|suara|เสียง|音声|오디오|الصوت).*(phụ đề|subtitle|caption|subtítulo|legenda|sous-titre|untertitel|sottotitol|napis|ondertitel|คำบรรยาย|字幕|자막|الترجمة)|phụ đề|subtitles?|captions?|subtítulos|legendas|sous-titres|untertitel|sottotitoli|napisy|ondertiteling|คำบรรยาย|字幕|자막|الترجمة/i;

const CLOSE_LABEL_RE =
  /(close|đóng|thoát|cerrar|fechar|fermer|schließen|schliessen|chiudi|zamknij|sluiten|tutup|ปิด|关闭|關閉|閉じる|닫기|إغلاق)/i;

const FOLLOWING = 4; // Node.DOCUMENT_POSITION_FOLLOWING

/**
 * @param {TextTrack|object} track
 * @returns {boolean}
 */
export function isEnglishTrack(track) {
  if (!track) return false;
  const lang = (track.language || '').toLowerCase().trim();
  const label = (track.label || '').toLowerCase().trim();

  if (lang.startsWith('en') || lang === 'eng') return true;
  return (
    ENGLISH_OPTION_RE.test(label) ||
    label.includes('english') ||
    label.includes('tiếng anh') ||
    label.includes('en [cc]')
  );
}

/**
 * Selects the best active <video> element from a list/NodeList, avoiding
 * hidden 0x0 ad/preload elements during ad breaks or episode transitions.
 * @param {ArrayLike<HTMLVideoElement|object>} videos
 * @returns {HTMLVideoElement|object|null}
 */
export function selectBestVideoElement(videos) {
  if (!videos || videos.length === 0) return null;
  const list = Array.from(videos).filter((v) => v && v.isConnected !== false);
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];

  const scoreVideo = (v) => {
    let score = 0;
    const rect =
      typeof v.getBoundingClientRect === 'function'
        ? v.getBoundingClientRect()
        : { width: v.videoWidth || 0, height: v.videoHeight || 0 };
    const area = Math.max(0, (rect.width || 0) * (rect.height || 0));
    if (area > 10000) score += 1000;
    if (!v.paused) score += 500;
    if ((v.readyState || 0) >= 3) score += 250;
    if (v.textTracks && v.textTracks.length > 0) score += 200;
    if ((v.duration || 0) > 120) score += 150; // Prefer feature content over short pre-roll ads
    score += Math.min(area / 10000, 100);
    return score;
  };

  let best = list[0];
  let bestScore = scoreVideo(best);
  for (let i = 1; i < list.length; i++) {
    const s = scoreVideo(list[i]);
    if (s > bestScore) {
      best = list[i];
      bestScore = s;
    }
  }
  return best;
}

/**
 * Calculates the maximum endTime among all intercepted cues.
 * @param {Array<{endTime: number}>} cues
 * @returns {number}
 */
export function getMaxCueEndTime(cues) {
  if (!Array.isArray(cues) || cues.length === 0) return 0;
  let max = 0;
  for (let i = 0; i < cues.length; i++) {
    if (typeof cues[i].endTime === 'number' && cues[i].endTime > max) {
      max = cues[i].endTime;
    }
  }
  return max;
}

/**
 * Checks whether playback is nearing or past the current subtitle horizon,
 * meaning Max has only buffered subtitles up to the current segment and needs
 * a brief re-activation to download the next segment.
 *
 * @param {Array<{endTime: number}>} cues
 * @param {number} currentTime
 * @param {number} duration
 * @param {number} [lookaheadSec=20]
 * @returns {boolean}
 */
export function needsSubtitleHorizonRefresh(cues, currentTime, duration, lookaheadSec = 20) {
  if (!Array.isArray(cues) || cues.length === 0) return false;
  if (typeof currentTime !== 'number' || typeof duration !== 'number') return false;

  // Within 45s of end: skip refresh (avoids credits loops)
  if (duration > 0 && currentTime >= duration - 45) {
    return false;
  }

  const maxEnd = getMaxCueEndTime(cues);
  if (maxEnd === 0) return false;

  return maxEnd - currentTime <= lookaheadSec;
}

/**
 * Checks whether the HTML5 video element has loaded enough data and started playback
 * so that Max's player has populated its subtitle tracks in the menu.
 * @param {HTMLVideoElement|object} video
 * @returns {boolean}
 */
export function isVideoReadyForSubtitles(video) {
  if (!video) return false;
  if (typeof video.readyState === 'number' && video.readyState < 3) return false;
  if (video.paused === true) return false;

  const currentTime = Number(video.currentTime) || 0;
  const hasTracks = Boolean(video.textTracks && video.textTracks.length > 0);
  if (hasTracks && currentTime >= 0.5) return true;

  return currentTime >= 1.5;
}

/**
 * Ensures an English (or first available) text track produces cues WITHOUT
 * rendering natively: a 'disabled' track becomes 'hidden'.
 * @param {HTMLVideoElement|object} video
 * @returns {boolean}
 */
export function activateEnglishTextTrack(video) {
  if (!video || !video.textTracks || video.textTracks.length === 0) return false;

  let active = false;
  for (let i = 0; i < video.textTracks.length; i++) {
    const track = video.textTracks[i];
    if (!isEnglishTrack(track)) continue;
    try {
      if (track.mode === 'disabled') track.mode = 'hidden';
    } catch (_) {}
    if (track.mode !== 'disabled') active = true;
  }
  return active;
}

/**
 * Finds the Audio & Subtitles button in the player control bar across all supported locales.
 * @param {HTMLElement|Document|object} container
 * @returns {HTMLElement|null}
 */
export function findAudioSubtitleButton(container) {
  if (!container) return null;

  if (typeof container.querySelector === 'function') {
    const selectors = [
      'button[data-testid*="audio-subtitle" i]',
      'button[data-testid*="subtitle-button" i]',
      'button[aria-label*="Audio and Subtitles" i]',
      'button[aria-label*="Audio and Captions" i]',
      'button[aria-label*="Subtitles and Audio" i]',
      'button[aria-label*="Audio & Subtitles" i]',
      'button[aria-label*="phụ đề" i]'
    ];
    for (const sel of selectors) {
      try {
        const btn = container.querySelector(sel);
        if (btn) return btn;
      } catch (_) {}
    }
  }

  if (typeof container.querySelectorAll === 'function') {
    for (const btn of container.querySelectorAll('button, [role="button"]')) {
      const label = [
        btn.getAttribute && btn.getAttribute('aria-label'),
        btn.getAttribute && btn.getAttribute('title'),
        btn.getAttribute && btn.getAttribute('data-testid')
      ]
        .filter(Boolean)
        .join(' ');
      if (label && AUDIO_SUB_LABEL_RE.test(label)) return btn;
    }
  }
  return null;
}

/**
 * Finds the English SUBTITLE option in the opened menu (after the Subtitles heading
 * so we never switch the audio track by mistake).
 * @param {HTMLElement|Document|object} dialog
 * @returns {HTMLElement|null}
 */
export function findEnglishOptionElement(dialog) {
  if (!dialog || typeof dialog.querySelectorAll !== 'function') return null;

  const nodes = Array.from(
    dialog.querySelectorAll('button, [role="radio"], [role="menuitem"], [role="option"], div, label, span')
  );
  const textOf = (el) => (el.textContent || '').trim();
  const testIdOf = (el) => ((el.getAttribute && el.getAttribute('data-testid')) || '').toLowerCase();

  const english = nodes.filter(
    (el) => ENGLISH_OPTION_RE.test(textOf(el)) || testIdOf(el).includes('subtitle-option-en')
  );
  if (english.length === 0) return null;

  const heading = nodes.find((el) => SUBTITLE_HEADING_RE.test(textOf(el)));
  if (heading && typeof heading.compareDocumentPosition === 'function') {
    const afterHeading = english.filter((el) => heading.compareDocumentPosition(el) & FOLLOWING);
    return afterHeading[0] || null;
  }

  return english.length === 1 ? english[0] : null;
}

/**
 * Finds the localized "Off" SUBTITLE option in the opened menu (after the Subtitles heading).
 * @param {HTMLElement|Document|object} dialog
 * @returns {HTMLElement|null}
 */
export function findOffOptionElement(dialog) {
  if (!dialog || typeof dialog.querySelectorAll !== 'function') return null;

  const nodes = Array.from(
    dialog.querySelectorAll('button, [role="radio"], [role="menuitem"], [role="option"], div, label, span')
  );
  const textOf = (el) => (el.textContent || '').trim();
  const testIdOf = (el) => ((el.getAttribute && el.getAttribute('data-testid')) || '').toLowerCase();

  const offNodes = nodes.filter(
    (el) =>
      OFF_OPTION_RE.test(textOf(el)) ||
      testIdOf(el).includes('subtitle-option-off') ||
      testIdOf(el).includes('caption-option-off')
  );
  if (offNodes.length === 0) return null;

  const heading = nodes.find((el) => SUBTITLE_HEADING_RE.test(textOf(el)));
  if (heading && typeof heading.compareDocumentPosition === 'function') {
    const afterHeading = offNodes.filter((el) => heading.compareDocumentPosition(el) & FOLLOWING);
    return afterHeading[0] || null;
  }

  return offNodes.length === 1 ? offNodes[0] : offNodes[offNodes.length - 1];
}

/**
 * Finds the Close [X] button inside the Audio & Subtitles dialog/panel across all supported locales.
 * @param {HTMLElement|Document|object} dialog
 * @param {HTMLElement|object|null} [excludeBtn]
 * @returns {HTMLElement|null}
 */
export function findCloseDialogButton(dialog, excludeBtn = null) {
  if (!dialog) return null;

  if (typeof dialog.querySelector === 'function') {
    const closeSelectors = [
      '[data-testid*="close" i]',
      '[data-testid*="dismiss" i]',
      'button[aria-label*="Close" i]',
      'button[aria-label*="Đóng" i]',
      'button[aria-label*="Thoát" i]'
    ];
    for (const sel of closeSelectors) {
      try {
        const btn = dialog.querySelector(sel);
        if (btn && btn !== excludeBtn) return btn;
      } catch (_) {}
    }
  }

  if (typeof dialog.querySelectorAll !== 'function') return null;

  const nodes = Array.from(
    dialog.querySelectorAll('button, [role="button"], [role="radio"], [role="menuitem"], [role="option"], div, label, span')
  );

  // Match localized close aria-label/title across all supported languages
  for (const node of nodes) {
    if (node === excludeBtn) continue;
    const isBtn = node.tagName === 'BUTTON' || (node.getAttribute && node.getAttribute('role') === 'button');
    if (!isBtn) continue;
    const label = [
      node.getAttribute && node.getAttribute('aria-label'),
      node.getAttribute && node.getAttribute('title')
    ]
      .filter(Boolean)
      .join(' ');
    if (label && CLOSE_LABEL_RE.test(label)) {
      return node;
    }
  }

  const textOf = (el) => (el.textContent || '').trim();
  const heading = nodes.find((el) => SUBTITLE_HEADING_RE.test(textOf(el)));

  if (heading) {
    let panel = heading.parentElement;
    for (let depth = 0; depth < 5 && panel; depth++) {
      if (typeof panel.querySelectorAll === 'function') {
        const buttons = Array.from(panel.querySelectorAll('button, [role="button"]')).filter(
          (b) =>
            b !== excludeBtn &&
            textOf(b) === '' &&
            (typeof b.querySelector !== 'function' || b.querySelector('svg, path, img') !== null)
        );
        if (buttons.length > 0) {
          return buttons[0];
        }
      }
      panel = panel.parentElement;
    }

    const iconButtons = nodes.filter(
      (b) =>
        b !== excludeBtn &&
        (b.tagName === 'BUTTON' || (b.getAttribute && b.getAttribute('role') === 'button')) &&
        textOf(b) === '' &&
        typeof b.querySelector === 'function' &&
        b.querySelector('svg') !== null
    );
    if (iconButtons.length === 1) {
      return iconButtons[0];
    }
  }

  return null;
}

/**
 * Ensures no native HTML5 textTracks remain in 'showing' mode so native captions never overlap.
 * @param {HTMLVideoElement|object} video
 */
export function disableShowingTextTracks(video) {
  if (!video || !video.textTracks) return;
  for (let i = 0; i < video.textTracks.length; i++) {
    const track = video.textTracks[i];
    if (track && track.mode === 'showing') {
      try {
        track.mode = 'hidden';
      } catch (_) {}
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Briefly turns ON English subtitles (1-2s) so Max downloads the subtitle track
 * and our page-hook captures cues, then immediately switches Max's native subtitle
 * back OFF so only our custom overlay renders.
 */
export async function captureAndTurnOffSubtitles(
  video,
  container = typeof document !== 'undefined' ? document.body : null,
  {
    hasCapturedCues = () => false,
    minHoldMs = 1000,
    maxHoldMs = 2500,
    pollIntervalMs = 100,
    log = () => {}
  } = {}
) {
  if (!container) return false;

  const btn = findAudioSubtitleButton(container);
  if (!btn) {
    log('auto-capture: audio/subtitle button not found');
    return activateEnglishTextTrack(video);
  }

  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  if (docEl) docEl.classList.add('max-subtitles-silent-dialog');

  let captured = false;
  try {
    btn.click();

    let enOption = null;
    for (let i = 0; i < 25 && !enOption; i++) {
      await sleep(Math.min(100, pollIntervalMs));
      enOption = findEnglishOptionElement(container);
    }

    if (enOption) {
      enOption.click();
      log('auto-capture: enabled English subtitles briefly to hook full track');

      const startedAt = Date.now();
      await sleep(minHoldMs);
      while (!hasCapturedCues() && Date.now() - startedAt < maxHoldMs) {
        await sleep(pollIntervalMs);
      }
      captured = Boolean(hasCapturedCues());

      let offOption = findOffOptionElement(container);
      if (!offOption) {
        btn.click();
        for (let i = 0; i < 8 && !offOption; i++) {
          await sleep(Math.min(100, pollIntervalMs));
          offOption = findOffOptionElement(container);
        }
      }

      if (offOption) {
        offOption.click();
        log('auto-capture: switched native subtitles back to Off');
      }
    } else {
      log('auto-capture: English subtitle option not yet populated in menu');
    }

    disableShowingTextTracks(video);

    await sleep(Math.min(80, pollIntervalMs));
    const closeBtn = findCloseDialogButton(container, btn);
    if (closeBtn && typeof closeBtn.click === 'function') {
      closeBtn.click();
    } else if (findOffOptionElement(container) || !enOption) {
      btn.click();
    }

    if (typeof document !== 'undefined' && typeof KeyboardEvent !== 'undefined') {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    }
  } catch (err) {
    log('auto-capture: error', String(err));
  } finally {
    if (docEl) setTimeout(() => docEl.classList.remove('max-subtitles-silent-dialog'), 250);
  }

  return captured || activateEnglishTextTrack(video);
}

/**
 * Best-effort: make sure English cues are flowing.
 */
export async function ensureEnglishSubtitlesActive(
  video,
  container = typeof document !== 'undefined' ? document.body : null,
  { allowUi = true, log = () => {} } = {}
) {
  if (activateEnglishTextTrack(video)) return true;
  if (!allowUi || !container) return false;

  const btn = findAudioSubtitleButton(container);
  if (!btn) {
    log('auto-enable: audio/subtitle button not found');
    return false;
  }

  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  if (docEl) docEl.classList.add('max-subtitles-silent-dialog');

  try {
    btn.click();
    let option = null;
    for (let i = 0; i < 8 && !option; i++) {
      await sleep(100);
      option = findEnglishOptionElement(container);
    }
    if (option) {
      option.click();
      log('auto-enable: clicked English subtitle option');
    } else {
      log('auto-enable: English subtitle option not found/ambiguous; not clicking anything');
    }

    await sleep(100);
    const close = findCloseDialogButton(container, btn);
    if (close) close.click();
    else if (!option) btn.click();
  } catch (err) {
    log('auto-enable: error', String(err));
  } finally {
    if (docEl) setTimeout(() => docEl.classList.remove('max-subtitles-silent-dialog'), 300);
  }

  return activateEnglishTextTrack(video);
}
