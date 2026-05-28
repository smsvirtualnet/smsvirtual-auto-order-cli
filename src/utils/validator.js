"use strict";

/**
 * Input validation + light parsing helpers.
 */

const ApiKeyShape = /^[A-Za-z0-9_\-:.]{8,}$/;
const PositiveIntShape = /^[0-9]{1,9}$/;

function isValidApiKeyFormat(value) {
  return typeof value === "string" && ApiKeyShape.test(value.trim());
}

function isPositiveInt(value, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= min && value <= max;
  }
  if (typeof value !== "string") return false;
  if (!PositiveIntShape.test(value.trim())) return false;
  const n = Number(value.trim());
  return n >= min && n <= max;
}

function parseInteger(value, fallback = null) {
  const n = Number.parseInt(String(value || "").trim(), 10);
  return Number.isFinite(n) ? n : fallback;
}

function isValidUrl(value) {
  return typeof value === "string" && /^https?:\/\/[^\s]+$/i.test(value.trim());
}

/** Trim, drop control chars, cap length. */
function cleanText(value, maxLength = 80) {
  const v = String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (v.length > maxLength) return v.slice(0, maxLength);
  return v;
}

module.exports = {
  isValidApiKeyFormat,
  isPositiveInt,
  parseInteger,
  isValidUrl,
  cleanText,
};
