import matter from 'gray-matter';
import fs from 'fs';
import path from 'path';

export interface ExtractedNote {
  filePath: string;
  title: string;
  frontmatter: Record<string, unknown>;
  content: string;
  wikilinks: string[];
  tags: string[];
  headings: string[];
}

export function extractFromMarkdown(filePath: string, vaultPath: string): ExtractedNote {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const { data: frontmatter, content } = matter(raw);

  const title = path.basename(filePath, '.md');

  const wikilinks = [...content.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]!);

  const contentTags = [...content.matchAll(/#([a-zA-Z0-9_-]+)/g)].map((m) => m[1]!);
  const frontmatterTags = Array.isArray(frontmatter.tags) ? frontmatter.tags.map(String) : [];
  const tags = [...new Set([...contentTags, ...frontmatterTags])];

  const headings = [...content.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => m[1]!);

  const relativePath = path.relative(vaultPath, filePath);

  return { filePath: relativePath, title, frontmatter, content, wikilinks, tags, headings };
}

/**
 * Build a structured content string for ingestion into VerifiedState.
 * Encodes frontmatter, wikilinks, tags, and body so the LLM extraction
 * pipeline can produce rich assertions.
 */
export function buildIngestContent(note: ExtractedNote): string {
  const parts: string[] = [];

  parts.push(`Note: ${note.title}`);
  parts.push(`Source: vault:${note.filePath}`);

  if (note.tags.length > 0) {
    parts.push(`Tags: ${note.tags.join(', ')}`);
  }

  if (note.wikilinks.length > 0) {
    parts.push(`Links to: ${note.wikilinks.join(', ')}`);
  }

  const fmEntries = Object.entries(note.frontmatter).filter(
    ([key]) => !['tags', 'aliases', 'cssclasses'].includes(key),
  );
  if (fmEntries.length > 0) {
    parts.push('Metadata:');
    for (const [key, value] of fmEntries) {
      parts.push(`  ${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`);
    }
  }

  parts.push('');
  parts.push(note.content);

  return parts.join('\n');
}
