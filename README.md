# SMS Virtual Auto Order CLI

A self-contained terminal CLI for the SMS Virtual public API. Order virtual
phone numbers, watch incoming OTPs, manage activations, and create deposits
without writing a single line of integration code.

No database. No Telegram bot. Just a Node.js script that runs on Termux,
macOS, and any modern Linux box.

---

## Table of contents

- [What this tool does](#what-this-tool-does)
- [Features](#features)
- [Requirements](#requirements)
- [How to get an SMS Virtual API key](#how-to-get-an-sms-virtual-api-key)
- [Install — Termux on Android](#install--termux-on-android)
- [Install — Linux VPS (Ubuntu / Debian)](#install--linux-vps-ubuntu--debian)
- [Install — macOS](#install--macos)
- [Configuration (`.env`)](#configuration-env)
- [Interactive mode](#interactive-mode)
- [Quick command mode](#quick-command-mode)
- [Command reference](#command-reference)
- [Updating](#updating)
- [Troubleshooting](#troubleshooting)
- [Security notes](#security-notes)
- [Project layout](#project-layout)
- [License](#license)

---

## What this tool does

SMS Virtual sells short-lived virtual phone numbers for SMS verification.
This CLI wraps the public REST API at `https://api.sms-virtual.net` so you
can:

- Browse countries, services, operators, and price tiers.
- Place orders end-to-end with confirmation before any paid action.
- Wait for the OTP to arrive (auto-poll, no manual refreshing).
- Cancel, mark ready, resend, or complete activations.
- Top up your balance via the Deposit menu and view history.

Use it directly from Termux on a phone or from any SSH session.

---

## Features

- 🧭 **Interactive menu** with multi-step pickers for country, service,
  operator, price tier, and quantity.
- ⚡ **Quick commands** for one-shot ordering, balance checks, and CI use.
- 🛎 **OTP auto-poll** — start the watcher and walk away; the CLI prints
  the OTP the moment it arrives.
- 🔒 **Idempotency keys** on every POST/PUT so retries can never charge
  you twice.
- 🔐 **API key safety** — never logged in plaintext, masked everywhere
  (`abcd****wxyz`).
- 🛡 **Confirmation gates** before any paid action (orders, deposits,
  cancels, completions).
- 🌐 **Catalog cache** in process memory so back-to-back menu screens
  don't spam the API.
- 🧰 **No database**. State for active orders is fetched from the API
  every time. The only on-disk file the CLI touches is `.env`.
- 🐛 **DEBUG mode** prints raw request/response bodies (off by default).

---

## Requirements

- Node.js **20 or newer** (the installer can install it for you).
- An SMS Virtual account with a valid API key.
- Outbound HTTPS access to `https://api.sms-virtual.net`.

---

## How to get an SMS Virtual API key

1. Log in at <https://sms-virtual.net>.
2. Open **Profile → API Key**.
3. Click **Generate** if you don't already have a key.
4. Copy the value (starts with letters/digits, at least 16 characters).

You'll paste this into the CLI on first run, or into `.env` directly.

---

## Install — Termux on Android

```bash
# Get Termux from F-Droid: https://f-droid.org/packages/com.termux/
pkg update -y
pkg install -y git nodejs-lts
git clone https://github.com/smsvirtualnet/smsvirtual-auto-order-cli.git
cd smsvirtual-auto-order-cli
bash install.sh
```

`install.sh` will install Node, run `npm install`, and prompt you for the
API key, base URL, polling interval, and auto-search-server default.

Start it:

```bash
bash start.sh
# or
node src/index.js
```

To keep the CLI session alive while the screen is off, install
[Termux:Boot](https://wiki.termux.com/wiki/Termux:Boot) and use Termux's
"Acquire Wakelock" notification.

---

## Install — Linux VPS (Ubuntu / Debian)

```bash
sudo apt-get update
sudo apt-get install -y git
git clone https://github.com/smsvirtualnet/smsvirtual-auto-order-cli.git
cd smsvirtual-auto-order-cli
bash install.sh
```

The installer adds Node 20 from NodeSource if you don't already have it,
runs `npm install`, and prompts for the initial config.

---

## Install — macOS

```bash
# Make sure Homebrew is available (https://brew.sh).
brew install node@20
git clone https://github.com/smsvirtualnet/smsvirtual-auto-order-cli.git
cd smsvirtual-auto-order-cli
bash install.sh
```

---

## Configuration (`.env`)

The installer creates `.env` (mode `0600`) and walks you through the
common values. You can also edit it directly.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SMSVIRTUAL_API_BASE_URL` | no | Base URL. Default `https://api.sms-virtual.net`. |
| `SMSVIRTUAL_API_KEY` | yes (or set via runtime prompt) | Your `x-api-key`. |
| `SMSVIRTUAL_TIMEOUT_MS` | no | Outbound timeout (default 15000). |
| `OTP_POLL_INTERVAL_SECONDS` | no | Seconds between OTP polls (min 5, default 10). |
| `DEFAULT_PAGE_SIZE` | no | Default page size for tables (default 10). |
| `AUTO_SEARCH_SERVER` | no | Default for the order toggle (`true` / `false`). |
| `DEBUG` | no | Print raw API request/response bodies. Default `false`. |

If `.env` is missing or `SMSVIRTUAL_API_KEY` is empty on first run, the
CLI prompts you and offers to write the key back to `.env`.

---

## Interactive mode

```bash
node src/index.js
# or
bash start.sh
```

You'll see the main menu:

```
1. Profile
2. Balance
3. Order Number
4. Active Orders
5. Check OTP by Activation ID
6. Order History
7. Activation History
8. Deposit
9. Balance History
10. Settings
0. Exit
```

The order flow walks you through:

1. Pick a country (search by name).
2. Pick a service (sorted cheapest first).
3. Pick a price tier.
4. Pick an operator (or `Any operator`).
5. Set quantity (1–20).
6. Toggle auto-search-server.
7. Confirm the estimated total.
8. Place the order.

Right after the order is placed, you can:

- Wait for OTP (auto-poll).
- Check OTP / status once.
- Mark Ready / Resend / Cancel / Complete.

Press `Ctrl+C` at any time to abort the current step. Press it twice to
force-quit.

---

## Quick command mode

Every interactive screen has a corresponding non-interactive command for
shell automation. Use `--help` on any sub-command to see options.

```bash
node src/index.js --help
node src/index.js balance
node src/index.js profile
node src/index.js active

# One-shot order: cheapest available price, prompt for confirmation.
node src/index.js order --country "Indonesia" --service "WhatsApp" --qty 1

# One-shot order with explicit operator and skip confirmation.
node src/index.js order \
  --country "Indonesia" \
  --service "WhatsApp" \
  --operator "Telkomsel" \
  --qty 1 \
  --auto-search-server \
  --yes

# Check OTP / status by activation id.
node src/index.js otp --id <activationId>

# Cancel / complete by id.
node src/index.js cancel --id <activationId>
node src/index.js complete --id <activationId>

# Deposit (interactive method picker, then submit COIN amount).
node src/index.js deposit --amount 50000
```

After a successful quick `order`, the CLI offers OTP polling just like
the interactive flow.

---

## Command reference

```
profile                  Show your account profile
balance                  Show current balance
order [options]          Place a single-service order
  -c, --country          (required) Country name or code
  -s, --service          (required) Service name or code
  -o, --operator         Operator name (defaults to Any)
  -q, --qty              Quantity 1-20 (default 1)
  --auto-search-server   Enable auto-search-server
  --no-auto-search-server Disable auto-search-server
  -y, --yes              Skip the confirmation prompt
active                   List currently active orders
otp --id <id>            Check OTP / status by activation id
ready --id <id>          Mark an activation ready
resend --id <id>         Request OTP resend
cancel --id <id>         Cancel an activation (with confirmation)
complete --id <id>       Complete an activation (with confirmation)
deposit -a <amount>      Create a deposit request (in COIN)
history [filters]        Order history
activation-history […]   Activation history
balance-history […]      Balance history
setup                    Re-enter API key / base URL
```

Common filter flags for the history sub-commands:

```
-p, --page <n>          Page (default 1)
--page-size <n>         Page size
-s, --search <text>     Free-text search
--status <status>       Filter by numeric status code
--start-date YYYY-MM-DD
--end-date   YYYY-MM-DD
```

---

## Updating

Pull the latest code and reinstall dependencies:

```bash
cd smsvirtual-auto-order-cli
git pull --ff-only
npm install --omit=dev
```

No migrations to worry about — the CLI is stateless apart from `.env`.

---

## Troubleshooting

### "Your SMS Virtual API key was rejected"

- Re-open the SMS Virtual dashboard and confirm the key is still active.
- Generate a new key, then run `node src/index.js setup` to update.
- Confirm `SMSVIRTUAL_API_BASE_URL` points at the right environment.

### "No numbers are available right now"

That price tier or operator combination has zero stock. In the order
flow:

- Pick a different price tier (the picker shows them sorted cheapest
  first; the cheapest tier is sometimes empty).
- Choose **Any operator**.
- Toggle **auto-search-server** so the API can fall through to the next
  available server.

### OTP never arrives

- Confirm the activation is still in `PENDING` / `READY` / `RESEND`
  status (use `otp --id <id>`).
- Increase `OTP_POLL_INTERVAL_SECONDS` if you've been rate-limited.
- Try `Resend OTP` once — some sender networks need a second nudge.

### `command not found: node` on Termux

Termux's package set ships LTS Node under `nodejs-lts`:

```bash
pkg install -y nodejs-lts
```

If you already have a different Node installed, ensure
`node -v` reports `v20.x.x` or newer.

### `command not found: smsvirtual`

The `bin` entry only takes effect if you `npm link` or install globally:

```bash
npm install -g .
smsvirtual --help
```

Otherwise just call `node src/index.js …` (or `bash start.sh`).

### Rate-limited (HTTP 429)

The CLI retries transient failures with exponential backoff. If you keep
hitting limits, slow the OTP watcher with
`OTP_POLL_INTERVAL_SECONDS=20` (or higher) and avoid running many
concurrent quick commands.

### How do I see the raw request/response?

Run with `DEBUG=true`:

```bash
DEBUG=true node src/index.js balance
```

This prints request URL, params, masked headers, and response body. Turn
it off again afterwards.

---

## Security notes

- `.env` is mode `0600` after install. Don't commit it.
- The CLI only ever sends your API key to `SMSVIRTUAL_API_BASE_URL`.
- Logs always mask the API key (`abcd****wxyz`) and phone middles.
- Mutations carry an `Idempotency-Key` so a retry after a network blip
  never produces a duplicate order or deposit.
- Cancel and complete actions always ask for confirmation in the
  interactive flow. Quick commands respect `--yes` only on `order`.
- If you suspect your key is leaked, rotate it from the SMS Virtual
  dashboard and run `node src/index.js setup` to update `.env`.

---

## Project layout

```
smsvirtual-auto-order-cli/
├── package.json
├── .env.example
├── install.sh                  # Termux / Linux / macOS bootstrap
├── start.sh                    # foreground launcher
├── README.md
└── src/
    ├── index.js                # entrypoint (commander + interactive default)
    ├── config.js               # .env loader + interactive override
    ├── api/
    │   ├── client.js           # axios + Idempotency-Key + retry
    │   ├── accountApi.js       # profile, balance, balance/history
    │   ├── catalogApi.js       # countries, operators, services
    │   ├── orderApi.js         # orders/* (history, request, status, …)
    │   └── depositApi.js       # deposits/* (methods, request, history, cancel)
    ├── cli/
    │   ├── menu.js             # main interactive menu loop
    │   ├── prompts.js          # @inquirer/prompts wrapper (lazy ESM import)
    │   ├── renderer.js         # tables, spinners, colored output
    │   └── commands.js         # commander command handlers
    ├── flows/
    │   ├── setupFlow.js        # first-run / re-config
    │   ├── orderFlow.js        # full order flow + OTP auto-poll
    │   ├── activeOrdersFlow.js # active list + per-activation actions
    │   ├── depositFlow.js      # method picker + deposit creator
    │   └── historyFlow.js      # order / activation / balance history
    └── utils/
        ├── errors.js           # ApiError + axios → friendly translator
        ├── formatter.js        # money, dates, tables, masking
        ├── idempotency.js      # uuid v4 keys via crypto.randomUUID
        └── validator.js        # input validation + small parsers
```

---

## License

MIT © 2026. This project is not affiliated with SMS Virtual; it's a
community-maintained CLI client for the public API.
