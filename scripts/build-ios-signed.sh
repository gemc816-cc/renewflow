#!/usr/bin/env bash
# For a dedicated macOS CI runner only; run cap sync ios first. Never echo secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${IOS_CERT_P12_BASE64:?}" "${IOS_CERT_PASSWORD:?}" "${IOS_PROFILE_BASE64:?}" "${APPLE_TEAM_ID:?}" "${ASC_KEY_ID:?}" "${ASC_ISSUER_ID:?}" "${ASC_KEY_P8_BASE64:?}"
[[ "$ASC_KEY_ID" =~ ^[A-Za-z0-9]+$ ]] || exit 2
[[ "$APPLE_TEAM_ID" =~ ^[A-Za-z0-9]+$ ]] || exit 2
out="$PWD/ios/App/output"; mkdir -p "$out"
work="$(mktemp -d)"; keychain="$work/signing.keychain-db"; profile=""; apikey="$HOME/.appstoreconnect/private_keys/AuthKey_${ASC_KEY_ID}.p8"
[[ ! -e "$apikey" ]] || { echo 'Refusing to overwrite existing API key'; exit 2; }
original_keychains="$(security list-keychains -d user)"
cleanup(){ rm -f "$apikey"; [[ -z "$profile" ]] || rm -f "$profile"; security delete-keychain "$keychain" 2>/dev/null || true; rm -rf "$work"; }
trap cleanup EXIT
printf '%s' "$IOS_CERT_P12_BASE64" | base64 -D > "$work/cert.p12"
printf '%s' "$IOS_PROFILE_BASE64" | base64 -D > "$work/profile.mobileprovision"
security cms -D -i "$work/profile.mobileprovision" > "$work/profile.plist"
export PROFILE_PLIST="$work/profile.plist"
PROF_UUID="$(/usr/libexec/PlistBuddy -c 'Print UUID' "$PROFILE_PLIST")"
export PROFILE_NAME="$(/usr/libexec/PlistBuddy -c 'Print Name' "$PROFILE_PLIST")"
python3 - <<'PY'
import plistlib,os,datetime
p=plistlib.load(open(os.environ['PROFILE_PLIST'],'rb'))
assert p['TeamIdentifier'][0]==os.environ['APPLE_TEAM_ID']
assert p['Entitlements']['application-identifier']==os.environ['APPLE_TEAM_ID']+'.com.renewflow.app'
assert not p['Entitlements'].get('get-task-allow') and 'ProvisionedDevices' not in p and not p.get('ProvisionsAllDevices')
assert p['ExpirationDate']>datetime.datetime.utcnow()
PY
mkdir -p "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
profile="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles/$PROF_UUID.mobileprovision"; [[ ! -e "$profile" ]] || { profile=""; echo 'Profile already exists; use isolated runner'; exit 2; }
cp "$work/profile.mobileprovision" "$profile"
pass="$(openssl rand -hex 24)"
security create-keychain -p "$pass" "$keychain"
security unlock-keychain -p "$pass" "$keychain"
security set-keychain-settings -lut 21600 "$keychain"
security list-keychains -d user -s "$keychain" "$HOME/Library/Keychains/login.keychain-db"
security import "$work/cert.p12" -k "$keychain" -P "$IOS_CERT_PASSWORD" -T /usr/bin/codesign -T /usr/bin/security
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$pass" "$keychain" >/dev/null
security find-identity -v -p codesigning "$keychain"
# Set profile only on App target, not CocoaPods targets.
ruby -rxcodeproj -e 'p=Xcodeproj::Project.open("ios/App/App.xcodeproj"); t=p.targets.find{|x|x.name=="App"} or abort; t.build_configurations.each{|c|c.build_settings.merge!({"CODE_SIGN_STYLE"=>"Manual","DEVELOPMENT_TEAM"=>ENV.fetch("APPLE_TEAM_ID"),"CODE_SIGN_IDENTITY"=>"Apple Distribution","PROVISIONING_PROFILE_SPECIFIER"=>ENV.fetch("PROFILE_NAME")})}; p.save'
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath "$out/Renewflow-signed.xcarchive" CURRENT_PROJECT_VERSION="${IOS_BUILD_NUMBER:-7}" archive
export EXPORT_PLIST="$work/ExportOptions.plist"
python3 - <<'PY'
import os,plistlib
d={'method':'app-store-connect','signingStyle':'manual','signingCertificate':'Apple Distribution','teamID':os.environ['APPLE_TEAM_ID'],'provisioningProfiles':{'com.renewflow.app':os.environ['PROFILE_NAME']},'destination':'export'}
plistlib.dump(d,open(os.environ['EXPORT_PLIST'],'wb'))
PY
xcodebuild -exportArchive -archivePath "$out/Renewflow-signed.xcarchive" -exportOptionsPlist "$EXPORT_PLIST" -exportPath "$out/signed"
mkdir -p "$(dirname "$apikey")"
umask 077
printf '%s' "$ASC_KEY_P8_BASE64" | base64 -D > "$apikey"
ipa="$(find "$out/signed" -maxdepth 1 -name '*.ipa' -print -quit)"; test -n "$ipa"
xcrun altool --upload-app --type ios --file "$ipa" --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
echo 'Upload requested; check processing and TestFlight in App Store Connect.'
