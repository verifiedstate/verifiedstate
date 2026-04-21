/**
 * Minimal parser for gstack/gbrain-shaped markdown.
 *
 * gbrain convention:
 *   - A topic/entity per markdown file. Filename (without .md) is the entity name.
 *   - Optional YAML frontmatter delimited by --- on the first and a later line.
 *   - Frontmatter commonly has:
 *       title:            <string>         optional display title
 *       subject:          <string>         overrides filename as entity name
 *       compiled_truth:   <string|block>   the current best-known fact
 *       timeline:         <list of {date, event, source?, confidence?}>
 *       tags:             <list of strings>
 *   - Body is free-form markdown — captured as additional context.
 *
 * This parser is intentionally small and defensive. It does NOT try to be a
 * general YAML parser — anything it doesn't understand is treated as opaque
 * text and the file falls back to "whole markdown as content".
 */

export interface GbrainTimelineEntry {
  date?: string;
  event?: string;
  source?: string;
  confidence?: number;
  [extra: string]: unknown;
}

export interface ParsedGbrainFile {
  /** entity name — from `subject:` front-matter, else filename */
  subject: string;
  /** display title if present */
  title?: string;
  /** the canonical current fact */
  compiled_truth?: string;
  /** historical entries */
  timeline: GbrainTimelineEntry[];
  /** optional tags */
  tags: string[];
  /** markdown body (everything after the frontmatter) */
  body: string;
  /** true if the file had `---` frontmatter; false if we fell back to raw */
  hadFrontmatter: boolean;
  /** extra frontmatter keys we didn't recognize */
  extra: Record<string, unknown>;
}

/** Strip a matching pair of quotes from a string value. */
function unquote(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

/** Convert a YAML-ish scalar to a JS value (string, number, boolean, null). */
function coerceScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === '' || s === '~' || s.toLowerCase() === 'null') return null;
  if (s.toLowerCase() === 'true') return true;
  if (s.toLowerCase() === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return unquote(s);
}

/** Return indent (number of leading spaces) of a line. */
function indent(line: string): number {
  const m = line.match(/^(\s*)/);
  return m ? m[1]!.length : 0;
}

/**
 * Parse just the frontmatter region (after splitting). Returns a flat map
 * of keys → values. List-of-objects is the one nested shape we handle.
 */
function parseFrontmatter(fm: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const lines = fm.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === '' || line.trim().startsWith('#')) { i++; continue; }
    const ind = indent(line);
    // top-level keys only at indent 0
    if (ind !== 0) { i++; continue; }

    const m = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
    if (!m) { i++; continue; }
    const key = m[1]!;
    const inline = m[2]!;

    // Block scalars: `key: |` or `key: >`
    if (inline === '|' || inline === '>' || inline === '|-' || inline === '>-') {
      const fold = inline.startsWith('>');
      const collected: string[] = [];
      i++;
      while (i < lines.length) {
        const l = lines[i]!;
        if (l.trim() === '') { collected.push(''); i++; continue; }
        if (indent(l) === 0) break;
        collected.push(l.replace(/^\s{2}/, ''));
        i++;
      }
      out[key] = fold ? collected.join(' ').trim() : collected.join('\n').trim();
      continue;
    }

    // Inline list `key: [a, b, c]`
    if (inline.startsWith('[') && inline.endsWith(']')) {
      const inner = inline.slice(1, -1).trim();
      if (inner === '') { out[key] = []; i++; continue; }
      out[key] = inner.split(',').map(s => coerceScalar(s));
      i++;
      continue;
    }

    // Block list: the next indented lines start with `- `
    if (inline === '' && i + 1 < lines.length && /^\s{2,}- /.test(lines[i + 1]!)) {
      const items: unknown[] = [];
      i++;
      while (i < lines.length) {
        const l = lines[i]!;
        if (l.trim() === '') { i++; continue; }
        if (indent(l) === 0) break;
        if (/^\s{2,}-\s/.test(l)) {
          // Start of a new list item. Could be inline `- foo` or multi-line object `-\n  key: val`
          const itemLine = l.replace(/^\s{2,}-\s+/, '');
          if (itemLine.trim() === '') {
            // Object item, fields on subsequent lines at deeper indent
            const obj: Record<string, unknown> = {};
            i++;
            while (i < lines.length) {
              const il = lines[i]!;
              if (il.trim() === '') { i++; continue; }
              if (indent(il) < 4) break;
              const km = il.trim().match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
              if (km) obj[km[1]!] = coerceScalar(km[2]!);
              i++;
            }
            items.push(obj);
          } else if (itemLine.includes(':')) {
            // Inline object item: `- key: val`
            const obj: Record<string, unknown> = {};
            const km = itemLine.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
            if (km) obj[km[1]!] = coerceScalar(km[2]!);
            // Additional fields on next lines at 4-space indent
            i++;
            while (i < lines.length) {
              const il = lines[i]!;
              if (il.trim() === '') { i++; continue; }
              if (indent(il) < 4) break;
              if (/^\s{2,}-\s/.test(il)) break; // next item
              const fm = il.trim().match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
              if (fm) obj[fm[1]!] = coerceScalar(fm[2]!);
              i++;
            }
            items.push(obj);
          } else {
            // Plain scalar item
            items.push(coerceScalar(itemLine));
            i++;
          }
        } else {
          break;
        }
      }
      out[key] = items;
      continue;
    }

    // Plain scalar
    out[key] = coerceScalar(inline);
    i++;
  }

  return out;
}

