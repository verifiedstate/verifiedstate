#!/usr/bin/env node

import path from 'path';
import { watchVault } from './watcher';
import { extractFromMarkdown } from './extractor';
import { VaultSyncer } from './syncer';

const args = process.argv.slice(2);
const vaultPath = args[0];
const apiKey = process.env.VERIFIEDSTATE_API_KEY || args[1];
const namespaceId = process.env.VERIFIEDSTATE_NAMESPACE || args[2] || 'obsidian-vault';
const baseUrl = process.env.VERIFIEDSTATE_BASE_URL;

if (!vaultPath) {
  process.stderr.write(`
  Usage: vs-obsidian <vault-path> [api-key] [namespace-id]

  Or set environment variables:
    VERIFIEDSTATE_API_KEY=your-key
    VERIFIEDSTATE_NAMESPACE=your-namespace

  Example:
    vs-obsidian ~/Documents/MyVault
    vs-obsidian ~/Documents/MyVault vs_key_abc123 my-vault

  The bridge watches your Obsidian vault and syncs all notes
  to VerifiedState as verified, structured assertions.
  Your AI agents can then query verified facts instead of
  searching raw markdown.
\n`);
  process.exit(1);
}

if (!apiKey) {
  process.stderr.write('Error: VERIFIEDSTATE_API_KEY is required.\n');
  process.stderr.write('Get a free key at https://verifiedstate.ai/keys\n');
  process.exit(1);
}

const resolvedVault = path.resolve(vaultPath);

const syncer = new VaultSyncer(apiKey, namespaceId, baseUrl);

process.stdout.write(`
  VerifiedState x Obsidian Bridge
  --------------------------------
  Vault:     ${resolvedVault}
  Namespace: ${namespaceId}

  Watching for changes...
\n`);

watchVault(resolvedVault, async (filePath, event) => {
  try {
    if (event === 'unlink') {
      const relativePath = path.relative(resolvedVault, filePath);
      await syncer.syncNote(
        { filePath: relativePath, title: '', content: '', frontmatter: {}, wikilinks: [], tags: [], headings: [] },
        'unlink',
      );
    } else {
      const note = extractFromMarkdown(filePath, resolvedVault);
      await syncer.syncNote(note, event);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error syncing ${filePath}: ${msg}\n`);
  }
});
