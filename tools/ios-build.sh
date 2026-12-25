#!/usr/bin/env bash
set -euo pipefail

[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_OS:-} == macOS && ${RUNNER_ARCH:-} == ARM64 ]] || exit 1
work="$RUNNER_TEMP/atlas-ios"
mkdir -p "$work"
log="$work/build.log"
xcodebuild -version | tee "$log"
echo "Generating the iOS project"
pnpm exec expo prebuild --platform ios --no-install >> "$log" 2>&1
echo "Installing pods"
(cd ios && pod install) >> "$log" 2>&1

workspaces=(ios/*.xcworkspace)
[[ ${#workspaces[@]} == 1 && -d ${workspaces[0]} ]]
scheme=$(basename "${workspaces[0]}" .xcworkspace)
echo "Building $scheme for the iPhone simulator"
# Keep Actions variables out of Xcode's script environment and the full build log.
env -i HOME="$HOME" USER="$USER" PATH="$PATH" TMPDIR="$TMPDIR" LANG=en_US.UTF-8 \
  DEVELOPER_DIR="$DEVELOPER_DIR" CI=1 EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1 \
  xcodebuild -workspace "${workspaces[0]}" -scheme "$scheme" -configuration Release \
    -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath "$work/DerivedData" -jobs 2 -hideShellScriptEnvironment \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO ARCHS=arm64 ONLY_ACTIVE_ARCH=YES \
    ENTRY_FILE="$PWD/tools/ios-entry.js" EXTRA_PACKAGER_ARGS="--max-workers 2" \
    build >> "$log" 2>&1

products=("$work/DerivedData/Build/Products/Release-iphonesimulator/"*.app)
[[ ${#products[@]} == 1 && -d ${products[0]} ]]
app=${products[0]}
[[ -s "$app/main.jsbundle" ]] || { echo "Missing embedded Release bundle"; exit 1; }
printf '%s\n' "$app" > "$work/app-path"
echo "Built $scheme with embedded JavaScript"
