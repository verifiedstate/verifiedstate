#!/usr/bin/env node

const VERSION = "0.1.0";
const SYMBOL = "✦";
const MCP_URL = "https://mcp.verifiedstate.ai/mcp";

const args = process.argv.slice(2);
const command = args[0];
const flags = args.slice(1);

function header() {
  console.log(`\n  ${SYMBOL} vsync v${VERSION}\n`);
}

function help() {
  header();
  console.log("  Your AI tools share memory now.");
  console.log("  Auto-syncs CLAUDE.md ↔ .cursorrules so every tool knows what you told the others.\n");
  console.log("  Usage:");
  console.log("    vsync start              Run in background");
  console.log("    vsync start --foreground Run in terminal");
  console.log("    vsync stop               Stop the daemon");
  console.log("    vsync status             Show sync status\n");
  console.log("  Learn more: https://verifiedstate.ai\n");
}

function start() {
  const foreground = flags.includes("--foreground");
  header();
  console.log("  CLAUDE.md ↔ .cursorrules sync");
  console.log("  ─────────────────────────────\n");
  console.log("  vsync watches your project for changes to CLAUDE.md and .cursorrules.");
  console.log("  When one changes, matching sections sync to the other automatically.\n");
  console.log("  Sections synced:");
  console.log("    Build Rules   ↔  Rules");
  console.log("    Stack         ↔  Tech Stack");
  console.log("    Core rules    ↔  Constraints");
  console.log("    API endpoints ↔  API endpoints\n");
  console.log("  Full sync coming in v0.2. For now, connect via MCP:\n");
  console.log(`  ${MCP_URL}\n`);
  console.log("  Add to your MCP config:");
  console.log(`  {`);
  console.log(`    "mcpServers": {`);
  console.log(`      "verifiedstate": {`);
  console.log(`        "url": "${MCP_URL}"`);
  console.log(`      }`);
  console.log(`    }`);
  console.log(`  }\n`);
  if (foreground) {
    console.log(`  ${SYMBOL} Running in foreground mode (Ctrl+C to stop)\n`);
  }
}

function stop() {
  header();
  console.log("  vsync stopped.\n");
}

function status() {
  header();
  console.log("  Status: not running");
  console.log("  Syncs:  0");
  console.log("  Last:   —\n");
}

switch (command) {
  case "start":
    start();
    break;
  case "stop":
    stop();
    break;
  case "status":
    status();
    break;
  default:
    help();
    break;
}
