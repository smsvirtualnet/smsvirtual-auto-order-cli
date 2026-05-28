"use strict";

/**
 * Order endpoints.
 *
 * Mutations (POST/PUT) always carry an `Idempotency-Key`.
 */

const client = require("./client");
const { newIdempotencyKey } = require("../utils/idempotency");

async function listHistory({
  page = 1,
  pageSize = 10,
  search,
  status,
  startDate,
  endDate,
} = {}) {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/orders/history",
    params: {
      page,
      pageSize,
      ...(search ? { search } : {}),
      ...(status !== undefined && status !== null ? { status } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    },
    contextLabel: "orders.history",
  });
  const raw = result.raw && result.raw.data ? result.raw : { data: result.data };
  return {
    rows: Array.isArray(raw.data) ? raw.data : [],
    count: raw.count || raw.total || 0,
  };
}

async function listHistoryActivation({
  page = 1,
  pageSize = 10,
  search,
  status,
  startDate,
  endDate,
} = {}) {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/orders/history-activation",
    params: {
      page,
      pageSize,
      ...(search ? { search } : {}),
      ...(status !== undefined && status !== null ? { status } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    },
    contextLabel: "orders.history-activation",
  });
  const raw = result.raw && result.raw.data ? result.raw : { data: result.data };
  return {
    rows: Array.isArray(raw.data) ? raw.data : [],
    count: raw.count || raw.total || 0,
  };
}

async function listOngoingActivation() {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/orders/ongoing-activation",
    contextLabel: "orders.ongoing-activation",
  });
  if (Array.isArray(result.data)) return { rows: result.data };
  if (result.data && Array.isArray(result.data.data)) return { rows: result.data.data };
  if (result.raw && Array.isArray(result.raw.data)) return { rows: result.raw.data };
  if (result.data && typeof result.data === "object") return { rows: [result.data] };
  return { rows: [] };
}

async function requestSingleService({
  serviceCountryPriceId,
  operatorId,
  quantity = 1,
  autoSearchServer = false,
  idempotencyKey,
} = {}) {
  if (!serviceCountryPriceId) {
    throw new Error("requestSingleService: serviceCountryPriceId is required");
  }
  const key = idempotencyKey || newIdempotencyKey();
  const result = await client.request({
    method: "POST",
    url: "/v1/public/orders/request-single-service",
    idempotencyKey: key,
    data: {
      serviceCountryPriceId,
      ...(operatorId ? { operatorId } : {}),
      quantity,
      autoSearchServer: !!autoSearchServer,
    },
    contextLabel: "orders.request-single-service",
    retry: false,
  });
  return result.data;
}

async function getStatus(id) {
  if (!id) throw new Error("getStatus: id is required");
  const result = await client.request({
    method: "GET",
    url: `/v1/public/orders/getStatus/${encodeURIComponent(id)}`,
    contextLabel: `orders.getStatus(${id})`,
  });
  return result.data;
}

async function markReady(id) {
  return mutate("PUT", `/v1/public/orders/ready/${encodeURIComponent(id)}`, `orders.ready(${id})`);
}

async function resend(id) {
  return mutate("PUT", `/v1/public/orders/resend/${encodeURIComponent(id)}`, `orders.resend(${id})`);
}

async function cancel(id) {
  return mutate("PUT", `/v1/public/orders/cancel/${encodeURIComponent(id)}`, `orders.cancel(${id})`);
}

async function complete(id) {
  return mutate("PUT", `/v1/public/orders/complete/${encodeURIComponent(id)}`, `orders.complete(${id})`);
}

async function mutate(method, url, label) {
  const idempotencyKey = newIdempotencyKey();
  const result = await client.request({
    method,
    url,
    idempotencyKey,
    contextLabel: label,
    retry: false,
  });
  return result.data;
}

module.exports = {
  listHistory,
  listHistoryActivation,
  listOngoingActivation,
  requestSingleService,
  getStatus,
  markReady,
  resend,
  cancel,
  complete,
};
