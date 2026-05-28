"use strict";

/**
 * Order flow.
 *
 * Two entrypoints:
 *   - `runInteractiveOrder()` — full multi-step picker (used by the menu).
 *   - `runQuickOrder({ country, service, operator, qty, autoSearchServer, yes })`
 *     — non-interactive shortcut for the `order` quick command.
 *
 * After a successful order, the user can:
 *   - Wait for OTP (auto-poll)
 *   - Check OTP once
 *   - Mark Ready / Resend / Cancel / Complete
 */

const renderer = require("../cli/renderer");
const prompts = require("../cli/prompts");
const fmt = require("../utils/formatter");
const validator = require("../utils/validator");
const catalogApi = require("../api/catalogApi");
const orderApi = require("../api/orderApi");
const accountApi = require("../api/accountApi");
const { ApiError, toFriendlyMessage } = require("../utils/errors");
const { config } = require("../config");

const PAGE_SIZE = 10;

// ---------------------------------------------------------------------------
// Interactive flow
// ---------------------------------------------------------------------------

async function runInteractiveOrder() {
  const country = await pickCountry();
  if (!country) return;
  const service = await pickService(country);
  if (!service) return;
  const tier = await pickPriceTier(service);
  if (!tier) return;
  const operator = await pickOperator(country);
  if (operator === null) return; // user cancelled
  const quantity = await askQuantity(1);
  if (!quantity) return;
  const autoSearchServer = await prompts.confirm({
    message: "Enable auto-search-server (try next server on failure)?",
    default: !!config.cli.autoSearchServer,
  });

  await confirmAndPlaceOrder({
    country,
    service,
    tier,
    operator,
    quantity,
    autoSearchServer,
  });
}

async function pickCountry({ initialSearch } = {}) {
  let search = initialSearch || "";
  let pageIndex = 0;
  while (true) {
    const { rows } = await catalogApi.listCountries({
      page: 1,
      pageSize: 200,
      search: search || undefined,
    });
    if (!rows.length) {
      renderer.warn(
        `No countries match "${search}". Try a different keyword.`
      );
      const next = await prompts.input({ message: "Search country" });
      search = validator.cleanText(next, 60);
      pageIndex = 0;
      continue;
    }

    const picked = await prompts.paginatedSelect({
      message: search
        ? `Choose country (search: ${search})`
        : "Choose country",
      rows,
      pageIndex,
      pageSize: PAGE_SIZE,
      formatRow: (c) =>
        `${c.name || "—"}  ·  code ${c.code || "?"}`,
      extraChoices: [
        { name: "🔍 Search", value: { kind: "search" } },
        { name: "🔄 Reset search", value: { kind: "reset" } },
      ],
    });

    switch (picked.kind) {
      case "row":
        return picked.row;
      case "prev":
        pageIndex = Math.max(0, pageIndex - 1);
        break;
      case "next":
        pageIndex += 1;
        break;
      case "search":
        search = validator.cleanText(
          await prompts.input({
            message: "Search country (e.g. indonesia)",
            default: search,
          }),
          60
        );
        pageIndex = 0;
        break;
      case "reset":
        search = "";
        pageIndex = 0;
        break;
      case "cancel":
      default:
        return null;
    }
  }
}

async function pickService(country) {
  let search = "";
  let pageIndex = 0;
  while (true) {
    const { rows } = await renderer.withSpinner(
      "Loading services …",
      async () =>
        catalogApi.listServicesByCountry({
          countryId: country.id,
          page: 1,
          pageSize: 200,
          search: search || undefined,
          sort: "price_asc",
        })
    );
    if (!rows.length) {
      renderer.warn(
        search
          ? `No services match "${search}" in ${country.name}.`
          : `No services available in ${country.name}.`
      );
      return null;
    }

    const picked = await prompts.paginatedSelect({
      message: `Choose service in ${country.name}${search ? ` (search: ${search})` : ""}`,
      rows,
      pageIndex,
      pageSize: PAGE_SIZE,
      formatRow: serviceLabel,
      extraChoices: [
        { name: "🔍 Search", value: { kind: "search" } },
        { name: "🔄 Reset search", value: { kind: "reset" } },
      ],
    });

    switch (picked.kind) {
      case "row":
        return picked.row;
      case "prev":
        pageIndex = Math.max(0, pageIndex - 1);
        break;
      case "next":
        pageIndex += 1;
        break;
      case "search":
        search = validator.cleanText(
          await prompts.input({
            message: "Search service (e.g. whatsapp, wa)",
            default: search,
          }),
          60
        );
        pageIndex = 0;
        break;
      case "reset":
        search = "";
        pageIndex = 0;
        break;
      case "cancel":
      default:
        return null;
    }
  }
}

