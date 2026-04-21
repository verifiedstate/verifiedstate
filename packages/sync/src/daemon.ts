import * as fs from 'fs';
import * as path from 'path';
import * as watcher from '@parcel/watcher';
import {
  log,
  contentHash,
  acquireSyncLock,
  releaseSyncLock,
  writePidFile,
  removePidFile,
  writeStatus,
  removeStatus,
  readFileSafe,
  backupFile,
  atomicWrite,
  cleanupTempFiles,
  type SyncStatus,
} from './utils.js';
import {
  parseSections,
  renderSections,
  mergeSections,
  type SyncDirection,
} from './sections.js';

const CLAUDE_FILE = 'CLAUDE.md';
const CURSOR_FILE = '.cursorrules';
const DEBOUNCE_MS = 2000;

export async function startDaemon(watchDir: string): Promise<void> {
  const claudePath = path.join(watchDir, CLAUDE_FILE);
  const cursorPath = path.join(watchDir, CURSOR_FILE);

  // Clean up temp files from previous crashes
  cleanupTempFiles(watchDir);

  // Track hashes of our own writes to prevent loops
  let lastClaudeHash: string | null = null;
  let lastCursorHash: string | null = null;

  // Debounce timers
  let claudeTimer: ReturnType<typeof setTimeout> | null = null;
  let cursorTimer: ReturnType<typeof setTimeout> | null = null;

  // Status tracking
  const status: SyncStatus = {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    watchDir,
    lastSyncAt: null,
    lastSyncDirection: null,
    syncCount: 0,
    lastError: null,
  };

  writePidFile(process.pid);
  writeStatus(status);
  log('INFO', `Daemon started (pid=${process.pid}) watching ${watchDir}`);

  function doSync(direction: SyncDirection): void {
    const sourcePath = direction === 'claude-to-cursor' ? claudePath : cursorPath;
    const targetPath = direction === 'claude-to-cursor' ? cursorPath : claudePath;
    const sourceLabel = direction === 'claude-to-cursor' ? CLAUDE_FILE : CURSOR_FILE;
    const targetLabel = direction === 'claude-to-cursor' ? CURSOR_FILE : CLAUDE_FILE;

    if (!acquireSyncLock()) {
      log('WARN', `Sync lock held, skipping ${direction}`);
      return;
    }

    try {
      const sourceContent = readFileSafe(sourcePath);
      if (!sourceContent) {
        log('WARN', `Source ${sourceLabel} not found or empty, skipping`);
        return;
      }

      // Check if this change was caused by our own write
      const sourceHash = contentHash(sourceContent);
      if (direction === 'claude-to-cursor' && sourceHash === lastClaudeHash) {
        log('INFO', `Skipping ${direction} — change was our own write`);
        return;
      }
      if (direction === 'cursor-to-claude' && sourceHash === lastCursorHash) {
        log('INFO', `Skipping ${direction} — change was our own write`);
        return;
      }

      const sourceSections = parseSections(sourceContent);
      const targetContent = readFileSafe(targetPath);
      const targetSections = targetContent ? parseSections(targetContent) : [];

      const merged = mergeSections(sourceSections, targetSections, direction);
      const rendered = renderSections(merged);

      // Skip if target content unchanged
      if (targetContent && contentHash(targetContent) === contentHash(rendered)) {
        log('INFO', `No changes to ${targetLabel}, skipping write`);
        return;
      }

      // Backup before overwrite
      backupFile(targetPath);

      // Write atomically and record hash to prevent loop
      atomicWrite(targetPath, rendered);
      const writtenHash = contentHash(rendered);
      if (direction === 'claude-to-cursor') {
        lastCursorHash = writtenHash;
      } else {
        lastClaudeHash = writtenHash;
      }

      // Update status
      status.syncCount++;
      status.lastSyncAt = new Date().toISOString();
      status.lastSyncDirection = direction;
      status.lastError = null;
      writeStatus(status);

      log('INFO', `Synced ${sourceLabel} → ${targetLabel} (sync #${status.syncCount})`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      status.lastError = msg;
      writeStatus(status);
      log('ERROR', `Sync error (${direction}): ${msg}`);
    } finally {
      releaseSyncLock();
    }
  }

  // Set up @parcel/watcher
  const subscription = await watcher.subscribe(watchDir, (err, events) => {
    if (err) {
      log('ERROR', `Watcher error: ${err.message}`);
      return;
    }

    for (const event of events) {
      if (event.type !== 'update' && event.type !== 'create') continue;

      const basename = path.basename(event.path);

      if (basename === CLAUDE_FILE) {
        // Debounce
        if (claudeTimer) clearTimeout(claudeTimer);
        claudeTimer = setTimeout(() => {
          claudeTimer = null;
          doSync('claude-to-cursor');
        }, DEBOUNCE_MS);
      }

      if (basename === CURSOR_FILE) {
        if (cursorTimer) clearTimeout(cursorTimer);
        cursorTimer = setTimeout(() => {
          cursorTimer = null;
          doSync('cursor-to-claude');
        }, DEBOUNCE_MS);
      }
    }
  }, {
    ignore: [
      '**/.git/**',
      '**/node_modules/**',
      '**/*.vsync-tmp',
      '**/*.backup',
    ],
  });

  log('INFO', `Watching for changes to ${CLAUDE_FILE} and ${CURSOR_FILE}`);

  // Graceful shutdown
  const shutdown = async (): Promise<void> => {
    log('INFO', 'Shutting down daemon...');
    if (claudeTimer) clearTimeout(claudeTimer);
    if (cursorTimer) clearTimeout(cursorTimer);
    await subscription.unsubscribe();
    removePidFile();
    removeStatus();
    releaseSyncLock();
    log('INFO', 'Daemon stopped');
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  process.on('SIGHUP', shutdown);

  // Keep process alive
  setInterval(() => {}, 60_000);
}
