"use strict";

/**
 * Error helpers for the CLI.
 *
 * `ApiError` wraps any failure that came back from SMS Virtual (or the
 * network) into a structured shape with a friendly user-facing message,
 * the HTTP status, and the upstream code when present.
 */

const FRIENDLY_BY_CODE = {
  Unauthorized:
    "Your SMS Virtual API key was rejected. Run `setup` to enter a new key.",
  Forbidden: "Your account is not allowed to perform this action.",
  NOT_FOUND: "The requested resource was not found.",
  VALIDATION_FAILED: "The request was rejected: validation failed.",
  NO_NUMBERS:
    "No numbers are available right now for the selected service/operator. " +
    "Try a different operator or price tier.",
  BAD_SERVICE: "The selected service is unavailable for that country.",
  BANNED: "Your account is currently restricted by SMS Virtual.",
  INSUFFICIENT_BALANCE:
    "Insufficient balance. Top up via the Deposit menu and try again.",
  RATE_LIMITED: "Rate limit hit. Please wait a few seconds and retry.",
  NETWORK_TIMEOUT: "The SMS Virtual API timed out. Check your connection.",
  NETWORK_ERROR: "Network error reaching the SMS Virtual API.",
  SERVER_ERROR: "SMS Virtual returned a server error. Try again shortly.",
  UNKNOWN: "Unexpected error from SMS Virtual.",
};

class ApiError extends Error {
  constructor({ code, message, friendly, status, retryable, cause }) {
    super(message || friendly || code || "ApiError");
    this.name = "ApiError";
    this.code = code || "UNKNOWN";
    this.friendly = friendly || FRIENDLY_BY_CODE[this.code] || this.message;
    this.status = status || null;
    this.retryable = !!retryable;
    if (cause) this.cause = cause;
  }
}

/** Translate an axios-style error into a clean `ApiError`. */
function fromAxiosError(err, contextLabel = "request") {
  if (!err) return new ApiError({ code: "UNKNOWN", message: "Unknown error" });

  if (err.code === "ECONNABORTED" || /timeout/i.test(err.message || "")) {
    return new ApiError({
      code: "NETWORK_TIMEOUT",
      message: `${contextLabel}: timeout`,
      status: null,
      retryable: true,
      cause: err,
    });
  }
  if (err.code === "ENOTFOUND" || err.code === "ECONNREFUSED" || err.code === "ECONNRESET") {
    return new ApiError({
      code: "NETWORK_ERROR",
      message: `${contextLabel}: ${err.code}`,
      retryable: true,
      cause: err,
    });
  }

  const status = err.response && err.response.status;
  const body = err.response && err.response.data;
  const upstreamCode =
    (body && (body.code || body.error || body.errorCode)) || null;
  const upstreamMessage =
    (body && (body.message || body.error_description)) || null;

  // Common upstream code -> friendly message
  if (upstreamCode && FRIENDLY_BY_CODE[upstreamCode]) {
    return new ApiError({
      code: upstreamCode,
      message: upstreamMessage || upstreamCode,
      status,
      retryable: false,
      cause: err,
    });
  }

  // Insufficient balance often reported via plain message text.
  if (
    upstreamMessage &&
    /insufficient (balance|funds)/i.test(upstreamMessage)
  ) {
    return new ApiError({
      code: "INSUFFICIENT_BALANCE",
      message: upstreamMessage,
      status,
      retryable: false,
      cause: err,
    });
  }

  switch (status) {
    case 401:
      return new ApiError({
        code: "Unauthorized",
        message: upstreamMessage || "Unauthorized",
        status,
        cause: err,
      });
    case 403:
      return new ApiError({
        code: "Forbidden",
        message: upstreamMessage || "Forbidden",
        status,
        cause: err,
      });
    case 404:
      return new ApiError({
        code: "NOT_FOUND",
        message: upstreamMessage || "Not found",
        status,
        cause: err,
      });
    case 422:
      return new ApiError({
        code: "VALIDATION_FAILED",
        message: upstreamMessage || "Validation failed",
        status,
        cause: err,
      });
    case 429:
      return new ApiError({
        code: "RATE_LIMITED",
        message: upstreamMessage || "Rate limited",
        status,
        retryable: true,
        cause: err,
      });
    default:
      if (status && status >= 500 && status < 600) {
        return new ApiError({
          code: "SERVER_ERROR",
          message: upstreamMessage || `Server error ${status}`,
          status,
          retryable: true,
          cause: err,
        });
      }
      return new ApiError({
        code: upstreamCode || "UNKNOWN",
        message: upstreamMessage || err.message || "Unknown error",
        status,
        cause: err,
      });
  }
}

function toFriendlyMessage(err) {
  if (err instanceof ApiError) return err.friendly;
  return (err && err.message) || "Unexpected error";
}

module.exports = {
  ApiError,
  fromAxiosError,
  toFriendlyMessage,
  FRIENDLY_BY_CODE,
};
