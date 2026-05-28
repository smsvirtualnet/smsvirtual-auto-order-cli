"use strict";

/**
 * Account-related endpoints under `/v1/public/*`.
 */

const client = require("./client");

async function getProfile({ apiKeyOverride } = {}) {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/profile",
    apiKeyOverride,
    contextLabel: "profile",
  });
  return result.data;
}

async function getBalance({ apiKeyOverride } = {}) {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/balance",
    apiKeyOverride,
    contextLabel: "balance",
  });
  if (result.data && typeof result.data === "object" && "balance" in result.data) {
    return result.data.balance;
  }
  return result.data;
}

async function getBalanceHistory({
  page = 1,
  pageSize = 10,
  startDate,
  endDate,
  type,
  category,
} = {}) {
  const result = await client.request({
    method: "GET",
    url: "/v1/public/balance/history",
    params: {
      page,
      pageSize,
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(type !== undefined && type !== null ? { type } : {}),
      ...(category !== undefined && category !== null ? { category } : {}),
    },
    contextLabel: "balance.history",
  });
  const raw = result.raw && result.raw.data ? result.raw : { data: result.data };
  return {
    rows: Array.isArray(raw.data) ? raw.data : [],
    count: raw.count || 0,
    totalAddition: Number(raw.totalAddition || 0),
    totalDeduction: Number(raw.totalDeduction || 0),
  };
}

module.exports = {
  getProfile,
  getBalance,
  getBalanceHistory,
};
