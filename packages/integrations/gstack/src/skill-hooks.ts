import { VerifiedStateClient } from '@verifiedstate/sdk';
import type { IngestResult, ExtractResult, QueryResult, Assertion } from '@verifiedstate/sdk';

export interface SkillResult {
  skill: string;
  output: string;
  files_changed?: string[];
  branch?: string;
  project?: string;
}

export class GstackMemory {
  private client: VerifiedStateClient;
  private namespace: string;

  constructor(apiKey: string, projectName: string, baseUrl?: string) {
    this.client = new VerifiedStateClient({ apiKey, baseUrl });
    this.namespace = `gstack:${projectName}`;
  }

  get namespaceId(): string {
    return this.namespace;
  }

  /** Record the output of a gstack skill as verified assertions. */
  async recordSkillResult(result: SkillResult): Promise<{ artifact: IngestResult; extracted: ExtractResult }> {
    const content = buildSkillContent(result);

    const artifact = await this.client.ingest({
      namespace_id: this.namespace,
      content,
      source_type: 'gstack_skill',
      source_id: `gstack:${result.skill}${result.branch ? `:${result.branch}` : ''}`,
    });

    const extracted = await this.client.extract({
      namespace_id: this.namespace,
      artifact_id: artifact.artifact_id,
    });

    return { artifact, extracted };
  }

  /** Query what other sprints have done recently. */
  async getSprintContext(currentBranch?: string): Promise<string> {
    const queryText = currentBranch
      ? `recent decisions and changes from parallel sprints excluding ${currentBranch}`
      : 'recent decisions and changes from all sprints';

    const recent = await this.client.query({
      namespace_id: this.namespace,
      query_text: queryText,
      limit: 20,
      mode: 'current',
    });

    if (!recent.assertions?.length) return '(no recent sprint activity found)';

    return recent.assertions
      .map((a: Assertion) => {
        const subj = formatEntity(a.subject);
        const obj = formatEntity(a.object);
        return `[${a.writer_principal}] ${subj} ${a.predicate} ${obj} (${a.status}, ${a.recorded_at})`;
      })
      .join('\n');
  }

  /** Query verified memory with natural language. */
  async query(queryText: string, limit = 10): Promise<QueryResult> {
    return this.client.query({
      namespace_id: this.namespace,
      query_text: queryText,
      limit,
    });
  }

  /** Get memory health for the gstack namespace. */
  async health() {
    return this.client.health(this.namespace);
  }
}

function buildSkillContent(result: SkillResult): string {
  const parts: string[] = [];

  parts.push(`gstack skill: ${result.skill}`);
  if (result.branch) parts.push(`Branch: ${result.branch}`);
  if (result.project) parts.push(`Project: ${result.project}`);
  if (result.files_changed?.length) {
    parts.push(`Files changed: ${result.files_changed.join(', ')}`);
  }
  parts.push(`Timestamp: ${new Date().toISOString()}`);
  parts.push('');
  parts.push(result.output);

  return parts.join('\n');
}

function formatEntity(entity: Record<string, unknown>): string {
  if (entity.label) return String(entity.label);
  if (entity.name) return String(entity.name);
  return JSON.stringify(entity);
}
