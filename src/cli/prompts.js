"use strict";

/**
 * Thin wrappers around `@inquirer/prompts`.
 *
 * `@inquirer/prompts@5` is ESM-only, so we load it lazily via dynamic
 * `import()` and cache the resolved namespace. Callers see a clean async
 * API and stay CJS.
 */

let modulePromise = null;
function loadPrompts() {
  if (!modulePromise) {
    modulePromise = import("@inquirer/prompts");
  }
  return modulePromise;
}

async function ask(prompt, ...args) {
  const mod = await loadPrompts();
  return mod[prompt](...args);
}

async function input(opts) {
  return ask("input", opts);
}

async function password(opts) {
  return ask("password", { mask: "*", ...opts });
}

async function confirm(opts) {
  return ask("confirm", opts);
}

async function select(opts) {
  return ask("select", opts);
}

async function search(opts) {
  // `search` was added in @inquirer/prompts >= 5.4. Fall back to `select`
  // when unavailable.
  const mod = await loadPrompts();
  if (typeof mod.search === "function") {
    return mod.search(opts);
  }
  return mod.select({
    message: opts.message,
    choices: typeof opts.source === "function" ? await opts.source("") : [],
    pageSize: opts.pageSize,
  });
}

async function number(opts) {
  const mod = await loadPrompts();
  if (typeof mod.number === "function") {
    return mod.number(opts);
  }
  // Fallback: read a string and parse as int.
  const value = await mod.input({
    message: opts.message,
    default: opts.default !== undefined ? String(opts.default) : undefined,
    validate: (v) => {
      if (v === "" && opts.required === false) return true;
      const n = Number(v);
      if (!Number.isFinite(n)) return "Please enter a number.";
      if (opts.min !== undefined && n < opts.min) return `Must be >= ${opts.min}`;
      if (opts.max !== undefined && n > opts.max) return `Must be <= ${opts.max}`;
      return true;
    },
  });
  return value === "" ? undefined : Number(value);
}

/**
 * `select` + automatic pagination by chunk. Returns either the chosen item
 * or one of the sentinels `"__prev__"`, `"__next__"`, `"__cancel__"`.
 */
async function paginatedSelect({
  message,
  rows,
  formatRow,
  pageIndex = 0,
  pageSize = 10,
  extraChoices = [],
}) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(Math.max(pageIndex, 0), totalPages - 1);
  const slice = rows.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const choices = slice.map((row, idx) => ({
    name: formatRow(row, safePage * pageSize + idx),
    value: { kind: "row", row, index: safePage * pageSize + idx },
  }));

  if (safePage > 0) {
    choices.push({ name: "⬅️  Previous page", value: { kind: "prev" } });
  }
  if (safePage < totalPages - 1) {
    choices.push({ name: "➡️  Next page", value: { kind: "next" } });
  }
  for (const extra of extraChoices) {
    choices.push(extra);
  }
  choices.push({ name: "❌ Cancel", value: { kind: "cancel" } });

  const picked = await select({
    message: `${message}  (page ${safePage + 1}/${totalPages})`,
    choices,
    pageSize: Math.min(15, choices.length),
  });
  return picked;
}

module.exports = {
  ask,
  input,
  password,
  confirm,
  select,
  search,
  number,
  paginatedSelect,
};
