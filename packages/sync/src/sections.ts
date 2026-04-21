// ── Section Parser & Merger ──────────────────────────────────────────────
//
// A "section" = everything from a `## ` heading to the next `## ` heading
// (or EOF). Nested `### ` headings belong to their parent `## ` section.
// Content before the first `## ` is the "preamble".

export interface Section {
  /** null = preamble (content before first ## heading) */
  heading: string | null;
  /** The full heading line including ## prefix, null for preamble */
  headingLine: string | null;
  /** Content below the heading (including nested ### sections) */
  body: string;
}

// ── Parser ────────────────────────────────────────────────────────────────

export function parseSections(content: string): Section[] {
  const lines = content.split('\n');
  const sections: Section[] = [];
  let currentHeading: string | null = null;
  let currentHeadingLine: string | null = null;
  let currentBody: string[] = [];

  for (const line of lines) {
    // Match ## but not ### (section-level headings only)
    const match = line.match(/^## (.+)$/);
    if (match) {
      // Flush previous section
      sections.push({
        heading: currentHeading,
        headingLine: currentHeadingLine,
        body: currentBody.join('\n'),
      });
      currentHeading = match[1].trim();
      currentHeadingLine = line;
      currentBody = [];
    } else {
      currentBody.push(line);
    }
  }

  // Flush last section
  sections.push({
    heading: currentHeading,
    headingLine: currentHeadingLine,
    body: currentBody.join('\n'),
  });

  return sections;
}

export function renderSections(sections: Section[]): string {
  const parts: string[] = [];
  for (const s of sections) {
    if (s.headingLine) {
      parts.push(s.headingLine);
    }
    parts.push(s.body);
  }
  return parts.join('\n');
}

// ── Section Mapping ───────────────────────────────────────────────────────
//
// Defines which CLAUDE.md sections map to which .cursorrules sections.
// Each entry has aliases for both sides. First alias is the canonical name
// used when creating a new section in the target file.

interface SectionMapping {
  claude: string[];
  cursor: string[];
}

const SECTION_MAP: SectionMapping[] = [
  {
    claude: ['CRITICAL BUILD RULES — READ BEFORE EVERY TASK', 'Build Rules', 'CRITICAL BUILD RULES'],
    cursor: ['Rules', 'Project Rules'],
  },
  {
    claude: ['Stack (non-negotiable)', 'Stack'],
    cursor: ['Tech Stack'],
  },
  {
    claude: ['Core rules (never violate)', 'Core rules'],
    cursor: ['Constraints'],
  },
  {
    claude: ['API endpoints beyond Phase 1', 'API endpoints'],
    cursor: ['API endpoints'],
  },
  {
    claude: ['SEO Requirements (apply to every new page)', 'SEO Requirements'],
    cursor: ['SEO Requirements'],
  },
  {
    claude: ['Build order'],
    cursor: ['Build order'],
  },
  {
    claude: ['Local Workers secrets'],
    cursor: ['Local Workers secrets'],
  },
];

// Sections that belong exclusively to one tool — never sync these
const CLAUDE_ONLY = new Set([
  'Session protocol:',
  'Session protocol',
  'Session Memory (VerifiedState)',
  'Session Memory',
  'Continuous memory mode',
  'MCP Server',
  'MCP Tools (12 total)',
  'MCP Tools',
  'VerifiedState Memory Integration',
  'What this is',
  'What this is NOT',
]);

const CURSOR_ONLY = new Set([
  'Cursor Settings',
  'Cursor Keybindings',
  'Cursor Extensions',
]);

// ── Mapping Helpers ───────────────────────────────────────────────────────

function normalizeHeading(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function findMapping(heading: string, side: 'claude' | 'cursor'): SectionMapping | null {
  const norm = normalizeHeading(heading);
  for (const m of SECTION_MAP) {
    const aliases = m[side];
    for (const alias of aliases) {
      if (normalizeHeading(alias) === norm) return m;
    }
  }
  return null;
}

function findSectionByAliases(sections: Section[], aliases: string[]): Section | null {
  for (const alias of aliases) {
    const norm = normalizeHeading(alias);
    const found = sections.find(s => s.heading && normalizeHeading(s.heading) === norm);
    if (found) return found;
  }
  return null;
}

function isToolSpecific(heading: string, tool: 'claude' | 'cursor'): boolean {
  const exclusives = tool === 'claude' ? CLAUDE_ONLY : CURSOR_ONLY;
  for (const ex of exclusives) {
    if (normalizeHeading(heading) === normalizeHeading(ex)) return true;
  }
  return false;
}

// ── Merge Engine ──────────────────────────────────────────────────────────
//
// Given a source file's sections and the target file's sections,
// produce a new set of target sections with shared sections updated
// from the source.

export type SyncDirection = 'claude-to-cursor' | 'cursor-to-claude';

export function mergeSections(
  sourceSections: Section[],
  targetSections: Section[],
  direction: SyncDirection,
): Section[] {
  const sourceSide = direction === 'claude-to-cursor' ? 'claude' : 'cursor';
  const targetSide = direction === 'claude-to-cursor' ? 'cursor' : 'claude';

  // Start with a copy of target sections
  const result = targetSections.map(s => ({ ...s }));
  const updatedTargetHeadings = new Set<string>();

  // Sync preamble
  const sourcePreamble = sourceSections.find(s => s.heading === null);
  const targetPreambleIdx = result.findIndex(s => s.heading === null);
  if (sourcePreamble && sourcePreamble.body.trim()) {
    if (targetPreambleIdx >= 0) {
      result[targetPreambleIdx] = { ...result[targetPreambleIdx], body: sourcePreamble.body };
    } else {
      result.unshift({ heading: null, headingLine: null, body: sourcePreamble.body });
    }
  }

  // Sync mapped sections
  for (const sourceSection of sourceSections) {
    if (!sourceSection.heading) continue; // preamble handled above

    // Skip tool-specific sections from the source
    if (isToolSpecific(sourceSection.heading, sourceSide)) continue;

    const mapping = findMapping(sourceSection.heading, sourceSide);
    if (!mapping) continue; // Unrecognized section — don't push to target

    // Find existing target section
    const existingTarget = findSectionByAliases(result, mapping[targetSide]);

    if (existingTarget) {
      // Update in place
      existingTarget.body = sourceSection.body;
      if (existingTarget.heading) updatedTargetHeadings.add(normalizeHeading(existingTarget.heading));
    } else {
      // Create new section in target with canonical heading name
      const canonicalHeading = mapping[targetSide][0];
      result.push({
        heading: canonicalHeading,
        headingLine: `## ${canonicalHeading}`,
        body: sourceSection.body,
      });
    }
  }

  return result;
}
