/**
 * Query Classifier — rule-based query class prediction.
 * Zero LLM calls, sub-millisecond latency.
 * Captures training data for future ML-based router.
 */

export interface ClassificationResult {
  predicted_class: string;
  classified_by: 'rule_based';
}

const TEMPORAL_PATTERN = /\b(yesterday|today|this week|last week|recently|when|ago|earlier|latest|newest|oldest|this month|last month|this year|last year)\b/i;

const ENTITY_PATTERN = /\b(who is|what is|tell me about|describe|definition of)\b/i;

const MULTI_HOP_PATTERN = /\b(related to|from .+ to|connection between|linked to|depends on|caused by|led to|upstream|downstream)\b/i;

const ASSOCIATIVE_PATTERN = /\b(similar to|like|reminds me of|feels like|analogous|resembles|akin to)\b/i;

const CONTRADICTION_PATTERN = /\b(what changed|what do I believe|contradictions?|conflicts?|inconsisten|disagree|disputed|competing claims)\b/i;

/**
 * Classify a query string into a predicted class.
 * Rules are evaluated in priority order; first match wins.
 */
export function classifyQuery(queryText: string): ClassificationResult {
  const text = queryText.trim();

  if (CONTRADICTION_PATTERN.test(text)) {
    return { predicted_class: 'contradiction', classified_by: 'rule_based' };
  }

  if (TEMPORAL_PATTERN.test(text)) {
    return { predicted_class: 'temporal', classified_by: 'rule_based' };
  }

  if (MULTI_HOP_PATTERN.test(text)) {
    return { predicted_class: 'multi_hop', classified_by: 'rule_based' };
  }

  if (ASSOCIATIVE_PATTERN.test(text)) {
    return { predicted_class: 'associative', classified_by: 'rule_based' };
  }

  if (ENTITY_PATTERN.test(text)) {
    return { predicted_class: 'entity', classified_by: 'rule_based' };
  }

  return { predicted_class: 'unclassified', classified_by: 'rule_based' };
}
