#!/bin/sh
set -eu
REPO_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec python3 /home/anhdhnguyen/code/onedragon/os/check_repo.py \
  --repo "$REPO_DIR" \
  --name max-subtitles \
  --tier public \
  --cmd "node --test tests/*.test.js" \
  "$@"