export function parseGbrainMarkdown(filePath: string, raw: string): ParsedGbrainFile {
  const filename = filePath.split('/').pop() || filePath;
  const defaultSubject = filename.replace(/\.md$/i, '');

  let body = raw;
  let fm: Record<string, unknown> = {};
  let hadFrontmatter = false;

  // Strip frontmatter if the file starts with --- and has a closing ---
  if (/^---\s*\n/.test(raw)) {
    const end = raw.indexOf('\n---', 4);
    if (end > -1) {
      const fmText = raw.slice(4, end);
      // Advance past the closing ---
      const afterFmIdx = raw.indexOf('\n', end + 4);
      body = afterFmIdx === -1 ? '' : raw.slice(afterFmIdx + 1);
      try {
        fm = parseFrontmatter(fmText);
        hadFrontmatter = true;
      } catch {
        // Ignore, leave fm empty and body as the raw text below the frontmatter
        fm = {};
      }
    }
  }

  const subjectRaw = fm.subject ?? fm.title ?? defaultSubject;
  const subject = typeof subjectRaw === 'string' ? subjectRaw : defaultSubject;
  const title = typeof fm.title === 'string' ? fm.title : undefined;
  const compiled_truth = typeof fm.compiled_truth === 'string' ? fm.compiled_truth : undefined;

  const timeline: GbrainTimelineEntry[] = [];
  if (Array.isArray(fm.timeline)) {
    for (const item of fm.timeline) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        timeline.push(item as GbrainTimelineEntry);
      }
    }
  }

  const tags: string[] = [];
  if (Array.isArray(fm.tags)) {
    for (const t of fm.tags) {
      if (typeof t === 'string') tags.push(t);
    }
  }

  const known = new Set(['subject', 'title', 'compiled_truth', 'timeline', 'tags']);
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fm)) {
    if (!known.has(k)) extra[k] = v;
  }

  return {
    subject,
    title,
    compiled_truth,
    timeline,
    tags,
    body: body.trim(),
    hadFrontmatter,
    extra,
  };
}

/**
 * Convert a parsed gbrain file into one or more ingest payloads.
 *
 * Returns an array of payloads. Index 0 is the primary artifact (compiled_truth
 * or full body), followed by one artifact per timeline entry.
 */
export interface GbrainIngestPayload {
  content: string;
  source_id: string;
  source_type: 'gbrain';
}

export function toIngestPayloads(
  repo: string,
  filePath: string,
  parsed: ParsedGbrainFile
): GbrainIngestPayload[] {
  const out: GbrainIngestPayload[] = [];
  const baseId = `gbrain:${repo}:${filePath}`;

  // Primary artifact: compiled_truth if present, else the body.
  const primaryContent = parsed.compiled_truth
    ? `${parsed.subject}: ${parsed.compiled_truth}`
    : parsed.body;

  if (primaryContent && primaryContent.trim().length > 0) {
    const prefix = parsed.title ? `${parsed.title}\n\n` : '';
    out.push({
      content: prefix + primaryContent,
      source_id: baseId,
      source_type: 'gbrain',
    });
  }

  // One artifact per timeline entry (so each historical change has its own
  // receipt and the query system can show "this was the decision on date X").
  parsed.timeline.forEach((entry, idx) => {
    const date = entry.date ? String(entry.date) : 'unknown';
    const event = entry.event ? String(entry.event) : '';
    const source = entry.source ? ` (source: ${entry.source})` : '';
    const content = `${parsed.subject} on ${date}: ${event}${source}`;
    if (event.trim().length === 0) return;
    out.push({
      content,
      source_id: `${baseId}#timeline:${idx}`,
      source_type: 'gbrain',
    });
  });

  return out;
}