function serviceLabel(service) {
  const min = fmt.pickPriceMin(service.prices || []);
  const stock =
    service.totalStock !== undefined && service.totalStock !== null
      ? fmt.formatNumber(service.totalStock)
      : "?";
  const price = min ? fmt.formatMoney(min.sellPrice) : "—";
  const name = service.name || service.code || "—";
  return `${fmt.truncate(name, 22)}  ·  from ${price}  ·  stock ${stock}`;
}

async function pickPriceTier(service) {
  const tiers = (service.prices || [])
    .slice()
    .sort((a, b) => Number(a.sellPrice) - Number(b.sellPrice));
  if (!tiers.length) {
    renderer.warn("No price tiers available for this service.");
    return null;
  }

  const choices = tiers.map((tier) => ({
    name: `${fmt.formatMoney(tier.sellPrice)}  ·  stock ${
      tier.stock !== undefined ? fmt.formatNumber(tier.stock) : "?"
    }`,
    value: tier,
  }));
  choices.push({ name: "❌ Cancel", value: null });

  const picked = await prompts.select({
    message: "Choose price tier (cheapest first)",
    choices,
  });
  return picked || null;
}

async function pickOperator(country) {
  const { rows } = await renderer.withSpinner(
    "Loading operators …",
    async () =>
      catalogApi.listOperators({ countryId: country.id, pageSize: 200 })
  );
  const choices = [
    { name: "🌐 Any operator (let SMS Virtual choose)", value: null },
    ...rows.map((op) => ({ name: op.name || op.code || "—", value: op })),
    { name: "❌ Cancel", value: "__cancel__" },
  ];
  const picked = await prompts.select({
    message: "Choose operator",
    choices,
    pageSize: Math.min(15, choices.length),
  });
  if (picked === "__cancel__") return null;
  return picked || null;
}

async function askQuantity(defaultValue = 1) {
  const value = await prompts.number({
    message: "Quantity (1-20)",
    default: defaultValue,
    min: 1,
    max: 20,
  });
  if (!Number.isFinite(value)) return null;
  return value;
}

async function confirmAndPlaceOrder({
  country,
  service,
  tier,
  operator,
  quantity,
  autoSearchServer,
  skipConfirm = false,
}) {
  const total = Number(tier.sellPrice || 0) * Number(quantity || 1);

  renderer.heading("📦 Confirm order");
  console.log(`Country:           ${country.name}`);
  console.log(`Service:           ${service.name || service.code}`);
  console.log(`Operator:          ${operator ? operator.name || operator.code : "Any"}`);
  console.log(`Price tier:        ${fmt.formatMoney(tier.sellPrice)}`);
  console.log(`Quantity:          ${quantity}`);
  console.log(`Auto-search:       ${autoSearchServer ? "ON" : "OFF"}`);
  console.log(`Estimated total:   ${renderer.chalk.bold(fmt.formatMoney(total))}`);
  renderer.newline();

  if (!skipConfirm) {
    const ok = await prompts.confirm({
      message: "Place order now? (Your balance will be charged.)",
      default: false,
    });
    if (!ok) {
      renderer.info("Order cancelled.");
      return null;
    }
  }

  let response;
  try {
    response = await renderer.withSpinner("Placing order …", async () =>
      orderApi.requestSingleService({
        serviceCountryPriceId: tier.id,
        operatorId: operator ? operator.id : undefined,
        quantity,
        autoSearchServer: !!autoSearchServer,
      })
    );
    renderer.success("Order placed.");
  } catch (err) {
    renderer.printApiError(err);
    return null;
  }

  // The single-service response shape is the latest activation summary,
  // but the canonical list lives at /ongoing-activation.
  let activations = [];
  try {
    const { rows } = await orderApi.listOngoingActivation();
    activations = rows.slice(0, Math.max(1, quantity));
  } catch (_) {
    /* ignore — show the response payload instead */
  }
  if (!activations.length && response) {
    activations = [response];
  }

  for (const act of activations) {
    renderer.printActivationDetail(act);
  }

  // Refresh balance for visibility.
  try {
    const balance = await accountApi.getBalance();
    renderer.printBalance(balance);
  } catch (_) {
    /* ignore */
  }

  // If single number, offer per-activation actions immediately.
  if (activations.length === 1) {
    await runActivationActions(activations[0]);
  } else if (activations.length > 1) {
    renderer.info(
      `Open "Active Orders" from the menu to manage all ${activations.length} numbers.`
    );
  }

  return activations;
}

