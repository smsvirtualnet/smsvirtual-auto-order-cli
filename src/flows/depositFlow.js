"use strict";

/**
 * Deposit flow.
 *
 * Interactive menu:
 *   1. List deposit methods
 *   2. Create deposit request
 *   3. Deposit history
 *   4. Cancel pending deposit
 *   0. Back
 *
 * Quick command:
 *   - `deposit --amount 50000` (interactive picker for method, then confirm).
 */

const renderer = require("../cli/renderer");
const prompts = require("../cli/prompts");
const fmt = require("../utils/formatter");
const depositApi = require("../api/depositApi");
const { config } = require("../config");

async function runInteractiveDeposit() {
  while (true) {
    const choice = await prompts.select({
      message: "Deposit menu",
      choices: [
        { name: "1. List deposit methods", value: "methods" },
        { name: "2. Create deposit request", value: "create" },
        { name: "3. Deposit history", value: "history" },
        { name: "4. Cancel pending deposit", value: "cancel" },
        { name: "0. Back", value: "back" },
      ],
    });
    if (choice === "back") return;

    try {
      switch (choice) {
        case "methods":
          await listMethods();
          break;
        case "create":
          await createDeposit();
          break;
        case "history":
          await showHistory();
          break;
        case "cancel":
          await cancelPending();
          break;
        default:
          return;
      }
    } catch (err) {
      renderer.printApiError(err);
    }
  }
}

async function listMethods() {
  const { rows } = await renderer.withSpinner(
    "Loading deposit methods …",
    async () => depositApi.listDepositMethods()
  );
  renderer.printDepositMethods(rows);
}

async function createDeposit({ amount } = {}) {
  const { rows } = await renderer.withSpinner(
    "Loading deposit methods …",
    async () => depositApi.listDepositMethods()
  );
  if (!rows || rows.length === 0) {
    renderer.warn("No active deposit methods.");
    return null;
  }
  const method = await prompts.select({
    message: "Select deposit method",
    choices: [
      ...rows.map((m) => ({
        name: `${m.name || m.code || "—"}  ·  min ${fmt.formatMoney(
          m.minAmount || m.min || 0
        )}`,
        value: m,
      })),
      { name: "← Cancel", value: null },
    ],
    pageSize: Math.min(15, rows.length + 1),
  });
  if (!method) return null;

  const minAmount = Number(method.minAmount || method.min || 0);
  const maxAmount = Number(method.maxAmount || method.max || 0);

  let value = amount;
  if (!value) {
    value = await prompts.number({
      message: `Amount (COIN)${minAmount ? `, min ${fmt.formatMoney(minAmount)}` : ""}`,
      min: Math.max(1, minAmount || 1),
      max: maxAmount || undefined,
    });
  }
  if (!Number.isFinite(value) || value <= 0) {
    renderer.warn("Invalid amount.");
    return null;
  }
  if (minAmount && value < minAmount) {
    renderer.warn(`Amount must be at least ${fmt.formatMoney(minAmount)}.`);
    return null;
  }
  if (maxAmount && value > maxAmount) {
    renderer.warn(`Amount must not exceed ${fmt.formatMoney(maxAmount)}.`);
    return null;
  }

  const ok = await prompts.confirm({
    message: `Create ${fmt.formatMoney(value)} deposit via ${method.name || method.code}?`,
    default: true,
  });
  if (!ok) {
    renderer.info("Deposit request cancelled.");
    return null;
  }

  const response = await renderer.withSpinner("Submitting deposit …", async () =>
    depositApi.requestDeposit({
      depositMethodId: method.id,
      amount: value,
    })
  );

  renderer.printDepositRequest({ ...response, amount: response.amount ?? value });

  // Best-effort QR rendering for QRIS-style strings.
  if (response && response.paymentData) {
    await renderer.printQrIfPossible(response.paymentData);
  }
  return response;
}

async function showHistory({ page = 1 } = {}) {
  const { rows } = await renderer.withSpinner(
    "Loading deposit history …",
    async () =>
      depositApi.listHistory({
        page,
        pageSize: config.cli.pageSize,
      })
  );
  renderer.printDepositHistory(rows);
}

async function cancelPending() {
  const id = (
    await prompts.input({
      message: "Deposit ID to cancel",
      validate: (v) => !!String(v).trim() || "Please enter a deposit id.",
    })
  ).trim();

  const ok = await prompts.confirm({
    message: `Cancel deposit ${fmt.truncate(id, 16)}?`,
    default: false,
  });
  if (!ok) return;
  try {
    await depositApi.cancelDeposit(id);
    renderer.success("Deposit cancelled.");
  } catch (err) {
    renderer.printApiError(err);
  }
}

async function runQuickDeposit({ amount } = {}) {
  if (!amount) throw new Error("--amount is required");
  return createDeposit({ amount: Number(amount) });
}

module.exports = {
  runInteractiveDeposit,
  listMethods,
  createDeposit,
  showHistory,
  cancelPending,
  runQuickDeposit,
};
