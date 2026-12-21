import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateEnglishTextTrack,
  captureAndTurnOffSubtitles,
  disableShowingTextTracks,
  findAudioSubtitleButton,
  findCloseDialogButton,
  findEnglishOptionElement,
  findOffOptionElement,
  getMaxCueEndTime,
  isEnglishTrack,
  isVideoReadyForSubtitles,
  needsSubtitleHorizonRefresh,
  selectBestVideoElement
} from '../src/shared/auto-enabler.js';

function option(text, testId = null) {
  return { textContent: text, getAttribute: (n) => (n === 'data-testid' ? testId : null) };
}

test('isEnglishTrack - identifies English tracks by language code or localized label', () => {
  assert.equal(isEnglishTrack({ language: 'en', label: 'English' }), true);
  assert.equal(isEnglishTrack({ language: 'en-US', label: 'English [CC]' }), true);
  assert.equal(isEnglishTrack({ language: 'eng', label: 'English' }), true);
  assert.equal(isEnglishTrack({ language: '', label: 'English (Original)' }), true);
  assert.equal(isEnglishTrack({ language: '', label: 'Tiếng Anh' }), true);
  assert.equal(isEnglishTrack({ language: '', label: 'Inglés' }), true);
  assert.equal(isEnglishTrack({ language: '', label: '英語' }), true);

  assert.equal(isEnglishTrack({ language: 'es', label: 'Español' }), false);
  assert.equal(isEnglishTrack({ language: 'vi', label: 'Tiếng Việt' }), false);
  assert.equal(isEnglishTrack(null), false);
});

test('selectBestVideoElement - prefers visible playing feature video over hidden ad/preload video', () => {
  const hiddenAd = {
    isConnected: true,
    paused: true,
    readyState: 1,
    duration: 30,
    textTracks: [],
    getBoundingClientRect: () => ({ width: 0, height: 0 })
  };
  const mainVideo = {
    isConnected: true,
    paused: false,
    readyState: 4,
    duration: 3200,
    textTracks: [{ language: 'en' }],
    getBoundingClientRect: () => ({ width: 1280, height: 720 })
  };

  assert.equal(selectBestVideoElement([hiddenAd, mainVideo]), mainVideo);
  assert.equal(selectBestVideoElement([]), null);
});

test('activateEnglishTextTrack - moves disabled English track to HIDDEN', () => {
  const tracks = [
    { language: 'es', label: 'Spanish', mode: 'disabled' },
    { language: 'en', label: 'English [CC]', mode: 'disabled' }
  ];
  assert.equal(activateEnglishTextTrack({ textTracks: tracks }), true);
  assert.equal(tracks[1].mode, 'hidden');
  assert.equal(tracks[0].mode, 'disabled');
});

test('findAudioSubtitleButton - finds button across English, Vietnamese, Spanish, Japanese UIs', () => {
  const mkBtn = (aria) => ({
    tagName: 'BUTTON',
    textContent: '',
    getAttribute: (n) => (n === 'aria-label' ? aria : null)
  });

  for (const label of ['Audio and Subtitles', 'Âm thanh và phụ đề', 'Audio y subtítulos', '音声と字幕']) {
    const target = mkBtn(label);
    const other = mkBtn('Volume');
    const found = findAudioSubtitleButton({
      querySelector: () => null,
      querySelectorAll: () => [other, target]
    });
    assert.equal(found, target, `Should find button for "${label}"`);
  }
});

test('findEnglishOptionElement & findOffOptionElement - work across localized Max menus (VN, ES, DE, JA, AR)', () => {
  const FOLLOWING = 4;
  const cases = [
    ['Phụ đề', 'Tắt', 'Tiếng Anh'],
    ['Subtítulos', 'Desactivado', 'Inglés'],
    ['Untertitel', 'Aus', 'Englisch'],
    ['字幕', 'オフ', '英語'],
    ['الترجمة', 'إيقاف', 'الإنجليزية']
  ];

  for (const [headingTxt, offTxt, enTxt] of cases) {
    const audioEn = option(enTxt);
    const heading = option(headingTxt);
    const offOpt = option(offTxt);
    const subEn = option(enTxt);
    const order = [option('Audio'), audioEn, heading, offOpt, subEn];
    order.forEach((n, i) => {
      n.compareDocumentPosition = (other) => (order.indexOf(other) > i ? FOLLOWING : 2);
    });
    const dialog = { querySelectorAll: () => order };
    assert.equal(findEnglishOptionElement(dialog), subEn, `English failed for ${headingTxt}`);
    assert.equal(findOffOptionElement(dialog), offOpt, `Off failed for ${headingTxt}`);
  }
});

