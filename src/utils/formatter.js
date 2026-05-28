"use strict";

/**
 * Display formatters and masking helpers.
 *
 * Scope:
 *   - `maskApiKey()` — never log the full key.
 *   - `formatMoney()` — `COIN` by default (matches SMS Virtual's wallet unit).
 *   - Status-enum helpers for orders / activations / deposits.
 *   - `formatTable()` — fixed-column ASCII table for terminal output.
 */

const ORDER_STATUS = {
  0: "PENDING",
  1: "SUCCESS",
  2: "EXPIRED",
  3: "CANCELLED",
  4: "REFUNDED",
  5: "CANCELLED_PENDING_CONFIRM",
};

const ACTIVATION_STATUS = {
  0: "PENDING",
  1: "READY",
  2: "RESEND",
  3: "SUCCESS",
  4: "COMPLETED",
  5: "CANCELLED",
  6: "EXPIRED",
  7: "REFUNDED",
  8: "CANCELLED_PENDING_CONFIRM",
};

const DEPOSIT_STATUS = {
  0: "PENDING",
  1: "SUCCESS",
  2: "FAILED",
  3: "EXPIRED",
  4: "REFUNDED",
};

const TERMINAL_ACTIVATION_STATUSES = new Set([3, 4, 5, 6, 7, 8]);

function statusLabel(map, raw) {
  if (raw === undefined || raw === null) return "—";
  return map[Number(raw)] || String(raw);
}

function isTerminalActivationStatus(raw) {
  if (raw === undefined || raw === null) return false;
  return TERMINAL_ACTIVATION_STATUSES.has(Number(raw));
}

function formatMoney(value, currency = "COIN") {
  const v = Number(value);
  if (!Number.isFinite(v)) return `${currency} 0`;
  return `${currency} ${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function formatNumber(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return String(n);
  return v.toLocaleString("en-US");
}

function formatDate(isoOrDate) {
  if (!isoOrDate) return "—";
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
}

function pickPriceMin(prices) {
  if (!Array.isArray(prices) || prices.length === 0) return null;
  let best = null;
  for (const p of prices) {
    const sell = Number(p && p.sellPrice);
    const stock = Number(p && p.stock);
    if (!Number.isFinite(sell)) continue;
    if (Number.isFinite(stock) && stock <= 0) continue;
    if (!best || sell < Number(best.sellPrice)) best = p;
  }
  // Fallback: ignore stock guard if every tier had stock=0.
  if (!best) {
    for (const p of prices) {
      const sell = Number(p && p.sellPrice);
      if (!Number.isFinite(sell)) continue;
      if (!best || sell < Number(best.sellPrice)) best = p;
    }
  }
  return best;
}

function maskApiKey(key) {
  const s = String(key || "");
  if (s.length === 0) return "—";
  if (s.length <= 8) return "*".repeat(s.length);
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

function maskPhoneNumber(phone) {
  const s = String(phone || "").replace(/\D/g, "");
  if (s.length <= 6) return s;
  return `${s.slice(0, 3)}****${s.slice(-3)}`;
}

function maskOtp(otp) {
  const s = String(otp || "");
  if (s.length === 0) return "—";
  if (s.length <= 2) return "*".repeat(s.length);
  return `${s[0]}***${s[s.length - 1]}`;
}

/**
 * Lightweight ASCII table.
 *
 * @param {{header:string, key:string, width?:number, align?:'left'|'right'}[]} columns
 * @param {object[]} rows
 */
function formatTable(columns, rows) {
  if (!rows || rows.length === 0) return "(no rows)";
  const widths = columns.map((c) => {
    const headerLen = c.header.length;
    const maxRow = rows.reduce((m, row) => {
      const v = row[c.key];
      const s = v === undefined || v === null ? "" : String(v);
      return Math.max(m, s.length);
    }, 0);
    return Math.max(c.width || 0, headerLen, Math.min(40, maxRow));
  });

  const pad = (s, w, align) => {
    const str = String(s ?? "");
    if (str.length >= w) return str.slice(0, w);
    const space = " ".repeat(w - str.length);
    return align === "right" ? space + str : str + space;
  };

  const sep = `+${widths.map((w) => "-".repeat(w + 2)).join("+")}+`;
  const renderRow = (rowValues) =>
    `| ${rowValues
      .map((v, i) => pad(v, widths[i], columns[i].align || "left"))
      .join(" | ")} |`;

  const lines = [
    sep,
    renderRow(columns.map((c) => c.header)),
    sep,
    ...rows.map((row) => renderRow(columns.map((c) => row[c.key]))),
    sep,
  ];
  return lines.join("\n");
}

function truncate(value, maxLength = 30) {
  const s = String(value ?? "");
  if (s.length <= maxLength) return s;
  return `${s.slice(0, maxLength - 1)}…`;
}

module.exports = {
  ORDER_STATUS,
  ACTIVATION_STATUS,
  DEPOSIT_STATUS,
  statusLabel,
  isTerminalActivationStatus,
  formatMoney,
  formatNumber,
  formatDate,
  pickPriceMin,
  maskApiKey,
  maskPhoneNumber,
  maskOtp,
  formatTable,
  truncate,
};
