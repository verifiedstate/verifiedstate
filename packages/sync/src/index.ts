#!/usr/bin/env node

import * as path from 'path';
import * as fs from 'fs';
import { spawn } from 'child_process';
import {
  readPidFile,
  removePidFile,
  isProcessRunning,
  readStatus,
  removeStatus,
  ensureVsyncDir,
  LOG_FILE,
} from './utils.js';
import { startDaemon } from './daemon.js';

const VERSION = '0.1.0';

function usage(): void {
  console.log(`
vsync v${VERSION} — bidirectional CLAUDE.md ↔ .cursorrules sync

Usage:
  vsync start [--foreground] [--dir <path>]   Start the sync daemon
  vsync stop                                  Stop the running daemon
  vsync status                                Show daemon status
  vsync version                               Show version
  vsync help                                  Show this help

Options:
  --foreground   Run in foreground (don't daemonize)
  --dir <path>   Watch directory (default: current directory)

Examples:
  npx @verifiedstate/sync start               Start syncing in current project
  vsync start --dir ~/myproject               Watch a specific directory
  vsync status                                Check what's syncing
  vsync stop                                  Stop the daemon
`);
}

function cmdStart(args: string[]): void {
  const foreground = args.includes('--foreground') || args.includes('-f');
  const dirIdx = args.indexOf('--dir');
  const watchDir = dirIdx >= 0 && args[dirIdx + 1]
    ? path.resolve(args[dirIdx + 1])
    : process.cwd();

  // Validate directory
  if (!fs.existsSync(watchDir)) {
    console.error(`Error: Directory does not exist: ${watchDir}`);
    process.exit(1);
  }

  // Check if already running
  const existingPid = readPidFile();
  if (existingPid && isProcessRunning(existingPid)) {
    console.log(`vsync is already running (pid=${existingPid})`);
    console.log(`Run 'vsync stop' first to restart.`);
    process.exit(0);
  }

  // Clean stale PID
  if (existingPid) {
    removePidFile();
    removeStatus();
  }

  if (foreground) {
    console.log(`vsync v${VERSION} — watching ${watchDir}`);
    console.log(`Syncing CLAUDE.md ↔ .cursorrules`);
    console.log(`Press Ctrl+C to stop\n`);
    startDaemon(watchDir);
    return;
  }

  // Daemonize: spawn a detached child running this same script in foreground mode
  ensureVsyncDir();
  const logStream = fs.openSync(LOG_FILE, 'a');

  const child = spawn(process.execPath, [
    ...process.execArgv,
    __filename,
    'start',
    '--foreground',
    '--dir', watchDir,
  ], {
    detached: true,
    stdio: ['ignore', logStream, logStream],
    env: { ...process.env },
  });

  child.unref();
  fs.closeSync(logStream);

  // Brief wait to ensure child starts
  setTimeout(() => {
    const pid = readPidFile();
    if (pid && isProcessRunning(pid)) {
      console.log(`vsync v${VERSION} started (pid=${pid})`);
      console.log(`Watching: ${watchDir}`);
      console.log(`Syncing: CLAUDE.md ↔ .cursorrules`);
      console.log(`Log: ${LOG_FILE}`);
    } else {
      console.log(`vsync started in background (pid=${child.pid})`);
      console.log(`Watching: ${watchDir}`);
      console.log(`Check ${LOG_FILE} if issues arise.`);
    }
    process.exit(0);
  }, 500);
}

function cmdStop(): void {
  const pid = readPidFile();
  if (!pid) {
    console.log('vsync is not running (no PID file found)');
    process.exit(0);
  }

  if (!isProcessRunning(pid)) {
    console.log(`vsync was not running (stale PID ${pid}), cleaning up`);
    removePidFile();
    removeStatus();
    process.exit(0);
  }

  try {
    process.kill(pid, 'SIGTERM');
    console.log(`vsync stopped (pid=${pid})`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Failed to stop vsync (pid=${pid}): ${msg}`);
    process.exit(1);
  }

  // Clean up in case signal handler didn't run
  setTimeout(() => {
    if (isProcessRunning(pid)) {
      console.log('Process still running, sending SIGKILL...');
      try { process.kill(pid, 'SIGKILL'); } catch { /* ignore */ }
    }
    removePidFile();
    removeStatus();
    process.exit(0);
  }, 2000);
}

function cmdStatus(): void {
  const pid = readPidFile();
  const status = readStatus();

  if (!pid || !isProcessRunning(pid)) {
    if (pid) {
      removePidFile();
      removeStatus();
    }
    console.log('vsync is not running');
    process.exit(0);
  }

  console.log(`vsync v${VERSION} — running (pid=${pid})`);
  if (status) {
    console.log(`  Watch dir:     ${status.watchDir}`);
    console.log(`  Started:       ${status.startedAt}`);
    console.log(`  Syncs:         ${status.syncCount}`);
    console.log(`  Last sync:     ${status.lastSyncAt || 'none yet'}`);
    console.log(`  Direction:     ${status.lastSyncDirection || '—'}`);
    console.log(`  Last error:    ${status.lastError || 'none'}`);
  }
  console.log(`  Log:           ${LOG_FILE}`);
}

// ── Main ──────────────────────────────────────────────────────────────────

const [,, command, ...args] = process.argv;

switch (command) {
  case 'start':
    cmdStart(args);
    break;
  case 'stop':
    cmdStop();
    break;
  case 'status':
    cmdStatus();
    break;
  case 'version':
  case '--version':
  case '-v':
    console.log(`vsync v${VERSION}`);
    break;
  case 'help':
  case '--help':
  case '-h':
  case undefined:
    usage();
    break;
  default:
    console.error(`Unknown command: ${command}`);
    usage();
    process.exit(1);
}
