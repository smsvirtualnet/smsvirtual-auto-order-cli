"use strict";

/**
 * Active Orders flow — list `ongoing-activation`, pick one, run actions.
 */

const renderer = require("../cli/renderer");
const prompts = require("../cli/prompts");
const fmt = require("../utils/formatter");
const orderApi = require("../api/orderApi");
const orderFlow = require("./orderFlow");
const { ApiError } = require("../utils/errors");

async function runInteractiveActive() {
  let rows;
  try {
    rows = (await renderer.withSpinner("Loading active orders …", async () =>
      orderApi.listOngoingActivation()
    )).rows;
  } catch (err) {
    renderer.printApiError(err);
    return;
  }
  renderer.printOngoingActivations(rows);
  if (!rows || rows.length === 0) return;

  const picked = await prompts.select({
    message: "Pick an activation to manage",
    choices: [
      ...rows.map((row, idx) => ({
        name: `${idx + 1}. ${row.phoneNumber || "—"}  ·  ${
          (row.serviceCountry &&
            row.serviceCountry.service &&
            row.serviceCountry.service.name) ||
          row.serviceName ||
          "—"
        }`,
        value: row,
      })),
      { name: "← Back", value: null },
    ],
    pageSize: Math.min(15, rows.length + 1),
  });
  if (!picked) return;
  renderer.printActivationDetail(picked);
  await orderFlow.runActivationActions(picked);
}

async function checkOtpById(id) {
  if (!id) {
    id = (
      await prompts.input({
        message: "Activation ID",
        validate: (v) => !!String(v).trim() || "Please enter an activation id.",
      })
    ).trim();
  }
  try {
    const payload = await renderer.withSpinner("Fetching status …", async () =>
      orderApi.getStatus(id)
    );
    if (typeof payload === "string") {
      renderer.printOtpReceived(payload);
      return;
    }
    if (payload && typeof payload === "object") {
      renderer.printActivationDetail({ ...payload, id: payload.id || id });
      return;
    }
    renderer.info("No status returned (yet).");
  } catch (err) {
    renderer.printApiError(err);
  }
}

async function cancelById(id) {
  if (!id) {
    id = (
      await prompts.input({
        message: "Activation ID to cancel",
        validate: (v) => !!String(v).trim() || "Please enter an activation id.",
      })
    ).trim();
  }
  const ok = await prompts.confirm({
    message: `Cancel activation ${fmt.truncate(id, 16)}?`,
    default: false,
  });
  if (!ok) return;
  try {
    await orderApi.cancel(id);
    renderer.success("Cancelled.");
  } catch (err) {
    renderer.printApiError(err);
  }
}

async function completeById(id) {
  if (!id) {
    id = (
      await prompts.input({
        message: "Activation ID to complete",
        validate: (v) => !!String(v).trim() || "Please enter an activation id.",
      })
    ).trim();
  }
  const ok = await prompts.confirm({
    message: `Complete activation ${fmt.truncate(id, 16)}?`,
    default: true,
  });
  if (!ok) return;
  try {
    await orderApi.complete(id);
    renderer.success("Completed.");
  } catch (err) {
    renderer.printApiError(err);
  }
}

async function resendById(id) {
  if (!id) {
    id = (
      await prompts.input({
        message: "Activation ID to resend",
        validate: (v) => !!String(v).trim() || "Please enter an activation id.",
      })
    ).trim();
  }
  try {
    await orderApi.resend(id);
    renderer.success("Resend requested.");
  } catch (err) {
    renderer.printApiError(err);
  }
}

async function readyById(id) {
  if (!id) {
    id = (
      await prompts.input({
        message: "Activation ID to mark ready",
        validate: (v) => !!String(v).trim() || "Please enter an activation id.",
      })
    ).trim();
  }
  try {
    await orderApi.markReady(id);
    renderer.success("Marked ready.");
  } catch (err) {
    renderer.printApiError(err);
  }
}

module.exports = {
  runInteractiveActive,
  checkOtpById,
  cancelById,
  completeById,
  resendById,
  readyById,
};
