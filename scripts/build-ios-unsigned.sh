#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v xcodebuild >/dev/null || { echo 'macOS + Xcode required to compile device IPA'; exit 1; }
xcodebuild -version
# Explicit device archive, never simulator. cap sync ios + pod install must precede this.
out="$PWD/ios/App/output"
mkdir -p "$out"
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath "$out/Renewflow-unsigned.xcarchive" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" archive
app="$out/Renewflow-unsigned.xcarchive/Products/Applications/App.app"
test -f "$app/App"
test -f "$app/public/index.html"
# An unsigned archive is packaged manually; xcodebuild -exportArchive requires signing.
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/Payload"
ditto "$app" "$stage/Payload/Renewflow.app"
rm -f "$out/Renewflow-unsigned.ipa"
(cd "$stage" && zip -qry "$out/Renewflow-unsigned.ipa" Payload)
unzip -t "$out/Renewflow-unsigned.ipa"
shasum -a 256 "$out/Renewflow-unsigned.ipa"
echo 'Unsigned device IPA: requires trusted personal re-signing before installation.'
