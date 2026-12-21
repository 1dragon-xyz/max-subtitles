#!/usr/bin/env python3
"""
Reproducible packaging script for Max Subtitles Chrome Extension.
Creates a deterministic, byte-identical production .zip archive in dist/ for Chrome Web Store upload.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import zipfile

# Fixed deterministic ZIP timestamp (2026-01-01 00:00:00) so local Outbox SHA-256 == CI SHA-256
FIXED_ZIP_DATE_TIME = (2026, 1, 1, 0, 0, 0)
NORMALIZED_FILE_ATTR = (0o100644 & 0xFFFF) << 16


def _add_deterministic_file(zip_file: zipfile.ZipFile, full_path: str, arcname: str) -> None:
    with open(full_path, "rb") as fh:
        data = fh.read()
    zi = zipfile.ZipInfo(filename=arcname, date_time=FIXED_ZIP_DATE_TIME)
    zi.compress_type = zipfile.ZIP_DEFLATED
    zi.create_system = 3  # Unix
    zi.external_attr = NORMALIZED_FILE_ATTR
    zip_file.writestr(zi, data, compress_type=zipfile.ZIP_DEFLATED)


def _sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def build_package() -> str:
    root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    manifest_path = os.path.join(root_dir, "manifest.json")

    if not os.path.exists(manifest_path):
        print("Error: manifest.json not found in project root!", file=sys.stderr)
        sys.exit(1)

    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    version = manifest.get("version", "1.1.0")
    dist_dir = os.path.join(root_dir, "dist")
    os.makedirs(dist_dir, exist_ok=True)

    zip_filename = f"max-subtitles-v{version}.zip"
    zip_path = os.path.join(dist_dir, zip_filename)

    if os.path.exists(zip_path):
        os.remove(zip_path)

    includes = ["manifest.json", "_locales", "icons", "src", "LICENSE", "PRIVACY.md"]
    excluded_extensions = (".DS_Store", ".git", ".tmp", ".log")
    excluded_paths = {"src/shared/e2e-credentials.js", "src/shared/cws-api-v2.js"}

    entries: list[tuple[str, str]] = []
    for item in includes:
        full_path = os.path.join(root_dir, item)
        if os.path.isfile(full_path):
            entries.append((item, full_path))
        elif os.path.isdir(full_path):
            for root, dirs, files in os.walk(full_path):
                dirs.sort()
                for file in sorted(files):
                    if file.endswith(excluded_extensions):
                        continue
                    file_path = os.path.join(root, file)
                    arcname = os.path.relpath(file_path, root_dir).replace(os.sep, "/")
                    if arcname in excluded_paths:
                        continue
                    entries.append((arcname, file_path))

    entries.sort(key=lambda pair: pair[0])

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zip_file:
        for arcname, full_path in entries:
            _add_deterministic_file(zip_file, full_path, arcname)

    file_size_kb = os.path.getsize(zip_path) / 1024
    digest = _sha256_file(zip_path)
    print("==================================================")
    print(" Max Subtitles Chrome Web Store Packaging Complete ")
    print("==================================================")
    print(f"Archive:    {zip_path}")
    print(f"Version:    {version}")
    print(f"Files:      {len(entries)}")
    print(f"Size:       {file_size_kb:.1f} KB")
    print(f"SHA-256:    {digest}")
    print("Ready for upload to Chrome Web Store Developer Dashboard!")
    return zip_path


if __name__ == "__main__":
    build_package()
