#!/usr/bin/env bash
# =============================================================================
#  SMS Virtual Auto Order CLI — installer
# =============================================================================
#  Sets up the CLI on Termux (Android), macOS, or Debian/Ubuntu.
#
#  Steps:
#   1. Detect Termux vs Linux vs macOS.
#   2. Make sure node + git are present.
#   3. Run `npm install` against the pinned dependencies.
#   4. If `.env` is missing, prompt for API key, base URL, polling interval,
#      and auto-search-server default, then write `.env` (mode 0600).
#   5. Print the next-step command.
#
#  Usage:  bash install.sh
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &>/dev/null && pwd)"
cd "$SCRIPT_DIR"

bold()   { printf "\033[1m%s\033[0m\n" "$*"; }
green()  { printf "\033[32m%s\033[0m\n" "$*"; }
yellow() { printf "\033[33m%s\033[0m\n" "$*"; }
red()    { printf "\033[31m%s\033[0m\n" "$*" >&2; }

is_termux() {
  [[ -n "${PREFIX:-}" && "${PREFIX:-}" == *"com.termux"* ]] || command -v termux-info >/dev/null 2>&1
}

is_macos() {
  [[ "$(uname -s)" == "Darwin" ]]
}

check_node_version() {
  local v
  v="$(node -v 2>/dev/null | sed 's/^v//')" || return 1
  local major="${v%%.*}"
  if (( major < 20 )); then
    red "Node.js >= 20 required, found v$v"
    return 1
  fi
  green "Node.js v$v ✓"
}

bold "▶ SMS Virtual Auto Order CLI — installer"

if is_termux; then
  yellow "Detected: Termux"
  pkg update -y >/dev/null
  pkg install -y nodejs-lts git >/dev/null
elif is_macos; then
  yellow "Detected: macOS"
  if ! command -v brew >/dev/null 2>&1; then
    yellow "Homebrew not found. Install it from https://brew.sh and re-run install.sh."
  fi
  if ! command -v node >/dev/null 2>&1; then
    if command -v brew >/dev/null 2>&1; then
      brew install node@20 || brew install node
    else
      red "Please install Node.js >= 20 manually, then re-run install.sh."
      exit 1
    fi
  fi
else
  yellow "Detected: Linux"
  if command -v sudo >/dev/null 2>&1; then SUDO="sudo"; else SUDO=""; fi
  if ! command -v node >/dev/null 2>&1 || ! check_node_version >/dev/null 2>&1; then
    yellow "Installing Node.js 20 via NodeSource …"
    $SUDO apt-get update -y
    $SUDO apt-get install -y curl ca-certificates gnupg git
    curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
    $SUDO apt-get install -y nodejs
  fi
fi

command -v node >/dev/null 2>&1 || { red "node binary not found"; exit 1; }
command -v npm  >/dev/null 2>&1 || { red "npm binary not found"; exit 1; }
check_node_version

bold "▶ Installing npm dependencies"
if [[ -f package-lock.json ]]; then
  npm ci --omit=dev || npm install --omit=dev
else
  npm install --omit=dev
fi

if [[ ! -f .env ]]; then
  bold "▶ Initial configuration"
  cp .env.example .env
  chmod 600 .env

  read -r -p "SMS Virtual API key (paste, leave blank to set later): " API_KEY
  read -r -p "API base URL [https://api.sms-virtual.net]: " BASE_URL
  read -r -p "OTP polling interval seconds [10]: " POLL
  read -r -p "Default auto-search-server (true/false) [true]: " AUTOSRV

  BASE_URL="${BASE_URL:-https://api.sms-virtual.net}"
  POLL="${POLL:-10}"
  AUTOSRV="${AUTOSRV:-true}"

  # Update .env in place (use a tmp file to keep things atomic).
  tmp="$(mktemp)"
  awk -v key="$API_KEY" -v base="$BASE_URL" -v poll="$POLL" -v autosrv="$AUTOSRV" '
    BEGIN { OFS="" }
    /^SMSVIRTUAL_API_BASE_URL=/   { print "SMSVIRTUAL_API_BASE_URL=", base; next }
    /^SMSVIRTUAL_API_KEY=/        { print "SMSVIRTUAL_API_KEY=", key; next }
    /^OTP_POLL_INTERVAL_SECONDS=/ { print "OTP_POLL_INTERVAL_SECONDS=", poll; next }
    /^AUTO_SEARCH_SERVER=/        { print "AUTO_SEARCH_SERVER=", autosrv; next }
    { print }
  ' .env > "$tmp"
  mv "$tmp" .env
  chmod 600 .env

  green "✓ Wrote .env (mode 0600)"
  if [[ -z "${API_KEY:-}" ]]; then
    yellow "ℹ️  You did not enter an API key. The CLI will prompt you on first run."
  fi
else
  green "✓ .env already exists (left untouched)"
fi

bold "▶ Done"
cat <<EOF

Next steps:

  Interactive menu:
    bash start.sh
       (or)  node src/index.js

  Quick commands:
    node src/index.js --help
    node src/index.js balance
    node src/index.js order --country "Indonesia" --service "WhatsApp" --qty 1

EOF
