#!/usr/bin/env bash
# Serve the staged Pages tree under /thf-eclipse-web/ for Playwright.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$ROOT/_site"
SERVE_ROOT="$ROOT/.e2e-serve"

bash "$ROOT/scripts/stage-site.sh" "$STAGE"
rm -rf "$SERVE_ROOT"
mkdir -p "$SERVE_ROOT/thf-eclipse-web"
cp -R "$STAGE"/. "$SERVE_ROOT/thf-eclipse-web/"
exec npx --yes serve "$SERVE_ROOT" -l 4173
