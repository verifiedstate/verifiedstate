import * as fs from 'fs';
import * as path from 'path';

const API_URL = 'https://api.verifiedstate.ai';
const SKIP_DIRS = new Set(['.git', 'node_modules', '.next', 'dist', 'build', '.cache', '__pycache__']);
const SKIP_FILES = new Set(['.DS_Store', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']);
const BINARY_EXT = new Set(['.png','.jpg','.jpeg','.gif','.webp','.ico','.svg','.pdf','.zip','.tar','.gz','.7z','.exe','.bin','.dll','.so','.woff','.woff2','.ttf','.eot','.mp3','.mp4','.wav','.mov','.sqlite','.db']);
const SOURCE_MAP: Record<string, string> = {
  '.md':'markdown', '.txt':'text', '.json':'json', '.yaml':'yaml', '.yml':'yaml',
  '.html':'html', '.csv':'csv', '.ts':'code', '.js':'code', '.py':'code',
  '.cursorrules':'ide_config', '.env.example':'config',
};
const PROGRESS_FILE = '.vs-import-progress';

export interface ImportOptions {
  namespace: string;
  sourceType?: string;
  dryRun?: boolean;
  recursive?: boolean;
  resume?: boolean;
  maxSize?: number;
  rate?: number;
  apiKey: string;
}

export async function runImport(inputPath: string, opts: ImportOptions): Promise<void> {
  let completed = new Set<string>();
  if (opts.resume && fs.existsSync(PROGRESS_FILE)) {
    completed = new Set(fs.readFileSync(PROGRESS_FILE, 'utf-8').split('\n').filter(Boolean));
    console.log(`Resuming. ${completed.size} files already imported.`);
  }

  const allFiles = collectFiles(inputPath, opts.recursive !== false);
  const files = allFiles.filter(f => !completed.has(f));
  const maxSize = opts.maxSize || 102400;
  const delay = opts.rate ? Math.floor(1000 / opts.rate) : 650;
  const stats = { imported: 0, skipped: 0, errors: 0 };

  console.log(`${allFiles.length} total files. ${files.length} to process.`);
  if (opts.dryRun) console.log('DRY RUN — nothing will be imported.\n');

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    const fileName = path.basename(filePath);
    const fileSize = fs.statSync(filePath).size;

    if (SKIP_FILES.has(fileName) || BINARY_EXT.has(ext) || fileName.startsWith('.env')) {
      stats.skipped++; continue;
    }
    if (fileSize > maxSize) {
      console.log(`  SKIP (${(fileSize/1024).toFixed(0)}KB > max): ${filePath}`);
      stats.skipped++; continue;
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    const sourceType = opts.sourceType || SOURCE_MAP[ext] || 'text';
    const rel = path.relative(process.cwd(), filePath);

    if (opts.dryRun) {
      console.log(`  WOULD IMPORT: ${rel} (${sourceType}, ${(fileSize/1024).toFixed(1)}KB)`);
      stats.imported++; continue;
    }

    try {
      if (ext === '.json') {
        try {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            for (let i = 0; i < parsed.length; i++) {
              await ingest(opts.apiKey, opts.namespace, `[File: ${rel}, Item ${i+1} of ${parsed.length}]\n${JSON.stringify(parsed[i], null, 2)}`, sourceType);
              await sleep(delay);
            }
            console.log(`  ✓ ${rel} (${parsed.length} items)`);
            stats.imported++;
            fs.appendFileSync(PROGRESS_FILE, filePath + '\n');
            continue;
          }
        } catch { /* not valid JSON array */ }
      }

      if (ext === '.csv') {
        const lines = content.split('\n').filter(l => l.trim());
        if (lines.length > 1) {
          const headers = lines[0];
          for (let i = 1; i < lines.length; i++) {
            await ingest(opts.apiKey, opts.namespace, `[File: ${rel}, Row ${i} of ${lines.length - 1}]\n[Headers: ${headers}]\n${lines[i]}`, sourceType);
            await sleep(delay);
          }
          console.log(`  ✓ ${rel} (${lines.length - 1} rows)`);
          stats.imported++;
          fs.appendFileSync(PROGRESS_FILE, filePath + '\n');
          continue;
        }
      }

      let ingestContent = `[File: ${rel}]\n\n${content}`;
      if (ext === '.md' && content.startsWith('---')) {
        const endIdx = content.indexOf('---', 3);
        if (endIdx > 0) {
          const frontmatter = content.substring(3, endIdx).trim();
          const body = content.substring(endIdx + 3).trim();
          ingestContent = `[File: ${rel}]\n[Frontmatter: ${frontmatter.replace(/\n/g, ', ')}]\n\n${body}`;
        }
      }

      await ingest(opts.apiKey, opts.namespace, ingestContent, sourceType);
      console.log(`  ✓ ${rel}`);
      stats.imported++;
      fs.appendFileSync(PROGRESS_FILE, filePath + '\n');
      await sleep(delay);

    } catch (err: any) {
      console.log(`  ✗ ${rel}: ${err.message || err}`);
      stats.errors++;
      if (err.message?.includes('429')) {
        console.log('  Rate limited. Waiting 10 seconds...');
        await sleep(10000);
      }
    }
  }

  console.log(`\nDone. ${stats.imported} imported, ${stats.skipped} skipped, ${stats.errors} errors.`);
  if (stats.errors === 0 && fs.existsSync(PROGRESS_FILE)) {
    fs.unlinkSync(PROGRESS_FILE);
  } else if (stats.errors > 0) {
    console.log('Run again with --resume to retry failed files.');
  }
}

async function ingest(apiKey: string, namespace: string, content: string, sourceType: string): Promise<void> {
  const res = await fetch(`${API_URL}/ingest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({ namespace_id: namespace, content, source_type: sourceType }),
  });
  if (!res.ok) throw new Error(`Ingest failed (${res.status}): ${await res.text()}`);
}

function collectFiles(p: string, recursive: boolean): string[] {
  if (fs.statSync(p).isFile()) return [p];
  const files: string[] = [];
  for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
    const full = path.join(p, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && recursive) files.push(...collectFiles(full, true));
    } else {
      files.push(full);
    }
  }
  return files.sort();
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }
