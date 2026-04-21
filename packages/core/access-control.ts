/**
 * Capability-based access control for the event ledger.
 * Foundational Lock #7: event-level encryption + capability tokens.
 *
 * ## Cryptographic primitives (all Web Crypto API — no third-party libraries):
 *
 * - **Token signing**: Ed25519 (already used in shared/crypto.ts)
 *   - Namespace owner signs capability tokens with their Ed25519 private key.
 *   - Tokens are verified with the issuer's Ed25519 public key.
 *
 * - **Event payload encryption**: AES-GCM (256-bit)
 *   - Symmetric key derived per-event via HKDF(SHA-256) from a namespace-level secret.
 *   - Each event gets a unique 96-bit IV (random).
 *   - Ciphertext stored as base64url in `encrypted_payload`.
 *
 * - **Key derivation**: HKDF-SHA-256
 *   - info = "event-encryption:" + event_id
 *   - Ensures per-event key uniqueness without storing per-event keys.
 *
 * ## Why these choices:
 * - AES-GCM: AEAD cipher, built into Web Crypto, available in Cloudflare Workers.
 * - HKDF: deterministic derivation means readers with the namespace secret can
 *   derive the same key without a key exchange protocol.
 * - Ed25519: already in use for receipt signing; consistent across the codebase.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// ── Capability Token ─────────────────────────────────────────────────────────

/**
 * A capability token grants its holder read access to specific event types
 * within a namespace. Signed by the namespace owner's Ed25519 key.
 *
 * Structure: base64url(header) + "." + base64url(payload) + "." + base64url(signature)
 *
 * This is JWT-like but NOT JWT — it uses Ed25519 (not RS256/ES256) and has
 * domain-specific fields. We call it a "capability token" to avoid confusion.
 */

export interface CapabilityTokenPayload {
  /** Who holds this token (agent ID, user ID, or service name) */
  holder_id: string;
  /** Namespace this token grants access to */
  namespace: string;
  /** Event types this token can read. ['*'] = all types */
  event_types: string[];
  /** Unix timestamp (seconds) when token was issued */
  issued_at: number;
  /** Unix timestamp (seconds) when token expires */
  expires_at: number;
  /** Base64url-encoded SPKI public key of the issuer (namespace owner) */
  issuer_public_key: string;
}

export interface CapabilityTokenHeader {
  /** Algorithm identifier */
  alg: 'Ed25519';
  /** Token type */
  typ: 'capability';
}

export interface ParsedCapabilityToken {
  header: CapabilityTokenHeader;
  payload: CapabilityTokenPayload;
  signature: string;
  /** The raw signed content (header.payload) for verification */
  signedContent: string;
}

/**
 * Issue a capability token signed by the namespace owner.
 */
export async function issueCapabilityToken(
  payload: CapabilityTokenPayload,
  signingKey: CryptoKey,
): Promise<string> {
  const header: CapabilityTokenHeader = { alg: 'Ed25519', typ: 'capability' };

  const headerB64 = bufferToBase64Url(textEncoder.encode(JSON.stringify(header)));
  const payloadB64 = bufferToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const signedContent = `${headerB64}.${payloadB64}`;

  const sig = await crypto.subtle.sign('Ed25519', signingKey, textEncoder.encode(signedContent));
  const sigB64 = bufferToBase64Url(new Uint8Array(sig));

  return `${signedContent}.${sigB64}`;
}

/**
 * Parse a capability token string into its components WITHOUT verifying the signature.
 * Returns null if the token is malformed.
 */
export function parseCapabilityToken(token: string): ParsedCapabilityToken | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const headerJson = textDecoder.decode(base64UrlToBuffer(parts[0]!));
    const payloadJson = textDecoder.decode(base64UrlToBuffer(parts[1]!));
    const header = JSON.parse(headerJson) as CapabilityTokenHeader;
    const payload = JSON.parse(payloadJson) as CapabilityTokenPayload;

    if (header.alg !== 'Ed25519' || header.typ !== 'capability') return null;
    if (!payload.holder_id || !payload.namespace || !payload.event_types) return null;
    if (!payload.issued_at || !payload.expires_at || !payload.issuer_public_key) return null;

    return {
      header,
      payload,
      signature: parts[2]!,
      signedContent: `${parts[0]}.${parts[1]}`,
    };
  } catch {
    return null;
  }
}

export type TokenValidationError =
  | 'malformed'
  | 'expired'
  | 'invalid_signature'
  | 'namespace_mismatch'
  | 'event_type_mismatch';

export interface TokenValidationResult {
  valid: boolean;
  error?: TokenValidationError;
  payload?: CapabilityTokenPayload;
}

/**
 * Validate a capability token:
 * 1. Parse structure
 * 2. Check expiry
 * 3. Verify Ed25519 signature using the issuer's public key embedded in the token
 * 4. Check namespace match
 * 5. Check event type match
 */
