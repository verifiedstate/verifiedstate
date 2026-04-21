# Event Ledger Access Control — Foundational Lock #7

## Architecture

Capability-based access control on the event ledger. Each event can optionally be encrypted with a symmetric key derived from a namespace-level secret. Readers must present a capability token — a signed statement that grants read access to specific event types within a namespace.

### Design principles

1. **Backward compatible**: Existing unencrypted events continue working with no changes. All new columns are nullable.
2. **Feature-flagged**: `ACCESS_CONTROL_ENABLED` (default `false`). When false, system behaves exactly as before.
3. **No rolling your own crypto**: All primitives are Web Crypto API built-ins available in Cloudflare Workers.
4. **Tokens are stateless**: No revocation list (v1). Tokens expire. Revocation is v2 scope.

## Cryptographic Primitives

| Primitive | Algorithm | Purpose | Library |
|-----------|-----------|---------|---------|
| Token signing | Ed25519 | Namespace owner signs capability tokens | Web Crypto API (`crypto.subtle.sign/verify`) |
| Event encryption | AES-GCM-256 | Encrypt event payloads (before_state, after_state) | Web Crypto API (`crypto.subtle.encrypt/decrypt`) |
| Key derivation | HKDF-SHA-256 | Derive per-event AES key from namespace secret | Web Crypto API (`crypto.subtle.deriveKey`) |
| IV generation | Random 96-bit | Unique IV per AES-GCM encryption | `crypto.getRandomValues()` |

### Why these choices

- **AES-GCM**: AEAD cipher providing both confidentiality and integrity. Built into Web Crypto, available in Cloudflare Workers runtime. 256-bit key.
- **HKDF**: Deterministic key derivation means readers with the namespace secret can derive the same per-event key without a key exchange protocol. Event ID in the `info` parameter ensures per-event uniqueness.
- **Ed25519**: Already used in the codebase for receipt signing. Consistent across all signing operations.
- **No external libraries**: Zero dependency risk. All primitives are browser/worker built-ins.

## Schema

Migration: `supabase/migrations/046_event_access_control.sql`

Added to the `events` table:

```sql
ALTER TABLE events ADD COLUMN encrypted_payload TEXT;       -- AES-GCM ciphertext (base64url JSON)
ALTER TABLE events ADD COLUMN encryption_key_id TEXT;        -- namespace key version identifier
ALTER TABLE events ADD COLUMN required_capabilities JSONB;   -- array of required capability descriptors
```

When `encrypted_payload` is non-null, `before_state` and `after_state` are null. The encrypted payload contains the JSON-serialized state.

## Capability Token Structure

Three-part base64url-encoded token (similar to JWT but NOT JWT):

```
base64url(header) . base64url(payload) . base64url(signature)
```

### Header

```json
{
  "alg": "Ed25519",
  "typ": "capability"
}
```

### Payload

```json
{
  "holder_id": "agent-graph-projection",
  "namespace": "00000000-0000-0000-0000-000000000001",
  "event_types": ["assertion:read", "entity:read", "relationship:read"],
  "issued_at": 1713571200,
  "expires_at": 1713657600,
  "issuer_public_key": "MCowBQYDK2VwAyEA..."
}
```

### Signature

Ed25519 signature over `base64url(header).base64url(payload)` using the namespace owner's private key.

### Example token (redacted signature)

```
eyJhbGciOiJFZDI1NTE5IiwidHlwIjoiY2FwYWJpbGl0eSJ9.eyJob2xkZXJfaWQiOiJhZ2VudC1ncmFwaC1wcm9qZWN0aW9uIiwibmFtZXNwYWNlIjoiMDAwMDAwMDAtMDAwMC0wMDAwLTAwMDAtMDAwMDAwMDAwMDAxIiwiZXZlbnRfdHlwZXMiOlsiYXNzZXJ0aW9uOnJlYWQiXSwiaXNzdWVkX2F0IjoxNzEzNTcxMjAwLCJleHBpcmVzX2F0IjoxNzEzNjU3NjAwLCJpc3N1ZXJfcHVibGljX2tleSI6Ik1Db3dCUVlESzJWd0F5RUEuLi4ifQ.[SIGNATURE_REDACTED]
```

## Token Lifecycle

### Issuance

1. Namespace owner calls `issueCapabilityToken()` with:
   - `holder_id`: who gets the token
   - `namespace`: which namespace
   - `event_types`: array of allowed types (or `['*']` for wildcard)
   - `expires_at`: expiration timestamp
2. Function signs with owner's Ed25519 private key
3. Returns base64url three-part token string
4. Token stored client-side (not in the ledger)

### Validation (on every read)