// ---------------------------------------------------------------------------
// Quick (non-interactive) flow
// ---------------------------------------------------------------------------

async function runQuickOrder({
  country: countryKw,
  service: serviceKw,
  operator: operatorKw,
  qty = 1,
  autoSearchServer,
  yes = false,
} = {}) {
  if (!countryKw) {
    throw new Error("--country is required");
  }
  if (!serviceKw) {
    throw new Error("--service is required");
  }

  const country = await renderer.withSpinner(
    `Resolving country "${countryKw}" …`,
    async () => {
      const { rows } = await catalogApi.listCountries({
        pageSize: 200,
        search: countryKw,
      });
      const exact = rows.find(
        (c) =>
          (c.name || "").toLowerCase() === countryKw.toLowerCase() ||
          (c.code || "").toLowerCase() === countryKw.toLowerCase()
      );
      if (exact) return exact;
      return rows.find((c) =>
        (c.name || "").toLowerCase().includes(countryKw.toLowerCase())
      );
    }
  );
  if (!country) {
    throw new Error(`No country found matching "${countryKw}".`);
  }
  renderer.success(`Country: ${country.name}`);

  const service = await renderer.withSpinner(
    `Resolving service "${serviceKw}" in ${country.name} …`,
    async () => {
      const { rows } = await catalogApi.listServicesByCountry({
        countryId: country.id,
        pageSize: 200,
        search: serviceKw,
        sort: "price_asc",
      });
      const exact = rows.find(
        (s) =>
          (s.name || "").toLowerCase() === serviceKw.toLowerCase() ||
          (s.code || "").toLowerCase() === serviceKw.toLowerCase()
      );
      if (exact) return exact;
      return rows.find((s) =>
        (s.name || s.code || "")
          .toLowerCase()
          .includes(serviceKw.toLowerCase())
      );
    }
  );
  if (!service) {
    throw new Error(
      `No service found matching "${serviceKw}" in ${country.name}.`
    );
  }
  renderer.success(`Service: ${service.name || service.code}`);

  const tier = fmt.pickPriceMin(service.prices || []);
  if (!tier) {
    throw new Error(
      `No price tier with stock available for ${service.name || service.code} in ${country.name}.`
    );
  }
  renderer.success(`Price tier: ${fmt.formatMoney(tier.sellPrice)}`);

  let operator = null;
  if (operatorKw) {
    const { rows } = await catalogApi.listOperators({
      countryId: country.id,
      pageSize: 200,
    });
    operator =
      rows.find(
        (op) =>
          (op.name || "").toLowerCase() === operatorKw.toLowerCase() ||
          (op.code || "").toLowerCase() === operatorKw.toLowerCase()
      ) ||
      rows.find((op) =>
        (op.name || op.code || "")
          .toLowerCase()
          .includes(operatorKw.toLowerCase())
      ) ||
      null;
    if (!operator) {
      renderer.warn(
        `Operator "${operatorKw}" not found, falling back to "Any operator".`
      );
    } else {
      renderer.success(`Operator: ${operator.name || operator.code}`);
    }
  }

  const quantity = Math.max(1, Math.min(20, Number(qty) || 1));
  const wantAutoSearch =
    autoSearchServer === undefined ? config.cli.autoSearchServer : !!autoSearchServer;

  return confirmAndPlaceOrder({
    country,
    service,
    tier,
    operator,
    quantity,
    autoSearchServer: wantAutoSearch,
    skipConfirm: !!yes,
  });
}

// ---------------------------------------------------------------------------
// Per-activation actions (used by order flow + active-orders flow)
// ---------------------------------------------------------------------------

