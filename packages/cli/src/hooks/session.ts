import * as fs from 'fs';

const API_URL = 'https://api.verifiedstate.ai';

interface VSConfig {
  apiKey: string;
  namespaceId: string;
  projectName: string;
  source: string;
}

interface Assertion {
  slot_key?: string;
  subject?: { label?: string };
  predicate?: string;
  object?: { label?: string };
  confidence?: number;
  verified_at?: string;
}

function formatDecisionsAsContext(assertions: Assertion[]): string {
  const lines = [
    '# VerifiedState — Recent Architectural Decisions',
    `# Retrieved: ${new Date().toISOString()}`,
    `# Source: verified memory (${assertions.length} assertions)`,
    '',
  ];

  for (const a of assertions) {
    const subject = a.subject?.label || '';
    const predicate = a.predicate || '';
    const object = a.object?.label || '';
    const confidence = a.confidence != null ? ` (confidence: ${a.confidence})` : '';
    lines.push(`- ${subject} ${predicate} ${object}${confidence}`);
  }

  lines.push('');
  lines.push('# Use these decisions as context. Query VerifiedState for more details.');
  return lines.join('\n');
}

export async function onSessionStart(config: VSConfig): Promise<string> {
  const res = await fetch(`${API_URL}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      namespace_id: config.namespaceId,
      query_text: 'architectural decisions and technical choices',
      filters: { valid_only: true },
      limit: 20,
    }),
  });

  let assertions: Assertion[] = [];
  if (res.ok) {
    const data = await res.json() as { assertions?: Assertion[] };
    assertions = data.assertions || [];
  }

  const context = formatDecisionsAsContext(assertions);
  fs.writeFileSync('.verifiedstate-context.md', context);
  return context;
}

export async function onSessionEnd(
  sessionLog: string,
  config: VSConfig
): Promise<{ assertionsCreated: number }> {
  const headers = {
    Authorization: `Bearer ${config.apiKey}`,
    'Content-Type': 'application/json',
  };

  // Ingest the session log
  const ingestRes = await fetch(`${API_URL}/ingest`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      namespace_id: config.namespaceId,
      content: sessionLog,
      source_type: 'claude_code_session',
    }),
  });

  if (!ingestRes.ok) {
    return { assertionsCreated: 0 };
  }

  const ingest = await ingestRes.json() as { artifact_id: string };

  // Extract decisions
  const extractRes = await fetch(`${API_URL}/extract`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      artifact_id: ingest.artifact_id,
      namespace_id: config.namespaceId,
    }),
  });

  if (!extractRes.ok) {
    return { assertionsCreated: 0 };
  }

  const extract = await extractRes.json() as { assertions_created?: number };
  return { assertionsCreated: extract.assertions_created || 0 };
}
