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
from pathlib import Path, PurePosixPath
from typing import Any

SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("openai_key", re.compile(r"\bsk-(?:live|proj|test)-[A-Za-z0-9_-]{12,}\b")),
    ("stripe_key", re.compile(r"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b")),
    ("github_token", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b")),
    ("github_pat", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("slack_token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b")),
    ("aws_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("gcp_key", re.compile(r"\bAIza[0-9A-Za-z_-]{20,}\b")),
    ("notion_token", re.compile(r"\bntn_[A-Za-z0-9]{20,}\b")),
    ("telegram_token", re.compile(r"\b\d{8,10}:AA[A-Za-z0-9_-]{30,}\b")),
    ("db_url_password", re.compile(r"\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis)://[^:\s/@]+:[^@\s/]{8,}@")),
    ("private_key", re.compile(r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----")),
)
PLACEHOLDER_RE = re.compile(r"(?i)(?:placeholder|example|dummy|redacted|fake|changeme|sample|xxx+)")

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
    r"(?:^|/)\.env(?:$|\.)|"
    r"(?:^|/)[^/]+\.env$|"
    r"(?:^|/)\.dev\.vars(?:$|\.)|"
    r"\.(?:pem|key|p12|pfx|jks|tfstate|tfstate\.backup)$|"
    r"(?:^|/)\.terraform(?:/|$)|"
    r"(?:^|/)(?:credentials\.json|[^/]+_state\.json|id_rsa|id_ed25519)$|"
    r"(?:^|/)\.security-audit/receipts\.json$|"
    r"(?:^|/)\.qa-unverified\.json$|"
    r"(?:^|/)(?:\.pop-res|\.gemini|stitch-output|\.claude|\.cursor|\.windsurf|\.codex|\.t3|\.kilo|\.kilocode|\.crush|\.playwright-mcp)(?:/|$)|"
    r"(?:^|/)(?:claude\.local\.md|\.cursorrules|\.windsurfrules|\.mcp\.json|\.aider[^/]*)$|"
    r"(?:^|/)(?:tmp|temp|\.tmp|\.temp|scratch|_scratch|__pycache__|\.pytest_cache|\.mypy_cache|\.ruff_cache|playwright-report|test-results|\.playwright|node_modules|\.venv|\.next|\.vercel|\.wrangler)(?:/|$)|"
    r"(?:^|/)(?:\.ds_store|thumbs\.db)$|"
    r"\.(?:pyc|pyo|swp|swo|bak|orig|tmp|log|sqlite|sqlite3|sqlite-wal|sqlite-shm|db-wal|db-shm|crx)$",
    re.I,
)
ALLOWED_ENV_RE = re.compile(r"(?:^|/)(?:\.|[^/]+\.)?env\.(?:example|sample|template)$", re.I)

PUBLIC_BANNED_TRACKED_RE = re.compile(
    r"(?:^|/)(?:agents\.md|claude\.md|gemini\.md|design\.md|handoff\.md|glossary\.md|check\.sh|implementation_plan\.md|task\.md|walkthrough\.md)$|"
    r"(?:^|/)(?:\.agents|\.agent|\.ai-context|\.security-audit)(?:/|$)|"
    r"(?:^|/)docs/(?:ship-checklist-|launch-kit-|bot-directive\.md)|"
    r"(?:^|/)attached_assets/pasted-.*\.txt$",
    re.I,
)
PUBLIC_HOST_PATH_RE = re.compile(
    r"/(?:home|Users)/anhdhnguyen\b|[A-Za-z]:\\Users\\anhdh|\bonedragon-os\b|\bSHIP_PLAYBOOK_TEMPLATE\.md\b",
    re.I,
)
PUBLIC_PII_RE = re.compile(
    r"(?i:\banhdhnguyen@gmail\.com\b)|\b[0-9A-F]{6}-[0-9A-F]{6}-[0-9A-F]{6}\b"
)
PUBLIC_TEXT_EXEMPT = frozenset({
    "scripts/release-gate.py",
    ".github/workflows/repo-hygiene.yml",
})
KNOWN_PUBLIC_REPOS = frozenset({
    "1dragon-xyz/max-subtitles",
    "1dragon-xyz/ualo",
    "1dragon-xyz/tomodorange",
    "1dragon-xyz/astro-visit",
    "1dragon-xyz/lito",
    "1dragon-xyz/hoc-tu-vung-anki",
    "1dragon-xyz/pawplanner",
    "1dragon-xyz/flathub",
    "1dragon-xyz/nixpkgs",
})
GH_REMOTE_RE = re.compile(
    r"^(?:https?://github\.com/|ssh://git@github\.com(?::\d+)?/|git@github\.com:|git://github\.com/)([^/\s]+)/([^/\s]+?)(?:\.git)?/?$",
    re.I,
)


def is_public_repo(repo: Path) -> bool:
    """Detect whether repo maps to a known public GitHub repository."""
    gh_repo = os.environ.get("GITHUB_REPOSITORY", "").strip().lower()
    if gh_repo:
        if gh_repo in KNOWN_PUBLIC_REPOS:
            return True
        if "/" in gh_repo and gh_repo.split("/", 1)[0] != "1dragon-xyz":
            return True
    if (repo / ".git").exists():
        res = subprocess.run(
            ["git", "-C", str(repo), "config", "--bool", "--get", "hooks.publicRepo"],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode == 0 and res.stdout.strip().lower() == "true":
            return True
        rem = subprocess.run(
            ["git", "-C", str(repo), "remote", "get-url", "origin"],
            capture_output=True,
            text=True,
            check=False,
        )
        if rem.returncode == 0:
            m = GH_REMOTE_RE.match(rem.stdout.strip())
            if m:
                owner, name = m.group(1).lower(), m.group(2).lower()
                if owner != "1dragon-xyz" or f"{owner}/{name}" in KNOWN_PUBLIC_REPOS:
                    return True
    return False

TEXT_EXTS = frozenset({".js", ".mjs", ".cjs", ".ts", ".tsx", ".json", ".html", ".css", ".md", ".txt", ".py", ".sh"})
BINARY_EXTS = frozenset({
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz",
    ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".zip", ".gz", ".bz2", ".xz", ".tar", ".7z",
    ".so", ".dll", ".dylib", ".exe", ".bin", ".wasm", ".pyc", ".pyo",
    ".mp3", ".mp4", ".webm", ".wav", ".ogg", ".pdf",
})
BANNED_ZIP_SECRET_EXTS = frozenset({".pem", ".key", ".p12", ".pfx", ".jks"})
MAX_ZIP_SCAN_BYTES = 2 * 1024 * 1024
MAX_PNG_DECOMPRESSED_BYTES = 4 * 1024 * 1024
SEMVER_RE = re.compile(r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$")


def _read_zip_member_bounded(zf: zipfile.ZipFile, zi: zipfile.ZipInfo, max_bytes: int) -> bytes | None:
    """Stream up to `max_bytes` from a specific ZipInfo object; return None if it exceeds the cap."""
    with zf.open(zi, "r") as fh:
        data = fh.read(max_bytes + 1)
    if len(data) > max_bytes:
        return None
    return data


def _inspect_zip_artifact(
    target_zip: Path,
    manifest: dict[str, Any] | None,
    *,
    failures: list[str],
    checks: dict[str, Any],
    source_dir: Path | None = None,
) -> dict[str, Any] | None:
    """Inspect a packaged zip for reproducibility, zip-slip/symlinks, banned markers/keys, manifest files, MV3 remote code, secrets, and optional source parity."""
    if not target_zip.is_file():
        failures.append(f"MISSING_ZIP:{target_zip}")
        return None
    sha = sha256_file(target_zip)
    checks.setdefault("zip_path", str(target_zip))
    checks.setdefault("zip_sha256", sha)
    src_root = source_dir.resolve() if (source_dir is not None and source_dir.is_dir()) else None
    with zipfile.ZipFile(target_zip, "r") as zf:
        infos = zf.infolist()
        unsafe_names: set[str] = set()
        seen_names: set[str] = set()
        for zi in infos:
            nm = zi.filename
            if nm in seen_names:
                failures.append(f"DUPLICATE_ZIP_ENTRY:{nm}")
                unsafe_names.add(nm)
                continue
            seen_names.add(nm)
            if "\\" in nm or nm.startswith("/") or ".." in PurePosixPath(nm).parts:
                failures.append(f"ZIP_PATH_TRAVERSAL:{nm}")
                unsafe_names.add(nm)
                continue
            if ((zi.external_attr >> 16) & 0o170000) == 0o120000:
                failures.append(f"ZIP_SYMLINK_ENTRY:{nm}")
                unsafe_names.add(nm)
                continue
        names = {zi.filename for zi in infos}
        timestamps = {zi.date_time for zi in infos if not zi.is_dir()}
        if len(timestamps) > 1:
            failures.append(f"NON_REPRODUCIBLE_ZIP_MTIMES:{len(timestamps)}_distinct_timestamps")
        for nm in sorted(names):
            for marker in BANNED_ZIP_MARKERS:
                if marker in nm:
                    failures.append(f"BANNED_ZIP_ENTRY:{nm}")
            if Path(nm).suffix.lower() in BANNED_ZIP_SECRET_EXTS:
                failures.append(f"BANNED_ZIP_SECRET_FILE:{nm}")

        manifest_zi = next((zi for zi in infos if not zi.is_dir() and zi.filename == "manifest.json"), None)
        effective_manifest = manifest
        if effective_manifest is None and manifest_zi is not None and "manifest.json" not in unsafe_names:
            raw_manifest = _read_zip_member_bounded(zf, manifest_zi, MAX_ZIP_SCAN_BYTES)
            if raw_manifest is None:
                failures.append(f"ZIP_ENTRY_TOO_LARGE:{target_zip.name}:manifest.json")
            else:
                try:
                    parsed = json.loads(raw_manifest.decode("utf-8"))
                    if isinstance(parsed, dict):
                        effective_manifest = parsed
                except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                    failures.append(f"INVALID_ZIP_MANIFEST:{target_zip.name}:{exc}")

        if effective_manifest is not None:
            # Verify manifest-referenced files exist inside zip
            req_in_zip: set[str] = {"manifest.json"}
            bg = effective_manifest.get("background") or {}
            sw = bg.get("service_worker")
            if sw:
                req_in_zip.add(str(sw))
            for bs in bg.get("scripts") or []:
                req_in_zip.add(str(bs))
            dp = (effective_manifest.get("action") or {}).get("default_popup")
            if dp:
                req_in_zip.add(str(dp))
            for icon_map in (
                effective_manifest.get("icons") or {},
                (effective_manifest.get("action") or {}).get("default_icon") or {},
            ):
                if isinstance(icon_map, dict):
                    req_in_zip.update(str(v) for v in icon_map.values())
            for cs in effective_manifest.get("content_scripts") or []:
                req_in_zip.update(str(v) for v in (cs.get("js") or []))
                req_in_zip.update(str(v) for v in (cs.get("css") or []))
            for rf in sorted(req_in_zip):
                if rf not in names:
                    failures.append(f"ZIP_MISSING_MANIFEST_FILE:{rf}")

        # Bounded read, optional source-to-zip byte parity, remote-code, and secret scan
        for zi in infos:
            if zi.is_dir() or zi.filename in unsafe_names:
                continue
            need_parity = src_root is not None and zi.filename != "manifest.json"
            ext = Path(zi.filename).suffix.lower()
            need_scan = ext not in BINARY_EXTS
            if not need_parity and not need_scan:
                continue
            if zi.file_size > MAX_ZIP_SCAN_BYTES:
                failures.append(f"ZIP_ENTRY_TOO_LARGE:{target_zip.name}:{zi.filename}")
                continue
            raw_bytes = _read_zip_member_bounded(zf, zi, MAX_ZIP_SCAN_BYTES)
            if raw_bytes is None:
                failures.append(f"ZIP_ENTRY_TOO_LARGE:{target_zip.name}:{zi.filename}")
                continue
            if need_parity:
                src_file = source_dir / zi.filename  # type: ignore[operator]
                try:
                    src_resolved = src_file.resolve()
                    in_root = src_resolved.is_relative_to(src_root)
                except OSError:
                    in_root = False
                if not in_root or src_file.is_symlink() or not src_file.is_file():
                    failures.append(f"ZIP_SOURCE_MISSING:{target_zip.name}:{zi.filename}")
                elif raw_bytes != src_file.read_bytes():
                    failures.append(f"ZIP_SOURCE_DRIFT:{target_zip.name}:{zi.filename}")
            if not need_scan:
                continue
            if b"\x00" in raw_bytes:
                continue
            content = raw_bytes.decode("utf-8", errors="replace")
            if effective_manifest is not None and ext in (".js", ".mjs", ".cjs", ".html"):
                for rname, rpat in REMOTE_CODE_PATTERNS:
                    if rpat.search(content):
                        failures.append(f"MV3_REMOTE_CODE:{rname}:{zi.filename}")
            for sname, spat in SECRET_PATTERNS:
                for m in spat.finditer(content):
                    if not PLACEHOLDER_RE.search(m.group(0)):
                        failures.append(f"ZIP_SECRET_LEAK:{sname}:{zi.filename}")
    checks.setdefault("zip_files", len(names))
    return {"path": str(target_zip), "sha256": sha, "files": len(names)}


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
        decomp = zlib.decompressobj()
        raw = decomp.decompress(b"".join(idat_parts), MAX_PNG_DECOMPRESSED_BYTES)
        if decomp.unconsumed_tail or not decomp.eof:
            raise ValueError(
                f"PNG IDAT decompressed payload exceeds {MAX_PNG_DECOMPRESSED_BYTES} bytes or is truncated"
            )
        bpp = 4
        stride = width * bpp
        if len(raw) < height * (1 + stride):
            raise ValueError("PNG IDAT decompressed payload shorter than image dimensions")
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
    public_mode: bool | None = None,
) -> dict[str, Any]:
    repo = repo.resolve()
    arch = archetype or detect_archetype(repo)
    is_public = is_public_repo(repo) if public_mode is None else bool(public_mode)
    failures: list[str] = []
    warnings: list[str] = []
    checks: dict[str, Any] = {"archetype": arch, "repo": str(repo), "public_mode": is_public}

    # 1. Required docs (DESIGN.md stays private on public repos; checked locally when present)
    required_docs = ["LICENSE", "README.md"] if is_public else ["DESIGN.md", "LICENSE", "README.md"]
    if arch == "chrome-ext":
        required_docs.extend(["PRIVACY.md", "CHROMEWEBSTORE.md"])
    for doc in required_docs:
        if not (repo / doc).is_file():
            failures.append(f"MISSING_DOC:{doc}")

    # 2. Tracked forbidden files & tracked source secret / public-path scan
    if (repo / ".git").exists():
        res = subprocess.run(
            ["git", "-C", str(repo), "-c", "core.quotePath=false", "ls-files"],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode == 0:
            tracked_files = [rel for rel in res.stdout.splitlines() if rel]
        else:
            tracked_files = []
    else:
        tracked_files = [
            p.relative_to(repo).as_posix()
            for p in sorted(repo.rglob("*"))
            if p.is_file() and ".git" not in p.parts
        ]
    for rel in tracked_files:
        norm_rel = rel.replace("\\", "/")
        if BANNED_TRACKED_RE.search(norm_rel) and not ALLOWED_ENV_RE.search(norm_rel):
            failures.append(f"FORBIDDEN_TRACKED_FILE:{norm_rel}")
        if is_public and PUBLIC_BANNED_TRACKED_RE.search(norm_rel):
            failures.append(f"PUBLIC_FORBIDDEN_TRACKED_FILE:{norm_rel}")
        fp = repo / norm_rel
        if not fp.is_file() or fp.is_symlink():
            continue
        if Path(norm_rel).suffix.lower() in BINARY_EXTS:
            continue
        try:
            st = fp.stat()
            if st.st_size > MAX_ZIP_SCAN_BYTES:
                continue
            raw_bytes = fp.read_bytes()
        except OSError:
            continue
        if b"\x00" in raw_bytes:
            continue
        body = raw_bytes.decode("utf-8", errors="replace")
        if norm_rel not in PUBLIC_TEXT_EXEMPT:
            for sname, spat in SECRET_PATTERNS:
                for m in spat.finditer(body):
                    if not PLACEHOLDER_RE.search(m.group(0)):
                        failures.append(f"REPO_SECRET_LEAK:{sname}:{norm_rel}")
                        break
            if is_public and PUBLIC_HOST_PATH_RE.search(body):
                failures.append(f"PUBLIC_HOST_PATH_LEAK:{norm_rel}")
            if is_public and PUBLIC_PII_RE.search(body):
                failures.append(f"PUBLIC_PII_LEAK:{norm_rel}")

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
            _inspect_zip_artifact(target_zip, manifest, failures=failures, checks=checks)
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
        desktop_zips: list[Path] = []
        if zip_path is not None:
            desktop_zips = [zip_path]
        elif version and (repo / "dist").is_dir():
            desktop_zips = sorted((repo / "dist").glob(f"*-v{version}.zip"))
        if desktop_zips:
            ext_dir = repo / "extension"
            src_dir = ext_dir if ext_dir.is_dir() else None
            artifacts: list[dict[str, Any]] = []
            for zp in desktop_zips:
                info = _inspect_zip_artifact(zp, None, failures=failures, checks=checks, source_dir=src_dir)
                if info is not None:
                    artifacts.append(info)
            checks["zip_artifacts"] = artifacts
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
    ap.add_argument("--public", dest="public_mode", action="store_true", default=None, help="Enforce strict public-repo hygiene rules.")
    ap.add_argument("--json", action="store_true", help="Emit JSON output.")
    args = ap.parse_args(argv)

    res = run_gate(
        args.repo,
        archetype=args.archetype,
        tag=args.tag,
        zip_path=args.zip_path,
        public_mode=args.public_mode,
    )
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