async function runActivationActions(activation) {
  const id =
    activation.id ||
    activation.activationId ||
    activation.activation_id ||
    null;
  if (!id) {
    renderer.warn("Activation id missing in response; cannot manage it here.");
    return;
  }

  while (true) {
    const choice = await prompts.select({
      message: `Activation ${fmt.truncate(String(id), 12)} — choose action`,
      choices: [
        { name: "⏳ Wait for OTP (auto-poll)", value: "wait" },
        { name: "🔎 Check OTP / status once", value: "check" },
        { name: "✅ Mark Ready", value: "ready" },
        { name: "🔁 Resend OTP", value: "resend" },
        { name: "🏁 Complete", value: "complete" },
        { name: "❌ Cancel activation", value: "cancel" },
        { name: "← Back", value: "back" },
      ],
    });

    if (choice === "back") return;

    try {
      switch (choice) {
        case "wait":
          await pollUntilOtp(id);
          break;
        case "check": {
          const fresh = await orderApi.getStatus(id);
          renderActivationStatus(fresh, id);
          break;
        }
        case "ready":
          await orderApi.markReady(id);
          renderer.success("Marked ready.");
          break;
        case "resend":
          await orderApi.resend(id);
          renderer.success("Resend requested.");
          break;
        case "cancel": {
          const ok = await prompts.confirm({
            message:
              "Cancel only works while allowed and before OTP arrives. Continue?",
            default: false,
          });
          if (!ok) break;
          await orderApi.cancel(id);
          renderer.success("Activation cancelled.");
          return;
        }
        case "complete": {
          const ok = await prompts.confirm({
            message: "Complete activation now?",
            default: true,
          });
          if (!ok) break;
          await orderApi.complete(id);
          renderer.success("Activation completed.");
          return;
        }
        default:
          return;
      }
    } catch (err) {
      renderer.printApiError(err);
    }
  }
}

function renderActivationStatus(status, id) {
  if (typeof status === "string") {
    renderer.printOtpReceived(status);
    return;
  }
  if (!status || typeof status !== "object") {
    renderer.info("No new status.");
    return;
  }
  renderer.printActivationDetail({ ...status, id: status.id || id });
}

async function pollUntilOtp(id) {
  const intervalMs = Math.max(5000, config.cli.pollIntervalSeconds * 1000);
  renderer.info(
    `Polling every ${Math.round(intervalMs / 1000)}s. Press Ctrl+C to stop.`
  );

  let lastOtp = null;
  // Telegraf is no-op here. We just loop.
  // Stop when OTP arrives, status is terminal, or user Ctrl+C.
  // Ctrl+C is handled by the global SIGINT handler in index.js.
  while (true) {
    let payload;
    try {
      payload = await orderApi.getStatus(id);
    } catch (err) {
      if (err instanceof ApiError && err.code === "RATE_LIMITED") {
        renderer.warn("Rate-limited, slowing down …");
        await sleep(intervalMs * 2);
        continue;
      }
      renderer.printApiError(err);
      return;
    }

    let otp = null;
    let status = null;
    if (typeof payload === "string") {
      otp = payload;
    } else if (payload && typeof payload === "object") {
      otp = payload.otp || payload.code || null;
      status = payload.status;
    }

    if (otp && otp !== lastOtp) {
      renderer.printOtpReceived(otp);
      lastOtp = otp;
      const next = await prompts.select({
        message: "What now?",
        choices: [
          { name: "🏁 Complete activation", value: "complete" },
          { name: "🔁 Resend OTP", value: "resend" },
          { name: "← Back", value: "back" },
        ],
      });
      try {
        if (next === "complete") {
          await orderApi.complete(id);
          renderer.success("Activation completed.");
          return;
        }
        if (next === "resend") {
          await orderApi.resend(id);
          renderer.success("Resend requested. Continuing to poll …");
          continue;
        }
      } catch (err) {
        renderer.printApiError(err);
      }
      return;
    }

    if (fmt.isTerminalActivationStatus(status)) {
      renderer.warn(
        `Activation reached terminal status: ${fmt.statusLabel(
          fmt.ACTIVATION_STATUS,
          status
        )}.`
      );
      return;
    }

    await sleep(intervalMs);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  runInteractiveOrder,
  runQuickOrder,
  runActivationActions,
  pollUntilOtp,
};
