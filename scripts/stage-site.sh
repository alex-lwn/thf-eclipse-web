#!/usr/bin/env bash
# Stage the exact static tree uploaded to GitHub Pages.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${1:-"$ROOT/_site"}"

rm -rf "$DEST"
mkdir -p "$DEST/src" "$DEST/data"
cp "$ROOT/index.html" "$ROOT/info.html" "$ROOT/info.css" "$ROOT/app.js" "$ROOT/styles.css" "$DEST/"
cp "$ROOT"/src/*.js "$DEST/src/"
cp "$ROOT"/data/* "$DEST/data/"
