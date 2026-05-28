"use strict";

/**
 * History flows: order history, activation history, balance history.
 *
 * All three support the same set of filters: page, search, status,
 * startDate, endDate. The interactive menu collects them up-front; the
 * quick commands accept them as flags.
 */

const renderer = require("../cli/renderer");
const prompts = require("../cli/prompts");
const orderApi = require("../api/orderApi");
const accountApi = require("../api/accountApi");
const validator = require("../utils/validator");
const { config } = require("../config");

async function showOrderHistory(opts = {}) {
  const filters = await collectFilters(opts);
  const { rows } = await renderer.withSpinner(
    "Loading order history …",
    async () =>
      orderApi.listHistory({
        page: filters.page,
        pageSize: filters.pageSize,
        search: filters.search,
        status: filters.status,
        startDate: filters.startDate,
        endDate: filters.endDate,
      })
  );
  renderer.printOrderHistory(rows);
}

async function showActivationHistory(opts = {}) {
  const filters = await collectFilters(opts);
  const { rows } = await renderer.withSpinner(
    "Loading activation history …",
    async () =>
      orderApi.listHistoryActivation({
        page: filters.page,
        pageSize: filters.pageSize,
        search: filters.search,
        status: filters.status,
        startDate: filters.startDate,
        endDate: filters.endDate,
      })
  );
  renderer.printActivationHistory(rows);
}

async function showBalanceHistory(opts = {}) {
  const filters = await collectFilters(opts);
  const result = await renderer.withSpinner(
    "Loading balance history …",
    async () =>
      accountApi.getBalanceHistory({
        page: filters.page,
        pageSize: filters.pageSize,
        startDate: filters.startDate,
        endDate: filters.endDate,
      })
  );
  renderer.printBalanceHistory(result);
}

async function collectFilters(presets = {}) {
  // For quick commands, presets carry every value already.
  if (presets.nonInteractive) {
    return {
      page: presets.page || 1,
      pageSize: presets.pageSize || config.cli.pageSize,
      search: presets.search || undefined,
      status:
        presets.status === undefined || presets.status === null
          ? undefined
          : Number(presets.status),
      startDate: presets.startDate || undefined,
      endDate: presets.endDate || undefined,
    };
  }

  const useDefault = await prompts.confirm({
    message: "Use default filters (page 1, no search, no date range)?",
    default: true,
  });
  if (useDefault) {
    return {
      page: 1,
      pageSize: config.cli.pageSize,
    };
  }

  const page = await prompts.number({
    message: "Page",
    default: 1,
    min: 1,
    max: 1000,
  });
  const pageSize = await prompts.number({
    message: "Page size",
    default: config.cli.pageSize,
    min: 1,
    max: 100,
  });
  const search = validator.cleanText(
    await prompts.input({ message: "Search (blank to skip)", default: "" }),
    60
  );
  const status = await prompts.input({
    message: "Status code (blank to skip)",
    default: "",
  });
  const startDate = (
    await prompts.input({
      message: "Start date YYYY-MM-DD (blank to skip)",
      default: "",
    })
  ).trim();
  const endDate = (
    await prompts.input({
      message: "End date YYYY-MM-DD (blank to skip)",
      default: "",
    })
  ).trim();

  return {
    page: Number(page) || 1,
    pageSize: Number(pageSize) || config.cli.pageSize,
    search: search || undefined,
    status: status === "" ? undefined : Number(status),
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  };
}

module.exports = {
  showOrderHistory,
  showActivationHistory,
  showBalanceHistory,
};
