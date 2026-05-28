"use strict";

/**
 * Quick-command handlers wired into commander.
 *
 * Every quick command first ensures we have a working API key (via
 * `ensureSetup`) and then dispatches to the appropriate flow.
 */

const renderer = require("./renderer");
const setupFlow = require("../flows/setupFlow");
const orderFlow = require("../flows/orderFlow");
const activeOrdersFlow = require("../flows/activeOrdersFlow");
const depositFlow = require("../flows/depositFlow");
const historyFlow = require("../flows/historyFlow");
const accountApi = require("../api/accountApi");
const fmt = require("../utils/formatter");

async function ensureKey() {
  if (!require("../config").hasApiKey()) {
    await setupFlow.ensureSetup();
  }
}

// ---------- profile / balance ----------------------------------------------

async function profileCmd() {
  await ensureKey();
  try {
    const profile = await accountApi.getProfile();
    renderer.printProfile(profile);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function balanceCmd() {
  await ensureKey();
  try {
    const balance = await accountApi.getBalance();
    renderer.printBalance(balance);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

// ---------- order -----------------------------------------------------------

async function orderCmd(opts) {
  await ensureKey();
  try {
    await orderFlow.runQuickOrder({
      country: opts.country,
      service: opts.service,
      operator: opts.operator,
      qty: Number(opts.qty || 1),
      autoSearchServer:
        opts.autoSearchServer === undefined ? undefined : !!opts.autoSearchServer,
      yes: !!opts.yes,
    });
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

// ---------- active / otp / cancel / complete --------------------------------

async function activeCmd() {
  await ensureKey();
  try {
    const { rows } = await require("../api/orderApi").listOngoingActivation();
    renderer.printOngoingActivations(rows);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function otpCmd(opts) {
  await ensureKey();
  if (!opts.id) {
    renderer.error("--id is required");
    process.exitCode = 2;
    return;
  }
  try {
    await activeOrdersFlow.checkOtpById(opts.id);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function cancelCmd(opts) {
  await ensureKey();
  if (!opts.id) {
    renderer.error("--id is required");
    process.exitCode = 2;
    return;
  }
  try {
    await activeOrdersFlow.cancelById(opts.id);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function completeCmd(opts) {
  await ensureKey();
  if (!opts.id) {
    renderer.error("--id is required");
    process.exitCode = 2;
    return;
  }
  try {
    await activeOrdersFlow.completeById(opts.id);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function readyCmd(opts) {
  await ensureKey();
  if (!opts.id) {
    renderer.error("--id is required");
    process.exitCode = 2;
    return;
  }
  try {
    await activeOrdersFlow.readyById(opts.id);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function resendCmd(opts) {
  await ensureKey();
  if (!opts.id) {
    renderer.error("--id is required");
    process.exitCode = 2;
    return;
  }
  try {
    await activeOrdersFlow.resendById(opts.id);
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

// ---------- deposit ---------------------------------------------------------

async function depositCmd(opts) {
  await ensureKey();
  if (!opts.amount) {
    renderer.error("--amount is required");
    process.exitCode = 2;
    return;
  }
  try {
    await depositFlow.runQuickDeposit({ amount: Number(opts.amount) });
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

// ---------- history ---------------------------------------------------------

async function historyCmd(opts) {
  await ensureKey();
  try {
    await historyFlow.showOrderHistory({
      nonInteractive: true,
      page: Number(opts.page || 1),
      pageSize: Number(opts.pageSize || 0) || undefined,
      search: opts.search,
      status: opts.status,
      startDate: opts.startDate,
      endDate: opts.endDate,
    });
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function activationHistoryCmd(opts) {
  await ensureKey();
  try {
    await historyFlow.showActivationHistory({
      nonInteractive: true,
      page: Number(opts.page || 1),
      pageSize: Number(opts.pageSize || 0) || undefined,
      search: opts.search,
      status: opts.status,
      startDate: opts.startDate,
      endDate: opts.endDate,
    });
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function balanceHistoryCmd(opts) {
  await ensureKey();
  try {
    await historyFlow.showBalanceHistory({
      nonInteractive: true,
      page: Number(opts.page || 1),
      pageSize: Number(opts.pageSize || 0) || undefined,
      startDate: opts.startDate,
      endDate: opts.endDate,
    });
  } catch (err) {
    renderer.printApiError(err);
    process.exitCode = 1;
  }
}

async function setupCmd() {
  await setupFlow.runSetupCommand();
}

module.exports = {
  profileCmd,
  balanceCmd,
  orderCmd,
  activeCmd,
  otpCmd,
  cancelCmd,
  completeCmd,
  readyCmd,
  resendCmd,
  depositCmd,
  historyCmd,
  activationHistoryCmd,
  balanceHistoryCmd,
  setupCmd,
};
