"use strict";

/**
 * HTTP client wrapper around axios.
 *
 * Responsibilities:
 *   - Always send `x-api-key` from the live config (so post-setup updates
 *     take effect without restart).
 *   - Translate axios errors into `ApiError` via `fromAxiosError`.
 *   - Light retry-on-retryable for transient errors (network, 429, 5xx).
 *   - Mask `x-api-key` and Authorization headers when DEBUG is on.
 */

const axios = require("axios");
const { config, applyApiKey, applyBaseUrl } = require("../config");
const { fromAxiosError, ApiError } = require("../utils/errors");
const { maskApiKey } = require("../utils/formatter");

let instance = null;

function getAxios() {
  if (!instance) {
    instance = axios.create({
      timeout: config.api.timeoutMs,
      headers: {
        Accept: "application/json",
        "User-Agent": "smsvirtual-auto-order-cli/1.0.0",
      },
      validateStatus: () => true, // we inspect status manually below
    });
  }
  return instance;
}

function setApiKey(value) {
  applyApiKey(value);
}

function setBaseUrl(value) {
  applyBaseUrl(value);
}

function buildUrl(pathname) {
  if (/^https?:\/\//.test(pathname)) return pathname;
  const base = config.api.baseUrl.replace(/\/+$/, "");
  const tail = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${base}${tail}`;
}

function debugLog(label, payload) {
  if (!config.cli.debug) return;
  // Headers may carry the API key — mask it before printing.
  const safe = JSON.parse(JSON.stringify(payload));
  if (safe && safe.headers) {
    if (safe.headers["x-api-key"]) {
      safe.headers["x-api-key"] = maskApiKey(safe.headers["x-api-key"]);
    }
    if (safe.headers.Authorization) safe.headers.Authorization = "***";
  }
  // eslint-disable-next-line no-console
  console.log(`[debug] ${label}`, JSON.stringify(safe, null, 2));
}

/**
 * Issue a request. Returns `{ data, raw, status }`.
 * Throws an `ApiError` for any non-2xx response.
 */
async function request({
  method,
  url,
  params,
  data,
  apiKeyOverride,
  idempotencyKey,
  contextLabel,
  retry = true,
  maxAttempts = 3,
} = {}) {
  if (!url) throw new Error("api.client.request: url required");
  const finalUrl = buildUrl(url);
  const apiKey = apiKeyOverride || config.api.apiKey;

  if (!apiKey) {
    throw new ApiError({
      code: "Unauthorized",
      message: "No SMS Virtual API key configured.",
    });
  }

  const headers = {
    "x-api-key": apiKey,
    "Content-Type": "application/json",
  };
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
    headers["idempotency-key"] = idempotencyKey;
  }

  let lastErr = null;
  const attempts = retry ? Math.max(1, maxAttempts) : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    debugLog(`[${contextLabel || method.toUpperCase()}] attempt ${attempt}`, {
      method,
      url: finalUrl,
      params,
      headers,
      data,
    });
    let resp;
    try {
      resp = await getAxios().request({
        method,
        url: finalUrl,
        params,
        data,
        headers,
      });
    } catch (err) {
      // axios threw before getting a response (network, timeout, dns).
      const apiErr = fromAxiosError(err, contextLabel || method);
      if (apiErr.retryable && attempt < attempts) {
        await sleep(backoffMs(attempt));
        lastErr = apiErr;
        continue;
      }
      throw apiErr;
    }

    debugLog(`[${contextLabel || method.toUpperCase()}] response ${resp.status}`, {
      status: resp.status,
      data: resp.data,
    });

    if (resp.status >= 200 && resp.status < 300) {
      const body = resp.data;
      const data = body && typeof body === "object" && body.data !== undefined
        ? body.data
        : body;
      return { data, raw: body, status: resp.status };
    }

    const apiErr = fromAxiosError(
      { response: resp, message: `HTTP ${resp.status}` },
      contextLabel || method
    );
    if (apiErr.retryable && attempt < attempts) {
      await sleep(backoffMs(attempt));
      lastErr = apiErr;
      continue;
    }
    throw apiErr;
  }
  throw lastErr || new ApiError({ code: "UNKNOWN" });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt) {
  // 500ms, 1500ms, 3000ms ...
  return Math.min(5000, 250 * Math.pow(2, attempt));
}

module.exports = {
  request,
  setApiKey,
  setBaseUrl,
};
