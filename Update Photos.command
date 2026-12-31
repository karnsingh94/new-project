#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "The updater needs Node.js. You can also open Personalize.html and choose photos directly."
  exit 1
fi
node update-photos.mjs
