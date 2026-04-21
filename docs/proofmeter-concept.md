# ProofMeter — Standalone Product Concept

**Internal only. Not deployed. Post-patent placeholder.**

## What it is

A public API that takes any AI-generated claim and returns a Proof Meter score + signed receipt.

## Three product forms

1. **API** — POST /score with `{ claim, evidence?, context? }` → `{ score: 0-100, receipt, confidence, tier }`
2. **Browser extension** — overlays proof scores on AI outputs in real time (ChatGPT, Claude, Gemini, Perplexity)
3. **Embeddable widget** — any website adds `<script>` to show "this AI response was verified" badge

## How it uses VerifiedState

ProofMeter is a thin layer on top of VerifiedState:

1. Ingests the claim as an artifact
2. Extracts the assertion
3. Runs the verification ladder
4. Returns the confidence score as the "Proof Meter reading"
5. The receipt IS the proof

The verification receipt from VerifiedState becomes the cryptographic backing for the ProofMeter score. No new infrastructure needed — ProofMeter is a UX layer on top of existing infrastructure.

## ZKMeter (continuation-in-part)

Zero-knowledge version:

- Proves a claim was verified without revealing the evidence
- Requires ZK-HAGE hardware attestation (held from main patent)
- Build after Proof Meter patent continuation is filed

## Build timeline

- After April 18 patent filing
- Phase 1: API only (fastest to ship, validates demand)
- Phase 2: Browser extension (consumer visibility, viral loop)
- Phase 3: Embeddable widget (B2B distribution, "Verified by ProofMeter" badges)

## Revenue model

- Free tier: 100 scores/month
- Pro: $19/month for 10,000 scores
- Enterprise: volume pricing + white-label badges
- Browser extension: freemium with Pro upgrade for unlimited

## Competitive moat

ProofMeter scores are backed by actual cryptographic receipts from VerifiedState, not self-reported accuracy metrics. The receipt is independently verifiable — anyone can check the signature, evidence chain, and verification tier without trusting ProofMeter's word for it.