test('findEnglishOptionElement - refuses to guess when English appears twice with no heading', () => {
  const dialog = { querySelectorAll: () => [option('English'), option('English')] };
  assert.equal(findEnglishOptionElement(dialog), null);
});

test('disableShowingTextTracks - hides showing textTracks', () => {
  const tracks = [
    { language: 'en', label: 'English', mode: 'showing' },
    { language: 'es', label: 'Spanish', mode: 'disabled' }
  ];
  disableShowingTextTracks({ textTracks: tracks });
  assert.equal(tracks[0].mode, 'hidden');
  assert.equal(tracks[1].mode, 'disabled');
});

test('findCloseDialogButton - matches localized aria-label and icon-only close buttons', () => {
  const esClose = {
    tagName: 'BUTTON',
    textContent: '',
    getAttribute: (n) => (n === 'aria-label' ? 'Cerrar' : null)
  };
  assert.equal(
    findCloseDialogButton({ querySelector: () => null, querySelectorAll: () => [esClose] }),
    esClose
  );

  const svgIconCloseBtn = {
    tagName: 'BUTTON',
    textContent: '',
    getAttribute: () => null,
    querySelector: (sel) => (sel === 'svg' ? {} : null)
  };
  const subHeading = option('Phụ đề');
  const menuPanel = {
    contains: (el) => el === svgIconCloseBtn || el === subHeading,
    querySelectorAll: () => [svgIconCloseBtn]
  };
  subHeading.parentElement = menuPanel;

  assert.equal(
    findCloseDialogButton({
      querySelector: () => null,
      querySelectorAll: () => [svgIconCloseBtn, subHeading]
    }),
    svgIconCloseBtn
  );
});

test('captureAndTurnOffSubtitles - turns English ON briefly, captures cues, then turns OFF and closes menu', async () => {
  const clicks = [];
  let cuesCaptured = false;
  const btn = {
    tagName: 'BUTTON',
    getAttribute: (n) => (n === 'aria-label' ? 'Âm thanh và phụ đề' : null),
    click: () => clicks.push('menu-btn')
  };
  const offOpt = {
    textContent: 'Tắt',
    getAttribute: (n) => (n === 'data-testid' ? 'subtitle-option-off' : null),
    click: () => clicks.push('sub-off')
  };
  const enOpt = {
    textContent: 'Tiếng Anh',
    getAttribute: (n) => (n === 'data-testid' ? 'subtitle-option-en' : null),
    click: () => {
      clicks.push('sub-en');
      cuesCaptured = true;
    }
  };
  const closeBtn = {
    tagName: 'BUTTON',
    getAttribute: (n) => (n === 'aria-label' ? 'Đóng' : null),
    click: () => clicks.push('close-btn')
  };

  const mockContainer = {
    querySelector: (sel) => {
      if (sel.includes('phụ đề')) return btn;
      if (sel.includes('Close') || sel.includes('Đóng')) return closeBtn;
      return null;
    },
    querySelectorAll: () => [offOpt, enOpt]
  };
  const mockVideo = {
    textTracks: [{ language: 'en', label: 'English', mode: 'showing' }]
  };

  const result = await captureAndTurnOffSubtitles(mockVideo, mockContainer, {
    hasCapturedCues: () => cuesCaptured,
    minHoldMs: 40,
    maxHoldMs: 250,
    pollIntervalMs: 20
  });

  assert.equal(result, true);
  assert.deepEqual(clicks, ['menu-btn', 'sub-en', 'sub-off', 'close-btn']);
  assert.equal(mockVideo.textTracks[0].mode, 'hidden');
});

test('isVideoReadyForSubtitles & horizon refresh helpers', () => {
  assert.equal(isVideoReadyForSubtitles(null), false);
  assert.equal(isVideoReadyForSubtitles({ readyState: 1, currentTime: 0, textTracks: [] }), false);
  assert.equal(isVideoReadyForSubtitles({ readyState: 3, currentTime: 1.8, textTracks: [] }), true);

  const cues = [
    { startTime: 0, endTime: 10, text: 'Intro' },
    { startTime: 500, endTime: 600, text: 'Mid' }
  ];
  assert.equal(getMaxCueEndTime(cues), 600);
  assert.equal(needsSubtitleHorizonRefresh(cues, 200, 1200, 20), false);
  assert.equal(needsSubtitleHorizonRefresh(cues, 585, 1200, 20), true);
  assert.equal(needsSubtitleHorizonRefresh(cues, 1180, 1200, 20), false);
});
