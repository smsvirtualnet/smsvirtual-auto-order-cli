"use strict";

/**
 * Terminal renderer helpers — colors, spinners, banners, and high-level
 * print routines that flows can call without knowing the underlying lib.
 */

const chalk = require("chalk");
const ora = require("ora");

const fmt = require("../utils/formatter");
const { ApiError, toFriendlyMessage } = require("../utils/errors");
const { config } = require("../config");

function info(message) {
  console.log(chalk.cyan("ℹ"), message);
}

function success(message) {
  console.log(chalk.green("✔"), message);
}

function warn(message) {
  console.log(chalk.yellow("⚠"), message);
}

function error(message) {
  console.log(chalk.red("✖"), message);
}

function newline() {
  console.log("");
}

function heading(label) {
  console.log("");
  console.log(chalk.bold.cyan(label));
  console.log(chalk.cyan("─".repeat(Math.max(8, label.length))));
}

function dim(message) {
  console.log(chalk.dim(message));
}

function spinner(text) {
  return ora({
    text,
    color: "cyan",
    spinner: "dots",
  });
}

async function withSpinner(text, fn) {
  const sp = spinner(text).start();
  try {
    const result = await fn(sp);
    sp.stop();
    return result;
  } catch (err) {
    sp.stop();
    throw err;
  }
}

function printApiError(err) {
  const friendly = err instanceof ApiError ? err.friendly : toFriendlyMessage(err);
  error(friendly);
  if (config.cli.debug) {
    if (err && err.stack) {
      console.log(chalk.dim(err.stack));
    }
    if (err && err.cause && err.cause.response && err.cause.response.data) {
      console.log(chalk.dim(JSON.stringify(err.cause.response.data, null, 2)));
    }
  }
}

function printProfile(profile) {
  if (!profile) {
    warn("Profile is not available.");
    return;
  }
  heading("👤 Profile");
  console.log(`Name:    ${chalk.bold(profile.name || "—")}`);
  console.log(`Email:   ${chalk.bold(profile.email || "—")}`);
  if (profile.phoneNumber) console.log(`Phone:   ${profile.phoneNumber}`);
  if (profile.countryName) console.log(`Country: ${profile.countryName}`);
  console.log(
    `Status:  ${profile.status === 1 ? chalk.green("ACTIVE") : chalk.gray("INACTIVE")}`
  );
}

function printBalance(balance) {
  heading("💰 Balance");
  if (balance === null || balance === undefined) {
    warn("Balance is not available.");
    return;
  }
  console.log(chalk.bold(fmt.formatMoney(balance)));
}

function printBalanceHistory({ rows, totalAddition, totalDeduction }) {
  heading("📒 Balance history");
  if (!rows || rows.length === 0) {
    info("No balance history yet.");
    return;
  }
  console.log(
    `${chalk.green("Added:")} ${fmt.formatMoney(totalAddition)}  ${chalk.red(
      "Spent:"
    )} ${fmt.formatMoney(totalDeduction)}`
  );
  newline();
  const table = fmt.formatTable(
    [
      { header: "Date", key: "date", width: 22 },
      { header: "±", key: "type", width: 1, align: "right" },
      { header: "Amount", key: "amount", width: 16, align: "right" },
      { header: "Category", key: "category", width: 18 },
      { header: "Balance after", key: "after", width: 16, align: "right" },
    ],
    rows.map((row) => ({
      date: fmt.formatDate(row.createdAt),
      type: Number(row.type) === 0 ? "+" : "-",
      amount: fmt.formatMoney(row.amount),
      category: BalanceCategoryLabel(row.category),
      after: fmt.formatMoney(row.currentBalance || 0),
    }))
  );
  console.log(table);
}

function BalanceCategoryLabel(value) {
  const map = {
    0: "ORDER",
    1: "CANCEL_ORDER",
    2: "REFUND_ORDER",
    3: "REACTIVATE_ORDER",
    4: "DEPOSIT",
    5: "REVOKE_DEPOSIT",
    6: "CLAIM_VOUCHER",
    7: "TRANSFER_BALANCE",
    8: "WITHDRAW",
    9: "REFUND_DEPOSIT",
    10: "REQUEST_BALANCE",
    11: "ADJUSTMENT",
  };
  return map[Number(value)] || String(value || "—");
}

