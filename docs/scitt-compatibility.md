# SCITT-Compatible Receipt Export

## What is SCITT?

**Supply Chain Integrity, Transparency and Trust (SCITT)** is an IETF standard for creating auditable, tamper-evident records of supply chain events. It defines a common envelope format (COSE_Sign1) and transparency log architecture for signed statements and receipts.

VerifiedState implements a SCITT-compatible export layer that wraps existing verification receipts in the standard COSE_Sign1 envelope format, enabling interoperability with SCITT-aware tooling and transparency services.

**Target specification:** draft-ietf-scitt-architecture-07

## How to Request

```
GET /receipt/:id/scitt
Authorization: Bearer <API_KEY>
```

Returns the receipt encoded as a COSE_Sign1 binary structure.

**Response headers:**
- `Content-Type: application/cose`
- `Content-Disposition: attachment; filename="receipt-{id}.cose"`

**Error responses:**
- `404` — Receipt not found
- `503` — Signing key not configured (SCITT export unavailable)
- `500` — Encoding error

## Schema Mapping

VerifiedState receipt fields are mapped into the COSE_Sign1 payload as follows:

| SCITT Field      | Source                          | Description                              |
|------------------|---------------------------------|------------------------------------------|
| `iss`            | `"verifiedstate.ai"`            | Issuer identifier                        |
| `sub`            | `receipt.id`                    | Subject (receipt ID)                     |
| `iat`            | `receipt.verified_at` (epoch)   | Issued-at timestamp (Unix seconds)       |
| `content_type`   | `"application/vnd.verifiedstate.receipt+json"` | Payload content type      |
| `receipt_id`     | `receipt.id`                    | VerifiedState receipt UUID               |
| `assertion_id`   | `receipt.assertion_id`          | Linked assertion UUID                    |
| `claim_hash`     | `receipt.claim_hash`            | SHA-256 hash of the original claim       |
| `verification_class` | `receipt.verification_class` | Verification tier used                  |
| `status`         | `receipt.status`                | Verification outcome                     |
| `confidence`     | `receipt.confidence`            | Composite confidence score (0-1)         |
| `support_score`  | `receipt.support_score`         | Evidence support score                   |
| `source_trust_score` | `receipt.source_trust_score` | Source trustworthiness score            |
| `corroboration_factor` | `receipt.corroboration_factor` | Cross-source corroboration          |
| `method_stack`   | `receipt.method_stack`          | Verification methods applied             |
| `verifier_id`    | `receipt.verifier_id`           | ID of the verifying agent                |
| `verified_at`    | `receipt.verified_at`           | ISO 8601 verification timestamp          |
| `valid_until`    | `receipt.valid_until`           | Expiry timestamp (if set)                |
| `is_active`      | `receipt.is_active`             | Whether receipt is currently active       |

## COSE_Sign1 Structure

The binary output follows RFC 9052 COSE_Sign1:

```
Tag(18) [
  protected:   bstr .cbor {1: -8},     // Algorithm: EdDSA
  unprotected: {},                       // Empty
  payload:     bstr .cbor <receipt>,     // CBOR-encoded receipt payload
  signature:   bstr                      // Ed25519 signature (64 bytes)
]
```

The signature is computed over the `Sig_structure`:

```
["Signature1", protected, h'', payload]
```

Where `protected` is the CBOR-encoded header bytes, and `h''` is an empty external AAD.

## Verification

To verify a SCITT receipt:

1. Decode the CBOR tag 18 to get the COSE_Sign1 array
2. Extract `protected`, `payload`, and `signature`
3. Reconstruct `Sig_structure = ["Signature1", protected, h'', payload]`
4. CBOR-encode the Sig_structure
5. Verify the Ed25519 signature over the encoded Sig_structure using the VerifiedState public key

## Implementation Notes

- The CBOR encoder and COSE_Sign1 wrapper are implemented in pure TypeScript (`shared/scitt.ts`) with no external dependencies
- Signing uses the Web Crypto API Ed25519 implementation available in Cloudflare Workers
- This is an **additive translation layer** — existing receipt storage and the JSON API (`GET /receipt/:id`) are unchanged
- The signing key is the same Ed25519 key used for standard receipt signatures (`RECEIPT_SIGNING_PRIVATE_KEY_PKCS8_BASE64`)

## Limitations

- **No transparency log integration yet.** The `inclusion_proof` field in the SCITT receipt envelope is a placeholder (null). A future integration with a Merkle transparency log will populate this.
- **Single issuer.** All SCITT receipts are signed by the VerifiedState service key. Delegated signing is not yet supported.
