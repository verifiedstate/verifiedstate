# vsync

Bidirectional sync between `CLAUDE.md` and `.cursorrules` — your AI tools share memory.

Edit `CLAUDE.md` in Claude Code, and Cursor picks it up instantly. Edit `.cursorrules` in Cursor, and Claude Code sees it. Zero config. Install it, forget it.

## Quick Start

```bash
# In your project directory:
npx @verifiedstate/sync start

# That's it. Your AI tools now share memory.
```

## How It Works

vsync watches `CLAUDE.md` and `.cursorrules` in your project directory. When either file changes, it syncs shared sections to the other file using section-level merging:

| CLAUDE.md | .cursorrules | Behavior |
|---|---|---|
| `## Build Rules` | `## Rules` | Bidirectional sync |
| `## Stack` | `## Tech Stack` | Bidirectional sync |
| `## Core rules` | `## Constraints` | Bidirectional sync |
| `## API endpoints` | `## API endpoints` | Bidirectional sync |
| `## SEO Requirements` | `## SEO Requirements` | Bidirectional sync |
| `## Session protocol` | — | Preserved (Claude-only) |
| — | `## Cursor Settings` | Preserved (Cursor-only) |

Tool-specific sections are never overwritten. Unknown sections are preserved as-is.

## Commands

```bash
vsync start                    # Start daemon (background)
vsync start --foreground       # Run in foreground
vsync start --dir ~/project    # Watch a specific directory
vsync stop                     # Stop the daemon
vsync status                   # Show sync status
```

## What It Does

- **Section-based merge** — only shared sections sync, tool-specific sections are untouched
- **Hash-based loop prevention** — won't re-sync its own writes
- **Atomic writes** — temp file + rename, never corrupts your files
- **Auto-backup** — creates `.cursorrules.backup` / `CLAUDE.md.backup` before overwriting
- **2-second debounce** — waits for you to finish typing before syncing
- **Lockfile** — prevents concurrent sync operations

## Logs

```bash
cat ~/.vsync/vsync.log
```

## License

MIT — [VerifiedState](https://verifiedstate.ai)