export async function validateCapabilityToken(
  token: string,
  requiredNamespace: string,
  requiredEventType: string,
): Promise<TokenValidationResult> {
  const parsed = parseCapabilityToken(token);
  if (!parsed) return { valid: false, error: 'malformed' };

  const { payload, signature, signedContent } = parsed;

  // Check expiry
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.expires_at <= nowSec) {
    return { valid: false, error: 'expired' };
  }

  // Verify signature using the issuer's public key
  try {
    const pubKeyRaw = base64UrlToBuffer(payload.issuer_public_key);
    const pubKey = await crypto.subtle.importKey(
      'spki',
      pubKeyRaw.buffer as ArrayBuffer,
      { name: 'Ed25519' },
      false,
      ['verify'],
    );

    const sigBuf = base64UrlToBuffer(signature);
    const valid = await crypto.subtle.verify(
      'Ed25519',
      pubKey,
      sigBuf.buffer as ArrayBuffer,
      textEncoder.encode(signedContent),
    );

    if (!valid) return { valid: false, error: 'invalid_signature' };
  } catch {
    return { valid: false, error: 'invalid_signature' };
  }

  // Check namespace
  if (payload.namespace !== requiredNamespace) {
    return { valid: false, error: 'namespace_mismatch' };
  }

  // Check event type (wildcard ['*'] matches anything)
  if (
    !payload.event_types.includes('*') &&
    !payload.event_types.includes(requiredEventType)
  ) {
    return { valid: false, error: 'event_type_mismatch' };
  }

  return { valid: true, payload };
}

// ── Event Encryption (AES-GCM-256 via HKDF) ─────────────────────────────────

/**
 * Derive a per-event AES-GCM-256 key from a namespace secret via HKDF.
 * The namespace secret should be stored as a wrangler secret (ACCESS_CONTROL_NAMESPACE_KEY).
 *
 * @param namespaceSecret - raw bytes of the namespace-level secret
 * @param eventId - unique event ID used as HKDF info for per-event uniqueness
 */
async function deriveEventKey(
  namespaceSecret: Uint8Array,
  eventId: string,
): Promise<CryptoKey> {
  // Import the secret as HKDF key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    namespaceSecret.buffer as ArrayBuffer,
    'HKDF',
    false,
    ['deriveKey'],
  );

  // Derive AES-GCM key
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(32), // fixed empty salt — event_id in info provides uniqueness
      info: textEncoder.encode(`event-encryption:${eventId}`),
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export interface EncryptedEventPayload {
  /** Base64url-encoded ciphertext (AES-GCM output) */
  ciphertext: string;
  /** Base64url-encoded 96-bit IV */
  iv: string;
  /** Identifier for the key derivation (namespace secret version) */
  key_id: string;
}

/**
 * Encrypt an event payload using AES-GCM-256.
 *
 * @param plaintext - the JSON-serializable event content
 * @param namespaceSecret - raw namespace-level secret
 * @param eventId - unique event ID
 * @param keyId - identifier for the namespace key version
 */
export async function encryptEventPayload(
  plaintext: string,
  namespaceSecret: Uint8Array,
  eventId: string,
  keyId: string,
): Promise<EncryptedEventPayload> {
  const key = await deriveEventKey(namespaceSecret, eventId);
  const iv = crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV for AES-GCM

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    textEncoder.encode(plaintext),
  ) as ArrayBuffer;

  return {
    ciphertext: bufferToBase64Url(new Uint8Array(ciphertext)),
    iv: bufferToBase64Url(iv),
    key_id: keyId,
  };
}

/**
 * Decrypt an event payload using AES-GCM-256.
 *
 * @param encrypted - the encrypted payload object
 * @param namespaceSecret - raw namespace-level secret
 * @param eventId - unique event ID used during encryption
 */
export async function decryptEventPayload(
  encrypted: EncryptedEventPayload,
  namespaceSecret: Uint8Array,
  eventId: string,
): Promise<string> {
  const key = await deriveEventKey(namespaceSecret, eventId);
  const iv = base64UrlToBuffer(encrypted.iv);
  const ciphertext = base64UrlToBuffer(encrypted.ciphertext);

  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource,
  ) as ArrayBuffer;

  return textDecoder.decode(plaintext);
}

// ── Ed25519 Key Generation (for tests and token issuance) ────────────────────

/**
 * Generate an Ed25519 keypair. Used by namespace owners for signing capability tokens.
 */
export async function generateEd25519KeyPair(): Promise<{
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicKeySpki: string;
}> {
  const keyPair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair;

  const pubRaw = await crypto.subtle.exportKey('spki', keyPair.publicKey) as ArrayBuffer;
  const publicKeySpki = bufferToBase64Url(new Uint8Array(pubRaw));

  return {
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    publicKeySpki,
  };
}

/**
 * Generate a random namespace secret (32 bytes) for event encryption.
 */
export function generateNamespaceSecret(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Extract capability token from request headers. Looks for "Capability <token>" or "X-Capability-Token: <token>". */
export function extractCapabilityToken(request: Request): string | null {
  // Check X-Capability-Token header first (preferred)
  const capHeader = request.headers.get('X-Capability-Token');
  if (capHeader) return capHeader.trim();

  // Check Authorization header with "Capability" scheme
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.startsWith('Capability ')) {
    return authHeader.slice('Capability '.length).trim();
  }

  return null;
}

// ── Base64url encoding/decoding (duplicated from crypto.ts to avoid circular deps) ─

function bufferToBase64Url(buf: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]!);
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBuffer(b64url: string): Uint8Array {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
