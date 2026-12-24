#!/usr/bin/env bash
set -euo pipefail
: "${1:?Usage: scripts/build-android.sh https://YOUR_DEPLOYED_DOMAIN}"
case "$1" in https://*) ;; *) echo "HTTPS domain required"; exit 1;; esac
command -v bubblewrap >/dev/null || { echo "Install npm i -g @bubblewrap/cli first"; exit 1; }
mkdir -p android-twa
cd android-twa
if [ ! -f twa-manifest.json ]; then bubblewrap init --manifest="${1%/}/manifest.webmanifest"; fi
bubblewrap build
echo "Inspect generated APK/AAB, verify signing certificate and publish assetlinks.json on your domain."
