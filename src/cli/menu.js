"use strict";

/**
 * Interactive main menu loop.
 */

const renderer = require("./renderer");
const prompts = require("./prompts");
const setupFlow = require("../flows/setupFlow");
const orderFlow = require("../flows/orderFlow");
const activeOrdersFlow = require("../flows/activeOrdersFlow");
const depositFlow = require("../flows/depositFlow");
const historyFlow = require("../flows/historyFlow");
const { config, saveToDotEnv } = require("../config");

const CHOICES = [
  { name: "1. Profile", value: "profile" },
  { name: "2. Balance", value: "balance" },
  { name: "3. Order Number", value: "order" },
  { name: "4. Active Orders", value: "active" },
  { name: "5. Check OTP by Activation ID", value: "otp" },
  { name: "6. Order History", value: "history" },
  { name: "7. Activation History", value: "activation-history" },
  { name: "8. Deposit", value: "deposit" },
  { name: "9. Balance History", value: "balance-history" },
  { name: "10. Settings", value: "settings" },
  { name: "0. Exit", value: "exit" },
];

async function runMenu() {
  await setupFlow.ensureSetup();

  while (true) {
    const choice = await prompts.select({
      message: "Main menu",
      choices: CHOICES,
      pageSize: CHOICES.length,
    });

    if (choice === "exit") {
      renderer.info("Goodbye.");
      return;
    }

    try {
      switch (choice) {
        case "profile":
          await setupFlow.showAccountSummary();
          break;
        case "balance":
          await setupFlow.showAccountSummary();
          break;
        case "order":
          await orderFlow.runInteractiveOrder();
          break;
        case "active":
          await activeOrdersFlow.runInteractiveActive();
          break;
        case "otp":
          await activeOrdersFlow.checkOtpById();
          break;
        case "history":
          await historyFlow.showOrderHistory();
          break;
        case "activation-history":
          await historyFlow.showActivationHistory();
          break;
        case "deposit":
          await depositFlow.runInteractiveDeposit();
          break;
        case "balance-history":
          await historyFlow.showBalanceHistory();
          break;
        case "settings":
          await runSettings();
          break;
        default:
          break;
      }
    } catch (err) {
      renderer.printApiError(err);
    }
    renderer.newline();
  }
}

async function runSettings() {
  while (true) {
    const choice = await prompts.select({
      message: "Settings",
      choices: [
        { name: "1. Update API key", value: "apikey" },
        { name: "2. Change OTP polling interval (seconds)", value: "interval" },
        { name: "3. Toggle auto-search-server default", value: "autosrv" },
        { name: "4. Toggle debug mode", value: "debug" },
        { name: "5. Show active config (masked)", value: "show" },
        { name: "0. Back", value: "back" },
      ],
    });
    if (choice === "back") return;

    try {
      switch (choice) {
        case "apikey":
          await setupFlow.runSetupCommand();
          break;
        case "interval": {
          const v = await prompts.number({
            message: "OTP polling interval seconds (>=5)",
            default: config.cli.pollIntervalSeconds,
            min: 5,
            max: 300,
          });
          config.cli.pollIntervalSeconds = Number(v) || config.cli.pollIntervalSeconds;
          saveToDotEnv({ pollIntervalSeconds: config.cli.pollIntervalSeconds });
          renderer.success(
            `Polling interval set to ${config.cli.pollIntervalSeconds}s and saved.`
          );
          break;
        }
        case "autosrv": {
          config.cli.autoSearchServer = !config.cli.autoSearchServer;
          saveToDotEnv({ autoSearchServer: config.cli.autoSearchServer });
          renderer.success(
            `Auto-search-server default: ${config.cli.autoSearchServer ? "ON" : "OFF"}`
          );
          break;
        }
        case "debug": {
          config.cli.debug = !config.cli.debug;
          saveToDotEnv({ debug: config.cli.debug });
          renderer.success(`Debug mode: ${config.cli.debug ? "ON" : "OFF"}`);
          break;
        }
        case "show": {
          renderer.heading("Current configuration");
          console.log(`Base URL:          ${config.api.baseUrl}`);
          console.log(
            `API key:           ${require("../utils/formatter").maskApiKey(
              config.api.apiKey
            )}`
          );
          console.log(`Page size:         ${config.cli.pageSize}`);
          console.log(`Polling seconds:   ${config.cli.pollIntervalSeconds}`);
          console.log(
            `Auto-search:       ${config.cli.autoSearchServer ? "ON" : "OFF"}`
          );
          console.log(`Debug:             ${config.cli.debug ? "ON" : "OFF"}`);
          break;
        }
        default:
          break;
      }
    } catch (err) {
      renderer.printApiError(err);
    }
  }
}

module.exports = { runMenu };
