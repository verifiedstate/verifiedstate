# /vs-sync — VerifiedState Memory Sync

Sync this sprint's decisions and findings with all other parallel sprints via VerifiedState.

## When to use
- Before starting work: check what other sprints have done
- After /review, /qa, /ship, /cso: record findings for other sprints
- When touching files that other sprints might also be changing

## Usage
- `/vs-sync` — show what other sprints have done recently
- `/vs-sync record` — save this sprint's latest findings
- `/vs-sync conflicts` — check if your files conflict with other sprints

## Setup
```bash
npm install -g @verifiedstate/gstack
```

Set your API key:
```bash
export VERIFIEDSTATE_API_KEY=your-key
```

Or get a free key at https://verifiedstate.ai/keys (25k assertions/month, no credit card).