function printOngoingActivations(rows) {
  heading("📦 Active orders");
  if (!rows || rows.length === 0) {
    info("No active orders right now.");
    return;
  }
  const table = fmt.formatTable(
    [
      { header: "#", key: "n", width: 3, align: "right" },
      { header: "Phone", key: "phone", width: 18 },
      { header: "Service", key: "service", width: 16 },
      { header: "Country", key: "country", width: 14 },
      { header: "Status", key: "status", width: 18 },
      { header: "Activation ID", key: "id", width: 36 },
    ],
    rows.map((row, idx) => ({
      n: idx + 1,
      phone: row.phoneNumber || "—",
      service:
        (row.serviceCountry &&
          row.serviceCountry.service &&
          row.serviceCountry.service.name) ||
        row.serviceName ||
        "—",
      country:
        (row.serviceCountry &&
          row.serviceCountry.country &&
          row.serviceCountry.country.name) ||
        row.countryName ||
        "—",
      status: fmt.statusLabel(fmt.ACTIVATION_STATUS, row.status),
      id: row.id || row.activationId || "—",
    }))
  );
  console.log(table);
}

function printActivationDetail(activation) {
  heading("📱 Activation detail");
  console.log(
    `ID:       ${chalk.bold(activation.id || activation.activationId || "—")}`
  );
  console.log(`Phone:    ${chalk.bold(activation.phoneNumber || "—")}`);
  console.log(
    `Service:  ${
      (activation.serviceCountry &&
        activation.serviceCountry.service &&
        activation.serviceCountry.service.name) ||
      activation.serviceName ||
      "—"
    }`
  );
  console.log(
    `Country:  ${
      (activation.serviceCountry &&
        activation.serviceCountry.country &&
        activation.serviceCountry.country.name) ||
      activation.countryName ||
      "—"
    }`
  );
  console.log(
    `Operator: ${(activation.operator && activation.operator.name) || activation.operatorName || "—"}`
  );
  console.log(
    `Status:   ${chalk.bold(fmt.statusLabel(fmt.ACTIVATION_STATUS, activation.status))}`
  );
  if (activation.expiredTime) {
    console.log(`Expires:  ${fmt.formatDate(activation.expiredTime)}`);
  }
  const otp = activation.otp || activation.code || activation.last_otp;
  if (otp) {
    console.log(`OTP:      ${chalk.bold.green(otp)}`);
  }
}

function printOtpReceived(otp) {
  newline();
  console.log(chalk.bold.green(`📨 OTP RECEIVED: ${otp}`));
  newline();
}

function printDepositMethods(rows) {
  heading("💳 Deposit methods");
  if (!rows || rows.length === 0) {
    info("No deposit methods are currently active.");
    return;
  }
  const table = fmt.formatTable(
    [
      { header: "#", key: "n", width: 3, align: "right" },
      { header: "Method", key: "name", width: 24 },
      { header: "Min", key: "min", width: 16, align: "right" },
      { header: "Max", key: "max", width: 16, align: "right" },
      { header: "Note", key: "note", width: 32 },
    ],
    rows.map((m, idx) => ({
      n: idx + 1,
      name: m.name || m.code || "—",
      min: fmt.formatMoney(m.minAmount || m.min || 0),
      max: fmt.formatMoney(m.maxAmount || m.max || 0),
      note: m.note && m.note !== "-" ? fmt.truncate(m.note, 30) : "",
    }))
  );
  console.log(table);
}

function printDepositRequest(deposit) {
  heading("📥 Deposit created");
  console.log(`ID:        ${chalk.bold(deposit.id || "—")}`);
  console.log(`Amount:    ${fmt.formatMoney(deposit.amount)}`);
  if (deposit.amountCoin && deposit.amountCoin !== deposit.amount) {
    console.log(`Net coin:  ${fmt.formatMoney(deposit.amountCoin)}`);
  }
  console.log(
    `Status:    ${fmt.statusLabel(fmt.DEPOSIT_STATUS, deposit.status)}`
  );
  if (deposit.expiredAt) {
    console.log(`Expires:   ${fmt.formatDate(deposit.expiredAt)}`);
  }
  if (deposit.paymentUrl) {
    console.log(`Payment:   ${chalk.cyan(deposit.paymentUrl)}`);
  }
  if (deposit.paymentData) {
    console.log("Payment data:");
    console.log(chalk.gray(deposit.paymentData));
  }
}

