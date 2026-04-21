import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { Assertion } from '@verifiedstate/sdk';

export interface Conflict {
  file: string;
  yourBranch: string;
  otherBranch: string;
  otherPredicate: string;
  when: string;
}

export class ConflictGuard {
  private client: VerifiedStateClient;
  private namespace: string;

  constructor(apiKey: string, projectName: string, baseUrl?: string) {
    this.client = new VerifiedStateClient({ apiKey, baseUrl });
    this.namespace = `gstack:${projectName}`;
  }

  /** Check if files this sprint is about to change were recently changed by another sprint. */
  async checkForConflicts(branch: string, filesToChange: string[]): Promise<Conflict[]> {
    const conflicts: Conflict[] = [];

    for (const file of filesToChange) {
      const result = await this.client.query({
        namespace_id: this.namespace,
        query_text: `changes to file ${file}`,
        limit: 5,
        mode: 'current',
      });

      if (!result.assertions?.length) continue;

      for (const a of result.assertions) {
        const sourceId = a.writer_principal ?? '';
        // Skip assertions from our own branch
        if (sourceId.includes(branch)) continue;

        // Check if the assertion relates to file modification
        const objStr = JSON.stringify(a.object).toLowerCase();
        const subjStr = JSON.stringify(a.subject).toLowerCase();
        if (!objStr.includes(file.toLowerCase()) && !subjStr.includes(file.toLowerCase())) continue;

        const otherBranch = extractBranch(a);

        conflicts.push({
          file,
          yourBranch: branch,
          otherBranch: otherBranch || sourceId,
          otherPredicate: a.predicate,
          when: a.recorded_at,
        });
        break; // one conflict per file is enough
      }
    }

    return conflicts;
  }

  /** Format conflicts as a human-readable warning string. */
  formatConflicts(conflicts: Conflict[]): string {
    if (conflicts.length === 0) return 'No conflicts detected.';

    const lines = conflicts.map(
      (c) =>
        `  WARNING: ${c.file} was ${c.otherPredicate} by branch "${c.otherBranch}" at ${c.when} — coordinate before changing.`,
    );

    return `${conflicts.length} potential conflict(s):\n${lines.join('\n')}`;
  }
}

function extractBranch(a: Assertion): string | null {
  const subj = a.subject as Record<string, unknown>;
  if (subj.name && typeof subj.name === 'string') return subj.name;
  if (subj.label && typeof subj.label === 'string') return subj.label;
  return null;
}
