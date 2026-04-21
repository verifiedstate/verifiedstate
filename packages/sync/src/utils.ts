import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';

// ── Paths ──────────────────────────────────────────────────────────────────

const VSYNC_DIR = path.join(os.homedir(), '.vsync');
export const PID_FILE = path.join(VSYNC_DIR, 'vsync.pid');
export const LOG_FILE = path.join(VSYNC_DIR, 'vsync.log');
export const STATUS_FILE = path.join(VSYNC_DIR, 'vsync.status.json');
const MAX_LOG_SIZE = 1_000_000; // 1MB
const MAX_LOG_FILES = 3;

export function ensureVsyncDir(): void {
  fs.mkdirSync(VSYNC_DIR, { recursive: true });
}

// ── Content Hash ───────────────────────────────────────────────────────────

export function contentHash(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 16);
}

// ── Lockfile (PID-based) ──────────────────────────────────────────────────

export function writePidFile(pid: number): void {
  ensureVsyncDir();
  fs.writeFileSync(PID_FILE, String(pid), 'utf-8');
}

export function readPidFile(): number | null {
  try {
    const raw = fs.readFileSync(PID_FILE, 'utf-8').trim();
    const pid = parseInt(raw, 10);
    return isNaN(pid) ? null : pid;
  } catch {
    return null;
  }
}

export function removePidFile(): void {
  try { fs.unlinkSync(PID_FILE); } catch { /* ignore */ }
}

export function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// ── Sync Lockfile (mutual exclusion for sync operations) ──────────────────

const SYNC_LOCK = path.join(VSYNC_DIR, 'sync.lock');

export function acquireSyncLock(): boolean {
  ensureVsyncDir();
  try {
    fs.writeFileSync(SYNC_LOCK, String(Date.now()), { flag: 'wx' });
    return true;
  } catch {
    // Check if stale (older than 30s)
    try {
      const ts = parseInt(fs.readFileSync(SYNC_LOCK, 'utf-8').trim(), 10);
      if (Date.now() - ts > 30_000) {
        fs.unlinkSync(SYNC_LOCK);
        fs.writeFileSync(SYNC_LOCK, String(Date.now()), { flag: 'wx' });
        return true;
      }
    } catch { /* ignore */ }
    return false;
  }
}

export function releaseSyncLock(): void {
  try { fs.unlinkSync(SYNC_LOCK); } catch { /* ignore */ }
}

// ── Atomic Write ──────────────────────────────────────────────────────────

export function atomicWrite(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  const tmp = path.join(dir, `.${path.basename(filePath)}.vsync-tmp`);
  fs.writeFileSync(tmp, content, 'utf-8');
  fs.renameSync(tmp, filePath);
}

// ── Logger ────────────────────────────────────────────────────────────────

function rotateLog(): void {
  try {
    const stat = fs.statSync(LOG_FILE);
    if (stat.size < MAX_LOG_SIZE) return;
  } catch {
    return;
  }

  // Rotate: .log.2 -> .log.3, .log.1 -> .log.2, .log -> .log.1
  for (let i = MAX_LOG_FILES - 1; i >= 1; i--) {
    const src = i === 1 ? LOG_FILE : `${LOG_FILE}.${i}`;
    const dst = `${LOG_FILE}.${i + 1}`;
    try { fs.renameSync(src, dst); } catch { /* ignore */ }
  }
  try { fs.renameSync(LOG_FILE, `${LOG_FILE}.1`); } catch { /* ignore */ }
}

export function log(level: 'INFO' | 'WARN' | 'ERROR', msg: string): void {
  ensureVsyncDir();
  rotateLog();
  const ts = new Date().toISOString();
  const line = `[${ts}] [${level}] ${msg}\n`;
  fs.appendFileSync(LOG_FILE, line, 'utf-8');
  if (level === 'ERROR') {
    process.stderr.write(line);
  }
}

// ── Status File ───────────────────────────────────────────────────────────

export interface SyncStatus {
  pid: number;
  startedAt: string;
  watchDir: string;
  lastSyncAt: string | null;
  lastSyncDirection: string | null;
  syncCount: number;
  lastError: string | null;
}

export function writeStatus(status: SyncStatus): void {
  ensureVsyncDir();
  atomicWrite(STATUS_FILE, JSON.stringify(status, null, 2));
}

export function readStatus(): SyncStatus | null {
  try {
    return JSON.parse(fs.readFileSync(STATUS_FILE, 'utf-8'));
  } catch {
    return null;
  }
}

export function removeStatus(): void {
  try { fs.unlinkSync(STATUS_FILE); } catch { /* ignore */ }
}

// ── File Helpers ──────────────────────────────────────────────────────────

export function readFileSafe(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

export function backupFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const ext = path.extname(filePath);
  const base = filePath.slice(0, -ext.length || undefined);
  const backupPath = ext
    ? `${base}${ext}.backup`
    : `${filePath}.backup`;
  fs.copyFileSync(filePath, backupPath);
}

// ── Cleanup (remove stale temp files from previous crashes) ───────────────

export function cleanupTempFiles(dir: string): void {
  try {
    const files = fs.readdirSync(dir);
    for (const f of files) {
      if (f.endsWith('.vsync-tmp')) {
        try { fs.unlinkSync(path.join(dir, f)); } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }
}
