export interface GoldAssertion {
  slot_key: string;
  status: string;
  claim_class: string;
}

export interface GoldConflict {
  slot_key: string;
  assertion_count: number;
}

export interface GoldRetrievalAnswer {
  query: string;
  expected_slot_keys: string[];
  should_abstain?: boolean;
}

export interface ExtractedAssertion {
  slot_key: string;
  status: string;
  claim_class?: string;
}

export interface QueryResult {
  query: string;
  top_slot_key: string | null;
  abstained: boolean;
}

export interface DetectedConflict {
  slot_key: string;
}

/** % of gold assertions found in extracted (by slot_key prefix match) */
export function extractionRecall(gold: GoldAssertion[], extracted: ExtractedAssertion[]): number {
  if (gold.length === 0) return 1;
  const extractedKeys = new Set(extracted.map(e => e.slot_key));
  let found = 0;
  for (const g of gold) {
    if (extractedKeys.has(g.slot_key) || [...extractedKeys].some(k => k.includes(g.slot_key.split('|')[1]!))) {
      found++;
    }
  }
  return found / gold.length;
}

/** % of verified assertions that are correct (present in gold) */
export function verificationPrecision(verified: ExtractedAssertion[], gold: GoldAssertion[]): number {
  if (verified.length === 0) return 1;
  const goldKeys = new Set(gold.map(g => g.slot_key));
  let correct = 0;
  for (const v of verified) {
    if (v.status === 'verified' || v.status === 'provisionally_verified') {
      if (goldKeys.has(v.slot_key) || [...goldKeys].some(k => k.includes(v.slot_key.split('|')[1]!))) {
        correct++;
      }
    }
  }
  const totalVerified = verified.filter(v => v.status === 'verified' || v.status === 'provisionally_verified').length;
  return totalVerified === 0 ? 1 : correct / totalVerified;
}

/** % of verified that should NOT be verified */
export function falseVerifiedRate(verified: ExtractedAssertion[], gold: GoldAssertion[]): number {
  const goldKeys = new Set(gold.map(g => g.slot_key));
  const falsePositives = verified.filter(v =>
    (v.status === 'verified' || v.status === 'provisionally_verified') &&
    !goldKeys.has(v.slot_key) && ![...goldKeys].some(k => k.includes(v.slot_key.split('|')[1]!))
  );
  const totalVerified = verified.filter(v => v.status === 'verified' || v.status === 'provisionally_verified').length;
  return totalVerified === 0 ? 0 : falsePositives.length / totalVerified;
}

/** F1 score on conflict detection */
export function conflictDetectionF1(detected: DetectedConflict[], gold: GoldConflict[]): number {
  if (gold.length === 0 && detected.length === 0) return 1;
  if (gold.length === 0 || detected.length === 0) return 0;

  const goldKeys = new Set(gold.map(g => g.slot_key));
  const detectedKeys = new Set(detected.map(d => d.slot_key));

  const tp = [...goldKeys].filter(k => detectedKeys.has(k)).length;
  const precision = detected.length === 0 ? 0 : tp / detected.length;
  const recall = gold.length === 0 ? 0 : tp / gold.length;

  if (precision + recall === 0) return 0;
  return 2 * (precision * recall) / (precision + recall);
}

/** % of queries returning correct top-1 assertion */
export function queryAccuracy(results: QueryResult[], gold: GoldRetrievalAnswer[]): number {
  if (gold.length === 0) return 1;
  let correct = 0;
  for (let i = 0; i < gold.length; i++) {
    const g = gold[i]!;
    const r = results[i];
    if (!r) continue;
    if (g.expected_slot_keys.length === 0 && r.abstained) {
      correct++;
    } else if (r.top_slot_key && g.expected_slot_keys.some(k => r.top_slot_key!.includes(k.split('|')[1]!))) {
      correct++;
    }
  }
  return correct / gold.length;
}

/** % of unanswerable queries correctly abstained */
export function abstentionRate(results: QueryResult[], gold: GoldRetrievalAnswer[]): number {
  const unanswerable = gold.filter(g => g.should_abstain === true);
  if (unanswerable.length === 0) return 1;
  let correct = 0;
  for (const g of unanswerable) {
    const idx = gold.indexOf(g);
    const r = results[idx];
    if (r?.abstained) correct++;
  }
  return correct / unanswerable.length;
}