1. Parse three-part token
2. Check expiry (`expires_at > now`)
3. Verify Ed25519 signature against `issuer_public_key` in payload
4. Check namespace matches the event's namespace
5. Check event type matches at least one entry in `event_types` (or wildcard `*`)

### Revocation (v2 scope)

v1 relies on token expiration only. Short-lived tokens (1 hour) are recommended.

v2 will add:
- Revocation list in the database
- Token ID field for revocation targeting
- Real-time revocation propagation via the attention bus

## Read Path

### Request flow

```
Client → Event Read Endpoint
  ├─ Event unencrypted? → Return as-is (no token needed)
  ├─ Access control disabled? → Return as-is
  ├─ No capability token? → 403 { error: "capability_required" }
  ├─ Token invalid? → 403 { error: "<reason>" }
  └─ Token valid? → Decrypt AES-GCM payload → Return decrypted event
```

### Token delivery

Capability tokens are sent via:
- `X-Capability-Token: <token>` header (preferred)
- `Authorization: Capability <token>` header (alternative)

### Error codes

| Error | Meaning |
|-------|---------|
| `capability_required` | Event is encrypted, no token provided |
| `expired` | Token's `expires_at` has passed |
| `invalid_signature` | Ed25519 signature verification failed |
| `namespace_mismatch` | Token's namespace doesn't match event's namespace |
| `event_type_mismatch` | Token's event_types don't include the required type |
| `decryption_failed` | Token valid but decryption failed (key mismatch) |

## Write Path

### Encrypted write flow

```
Client → Event Write Endpoint
  ├─ required_capabilities provided?
  │   ├─ Access control enabled?
  │   │   ├─ Encrypt before_state + after_state via AES-GCM
  │   │   ├─ Store ciphertext in encrypted_payload
  │   │   ├─ Set encryption_key_id
  │   │   ├─ Set required_capabilities
  │   │   └─ Null out before_state, after_state
  │   └─ Not enabled? → Write as unencrypted (ignore capabilities)
  └─ No capabilities? → Write as unencrypted (backward compatible)
```

### Encryption details

1. Generate event UUID upfront (needed for HKDF info)
2. Serialize `{ before_state, after_state }` to JSON
3. Derive per-event AES-GCM-256 key via HKDF:
   - Input key material: namespace secret (32 bytes)
   - Salt: empty (32 zero bytes)
   - Info: `event-encryption:<event_id>`
4. Generate random 96-bit IV
5. Encrypt with AES-GCM
6. Store as JSON: `{ ciphertext, iv, key_id }` in `encrypted_payload`

## Projection Worker Tokens

### Recommended scopes

| Worker | Event Types | TTL |
|--------|------------|-----|
| Graph projection | `['assertion:read', 'entity:read', 'relationship:read']` | 1 hour |
| Vector index | `['artifact:read', 'chunk:read']` | 1 hour |
| Attention bus | `['*']` | 1 hour (system-level) |

### Graceful degradation

Projection workers call `filterEventsForProjection()` which:
- Processes each event individually
- Returns readable events + skip count
- Never crashes on individual event failures (try/catch per event)
- Logs skipped events for debugging

## Feature Flag

```toml
# In wrangler.toml [vars]
ACCESS_CONTROL_ENABLED = "false"    # Default: off
```

Set via wrangler secret or `[vars]` section. When `"false"`:
- No encryption on writes (even if `required_capabilities` provided)
- No token validation on reads
- All events returned as-is

Flip to `"true"` after integration testing in Batch 4.6.

## Migration Path

1. **Phase 1 (current)**: Schema deployed, code ready, flag off. Zero impact on existing behavior.
2. **Phase 2 (Batch 4.6)**: Enable flag in staging. Test with projection workers.
3. **Phase 3**: Enable in production. Issue tokens to projection workers.
4. **Phase 4 (v2)**: Add token revocation, namespace owner key registry, audit trail.

## Files

| File | Purpose |
|------|---------|
| `shared/access-control.ts` | Core: token issuance, validation, encryption, decryption |
| `shared/event-access.ts` | Integration: read/write path wrappers, projection worker batch |
| `shared/access-control.test.ts` | 16 real-crypto tests (zero mocks) |
| `supabase/migrations/046_event_access_control.sql` | Schema: 3 nullable columns on events |
| `docs/access-control.md` | This document |

## Performance

Benchmarked on local machine (100 iterations each, ~1KB payloads):

| Operation | p50 | p95 | p99 |
|-----------|-----|-----|-----|
| AES-GCM encrypt | 0.07ms | 0.14ms | 0.26ms |
| AES-GCM decrypt | 0.06ms | 0.09ms | 0.17ms |
| Token validate (Ed25519) | 0.11ms | 0.14ms | 0.22ms |

All operations well under the 20ms p50 requirement. Total read path overhead (validate + decrypt) < 0.2ms p50.
