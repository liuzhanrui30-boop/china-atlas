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
failures=''
app_log() {
  if [[ $pid =~ ^[1-9][0-9]*$ ]]; then
    xcrun simctl spawn "$device" log show --style compact --last 3m \
      --predicate "processIdentifier == $pid" > "$work/app-$caseName-system.log" || true
  fi
}
finish() {
  local result=$?
  if (( result != 0 )); then
    if [[ -n $caseName ]]; then
      echo "Simulator check failed during $caseName"
      xcrun simctl io "$device" screenshot --type=png "$shots/failure-$caseName.png" || true
      app_log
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
  [[ $pid =~ ^[1-9][0-9]*$ ]] && kill -0 "$pid" || return 1
  local command
  command=$(ps -ww -p "$pid" -o comm=) || return 1
  [[ ${command##*/} == "$executable" ]]
}

wait_for_home() {
  local attempt
  for ((attempt=0; attempt<60; attempt++)); do
    check_process || return 1
    if [[ -s "$ready" ]]; then break; fi
    sleep 1
  done
  [[ -s "$ready" && $(<"$ready") == "$caseName" ]] || return 1
  # Count from the mount, not from the start of the launch request.
  sleep 31
  check_process
}

wait_for_heading() {
  local screen=$1 receipt="$container/Documents/atlas-shown-$1" attempt
  check_process && [[ ! -e "$receipt" ]] || return 1
  printf '%s' "$screen" > "$container/Documents/atlas-request" || return 1
  for ((attempt=0; attempt<8; attempt++)); do
    sleep 1
    check_process || return 1
    if [[ -s "$receipt" ]]; then
      echo "$caseName-$screen showed $(<"$receipt")"
      # Allow the sheet and images to settle, and the saved-trip notice to clear.
      if [[ $screen == trip ]]; then sleep 3; else sleep 1; fi
      return 0
    fi
  done
  return 1
}

capture() {
  local name=$1 problem='' picture="$shots/$1.png"
  echo "Checking $name"
  if [[ $# == 1 ]]; then
    wait_for_home || problem='missing guest mount or early exit'
  else
    wait_for_heading "$2" || problem='missing expected heading'
  fi
  # Keep a diagnostic picture even on a heading timeout. Never relaunch a
  # crashed guest to make a later check look successful.
  check_process || problem='original process exited'
  if xcrun simctl io "$device" screenshot --type=png "$picture"; then
    node tools/ios-screen.mjs "$picture" "$splash" || problem="$problem invalid picture"
  else
    problem="$problem screenshot failed"
  fi
  check_process || problem='original process exited'
  if [[ -n $problem ]]; then
    echo "::error::$name failed ($problem)"
    failures="$failures $name"
    printf '%s\n' "$name" >> "$work/failed-screens"
  else
    printf '%s\n' "$name" >> "$work/passed-screens"
  fi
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
    before=$failures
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
      "$device" "$bundle" -AppleLanguages "$languages" -AppleLocale "$locale") || reply=''
    pid=${reply##*: }
    capture "$caseName"
    if [[ $caseName == en-light || $caseName == zh-dark ]]; then
      capture "$caseName-beijing" beijing
      if [[ $caseName == en-light ]]; then
        capture en-light-beijing-scrolled beijing-scrolled
        capture en-light-badaling badaling
      else
        capture zh-dark-disneyland disneyland
      fi
      for screen in plan trip account; do
        capture "$caseName-$screen" "$screen"
      done
    fi
    if [[ $before != "$failures" ]]; then app_log; fi
    if check_process; then xcrun simctl terminate "$device" "$bundle"; fi
    pid=''
    xcrun simctl uninstall "$device" "$bundle"
  done
done
if [[ -n $failures ]]; then
  echo "Failed simulator screens:$failures"
  caseName=''
  exit 1
fi
touch "$work/passed"
