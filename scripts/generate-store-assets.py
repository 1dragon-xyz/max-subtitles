#!/usr/bin/env python3
"""
Deterministic Headless-Chrome Asset Pipeline for Max Subtitles (v1.1.0).
Generates:
  - Full-bleed extension icons: icons/icon{16,32,48,128}.png (from assets/brand/mark.svg)
  - Padded CWS Store Icon: store-assets/store-icon-128.png (96x96 centered + 16px transparent pad)
  - 3 Raw full-bleed CWS Screenshots (1280x800 flat RGB, real overlay.css + real popup.html):
      store-assets/screenshot1-player.png
      store-assets/screenshot2-popup.png
      store-assets/screenshot3-multilang.png
  - 4 Art-directed marketing PNGs (2x capture -> Lanczos downscale, flat RGB):
      store-assets/small-promo-440x280.png
      store-assets/marquee-promo-1400x560.png
      store-assets/github-social-1280x640.png
      store-assets/og-image-1200x630.png
"""

import http.server
import os
import shutil
import socketserver
import subprocess
import tempfile
import threading
from PIL import Image

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS_DIR = os.path.join(ROOT_DIR, 'icons')
STORE_DIR = os.path.join(ROOT_DIR, 'store-assets')
CHROME_BIN = shutil.which('google-chrome') or shutil.which('chromium') or '/usr/bin/google-chrome'

os.makedirs(ICONS_DIR, exist_ok=True)
os.makedirs(STORE_DIR, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def log_message(self, format, *args):
        pass


def start_local_server():
    httpd = socketserver.TCPServer(('127.0.0.1', 0), QuietHandler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def capture_html(url, out_png, width, height, dpr=2, transparent=False):
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
        raw_path = tmp.name

    cmd = [
        CHROME_BIN,
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--hide-scrollbars',
        '--run-all-compositor-stages-before-draw',
        '--virtual-time-budget=2500',
        f'--window-size={width},{height}',
        f'--force-device-scale-factor={dpr}',
        f'--screenshot={raw_path}',
    ]
    if transparent:
        cmd.append('--default-background-color=00000000')
    cmd.append(url)

    try:
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        img = Image.open(raw_path)
        if transparent:
            img = img.convert('RGBA')
        else:
            img = img.convert('RGB')
        if img.size != (width, height):
            img = img.resize((width, height), Image.Resampling.LANCZOS)
        img.save(out_png, 'PNG', optimize=True)
    finally:
        if os.path.exists(raw_path):
            os.remove(raw_path)


def build_icons(base_url, tmp_dir):
    with open(os.path.join(ROOT_DIR, 'assets', 'brand', 'mark.svg'), 'r', encoding='utf-8') as f:
        svg_markup = f.read()

    icon_html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;width:256px;height:256px;background:transparent;overflow:hidden;}}
