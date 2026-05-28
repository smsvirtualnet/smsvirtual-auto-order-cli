"use strict";

/**
 * Catalog endpoints — countries, operators, services, services/list.
 *
 * No persistent cache (the CLI has no DB). We keep a tiny in-memory cache
 * keyed by the request shape so back-to-back calls within the same CLI
 * invocation don't double-hit the API.
 */

const client = require("./client");

const CACHE_TTL_MS = 60_000;
const memoryCache = new Map();

function cacheKey(parts) {
  return parts.filter((p) => p !== undefined && p !== null).join("|");
}

function getCached(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  memoryCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function listCountries({
  page = 1,
  pageSize = 100,
  search,
  forceRefresh = false,
} = {}) {
  const key = cacheKey([
    "countries",
    page,
    pageSize,
    (search || "").toLowerCase().trim(),
  ]);
  if (!forceRefresh) {
    const cached = getCached(key);
    if (cached) return cached;
  }

  const result = await client.request({
    method: "GET",
    url: "/v1/public/countries",
    params: {
      page,
      pageSize,
      ...(search ? { search } : {}),
    },
    contextLabel: "countries",
  });
  const payload = unwrapList(result);
  setCached(key, payload);
  return payload;
}

async function listOperators({
  countryId,
  page = 1,
  pageSize = 100,
  forceRefresh = false,
} = {}) {
  const key = cacheKey(["operators", countryId, page, pageSize]);
  if (!forceRefresh) {
    const cached = getCached(key);
    if (cached) return cached;
  }
  const result = await client.request({
    method: "GET",
    url: "/v1/public/operators",
    params: {
      page,
      pageSize,
      ...(countryId ? { countryId } : {}),
    },
    contextLabel: "operators",
  });
  const payload = unwrapList(result);
  setCached(key, payload);
  return payload;
}

async function listServices({
  page = 1,
  pageSize = 100,
  search,
  categoryId,
  status,
  sort,
  forceRefresh = false,
} = {}) {
  const key = cacheKey([
    "services",
    page,
    pageSize,
    (search || "").toLowerCase().trim(),
    categoryId || "",
    status === undefined || status === null ? "" : status,
    sort || "",
  ]);
  if (!forceRefresh) {
    const cached = getCached(key);
    if (cached) return cached;
  }
  const result = await client.request({
    method: "GET",
    url: "/v1/public/services",
    params: {
      page,
      pageSize,
      ...(search ? { search } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(status !== undefined && status !== null ? { status } : {}),
      ...(sort ? { sort } : {}),
    },
    contextLabel: "services",
  });
  const payload = unwrapList(result);
  setCached(key, payload);
  return payload;
}

async function listServicesByCountry({
  countryId,
  page = 1,
  pageSize = 100,
  search,
  categoryId,
  status,
  sort = "price_asc",
  forceRefresh = false,
} = {}) {
  if (!countryId) {
    throw new Error("listServicesByCountry: countryId is required");
  }
  const key = cacheKey([
    "services-list",
    countryId,
    page,
    pageSize,
    (search || "").toLowerCase().trim(),
    categoryId || "",
    status === undefined || status === null ? "" : status,
    sort || "",
  ]);
  if (!forceRefresh) {
    const cached = getCached(key);
    if (cached) return cached;
  }
  const result = await client.request({
    method: "GET",
    url: "/v1/public/services/list",
    params: {
      countryId,
      page,
      pageSize,
      ...(search ? { search } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(status !== undefined && status !== null ? { status } : {}),
      ...(sort ? { sort } : {}),
    },
    contextLabel: "services.list",
  });
  const payload = unwrapList(result);
  setCached(key, payload);
  return payload;
}

function unwrapList(result) {
  // Backends sometimes return `{ data: [...] }` and sometimes `[...]` directly.
  if (Array.isArray(result.data)) {
    return { rows: result.data, count: result.data.length };
  }
  if (result.raw && Array.isArray(result.raw.data)) {
    return { rows: result.raw.data, count: result.raw.count || result.raw.data.length };
  }
  if (result.data && typeof result.data === "object") {
    if (Array.isArray(result.data.data)) {
      return { rows: result.data.data, count: result.data.count || result.data.data.length };
    }
  }
  return { rows: [], count: 0 };
}

module.exports = {
  listCountries,
  listOperators,
  listServices,
  listServicesByCountry,
};
