#!/usr/bin/env python3
"""Tier-1 Portable Zero-Dependency Release Quality Gate (Python 3 stdlib only).

Runs identically locally and inside public/private GitHub Actions runners (< 3s)
across studio archetypes: chrome-ext | linux-desktop | web-app.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
import zipfile
import zlib
from pathlib import Path
from typing import Any

SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("openai_key", re.compile(r"\bsk-(?:live|proj|test)-[A-Za-z0-9_-]{12,}\b")),
    ("github_token", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b")),
    ("github_pat", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("aws_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("gcp_key", re.compile(r"\bAIza[0-9A-Za-z_-]{20,}\b")),
    ("private_key", re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----")),
)
PLACEHOLDER_RE = re.compile(r"(?i)(?:placeholder|example|dummy|redacted|fake|xxx+)")

REMOTE_CODE_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("eval_call", re.compile(r"(?<![A-Za-z0-9_$.])eval\s*\(")),
    ("new_function", re.compile(r"\bnew\s+Function\s*\(")),
    ("remote_script_tag", re.compile(r"""<script[^>]+src\s*=\s*["']https?://""", re.I)),
)

BANNED_ZIP_MARKERS = (
    "e2e-credentials",
    "cws-api-v2",
    ".env",
    ".dev.vars",
    "credentials.json",
    ".DS_Store",
    "store-assets/",
    "assets/cinema/",
    "tests/",
    ".pop-res/",
    "stitch-output/",
)

BANNED_TRACKED_RE = re.compile(
    r"(?:^|/)\.env(?:$|\.(?!example$|sample$|template$))|"
    r"(?:^|/)\.dev\.vars(?:$|\.)|"
    r"(?:^|/)(?:\.pop-res|\.gemini|stitch-output)(?:/|$)|"
    r"(?:^|/)credentials\.json$"
)