svg{{display:block;width:256px;height:256px;}}
</style></head><body>{svg_markup}</body></html>"""

    rel_name = os.path.relpath(os.path.join(tmp_dir, 'icon-render.html'), ROOT_DIR)
    with open(os.path.join(ROOT_DIR, rel_name), 'w', encoding='utf-8') as f:
        f.write(icon_html)

    master_png = os.path.join(tmp_dir, 'master-512.png')
    capture_html(f'{base_url}/{rel_name}', master_png, 256, 256, dpr=2, transparent=True)
    master = Image.open(master_png).convert('RGBA')

    # Full-bleed extension toolbar icons (16, 32, 48)
    for sz in (16, 32, 48):
        out = os.path.join(ICONS_DIR, f'icon{sz}.png')
        master.resize((sz, sz), Image.Resampling.LANCZOS).save(out, 'PNG', optimize=True)
        print(f'Generated: {out}')

    # Padded 128x128 icon per Chrome Extension / CWS spec (96x96 centered mark + 16px transparent pad)
    store_canvas = Image.new('RGBA', (128, 128), (0, 0, 0, 0))
    mark_96 = master.resize((96, 96), Image.Resampling.LANCZOS)
    store_canvas.paste(mark_96, (16, 16), mark_96)

    icon128_path = os.path.join(ICONS_DIR, 'icon128.png')
    store_canvas.save(icon128_path, 'PNG', optimize=True)
    print(f'Generated: {icon128_path}')

    store_icon_path = os.path.join(STORE_DIR, 'store-icon-128.png')
    store_canvas.save(store_icon_path, 'PNG', optimize=True)
    print(f'Generated: {store_icon_path}')


def write_stage_html(tmp_dir, filename, html):
    abs_path = os.path.join(tmp_dir, filename)
    with open(abs_path, 'w', encoding='utf-8') as f:
        f.write(html)
    return os.path.relpath(abs_path, ROOT_DIR)


def make_raw_player_html(scene_rel, primary_sub, secondary_sub=None, primary_dir='auto',
                         time_cur='24:18', time_rem='-29:44', progress_pct=44,
                         popup_query=None, overlay_bottom='9.5%', font_size='30px'):
    """100% raw full-bleed 1280x800 live cinema player using real src/content/overlay.css and real src/popup/popup.html."""
    secondary_block = (
        f'<div class="max-sub-group max-sub-secondary" dir="auto">'
        f'<span class="max-sub-line max-sub-line--secondary">{secondary_sub}</span></div>'
        if secondary_sub else ''
    )

    popup_layer = ''
    if popup_query:
        popup_layer = f"""
        <div class="ext-popover-shell">
          <iframe src="/src/popup/popup.html?{popup_query}" class="ext-popover-frame" scrolling="no"></iframe>
        </div>"""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="/src/content/overlay.css">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    html, body {{
      width: 1280px;
      height: 800px;
      overflow: hidden;
      background: #05070b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans CJK JP", "Noto Sans CJK SC", "Noto Sans CJK KR", "Noto Sans Arabic", "Noto Looped Thai", sans-serif;
    }}
    .player-root {{
      position: relative;
      width: 1280px;
      height: 800px;
      overflow: hidden;
      background: #05070b;
    }}
    .player-video {{
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      filter: contrast(1.03) brightness(0.95);
    }}
    .player-scrim-bottom {{
      position: absolute;
      left: 0; right: 0; bottom: 0;
      height: 180px;
      background: linear-gradient(to top, rgba(4, 6, 10, 0.82) 0%, rgba(4, 6, 10, 0.32) 55%, transparent 100%);
      pointer-events: none;
    }}
    .player-controls {{
      position: absolute;
      left: 34px; right: 34px; bottom: 20px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      z-index: 20;
    }}
    .scrubber-rail {{
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
      position: relative;
    }}
    .scrubber-fill {{
      width: {progress_pct}%;
      height: 100%;
      border-radius: 999px;
      background: #f4f6fb;
      position: relative;
    }}
    .scrubber-fill::after {{
      content: "";
      position: absolute;
      right: -5px;
      top: 50%;
      transform: translateY(-50%);
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #ffffff;
    }}
    .controls-bar {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      color: rgba(244, 246, 251, 0.88);
      font-size: 13px;
      font-variant-numeric: tabular-nums;
    }}
    .controls-left, .controls-right {{
      display: flex;
      align-items: center;
      gap: 18px;
    }}
    .ctrl-svg {{
      width: 18px;
      height: 18px;
      display: block;
      fill: currentColor;
      opacity: 0.9;
    }}
    #max-subtitles-overlay {{
      --max-sub-bottom: {overlay_bottom};
      --max-sub-bg: rgba(8, 10, 15, 0.82);
      font-size: {font_size};
      max-width: { '820px' if popup_query else '86%' };
      left: { '445px' if popup_query else '50%' };
    }}
    .ext-popover-shell {{
      position: absolute;
      top: 22px;
      right: 26px;
      width: 344px;
      height: 576px;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72);
      z-index: 2147483647;
      background: #0b0d12;
    }}
    .ext-popover-frame {{
      width: 344px;
      height: 576px;
      border: 0;
      display: block;
    }}
  </style>
</head>
<body>
  <div class="player-root">
    <img class="player-video" src="/{scene_rel}" alt="">
    <div class="player-scrim-bottom"></div>

    <div id="max-subtitles-overlay" class="notranslate" translate="no">
      <div class="max-sub-group max-sub-primary" dir="{primary_dir}">
        <span class="max-sub-line">{primary_sub}</span>
      </div>
      {secondary_block}
    </div>

    <div class="player-controls">
      <div class="scrubber-rail"><div class="scrubber-fill"></div></div>
      <div class="controls-bar">
        <div class="controls-left">
          <svg class="ctrl-svg" viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
          <svg class="ctrl-svg" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>
          <span>{time_cur}</span>
        </div>
        <div class="controls-right">
          <span>{time_rem}</span>
          <svg class="ctrl-svg" viewBox="0 0 24 24"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
        </div>
      </div>
    </div>

    {popup_layer}
  </div>
</body>
</html>"""


