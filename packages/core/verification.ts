/**
 * final_confidence = support_score × source_trust_score × corroboration_factor
 * (per build context)
 */
export function computeVerificationScore(
  supportScore: number,
  sourceTrustScore: number,
  corroborationFactor = 1
): number {
  return supportScore * sourceTrustScore * corroborationFactor;
}
