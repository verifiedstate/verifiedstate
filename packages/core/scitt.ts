/**
 * SCITT-compatible receipt export — COSE_Sign1 encoding via minimal CBOR.
 *
 * Implements just enough CBOR to produce valid COSE_Sign1 structures
 * (RFC 9052 / draft-ietf-scitt-architecture-07) using Web Crypto Ed25519.
 *
 * No Node.js dependencies — runs in Cloudflare Workers.
 */

const textEncoder = new TextEncoder();

// ── CBOR Encoder (minimal subset for COSE_Sign1) ────────────────────────────

type CBORValue =
  | number
  | string
  | Uint8Array
  | CBORValue[]
  | Map<CBORValue, CBORValue>
  | Record<string, CBORValue>
  | boolean
  | null;

/** Encode a CBOR major-type + argument header. */
function encodeHead(majorType: number, value: number): Uint8Array {
  const mt = majorType << 5;
  if (value < 24) {
    return new Uint8Array([mt | value]);
  } else if (value < 0x100) {
    return new Uint8Array([mt | 24, value]);
  } else if (value < 0x10000) {
    const buf = new Uint8Array(3);
    buf[0] = mt | 25;
    buf[1] = (value >> 8) & 0xff;
    buf[2] = value & 0xff;
    return buf;
  } else if (value < 0x100000000) {
    const buf = new Uint8Array(5);
    buf[0] = mt | 26;
    buf[1] = (value >> 24) & 0xff;
    buf[2] = (value >> 16) & 0xff;
    buf[3] = (value >> 8) & 0xff;
    buf[4] = value & 0xff;
    return buf;
  }
  // For values >= 2^32, use 8-byte (major | 27). Needed rarely.
  const buf = new Uint8Array(9);
  buf[0] = mt | 27;
  const hi = Math.floor(value / 0x100000000);
  const lo = value >>> 0;
  buf[1] = (hi >> 24) & 0xff;
  buf[2] = (hi >> 16) & 0xff;
  buf[3] = (hi >> 8) & 0xff;
  buf[4] = hi & 0xff;
  buf[5] = (lo >> 24) & 0xff;
  buf[6] = (lo >> 16) & 0xff;
  buf[7] = (lo >> 8) & 0xff;
  buf[8] = lo & 0xff;
  return buf;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  let totalLen = 0;
  for (const p of parts) totalLen += p.length;
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/**
 * Encode a value into CBOR bytes.
 * Supports: unsigned int, negative int, byte string, text string, array, map, boolean, null.
 */
export function encodeCBOR(value: CBORValue): Uint8Array {
  if (value === null) {
    // CBOR null = major 7, additional 22
    return new Uint8Array([0xf6]);
  }

  if (typeof value === 'boolean') {
    return new Uint8Array([value ? 0xf5 : 0xf4]);
  }

  if (typeof value === 'number') {
    if (Number.isInteger(value)) {
      if (value >= 0) {
        // Major type 0: unsigned integer
        return encodeHead(0, value);
      } else {
        // Major type 1: negative integer, encode as -(n+1)
        return encodeHead(1, -1 - value);
      }
    }
    // Floating point: encode as float64 (major 7, additional 27)
    const buf = new Uint8Array(9);
    buf[0] = 0xfb;
    const dv = new DataView(buf.buffer);
    dv.setFloat64(1, value, false);
    return buf;
  }

  if (value instanceof Uint8Array) {
    // Major type 2: byte string
    return concat(encodeHead(2, value.length), value);
  }

  if (typeof value === 'string') {
    // Major type 3: text string
    const encoded = textEncoder.encode(value);
    return concat(encodeHead(3, encoded.length), encoded);
  }

  if (Array.isArray(value)) {
    // Major type 4: array
    const parts: Uint8Array[] = [encodeHead(4, value.length)];
    for (const item of value) {
      parts.push(encodeCBOR(item));
    }
    return concat(...parts);
  }

  if (value instanceof Map) {
    // Major type 5: map (preserve insertion order)
    const parts: Uint8Array[] = [encodeHead(5, value.size)];
    for (const [k, v] of value) {
      parts.push(encodeCBOR(k));
      parts.push(encodeCBOR(v));
    }
    return concat(...parts);
  }

  if (typeof value === 'object') {
    // Plain object → CBOR map with text string keys
    const entries = Object.entries(value);
    const parts: Uint8Array[] = [encodeHead(5, entries.length)];
    for (const [k, v] of entries) {
      parts.push(encodeCBOR(k));
      parts.push(encodeCBOR(v as CBORValue));
    }
    return concat(...parts);
  }

  throw new Error(`encodeCBOR: unsupported type ${typeof value}`);
}

/** Encode a CBOR tag (major type 6). */
function encodeTag(tag: number, value: Uint8Array): Uint8Array {
  return concat(encodeHead(6, tag), value);
}

// ── CBOR Decoder (minimal, for verification/tests) ──────────────────────────

interface DecodeResult {
  value: CBORValue;
  bytesRead: number;
}

function decodeHead(data: Uint8Array, offset: number): { majorType: number; argument: number; headSize: number } {
  const initial = data[offset]!;
  const majorType = initial >> 5;
  const additional = initial & 0x1f;

  if (additional < 24) {
    return { majorType, argument: additional, headSize: 1 };
  } else if (additional === 24) {
    return { majorType, argument: data[offset + 1]!, headSize: 2 };
  } else if (additional === 25) {
    const arg = (data[offset + 1]! << 8) | data[offset + 2]!;
    return { majorType, argument: arg, headSize: 3 };
  } else if (additional === 26) {
    const arg =
      (data[offset + 1]! << 24) |
      (data[offset + 2]! << 16) |
      (data[offset + 3]! << 8) |
      data[offset + 4]!;
    return { majorType, argument: arg >>> 0, headSize: 5 };
  } else if (additional === 27) {
    const hi =
      (data[offset + 1]! << 24) |
      (data[offset + 2]! << 16) |
      (data[offset + 3]! << 8) |
      data[offset + 4]!;
    const lo =
      (data[offset + 5]! << 24) |
      (data[offset + 6]! << 16) |
      (data[offset + 7]! << 8) |
      data[offset + 8]!;
    const arg = (hi >>> 0) * 0x100000000 + (lo >>> 0);
    return { majorType, argument: arg, headSize: 9 };
  }
  throw new Error(`CBOR: unsupported additional info ${additional}`);
}

function decodeCBORInternal(data: Uint8Array, offset: number): DecodeResult {
  const initial = data[offset]!;

  // Simple values (major 7)
  if (initial === 0xf4) return { value: false, bytesRead: 1 };
  if (initial === 0xf5) return { value: true, bytesRead: 1 };
  if (initial === 0xf6) return { value: null, bytesRead: 1 };
  if (initial === 0xfb) {
    // float64
    const dv = new DataView(data.buffer, data.byteOffset + offset + 1, 8);
    return { value: dv.getFloat64(0, false), bytesRead: 9 };
  }

  const { majorType, argument, headSize } = decodeHead(data, offset);

  switch (majorType) {
    case 0: // unsigned int
      return { value: argument, bytesRead: headSize };

    case 1: // negative int
      return { value: -1 - argument, bytesRead: headSize };

    case 2: { // byte string
      const bytes = data.slice(offset + headSize, offset + headSize + argument);
      return { value: bytes, bytesRead: headSize + argument };
    }

    case 3: { // text string
      const textBytes = data.slice(offset + headSize, offset + headSize + argument);
      const str = new TextDecoder().decode(textBytes);
      return { value: str, bytesRead: headSize + argument };
    }

    case 4: { // array
      const arr: CBORValue[] = [];
      let pos = headSize;
      for (let i = 0; i < argument; i++) {
        const result = decodeCBORInternal(data, offset + pos);
        arr.push(result.value);
        pos += result.bytesRead;
      }
      return { value: arr, bytesRead: pos };
    }

    case 5: { // map
      const map = new Map<CBORValue, CBORValue>();
      let pos = headSize;
      for (let i = 0; i < argument; i++) {
        const keyResult = decodeCBORInternal(data, offset + pos);
        pos += keyResult.bytesRead;
        const valResult = decodeCBORInternal(data, offset + pos);
        pos += valResult.bytesRead;
        map.set(keyResult.value, valResult.value);
      }
      return { value: map, bytesRead: pos };
    }

    case 6: { // tag — decode the inner value
      const inner = decodeCBORInternal(data, offset + headSize);
      // Return the inner value (tag is informational for our purposes)
      return { value: inner.value, bytesRead: headSize + inner.bytesRead };
    }

    default:
      throw new Error(`CBOR: unsupported major type ${majorType}`);
  }
}

export function decodeCBOR(data: Uint8Array): CBORValue {
  return decodeCBORInternal(data, 0).value;
}

// ── COSE_Sign1 ──────────────────────────────────────────────────────────────

/**
 * Build the protected header for EdDSA: {1: -8}
 * Label 1 = "alg", value -8 = EdDSA (RFC 9053 §2.2)
 */
function buildProtectedHeader(): Uint8Array {
  const headerMap = new Map<CBORValue, CBORValue>();
  headerMap.set(1, -8); // alg: EdDSA
  return encodeCBOR(headerMap);
}

/**
 * Build the Sig_structure for COSE_Sign1 verification:
 * Sig_structure = ["Signature1", protected, external_aad, payload]
 */
function buildSigStructure(protectedHeader: Uint8Array, payload: Uint8Array): Uint8Array {
  const sigStructure: CBORValue[] = [
    'Signature1',
    protectedHeader,
    new Uint8Array(0), // external_aad (empty)
    payload,
  ];
  return encodeCBOR(sigStructure);
}

/**
 * Encode a payload as a COSE_Sign1 structure, signed with an Ed25519 private key.
 *
 * @param payload - The content to sign (will be CBOR-encoded if object, or used raw if Uint8Array)
 * @param privateKey - Ed25519 CryptoKey for signing
 * @returns CBOR-encoded COSE_Sign1 (tagged with tag 18)
 */
export async function encodeSCITTStatement(
  payload: Record<string, unknown>,
  privateKey: CryptoKey,
): Promise<Uint8Array> {
  const protectedHeader = buildProtectedHeader();
  const payloadBytes = encodeCBOR(payload as unknown as CBORValue);

  // Build Sig_structure and sign it
  const sigStructure = buildSigStructure(protectedHeader, payloadBytes);
  const signature = new Uint8Array(
    await crypto.subtle.sign('Ed25519', privateKey, sigStructure),
  );

  // COSE_Sign1 = [protected_bstr, unprotected_map, payload_bstr, signature_bstr]
  const unprotectedHeader = new Map<CBORValue, CBORValue>(); // empty
  const coseArray: CBORValue[] = [
    protectedHeader,   // bstr (already CBOR-encoded header wrapped as byte string)
    unprotectedHeader, // empty map
    payloadBytes,      // bstr
    signature,         // bstr
  ];

  const arrayBytes = encodeCBOR(coseArray);
  return encodeTag(18, arrayBytes); // Tag 18 = COSE_Sign1
}

/**
 * Wrap a signed statement with an optional inclusion proof into a SCITT receipt envelope.
 *
 * The envelope is a CBOR map:
 * {
 *   "statement": <COSE_Sign1 bytes>,
 *   "inclusion_proof": { "leaf_hash": ..., "tree_size": ... } | null
 * }
 */
export function encodeSCITTReceipt(
  statementBytes: Uint8Array,
  inclusionProof?: { leaf_hash: string; tree_size: number },
): Uint8Array {
  const envelope: Record<string, CBORValue> = {
    statement: statementBytes,
  };
  if (inclusionProof) {
    envelope['inclusion_proof'] = {
      leaf_hash: inclusionProof.leaf_hash,
      tree_size: inclusionProof.tree_size,
    } as unknown as CBORValue;
  } else {
    envelope['inclusion_proof'] = null;
  }
  return encodeCBOR(envelope as unknown as CBORValue);
}

/**
 * Decode a COSE_Sign1 structure (with or without tag 18).
 * Returns the protected header map, raw payload bytes, and signature bytes.
 */
export function decodeCOSESign1(bytes: Uint8Array): {
  protected: Record<string, unknown>;
  payload: Uint8Array;
  signature: Uint8Array;
} {
  const decoded = decodeCBOR(bytes);

  // Should be an array of 4 items (possibly unwrapped from tag 18 by our decoder)
  if (!Array.isArray(decoded) || decoded.length !== 4) {
    throw new Error('Invalid COSE_Sign1: expected array of 4 items');
  }

  const [protectedBytes, , payloadBytes, signatureBytes] = decoded;

  if (!(protectedBytes instanceof Uint8Array)) {
    throw new Error('Invalid COSE_Sign1: protected header must be byte string');
  }
  if (!(payloadBytes instanceof Uint8Array)) {
    throw new Error('Invalid COSE_Sign1: payload must be byte string');
  }
  if (!(signatureBytes instanceof Uint8Array)) {
    throw new Error('Invalid COSE_Sign1: signature must be byte string');
  }

  // Decode the protected header map
  const headerDecoded = decodeCBOR(protectedBytes);
  const protectedMap: Record<string, unknown> = {};
  if (headerDecoded instanceof Map) {
    for (const [k, v] of headerDecoded) {
      protectedMap[String(k)] = v;
    }
  }

  return {
    protected: protectedMap,
    payload: payloadBytes,
    signature: signatureBytes,
  };
}

/**
 * Verify a COSE_Sign1 signature using an Ed25519 public key.
 */
export async function verifyCOSESign1(
  bytes: Uint8Array,
  publicKey: CryptoKey,
): Promise<boolean> {
  const decoded = decodeCBOR(bytes);

  if (!Array.isArray(decoded) || decoded.length !== 4) {
    return false;
  }

  const [protectedBytes, , payloadBytes, signatureBytes] = decoded;
  if (
    !(protectedBytes instanceof Uint8Array) ||
    !(payloadBytes instanceof Uint8Array) ||
    !(signatureBytes instanceof Uint8Array)
  ) {
    return false;
  }

  const sigStructure = buildSigStructure(protectedBytes, payloadBytes);
  return crypto.subtle.verify('Ed25519', publicKey, signatureBytes, sigStructure);
}
