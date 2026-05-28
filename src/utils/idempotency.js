"use strict";

/**
 * UUID v4 idempotency keys for safe retry on POST/PUT mutations.
 *
 * `crypto.randomUUID` ships with Node 16+, so we don't pull in `uuid` for
 * this — keeps cold-start fast.
 */

const { randomUUID } = require("crypto");

function newIdempotencyKey() {
  if (typeof randomUUID === "function") {
    return randomUUID();
  }
  // Defensive fallback (Node < 16). Should never trigger on engines>=20.
  return Array.from({ length: 4 }, () =>
    Math.random().toString(16).slice(2, 10)
  ).join("-");
}

module.exports = { newIdempotencyKey };
