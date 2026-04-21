# Changelog

## 1.1.0

- Added Proof Meter CLI commands: `meter authorize`, `meter spend`, `meter budget`, `meter verify`, `meter settle`, `meter receipts`
- All meter commands support `--json` flag for scripted output
- `meter verify` exits with code 0 (verified) or 1 (failed) for CI pipeline use

## 1.0.1

- Fix CLI bin paths

## 1.0.0

- Initial release: `init`, `status`, `query`, `store`, `reset`, `session-start`, `session-end`
