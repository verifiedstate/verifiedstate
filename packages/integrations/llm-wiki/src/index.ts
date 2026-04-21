import chokidar from 'chokidar';
import * as fs from 'fs';
import * as path from 'path';

const DEFAULT_API_BASE = 'https://api.verifiedstate.ai';

export interface LLMWikiBridgeConfig {
  apiKey: string;
  wikiPath: string;
  namespaceId: string;
  apiBase?: string;
  useStream?: boolean;
}

export class LLMWikiBridge {
  private apiKey: string;
  private apiBase: string;
  private wikiPath: string;
  private namespaceId: string;
  private useStream: boolean;
  private watcher?: chokidar.FSWatcher;

  constructor(config: LLMWikiBridgeConfig) {
    this.apiKey = config.apiKey;
    this.apiBase = config.apiBase || DEFAULT_API_BASE;
    this.wikiPath = path.resolve(config.wikiPath);
    this.namespaceId = config.namespaceId;
    this.useStream = config.useStream ?? false;
  }

  async start(): Promise<void> {
    await this.syncAll();

    this.watcher = chokidar.watch(this.wikiPath, {
      ignored: /(^|[\/\\])\./,
      persistent: true,
      ignoreInitial: true,
    });

    this.watcher
      .on('add', (filePath) => this.processFile(filePath))
      .on('change', (filePath) => this.processFile(filePath));

    console.log(`Watching ${this.wikiPath} for changes...`);
  }

  async stop(): Promise<void> {
    await this.watcher?.close();
  }

  async syncAll(): Promise<{ synced: number; skipped: number }> {
    const files = this.collectMarkdownFiles(this.wikiPath);
    let synced = 0;
    let skipped = 0;

    for (const file of files) {
      try {
        await this.processFile(file);
        synced++;
      } catch {
        skipped++;
      }
    }

    console.log(`Initial sync: ${synced} pages synced, ${skipped} skipped.`);
    return { synced, skipped };
  }

  private async processFile(filePath: string): Promise<void> {
    if (!filePath.endsWith('.md')) return;

    const content = fs.readFileSync(filePath, 'utf-8');
    const relativePath = path.relative(this.wikiPath, filePath);
    const title = path.basename(filePath, '.md').replace(/_/g, ' ');
    const folders = path.dirname(relativePath).split(path.sep).filter(f => f !== '.');

    const links = this.extractLinks(content);

    const enrichedContent = [
      `[Wiki Page: ${title}]`,
      folders.length > 0 ? `[Categories: ${folders.join(' > ')}]` : '',
      links.length > 0 ? `[Links to: ${links.join(', ')}]` : '',
      '',
      content,
    ].filter(Boolean).join('\n');

    const endpoint = this.useStream ? '/stream' : '/ingest';

    const res = await fetch(`${this.apiBase}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        namespace_id: this.namespaceId,
        content: enrichedContent,
        source_type: 'llm_wiki',
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Failed to sync ${relativePath}: ${res.status} ${err}`);
    }

    console.log(`  synced: ${relativePath}`);
  }

  private extractLinks(content: string): string[] {
    const linkRegex = /\[([^\]]+)\]\(([^)]+\.md)\)/g;
    const links: string[] = [];
    let match;
    while ((match = linkRegex.exec(content)) !== null) {
      links.push(match[1]!);
    }
    return links;
  }

  private collectMarkdownFiles(dir: string): string[] {
    const files: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        files.push(...this.collectMarkdownFiles(full));
      } else if (entry.name.endsWith('.md')) {
        files.push(full);
      }
    }
    return files;
  }
}
