#!/usr/bin/env bash
set -euo pipefail

[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_OS:-} == macOS ]] || exit 1
work="$RUNNER_TEMP/atlas-ios"
shots="$RUNNER_TEMP/atlas-results/screens"
mkdir -p "$shots"
app=$(<"$work/app-path")
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
executable=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$app/Info.plist")
printf '%s\n' "$executable" > "$work/executable"

# A new simulator has no personal accounts, photos, keychain entries or prior runs.
selection=$(xcrun simctl list -j | node tools/ios-ci.mjs device)
read -r model runtime <<< "$selection"
device=$(xcrun simctl create 'Atlas smoke' "$model" "$runtime")
printf '%s\n' "$device" > "$work/device"
pid=''
caseName=boot
finish() {
  local result=$?
  if (( result != 0 )); then
    echo "Simulator check failed during $caseName"
    xcrun simctl io "$device" screenshot --type=png "$shots/failure-$caseName.png" || true
    if [[ $pid =~ ^[0-9]+$ ]]; then
      xcrun simctl spawn "$device" log show --style compact --last 3m \
        --predicate "processIdentifier == $pid" > "$work/app-system.log" || true
    fi
    # Give ReportCrash time to finish writing a diagnostic after process exit.
    sleep 5
  fi
  xcrun simctl shutdown "$device" || true
  exit "$result"
}
trap finish EXIT
xcrun simctl boot "$device"
xcrun simctl bootstatus "$device"

check_process() {
  kill -0 "$pid"
  local command
  command=$(ps -ww -p "$pid" -o comm=)
  [[ ${command##*/} == "$executable" ]] || { echo 'The original app process exited'; exit 1; }
}

for appearance in light dark; do
  caseName="splash-$appearance"
  xcrun simctl ui "$device" appearance "$appearance"
  # Hold a separate launch before main, while SpringBoard displays the real launch screen.
  xcrun simctl install "$device" "$app"
  xcrun simctl launch --wait-for-debugger "$device" "$bundle"
  sleep 2
  splash="$shots/$caseName.png"
  xcrun simctl io "$device" screenshot --type=png "$splash"
  xcrun simctl terminate "$device" "$bundle"
  xcrun simctl uninstall "$device" "$bundle"

  for lang in en zh; do
    caseName="$lang-$appearance"
    echo "Checking $caseName"
    if [[ $lang == zh ]]; then
      languages='("zh-Hans")'
      locale=zh_CN
    else
      languages='("en")'
      locale=en_US
    fi
    xcrun simctl install "$device" "$app"
    container=$(xcrun simctl get_app_container "$device" "$bundle" data)
    ready="$container/Documents/atlas-mounted"
    [[ ! -e "$ready" ]]
    reply=$(xcrun simctl launch --stdout="$work/app-$caseName-out.log" --stderr="$work/app-$caseName-err.log" \
      "$device" "$bundle" -AppleLanguages "$languages" -AppleLocale "$locale")
    pid=${reply##*: }
    [[ $pid =~ ^[1-9][0-9]*$ ]]
    for ((attempt=0; attempt<60; attempt++)); do
      check_process
      if [[ -s "$ready" ]]; then break; fi
      sleep 1
    done
    [[ -s "$ready" && $(<"$ready") == "$caseName" ]] || { echo "No matching app mount for $caseName"; exit 1; }
    # Count from the mount, not from the start of the launch request.
    sleep 31
    check_process
    xcrun simctl io "$device" screenshot --type=png "$shots/$caseName.png"
    node tools/ios-screen.mjs "$shots/$caseName.png" "$splash"
    check_process
    xcrun simctl terminate "$device" "$bundle"
    pid=''
    xcrun simctl uninstall "$device" "$bundle"
  done
done
touch "$work/passed"