async function printQrIfPossible(text) {
  if (!text || typeof text !== "string") return;
  // Heuristic: QRIS EMV strings start with "00020101".
  if (!/^[0-9A-Z]/.test(text) || text.length < 30) return;
  try {
    const qrcode = require("qrcode-terminal");
    await new Promise((resolve) => {
      qrcode.generate(text, { small: true }, (qr) => {
        console.log(qr);
        resolve();
      });
    });
  } catch (_) {
    // qrcode-terminal unavailable — skip silently.
  }
}

function printOrderHistory(rows) {
  heading("📜 Order history");
  if (!rows || rows.length === 0) {
    info("No order history yet.");
    return;
  }
  const table = fmt.formatTable(
    [
      { header: "Date", key: "date", width: 22 },
      { header: "Service", key: "service", width: 16 },
      { header: "Country", key: "country", width: 14 },
      { header: "Amount", key: "amount", width: 16, align: "right" },
      { header: "Status", key: "status", width: 18 },
      { header: "Invoice", key: "invoice", width: 24 },
    ],
    rows.map((row) => ({
      date: fmt.formatDate(row.createdAt),
      service: fmt.truncate(row.serviceName || row.service?.name || "—", 16),
      country: fmt.truncate(row.countryName || row.country?.name || "—", 14),
      amount: fmt.formatMoney(row.amount || row.totalPrice || 0),
      status: fmt.statusLabel(fmt.ORDER_STATUS, row.status),
      invoice: row.invoiceNo || row.transaction?.invoiceNo || "—",
    }))
  );
  console.log(table);
}

function printActivationHistory(rows) {
  heading("📜 Activation history");
  if (!rows || rows.length === 0) {
    info("No activation history yet.");
    return;
  }
  const table = fmt.formatTable(
    [
      { header: "Date", key: "date", width: 22 },
      { header: "Phone", key: "phone", width: 18 },
      { header: "Service", key: "service", width: 16 },
      { header: "Country", key: "country", width: 14 },
      { header: "Status", key: "status", width: 18 },
    ],
    rows.map((row) => ({
      date: fmt.formatDate(row.createdAt),
      phone: row.phoneNumber || "—",
      service: fmt.truncate(
        row.serviceName ||
          (row.serviceCountry && row.serviceCountry.service && row.serviceCountry.service.name) ||
          "—",
        16
      ),
      country: fmt.truncate(
        row.countryName ||
          (row.serviceCountry && row.serviceCountry.country && row.serviceCountry.country.name) ||
          "—",
        14
      ),
      status: fmt.statusLabel(fmt.ACTIVATION_STATUS, row.status),
    }))
  );
  console.log(table);
}

function printDepositHistory(rows) {
  heading("📜 Deposit history");
  if (!rows || rows.length === 0) {
    info("No deposit history yet.");
    return;
  }
  const table = fmt.formatTable(
    [
      { header: "Date", key: "date", width: 22 },
      { header: "Method", key: "method", width: 22 },
      { header: "Amount", key: "amount", width: 16, align: "right" },
      { header: "Status", key: "status", width: 14 },
      { header: "Invoice", key: "invoice", width: 24 },
    ],
    rows.map((row) => ({
      date: fmt.formatDate(row.createdAt),
      method: fmt.truncate(row.depositMethod?.name || row.method?.name || "—", 22),
      amount: fmt.formatMoney(row.amount || 0),
      status: fmt.statusLabel(fmt.DEPOSIT_STATUS, row.status),
      invoice: row.transaction?.invoiceNo || row.invoiceNo || "—",
    }))
  );
  console.log(table);
}

module.exports = {
  info,
  success,
  warn,
  error,
  dim,
  newline,
  heading,
  spinner,
  withSpinner,
  printApiError,
  printProfile,
  printBalance,
  printBalanceHistory,
  printOngoingActivations,
  printActivationDetail,
  printOtpReceived,
  printDepositMethods,
  printDepositRequest,
  printQrIfPossible,
  printOrderHistory,
  printActivationHistory,
  printDepositHistory,
  chalk,
};