def make_small_promo_html(mark_svg):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    html, body {{
      width: 440px; height: 280px; overflow: hidden;
      background: #0b0d12; color: #f4f6fb;
      font-family: "Noto Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }}
    .card {{
      position: relative; width: 440px; height: 280px; overflow: hidden;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: 24px 26px 22px;
    }}
    .bg-photo {{
      position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
      opacity: 0.34; filter: saturate(0.85) contrast(1.08);
    }}
    .bg-veil {{
      position: absolute; inset: 0;
      background: linear-gradient(155deg, rgba(11, 13, 18, 0.94) 10%, rgba(11, 13, 18, 0.72) 55%, rgba(11, 13, 18, 0.95) 100%);
    }}
    .top {{
      position: relative; z-index: 2; display: flex; align-items: center; gap: 14px;
    }}
    .mark {{ width: 48px; height: 48px; flex-shrink: 0; }}
    .mark svg {{ width: 48px; height: 48px; display: block; }}
    .title-wrap {{ display: flex; flex-direction: column; gap: 3px; }}
    h1 {{
      font-size: 27px; font-weight: 700; letter-spacing: -0.025em; line-height: 1.1; color: #f4f6fb;
    }}
    .sub {{ font-size: 13.5px; color: #a5b4fc; font-weight: 500; }}
    .specimen {{
      position: relative; z-index: 2;
      display: flex; flex-direction: column; align-items: flex-start; gap: 5px;
      margin-top: 6px;
    }}
    .bar-primary {{
      background: rgba(8, 10, 15, 0.92); color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.14);
      padding: 6px 12px; border-radius: 6px;
      font-size: 15px; font-weight: 650; line-height: 1.3;
    }}
    .bar-secondary {{
      background: rgba(8, 10, 15, 0.84); color: #cbd5e1;
      border: 1px solid rgba(255, 255, 255, 0.08);
      padding: 4px 10px; border-radius: 5px;
      font-size: 12.5px; font-weight: 500; line-height: 1.3;
    }}
    .foot {{
      position: relative; z-index: 2;
      font-size: 12px; color: #9ca6bc; font-weight: 500;
      letter-spacing: 0.01em;
    }}
  </style>
</head>
<body>
  <div class="card">
    <img class="bg-photo" src="/assets/cinema/scene-noir.jpg" alt="">
    <div class="bg-veil"></div>
    <div class="top">
      <div class="mark">{mark_svg}</div>
      <div class="title-wrap">
        <h1>Max Subtitles</h1>
        <div class="sub">16 languages · Dual &amp; live</div>
      </div>
    </div>
    <div class="specimen">
      <div class="bar-primary">Chúng ta chỉ có một cơ hội.</div>
      <div class="bar-secondary">We have one chance to get this right.</div>
    </div>
    <div class="foot">For HBO Max &amp; Max.com · Free · Zero login</div>
  </div>
</body>
</html>"""


def make_persuade_banner_html(mark_svg, width, height, badge_line, headline_size, safe_pad_x, safe_pad_y):
    popup_scale = 0.88 if width >= 1350 else 0.82
    popup_right = 28 if width >= 1350 else 22
    popup_top = 42 if height >= 600 else 30
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    html, body {{
      width: {width}px; height: {height}px; overflow: hidden;
      background: #0b0d12; color: #f4f6fb;
      font-family: "Noto Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }}
    .canvas {{
      position: relative; width: {width}px; height: {height}px; overflow: hidden;
      display: grid; grid-template-columns: 44% 56%;
    }}
    .left {{
      position: relative; z-index: 3;
      padding: {safe_pad_y}px 28px {safe_pad_y}px {safe_pad_x}px;
      display: flex; flex-direction: column; justify-content: center; gap: 22px;
      background: linear-gradient(90deg, #0b0d12 78%, rgba(11, 13, 18, 0.94) 94%, transparent 100%);
    }}
    .brand-row {{ display: flex; align-items: center; gap: 16px; }}
    .mark {{ width: 58px; height: 58px; flex-shrink: 0; }}
    .mark svg {{ width: 58px; height: 58px; display: block; }}
    h1 {{
      font-size: {headline_size}px; font-weight: 700; letter-spacing: -0.03em; line-height: 1.06; color: #f4f6fb;
    }}
    .lead {{
      font-size: 21px; line-height: 1.42; color: #c7d0e2; font-weight: 450; max-width: 440px;
    }}
    .meta-strip {{
      display: flex; flex-wrap: wrap; gap: 18px;
      padding-top: 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
      font-size: 14px; font-weight: 500; color: #a5b4fc;
    }}
    .right {{
      position: relative; overflow: hidden;
      border-left: 1px solid rgba(255, 255, 255, 0.08);
    }}
    .cinema-bg {{
      position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
      filter: brightness(0.88) contrast(1.06);
    }}
    .cinema-fade {{
      position: absolute; inset: 0;
      background:
        linear-gradient(90deg, #0b0d12 0%, rgba(11, 13, 18, 0.25) 18%, transparent 40%),
        linear-gradient(to top, rgba(7, 9, 14, 0.85) 0%, transparent 45%);
    }}
    .sub-specimen {{
      position: absolute; left: 26px; bottom: 34px; z-index: 3;
      max-width: calc(100% - 348px);
      display: flex; flex-direction: column; align-items: flex-start; gap: 6px;
    }}
    .sub-l1 {{
      background: rgba(8, 10, 15, 0.9); color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.12);
      padding: 6px 13px; border-radius: 6px;
      font-size: 18px; font-weight: 650; line-height: 1.35;
    }}
    .sub-l2 {{
      background: rgba(8, 10, 15, 0.84); color: #cbd5e1;
      padding: 4px 11px; border-radius: 5px;
      font-size: 14px; font-weight: 500; line-height: 1.35;
    }}
    .console-bleed {{
      position: absolute;
      top: {popup_top}px;
      right: {popup_right}px;
      width: 344px;
      height: 576px;
      transform: scale({popup_scale});
      transform-origin: top right;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.78);
      z-index: 4;
      background: #0b0d12;
    }}
    .console-bleed iframe {{
      width: 344px; height: 576px; border: 0; display: block;
    }}
  </style>
</head>
<body>
  <div class="canvas">
    <div class="left">
      <div class="brand-row">
        <div class="mark">{mark_svg}</div>
        <h1>Max Subtitles</h1>
      </div>
      <p class="lead">Clean translated &amp; dual subtitles in 16 languages for HBO Max and Max.com.</p>
      <div class="meta-strip">
        <span>{badge_line}</span>
      </div>
    </div>
    <div class="right">
      <img class="cinema-bg" src="/assets/cinema/scene-amber.jpg" alt="">
      <div class="cinema-fade"></div>
      <div class="sub-specimen">
        <div class="sub-l1">Chúng ta chỉ có một cơ hội.</div>
        <div class="sub-l2">We have one chance to get this right.</div>
      </div>
      <div class="console-bleed">
        <iframe src="/src/popup/popup.html?lang=vi&mode=dual" scrolling="no"></iframe>
      </div>
    </div>
  </div>
</body>
</html>"""


def main():
    if not CHROME_BIN or not os.path.exists(CHROME_BIN):
        raise RuntimeError('Google Chrome binary not found for deterministic asset rendering.')

    with open(os.path.join(ROOT_DIR, 'assets', 'brand', 'mark.svg'), 'r', encoding='utf-8') as f:
        mark_svg = f.read()

    httpd, port = start_local_server()
    base_url = f'http://127.0.0.1:{port}'
    tmp_dir = tempfile.mkdtemp(prefix='.asset-stage-', dir=ROOT_DIR)

    try:
        # 1. Master SVG -> Icons (16, 32, 48, 128) + Padded CWS Store Icon (128x128 w/ 16px pad)
        build_icons(base_url, tmp_dir)

        # 2. Raw full-bleed CWS Screenshots (1280x800, 24-bit RGB, zero marketing overlays)
        s1_rel = write_stage_html(
            tmp_dir,
            's1.html',
            make_raw_player_html(
                scene_rel='assets/cinema/scene-noir.jpg',
                primary_sub='Chúng ta chỉ có một cơ hội để làm đúng.',
                secondary_sub='We have one chance to get this right.',
                time_cur='24:18',
                time_rem='-29:44',
                progress_pct=45
            )
        )
        capture_html(f'{base_url}/{s1_rel}', os.path.join(STORE_DIR, 'screenshot1-player.png'), 1280, 800, dpr=2)
        print('Generated: store-assets/screenshot1-player.png')

        s2_rel = write_stage_html(
            tmp_dir,
            's2.html',
            make_raw_player_html(
                scene_rel='assets/cinema/scene-amber.jpg',
                primary_sub='Solo tenemos una oportunidad de hacerlo bien.',
                secondary_sub='We have one chance to get this right.',
                time_cur='38:05',
                time_rem='-14:12',
                progress_pct=72,
                font_size='26px',
                popup_query='lang=es&mode=dual&size=24&opacity=0.8&offset=8'
            )
        )
        capture_html(f'{base_url}/{s2_rel}', os.path.join(STORE_DIR, 'screenshot2-popup.png'), 1280, 800, dpr=2)
        print('Generated: store-assets/screenshot2-popup.png')

        s3_rel = write_stage_html(
            tmp_dir,
            's3.html',
            make_raw_player_html(
                scene_rel='assets/cinema/scene-noir.jpg',
                primary_sub='正しくやり遂げるチャンスは一度きりだ。',
                secondary_sub='We have one chance to get this right.',
                time_cur='11:42',
                time_rem='-41:10',
                progress_pct=22,
                font_size='28px',
                popup_query='lang=ja&mode=dual&size=28&opacity=0.8&offset=14',
                overlay_bottom='14%'
            )
        )
        capture_html(f'{base_url}/{s3_rel}', os.path.join(STORE_DIR, 'screenshot3-multilang.png'), 1280, 800, dpr=2)
        print('Generated: store-assets/screenshot3-multilang.png')

        # 3. Art-directed marketing PNGs
        sp_rel = write_stage_html(tmp_dir, 'small-promo.html', make_small_promo_html(mark_svg))
        capture_html(f'{base_url}/{sp_rel}', os.path.join(STORE_DIR, 'small-promo-440x280.png'), 440, 280, dpr=2)
        print('Generated: store-assets/small-promo-440x280.png')

        mp_rel = write_stage_html(
            tmp_dir,
            'marquee.html',
            make_persuade_banner_html(
                mark_svg, 1400, 560,
                'Free · Zero login · Instant on replay · MIT Open Source',
                headline_size=48, safe_pad_x=72, safe_pad_y=48
            )
        )
        capture_html(f'{base_url}/{mp_rel}', os.path.join(STORE_DIR, 'marquee-promo-1400x560.png'), 1400, 560, dpr=2)
        print('Generated: store-assets/marquee-promo-1400x560.png')

        gh_rel = write_stage_html(
            tmp_dir,
            'github-social.html',
            make_persuade_banner_html(
                mark_svg, 1280, 640,
                '16 languages · Dual mode · Chrome MV3 · MIT',
                headline_size=44, safe_pad_x=64, safe_pad_y=56
            )
        )
        capture_html(f'{base_url}/{gh_rel}', os.path.join(STORE_DIR, 'github-social-1280x640.png'), 1280, 640, dpr=2)
        print('Generated: store-assets/github-social-1280x640.png')

        og_rel = write_stage_html(
            tmp_dir,
            'og-image.html',
            make_persuade_banner_html(
                mark_svg, 1200, 630,
                '16 languages · Dual & live · Zero login',
                headline_size=42, safe_pad_x=68, safe_pad_y=58
            )
        )
        capture_html(f'{base_url}/{og_rel}', os.path.join(STORE_DIR, 'og-image-1200x630.png'), 1200, 630, dpr=2)
        print('Generated: store-assets/og-image-1200x630.png')

    finally:
        httpd.shutdown()
        shutil.rmtree(tmp_dir, ignore_errors=True)

    print('All Max Subtitles v1.1.0 icons & store assets generated cleanly!')


if __name__ == '__main__':
    main()
