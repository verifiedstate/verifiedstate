# Changelog

## 0.3.0

- Added four-tier retrieval: zero-hop existence filter (0.01ms), local cache (<1ms), materialized state (<5ms), full retrieval (<100ms)
- New methods: `subscribe()`, `unsubscribe()`, `refreshFilter()`, `resync()`, `quickQuery()`

## 0.2.0

- Added Proof Meter billing attestation methods: `meter.authorize`, `meter.spend`, `meter.budget`, `meter.verify`, `meter.settle`, `meter.receipts`, `meter.delegate`, `meter.revoke`

## 0.1.0

- Initial release: `ingest`, `extract`, `verify`, `query`, `receipt`, `chain`, `compress`, `decompress`, `challenge`, `retract`, `health`
