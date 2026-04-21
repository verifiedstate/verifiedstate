import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { Assertion } from '@verifiedstate/sdk';

export interface SprintSummary {
  branch: string;
  skills: string[];
  assertionCount: number;
  lastActivity: string;
}

export class SprintSync {
  private client: VerifiedStateClient;
  private namespace: string;

  constructor(apiKey: string, projectName: string, baseUrl?: string) {
    this.client = new VerifiedStateClient({ apiKey, baseUrl });
    this.namespace = `gstack:${projectName}`;
  }

  /** Get a summary of recent activity across all sprints. */
  async getRecentActivity(limit = 30): Promise<string> {
    const result = await this.client.query({
      namespace_id: this.namespace,
      query_text: 'recent sprint activity decisions changes deployments reviews',
      limit,
      mode: 'current',
    });

    if (!result.assertions?.length) {
      return '(no sprint activity recorded yet)';
    }

    const lines = result.assertions.map((a: Assertion) => {
      const subj = formatEntity(a.subject);
      const obj = formatEntity(a.object);
      const source = a.writer_principal;
      return `  ${a.recorded_at} [${source}] ${subj} ${a.predicate} ${obj}`;
    });

    return `Recent activity (${result.total} total assertions):\n${lines.join('\n')}`;
  }

  /** Check what a specific branch/sprint has recorded. */
  async getSprintHistory(branch: string, limit = 10): Promise<string> {
    const result = await this.client.query({
      namespace_id: this.namespace,
      query_text: `changes and decisions on branch ${branch}`,
      limit,
    });

    if (!result.assertions?.length) {
      return `(no activity recorded for branch ${branch})`;
    }

    const lines = result.assertions.map((a: Assertion) => {
      const subj = formatEntity(a.subject);
      const obj = formatEntity(a.object);
      return `  ${subj} ${a.predicate} ${obj} (${a.status})`;
    });

    return `Branch ${branch} history:\n${lines.join('\n')}`;
  }
}

function formatEntity(entity: Record<string, unknown>): string {
  if (entity.label) return String(entity.label);
  if (entity.name) return String(entity.name);
  return JSON.stringify(entity);
}
