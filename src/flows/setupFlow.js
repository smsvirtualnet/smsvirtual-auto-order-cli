"use strict";

/**
 * First-run / re-config flow.
 *
 * - If `.env` is missing or `SMSVIRTUAL_API_KEY` is empty, prompt the user
 *   for the key (and optionally base URL).
 * - Validate the key by calling `/v1/public/profile`.
 * - On success, optionally write the values back to `.env` (mode 0600).
 * - Show profile and balance summary.
 */

const fs = require("fs");
const accountApi = require("../api/accountApi");
const renderer = require("../cli/renderer");
const prompts = require("../cli/prompts");
const validator = require("../utils/validator");
const fmt = require("../utils/formatter");
const { ApiError } = require("../utils/errors");
const {
  config,
  applyApiKey,
  applyBaseUrl,
  saveToDotEnv,
  hasApiKey,
  ENV_FILE,
} = require("../config");

async function ensureSetup({ force = false } = {}) {
  const dotEnvExists = fs.existsSync(ENV_FILE);

  if (force || !hasApiKey() || !dotEnvExists) {
    renderer.heading("🔑 SMS Virtual setup");
    if (!dotEnvExists) {
      renderer.info(
        "No .env detected. Let's collect the API key for this CLI session."
      );
    } else if (!hasApiKey()) {
      renderer.info("SMSVIRTUAL_API_KEY is empty in .env.");
    } else if (force) {
      renderer.info("Updating SMS Virtual API key.");
    }

    let baseUrl = config.api.baseUrl;
    const wantBaseUrl = await prompts.confirm({
      message: `Use API base URL: ${baseUrl} ?`,
      default: true,
    });
    if (!wantBaseUrl) {
      const newUrl = await prompts.input({
        message: "API base URL",
        default: baseUrl,
        validate: (v) =>
          validator.isValidUrl(v) || "Must be an http(s) URL.",
      });
      baseUrl = newUrl.trim().replace(/\/+$/, "");
      applyBaseUrl(baseUrl);
    }

    const apiKey = await prompts.password({
      message: "Paste your SMS Virtual API key",
      validate: (v) =>
        validator.isValidApiKeyFormat(v) ||
        "API key looks invalid (expected at least 8 characters, alphanumeric).",
    });
    applyApiKey(apiKey.trim());

    await renderer.withSpinner("Validating API key …", async () => {
      try {
        await accountApi.getProfile();
      } catch (err) {
        if (err instanceof ApiError && err.code === "Unauthorized") {
          throw new ApiError({
            code: "Unauthorized",
            message:
              "API key was rejected. Double-check the key in your SMS Virtual dashboard.",
          });
        }
        throw err;
      }
    });
    renderer.success("API key validated.");

    const save = await prompts.confirm({
      message: "Save these values to .env for next time?",
      default: true,
    });
    if (save) {
      saveToDotEnv({ apiKey, baseUrl });
      renderer.success(`Saved to ${ENV_FILE} (mode 0600).`);
    } else {
      renderer.info("Values kept in memory for this session only.");
    }
  }

  await showAccountSummary();
}

async function showAccountSummary() {
  try {
    const [profile, balance] = await Promise.all([
      accountApi.getProfile(),
      accountApi.getBalance(),
    ]);
    renderer.printProfile(profile);
    renderer.printBalance(balance);
    renderer.dim(`API key in use: ${fmt.maskApiKey(config.api.apiKey)}`);
  } catch (err) {
    renderer.printApiError(err);
  }
}

async function runSetupCommand() {
  await ensureSetup({ force: true });
}

module.exports = {
  ensureSetup,
  showAccountSummary,
  runSetupCommand,
};
