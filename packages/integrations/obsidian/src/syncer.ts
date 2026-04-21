import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { ExtractedNote } from './extractor';
import { buildIngestContent } from './extractor';

export class VaultSyncer {
  private client: VerifiedStateClient;
  private namespaceId: string;
  private synced = new Map<string, string>(); // filePath -> last artifact_id

  constructor(apiKey: string, namespaceId: string, baseUrl?: string) {
    this.client = new VerifiedStateClient({ apiKey, baseUrl });
    this.namespaceId = namespaceId;
  }

  async syncNote(note: ExtractedNote, event: 'add' | 'change' | 'unlink'): Promise<void> {
    if (event === 'unlink') {
      // SDK does not support bulk retract-by-source; log for awareness
      console.log(`[unlink] ${note.filePath} — deleted from vault. Assertions from this source remain in VerifiedState (append-only).`);
      this.synced.delete(note.filePath);
      return;
    }

    const content = buildIngestContent(note);

    const artifact = await this.client.ingest({
      namespace_id: this.namespaceId,
      content,
      source_type: 'obsidian_vault',
      source_id: `vault:${note.filePath}`,
    });

    const extracted = await this.client.extract({
      namespace_id: this.namespaceId,
      artifact_id: artifact.artifact_id,
    });

    this.synced.set(note.filePath, artifact.artifact_id);

    console.log(
      `[${event}] ${note.filePath} — ${extracted.assertions_created} assertions ` +
      `(${note.tags.length} tags, ${note.wikilinks.length} links)`,
    );
  }

  get syncedCount(): number {
    return this.synced.size;
  }
}
