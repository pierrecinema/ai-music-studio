#!/usr/bin/env bash
# Runs a locally built AppImage on NixOS: wraps it with flake.nix (no libfuse.so.2, no /lib64 needed) and
# starts it.
#
#   nix/run-local-appimage.sh                              # the newest dist/AIMusicStudio-*.AppImage
#   nix/run-local-appimage.sh /path/AIMusicStudio-<version>.AppImage
#
# `nix build .#` itself wraps the *released* AppImage (flakes only see files Git tracks, and dist/ is
# ignored), which is why a local file has to be passed in - that is all this script does.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
appimage="${1:-$(ls -t "$repo"/dist/AIMusicStudio-*.AppImage 2>/dev/null | head -1 || true)}"

if [[ -z "${appimage}" || ! -f "$appimage" ]]; then
  echo "No AppImage given and none found in $repo/dist." >&2
  echo "Build one first:  (cd apps/desktop && node ../../node_modules/electron-vite/bin/electron-vite.js build)" >&2
  echo "                  node node_modules/electron-builder/cli.js --linux AppImage --publish never --projectDir apps/desktop" >&2
  exit 1
fi

appimage="$(readlink -f "$appimage")"          # the expression is evaluated outside the flake's source
echo "Wrapping $appimage"
nix build --impure --out-link "$repo/result" \
  --expr "((builtins.getFlake \"$repo\").packages.x86_64-linux.ai-music-studio-appimage).override { localAppImage = $appimage; }"

echo "Starting $repo/result/bin/ai-music-studio"
exec "$repo/result/bin/ai-music-studio"
