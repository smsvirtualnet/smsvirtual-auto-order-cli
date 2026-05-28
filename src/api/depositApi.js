"use strict";

/**
 * Deposit endpoints.
 */

const client = require("./client");
const { newIdempotencyKey } = require("../utils/idempotency");

async function listDepositMethods() {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/deposits",
    contextLabel: "deposits.methods",
  });
  if (Array.isArray(result.data)) return { rows: result.data };
  if (result.raw && Array.isArray(result.raw.data)) return { rows: result.raw.data };
  if (result.data && Array.isArray(result.data.data)) return { rows: result.data.data };
  return { rows: [] };
}

async function listHistory({
  page = 1,
  pageSize = 10,
  search,
  status,
  depositMethodId,
  startDate,
  endDate,
} = {}) {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/deposits/history",
    params: {
      page,
      pageSize,
      ...(search ? { search } : {}),
      ...(status !== undefined && status !== null ? { status } : {}),
      ...(depositMethodId ? { depositMethodId } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    },
    contextLabel: "deposits.history",
  });
  const raw = result.raw && result.raw.data ? result.raw : { data: result.data };
  return {
    rows: Array.isArray(raw.data) ? raw.data : [],
    count: raw.count || raw.total || 0,
  };
}

async function requestDeposit({
  depositMethodId,
  amount,
  phoneNumber,
  idempotencyKey,
} = {}) {
  if (!depositMethodId) throw new Error("requestDeposit: depositMethodId is required");
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    throw new Error("requestDeposit: amount must be a positive number");
  }
  const key = idempotencyKey || newIdempotencyKey();
  const result = await client.request({
    method: "POST",
    url: "/v1/public/deposits/request",
    idempotencyKey: key,
    data: {
      depositMethodId,
      amount: Number(amount),
      ...(phoneNumber ? { phoneNumber } : {}),
    },
    contextLabel: "deposits.request",
    retry: false,
  });
  return result.data;
}

async function cancelDeposit(id) {
  if (!id) throw new Error("cancelDeposit: id is required");
  const idempotencyKey = newIdempotencyKey();
  const result = await client.request({
    method: "PUT",
    url: `/v1/public/deposits/cancel/${encodeURIComponent(id)}`,
    idempotencyKey,
    contextLabel: `deposits.cancel(${id})`,
    retry: false,
  });
  return result.data;
}

module.exports = {
  listDepositMethods,
  listHistory,
  requestDeposit,
  cancelDeposit,
};