TEXT_EXTS = frozenset({".js", ".mjs", ".cjs", ".ts", ".tsx", ".json", ".html", ".css", ".md", ".txt", ".py", ".sh"})
SEMVER_RE = re.compile(r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_png_info(path: Path) -> dict[str, Any]:
    """Read PNG width, height, color_type, and (for 128x128 RGBA) non-transparent bounds via stdlib only."""
    data = path.read_bytes()
    if len(data) < 33 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Not a valid PNG signature")
    chunk_len, chunk_type = struct.unpack(">I4s", data[8:16])
    if chunk_type != b"IHDR" or chunk_len != 13:
        raise ValueError("Missing IHDR chunk")
    width, height, bit_depth, color_type, comp, filt, interlace = struct.unpack(">IIBBBBB", data[16:29])
    info: dict[str, Any] = {
        "width": width,
        "height": height,
        "bit_depth": bit_depth,
        "color_type": color_type,
        "has_alpha": color_type in (4, 6),
        "interlace": interlace,
    }
    if width == 128 and height == 128 and color_type == 6 and bit_depth == 8 and interlace == 0:
        idat_parts: list[bytes] = []
        pos = 8
        while pos + 8 <= len(data):
            clen, ctype = struct.unpack(">I4s", data[pos : pos + 8])
            cstart = pos + 8
            cend = cstart + clen
            if ctype == b"IDAT":
                idat_parts.append(data[cstart:cend])
            elif ctype == b"IEND":
                break
            pos = cend + 4
        raw = zlib.decompress(b"".join(idat_parts))
        bpp = 4
        stride = width * bpp
        prev = bytearray(stride)
        min_x, min_y, max_x, max_y = width, height, -1, -1
        idx = 0
        for y in range(height):
            ftype = raw[idx]
            idx += 1
            row = bytearray(raw[idx : idx + stride])
            idx += stride
            if ftype == 1:  # Sub
                for i in range(bpp, stride):
                    row[i] = (row[i] + row[i - bpp]) & 0xFF
            elif ftype == 2:  # Up
                for i in range(stride):
                    row[i] = (row[i] + prev[i]) & 0xFF
            elif ftype == 3:  # Average
                for i in range(stride):
                    left = row[i - bpp] if i >= bpp else 0
                    row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
            elif ftype == 4:  # Paeth
                for i in range(stride):
                    a = row[i - bpp] if i >= bpp else 0
                    b = prev[i]
                    c = prev[i - bpp] if i >= bpp else 0
                    p = a + b - c
                    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                    pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                    row[i] = (row[i] + pr) & 0xFF
            for x in range(width):
                alpha = row[x * 4 + 3]
                if alpha > 16:
                    if x < min_x:
                        min_x = x
                    if x > max_x:
                        max_x = x
                    if y < min_y:
                        min_y = y
                    if y > max_y:
                        max_y = y
            prev = row
        if max_x >= min_x and max_y >= min_y:
            info["opaque_bounds"] = (min_x, min_y, max_x, max_y)
            info["min_pad_px"] = min(min_x, min_y, width - 1 - max_x, height - 1 - max_y)
        else:
            info["opaque_bounds"] = None
            info["min_pad_px"] = 0
    return info


def extract_banned_phrases(design_md: Path) -> list[str]:
    """Parse quoted/backticked banned phrases from DESIGN.md Layer 2."""
    if not design_md.is_file():
        return []
    txt = design_md.read_text(encoding="utf-8", errors="replace")
    phrases: list[str] = []
    for ln in txt.splitlines():
        if re.search(r"(?i)banned\s+phrases", ln):
            rhs = ln.split(":", 1)[1] if ":" in ln else ln
            for tok in re.findall(r'"([^"]{3,80})"|`([^`]{3,80})`', rhs):
                p = (tok[0] or tok[1]).strip()
                if p and p.lower() not in ("none", "n/a") and not p.startswith("{"):
                    phrases.append(p)
    return sorted(set(phrases))


def detect_archetype(repo: Path) -> str:
    if (repo / "manifest.json").is_file():
        return "chrome-ext"
    if (repo / "pyproject.toml").is_file() or (repo / "install.sh").is_file():
        return "linux-desktop"
    return "web-app"


def run_gate(
    repo: Path,
    *,
    archetype: str | None = None,
    tag: str | None = None,
    zip_path: Path | None = None,
) -> dict[str, Any]:
    repo = repo.resolve()
    arch = archetype or detect_archetype(repo)
    failures: list[str] = []
    warnings: list[str] = []
    checks: dict[str, Any] = {"archetype": arch, "repo": str(repo)}

    # 1. Required docs
    required_docs = ["DESIGN.md", "LICENSE", "README.md"]
    if arch == "chrome-ext":
        required_docs.extend(["PRIVACY.md", "CHROMEWEBSTORE.md"])
    for doc in required_docs:
        if not (repo / doc).is_file():
            failures.append(f"MISSING_DOC:{doc}")

    # 2. Tracked forbidden files (git ls-files when inside a git repo)
    if (repo / ".git").exists():
        res = subprocess.run(["git", "-C", str(repo), "ls-files"], capture_output=True, text=True, check=False)
        if res.returncode == 0:
            for rel in res.stdout.splitlines():
                if BANNED_TRACKED_RE.search(rel):
                    failures.append(f"FORBIDDEN_TRACKED_FILE:{rel}")

    # 3. Version & tag parity
    version = ""
    pkg_json_path = repo / "package.json"
    pkg_data: dict[str, Any] = {}
    if pkg_json_path.is_file():
        try:
            pkg_data = json.loads(pkg_json_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            failures.append("INVALID_JSON:package.json")

    if arch == "chrome-ext":
        manifest_path = repo / "manifest.json"
        if not manifest_path.is_file():
            failures.append("MISSING_MANIFEST:manifest.json")
            manifest: dict[str, Any] = {}
        else:
            try:
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                failures.append("INVALID_JSON:manifest.json")
                manifest = {}
        version = str(manifest.get("version") or "")
        if not SEMVER_RE.fullmatch(version):
            failures.append(f"INVALID_MANIFEST_VERSION:{version}")
        pkg_ver = str(pkg_data.get("version") or "")
        if pkg_data and pkg_ver != version:
            failures.append(f"VERSION_MISMATCH:manifest={version}!=package.json={pkg_ver}")

        # Least-privilege permissions
        all_perms = list(manifest.get("permissions") or []) + list(manifest.get("host_permissions") or [])
        for p in all_perms:
            if str(p) in ("<all_urls>", "http://*/*", "https://*/*"):
                failures.append(f"OVERBROAD_PERMISSION:{p}")

        # _locales validation & CWS title/description length ceilings
        locales_dir = repo / "_locales"
        default_locale = str(manifest.get("default_locale") or "")
        if default_locale:
            if not locales_dir.is_dir():
                failures.append("MISSING_DIR:_locales")
            else:
                def_msg_path = locales_dir / default_locale / "messages.json"
                if not def_msg_path.is_file():
                    failures.append(f"MISSING_LOCALE:{default_locale}")
                    def_keys: set[str] = set()
                else:
                    def_msgs = json.loads(def_msg_path.read_text(encoding="utf-8"))
                    def_keys = set(def_msgs.keys())
                    manifest_raw = manifest_path.read_text(encoding="utf-8")
                    for mkey in sorted(set(re.findall(r"__MSG_([A-Za-z0-9_@]+)__", manifest_raw))):
                        if mkey not in def_keys:
                            failures.append(f"UNRESOLVED_MANIFEST_MSG:{mkey}")
                locale_count = 0
                for loc_dir in sorted(locales_dir.iterdir()):
                    if not loc_dir.is_dir():
                        continue
                    mp = loc_dir / "messages.json"
                    if not mp.is_file():
                        failures.append(f"MISSING_LOCALE_FILE:{loc_dir.name}/messages.json")
                        continue
                    locale_count += 1
                    try:
                        msgs = json.loads(mp.read_text(encoding="utf-8"))
                    except json.JSONDecodeError:
                        failures.append(f"INVALID_LOCALE_JSON:{loc_dir.name}")
                        continue
                    if def_keys and set(msgs.keys()) != def_keys:
                        missing_k = sorted(def_keys - set(msgs.keys()))
                        extra_k = sorted(set(msgs.keys()) - def_keys)
                        failures.append(f"LOCALE_KEY_PARITY:{loc_dir.name}:missing={missing_k}:extra={extra_k}")
                    ext_name = str((msgs.get("extName") or {}).get("message") or "")
                    ext_desc = str((msgs.get("extDescription") or {}).get("message") or "")
                    if len(ext_name) > 45:
                        failures.append(f"CWS_NAME_GT_45:{loc_dir.name}:{len(ext_name)}")
                    if len(ext_desc) > 132:
                        failures.append(f"CWS_DESC_GT_132:{loc_dir.name}:{len(ext_desc)}")
                checks["locales_checked"] = locale_count

        # Pure-stdlib PNG icon & store-asset verification
        for sz in (16, 32, 48, 128):
            ip = repo / "icons" / f"icon{sz}.png"
            if not ip.is_file():
                failures.append(f"MISSING_ICON:icons/icon{sz}.png")
            else:
                try:
                    pi = parse_png_info(ip)
                    if (pi["width"], pi["height"]) != (sz, sz):
                        failures.append(f"ICON_DIM_MISMATCH:icon{sz}.png={pi['width']}x{pi['height']}")
                    if sz == 128 and pi.get("min_pad_px", 0) < 14:
                        failures.append(f"ICON128_PADDING_LT_14PX:got={pi.get('min_pad_px', 0)}")
                except Exception as exc:
                    failures.append(f"INVALID_PNG:icons/icon{sz}.png:{exc}")

        store_dir = repo / "store-assets"
        if store_dir.is_dir():
            asset_specs: list[tuple[str, int, int, bool, int]] = [
                ("small-promo-440x280.png", 440, 280, False, 0),
                ("marquee-promo-1400x560.png", 1400, 560, False, 0),
                ("github-social-1280x640.png", 1280, 640, False, 0),
                ("og-image-1200x630.png", 1200, 630, False, 0),
                ("store-icon-128.png", 128, 128, True, 14),
            ]
            for fn, ew, eh, want_alpha, min_pad in asset_specs:
                ap = store_dir / fn
                if ap.is_file():
                    pi = parse_png_info(ap)
                    if (pi["width"], pi["height"]) != (ew, eh):
                        failures.append(f"ASSET_DIM_MISMATCH:{fn}={pi['width']}x{pi['height']}!=expected({ew}x{eh})")
                    if want_alpha and not pi["has_alpha"]:
                        failures.append(f"ASSET_ALPHA_REQUIRED:{fn}")
                    if (not want_alpha) and pi["has_alpha"]:
                        failures.append(f"ASSET_ALPHA_FORBIDDEN:{fn}")
                    if min_pad and pi.get("min_pad_px", 0) < min_pad:
                        failures.append(f"ASSET_PADDING_LT_{min_pad}PX:{fn}:got={pi.get('min_pad_px', 0)}")
            for sp in sorted(store_dir.glob("screenshot*.png")):
                pi = parse_png_info(sp)
                if (pi["width"], pi["height"]) not in ((1280, 800), (640, 400)):
                    failures.append(f"SCREENSHOT_DIM_MISMATCH:{sp.name}={pi['width']}x{pi['height']}")
                if pi["has_alpha"]:
                    failures.append(f"SCREENSHOT_ALPHA_FORBIDDEN:{sp.name}")

        # Reproducible .zip inspection
        target_zip = zip_path
        if target_zip is None and version:
            cands = sorted((repo / "dist").glob(f"*-v{version}.zip")) if (repo / "dist").is_dir() else []
            if cands:
                target_zip = cands[0]
        if target_zip is not None:
            if not target_zip.is_file():
                failures.append(f"MISSING_ZIP:{target_zip}")
            else:
                checks["zip_path"] = str(target_zip)
                checks["zip_sha256"] = sha256_file(target_zip)
                with zipfile.ZipFile(target_zip, "r") as zf:
                    names = set(zf.namelist())
                    timestamps = {zi.date_time for zi in zf.infolist()}
                    if len(timestamps) > 1:
                        failures.append(f"NON_REPRODUCIBLE_ZIP_MTIMES:{len(timestamps)}_distinct_timestamps")
                    for nm in sorted(names):
                        for marker in BANNED_ZIP_MARKERS:
                            if marker in nm:
                                failures.append(f"BANNED_ZIP_ENTRY:{nm}")
                    # Verify manifest-referenced files exist inside zip
                    req_in_zip: set[str] = {"manifest.json"}
                    sw = (manifest.get("background") or {}).get("service_worker")
                    if sw:
                        req_in_zip.add(str(sw))
                    dp = (manifest.get("action") or {}).get("default_popup")
                    if dp:
                        req_in_zip.add(str(dp))
                    for icon_map in (manifest.get("icons") or {}, (manifest.get("action") or {}).get("default_icon") or {}):
                        if isinstance(icon_map, dict):
                            req_in_zip.update(str(v) for v in icon_map.values())
                    for cs in manifest.get("content_scripts") or []:
                        req_in_zip.update(str(v) for v in (cs.get("js") or []))
                        req_in_zip.update(str(v) for v in (cs.get("css") or []))
                    for rf in sorted(req_in_zip):
                        if rf not in names:
                            failures.append(f"ZIP_MISSING_MANIFEST_FILE:{rf}")

                    # Remote-code & secret scan inside packaged files
                    for zi in zf.infolist():
                        ext = Path(zi.filename).suffix.lower()
                        if ext not in TEXT_EXTS:
                            continue
                        content = zf.read(zi.filename).decode("utf-8", errors="replace")
                        if ext in (".js", ".mjs", ".cjs", ".html"):
                            for rname, rpat in REMOTE_CODE_PATTERNS:
                                if rpat.search(content):
                                    failures.append(f"MV3_REMOTE_CODE:{rname}:{zi.filename}")
                        for sname, spat in SECRET_PATTERNS:
                            for m in spat.finditer(content):
                                if not PLACEHOLDER_RE.search(m.group(0)):
                                    failures.append(f"ZIP_SECRET_LEAK:{sname}:{zi.filename}")
                checks["zip_files"] = len(names)
    elif arch == "linux-desktop":
        for py in sorted(repo.glob("*/__init__.py")):
            m = re.search(r"""__version__\s*=\s*["']([^"']+)["']""", py.read_text(encoding="utf-8", errors="replace"))
            if m:
                version = m.group(1)
                break
        if not version and (repo / "pyproject.toml").is_file():
            m = re.search(r"""version\s*=\s*["']([^"']+)["']""", (repo / "pyproject.toml").read_text(encoding="utf-8", errors="replace"))
            if m:
                version = m.group(1)
        if not version:
            warnings.append("NO_VERSION_FOUND_IN_LINUX_DESKTOP")
    elif arch == "web-app":
        if pkg_data.get("name") == "temp_app":
            failures.append("SCAFFOLD_LEAK:package.json.name==temp_app")
        version = str(pkg_data.get("version") or "")
        if version and not SEMVER_RE.fullmatch(version):
            failures.append(f"INVALID_WEB_VERSION:{version}")

    checks["version"] = version
    if tag:
        clean_tag = tag[1:] if tag.startswith("v") else tag
        base_tag = clean_tag.split("-", 1)[0]
        if version and (clean_tag != version and ("-" not in clean_tag or base_tag != version)):
            failures.append(f"TAG_VERSION_MISMATCH:tag={tag}!=version=v{version}")

    # 4. Portable CSS anti-slop check (transition: all & reduced-motion)
    src_dir = repo / "src"
    if src_dir.is_dir():
        for css_p in sorted(src_dir.rglob("*.css")):
            ct = css_p.read_text(encoding="utf-8", errors="replace")
            if re.search(r"(?i)transition\s*:\s*all\b", ct):
                failures.append(f"CSS_TRANSITION_ALL:{css_p.relative_to(repo).as_posix()}")
            if re.search(r"(?i)\b(?:transition|animation)\s*:", ct) and "prefers-reduced-motion" not in ct:
                failures.append(f"CSS_MISSING_REDUCED_MOTION:{css_p.relative_to(repo).as_posix()}")

    # 5. Portable DESIGN.md banned-phrases check on outward copy
    banned = extract_banned_phrases(repo / "DESIGN.md")
    if banned:
        outward_files: list[Path] = []
        for fn in ("README.md", "CHROMEWEBSTORE.md", "PRIVACY.md"):
            if (repo / fn).is_file():
                outward_files.append(repo / fn)
        if (repo / "_locales").is_dir():
            outward_files.extend(sorted((repo / "_locales").rglob("messages.json")))
        for fp in outward_files:
            body = fp.read_text(encoding="utf-8", errors="replace").lower()
            for phrase in banned:
                if phrase.lower() in body:
                    failures.append(f"BANNED_VOICE_PHRASE:{phrase}:{fp.relative_to(repo).as_posix()}")

    passed = len(failures) == 0
    return {
        "passed": passed,
        "checks": checks,
        "failures": failures,
        "warnings": warnings,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Tier-1 portable release quality gate (stdlib only).")
    ap.add_argument("--repo", type=Path, default=Path.cwd(), help="Target repository directory.")
    ap.add_argument("--archetype", choices=("chrome-ext", "linux-desktop", "web-app"), default=None)
    ap.add_argument("--tag", default=None, help="Git release tag to verify against manifest/package version.")
    ap.add_argument("--zip", dest="zip_path", type=Path, default=None, help="Explicit archive path to audit.")
    ap.add_argument("--json", action="store_true", help="Emit JSON output.")
    args = ap.parse_args(argv)

    res = run_gate(args.repo, archetype=args.archetype, tag=args.tag, zip_path=args.zip_path)
    if args.json:
        print(json.dumps(res, indent=2))
    else:
        status = "RELEASE_GATE_OK" if res["passed"] else "RELEASE_GATE_FAIL"
        chk = res["checks"]
        extra = f" | zip_sha256={chk['zip_sha256'][:16]}..." if chk.get("zip_sha256") else ""
        print(f"{status}: archetype={chk['archetype']} version={chk.get('version') or 'n/a'}{extra}")
        for f in res["failures"]:
            print(f"  FAIL: {f}", file=sys.stderr)
        for w in res["warnings"]:
            print(f"  WARN: {w}", file=sys.stderr)
    return 0 if res["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
