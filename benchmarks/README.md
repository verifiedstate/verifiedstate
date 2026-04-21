# VerifiedState Benchmark Harness

## Running Benchmarks

```bash
npm run benchmark
```

Set environment variables for live API testing:
```bash
export BENCHMARK_API_KEY=vs_live_...
export BENCHMARK_NAMESPACE_ID=your-namespace-uuid
export BENCHMARK_API_URL=https://api.verifiedstate.ai  # default
npm run benchmark
```

Without these variables, the runner operates in **simulated mode** using gold-standard expected outputs.

## Metrics

| Metric | What it measures | Threshold |
|--------|-----------------|-----------|
| `extraction_recall` | % of gold assertions found in extracted output | 95% |
| `verification_precision` | % of verified assertions that are correct | 97% |
| `false_verified_rate` | % of verified assertions that should NOT be verified | <0.5% |
| `conflict_detection_f1` | F1 score on detecting conflicting assertions | 95% |
| `query_accuracy` | % of queries returning correct top-1 assertion | 90% |
| `abstention_rate` | % of unanswerable queries correctly abstained | 85% |

## Adding New Fixtures

Add entries to `benchmarks/fixtures/basic.json`:

```json
{
  "id": "fx_011",
  "artifact": { "type": "chat", "text": "..." },
  "gold": {
    "assertions": [
      { "slot_key": "subject|predicate|object_class", "status": "verified", "claim_class": "..." }
    ],
    "conflicts": [],
    "retrieval_answers": [
      { "query": "...", "expected_slot_keys": ["subject|predicate|object_class"] }
    ]
  }
}
```

For unanswerable queries, add `"should_abstain": true` and set `expected_slot_keys` to `[]`.

## Results

Results are saved to `benchmarks/results/latest.json`. To set a new baseline:

```bash
cp benchmarks/results/latest.json benchmarks/results/baseline.json
```

Future runs will compare against the baseline and show deltas.

## Note

Do not publish benchmark scores publicly until all thresholds pass on live API (not simulated mode).
