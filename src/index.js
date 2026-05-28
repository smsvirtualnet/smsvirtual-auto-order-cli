#!/usr/bin/env node
"use strict";

/**
 * Entrypoint.
 *
 * No args → interactive menu.
 * Args   → commander dispatches to a quick command.
 */

const { Command } = require("commander");
const renderer = require("./cli/renderer");
const commands = require("./cli/commands");
const menu = require("./cli/menu");

// Global Ctrl+C handling — make sure long-running flows (OTP polling,
// confirmation prompts) exit cleanly.
let interrupted = false;
process.on("SIGINT", () => {
  if (interrupted) {
    process.exit(130);
  }
  interrupted = true;
  console.log("");
  renderer.warn("Caught Ctrl+C. Press again to force-quit, or wait for the current step.");
  // Give the foreground prompt a tick to finish redrawing, then exit.
  setTimeout(() => process.exit(130), 500).unref();
});

process.on("uncaughtException", (err) => {
  renderer.error(`Unexpected error: ${err.message}`);
  if (process.env.DEBUG === "true") {
    console.log(err.stack);
  }
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  renderer.error(`Unhandled rejection: ${String(reason)}`);
  process.exit(1);
});

// ---------------------------------------------------------------------------

const program = new Command();
program
  .name("smsvirtual")
  .description(
    "SMS Virtual Auto Order CLI — order virtual numbers, watch OTPs, and manage deposits from the terminal."
  )
  .version("1.0.0")
  .showHelpAfterError();

// Profile / balance
program
  .command("profile")
  .description("Show your SMS Virtual account profile")
  .action(commands.profileCmd);

program
  .command("balance")
  .description("Show current balance")
  .action(commands.balanceCmd);

// Order
program
  .command("order")
  .description("Place a single-service order")
  .requiredOption("-c, --country <name>", "Country name or code")
  .requiredOption("-s, --service <name>", "Service name or code")
  .option("-o, --operator <name>", "Operator name (defaults to any)")
  .option("-q, --qty <number>", "Quantity (1-20)", "1")
  .option("--auto-search-server", "Enable auto-search-server", undefined)
  .option("--no-auto-search-server", "Disable auto-search-server", undefined)
  .option("-y, --yes", "Skip confirmation prompt")
  .action(commands.orderCmd);

// Active / OTP / actions
program
  .command("active")
  .description("List currently active orders")
  .action(commands.activeCmd);

program
  .command("otp")
  .description("Check OTP / status for an activation id")
  .requiredOption("-i, --id <activationId>", "Activation id")
  .action(commands.otpCmd);

program
  .command("cancel")
  .description("Cancel an activation by id")
  .requiredOption("-i, --id <activationId>", "Activation id")
  .action(commands.cancelCmd);

program
  .command("complete")
  .description("Complete an activation by id")
  .requiredOption("-i, --id <activationId>", "Activation id")
  .action(commands.completeCmd);

program
  .command("ready")
  .description("Mark an activation ready by id")
  .requiredOption("-i, --id <activationId>", "Activation id")
  .action(commands.readyCmd);

program
  .command("resend")
  .description("Request OTP resend on an activation by id")
  .requiredOption("-i, --id <activationId>", "Activation id")
  .action(commands.resendCmd);

// Deposit
program
  .command("deposit")
  .description("Create a deposit request")
  .requiredOption("-a, --amount <amount>", "Deposit amount in COIN")
  .action(commands.depositCmd);

// History
program
  .command("history")
  .description("Show order history")
  .option("-p, --page <n>", "Page", "1")
  .option("--page-size <n>", "Page size")
  .option("-s, --search <text>", "Search keyword")
  .option("--status <status>", "Filter by status")
  .option("--start-date <date>", "Start date (YYYY-MM-DD)")
  .option("--end-date <date>", "End date (YYYY-MM-DD)")
  .action(commands.historyCmd);

program
  .command("activation-history")
  .description("Show activation history")
  .option("-p, --page <n>", "Page", "1")
  .option("--page-size <n>", "Page size")
  .option("-s, --search <text>", "Search keyword")
  .option("--status <status>", "Filter by status")
  .option("--start-date <date>", "Start date (YYYY-MM-DD)")
  .option("--end-date <date>", "End date (YYYY-MM-DD)")
  .action(commands.activationHistoryCmd);

program
  .command("balance-history")
  .description("Show balance history")
  .option("-p, --page <n>", "Page", "1")
  .option("--page-size <n>", "Page size")
  .option("--start-date <date>", "Start date (YYYY-MM-DD)")
  .option("--end-date <date>", "End date (YYYY-MM-DD)")
  .action(commands.balanceHistoryCmd);

// Setup
program
  .command("setup")
  .description("Re-enter API key / base URL")
  .action(commands.setupCmd);

// Default action when no sub-command is provided → interactive menu.
program.action(async () => {
  await menu.runMenu();
});

(async () => {
  try {
    await program.parseAsync(process.argv);
  } catch (err) {
    renderer.error(err.message || String(err));
    process.exit(1);
  }
})();
