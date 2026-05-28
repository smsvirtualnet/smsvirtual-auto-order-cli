"use strict";

/**
 * Runtime configuration for the SMS Virtual Auto Order CLI.
 *
 * The config object is mutable on purpose: when the user runs the CLI for
 * the first time (no `.env`, or empty SMSVIRTUAL_API_KEY) the setup flow
 * collects the missing values interactively and writes them back via
 * `applyApiKey()` and `saveToDotEnv()`.
 */

const path = require("path");
const fs = require("fs");
require("dotenv").config({
  path: path.resolve(__dirname, "..", ".env"),
});

const PROJECT_ROOT = path.resolve(__dirname, "..");
const ENV_FILE = path.join(PROJECT_ROOT, ".env");
const ENV_EXAMPLE_FILE = path.join(PROJECT_ROOT, ".env.example");

function asString(value, fallback = "") {
  if (value === undefined || value === null) return fallback;
  return String(value).trim();
}

function asInt(value, fallback) {
  const n = parseInt(asString(value), 10);
  return Number.isFinite(n) ? n : fallback;
}

function asBool(value, fallback = false) {
  const v = asString(value).toLowerCase();
  if (v === "true" || v === "1" || v === "yes" || v === "y") return true;
  if (v === "false" || v === "0" || v === "no" || v === "n") return false;
  return fallback;
}

const config = {
  projectRoot: PROJECT_ROOT,
  envFile: ENV_FILE,
  api: {
    baseUrl: asString(
      process.env.SMSVIRTUAL_API_BASE_URL,
      "https://api.sms-virtual.net"
    ).replace(/\/+$/, ""),
    apiKey: asString(process.env.SMSVIRTUAL_API_KEY),
    timeoutMs: asInt(process.env.SMSVIRTUAL_TIMEOUT_MS, 15000),
  },
  cli: {
    pollIntervalSeconds: Math.max(
      5,
      asInt(process.env.OTP_POLL_INTERVAL_SECONDS, 10)
    ),
    pageSize: Math.max(1, Math.min(100, asInt(process.env.DEFAULT_PAGE_SIZE, 10))),
    autoSearchServer: asBool(process.env.AUTO_SEARCH_SERVER, true),
    debug: asBool(process.env.DEBUG, false),
  },
};

/** Update the in-memory config with a freshly-entered API key. */
function applyApiKey(apiKey) {
  config.api.apiKey = String(apiKey || "").trim();
}

function applyBaseUrl(url) {
  if (url && /^https?:\/\//.test(url)) {
    config.api.baseUrl = String(url).replace(/\/+$/, "");
  }
}

/**
 * Persist a partial set of values back into `.env`. Creates `.env` from the
 * example template if missing. Preserves any unrelated keys/comments.
 *
 * Accepts: { apiKey, baseUrl, pollIntervalSeconds, autoSearchServer, debug }
 */
function saveToDotEnv(patch = {}) {
  ensureDotEnvFile();
  const current = fs.readFileSync(ENV_FILE, "utf8");
  const lines = current.split(/\r?\n/);

  const replacements = {};
  if (patch.apiKey !== undefined) replacements.SMSVIRTUAL_API_KEY = patch.apiKey;
  if (patch.baseUrl !== undefined) replacements.SMSVIRTUAL_API_BASE_URL = patch.baseUrl;
  if (patch.pollIntervalSeconds !== undefined) {
    replacements.OTP_POLL_INTERVAL_SECONDS = String(patch.pollIntervalSeconds);
  }
  if (patch.autoSearchServer !== undefined) {
    replacements.AUTO_SEARCH_SERVER = patch.autoSearchServer ? "true" : "false";
  }
  if (patch.debug !== undefined) {
    replacements.DEBUG = patch.debug ? "true" : "false";
  }

  const seen = new Set();
  const next = lines.map((line) => {
    const m = line.match(/^([A-Z0-9_]+)\s*=/);
    if (!m) return line;
    const key = m[1];
    if (replacements[key] !== undefined) {
      seen.add(key);
      return `${key}=${replacements[key]}`;
    }
    return line;
  });

  for (const [key, value] of Object.entries(replacements)) {
    if (!seen.has(key)) next.push(`${key}=${value}`);
  }

  fs.writeFileSync(ENV_FILE, next.join("\n"), { mode: 0o600 });
  fs.chmodSync(ENV_FILE, 0o600);
}

function ensureDotEnvFile() {
  if (fs.existsSync(ENV_FILE)) return;
  if (fs.existsSync(ENV_EXAMPLE_FILE)) {
    fs.copyFileSync(ENV_EXAMPLE_FILE, ENV_FILE);
  } else {
    fs.writeFileSync(ENV_FILE, "");
  }
  fs.chmodSync(ENV_FILE, 0o600);
}

function hasApiKey() {
  return Boolean(config.api.apiKey && config.api.apiKey.length >= 8);
}

module.exports = {
  config,
  applyApiKey,
  applyBaseUrl,
  saveToDotEnv,
  hasApiKey,
  ENV_FILE,
};
