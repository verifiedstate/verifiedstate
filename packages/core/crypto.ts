const textEncoder = new TextEncoder();

/** Canonical JSON for signing: sorted object keys, stable arrays. */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalStringify(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const parts = keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`);
  return `{${parts.join(',')}}`;
}

export async function generateHash(content: string): Promise<string> {
  const data = textEncoder.encode(content);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(digest);
}

function bufferToHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function signReceipt(
  receiptData: object,
  privateKey: CryptoKey
): Promise<string> {
  const payload = textEncoder.encode(canonicalStringify(receiptData));
  const sig = await crypto.subtle.sign('Ed25519', privateKey, payload);
  return bufferToBase64Url(sig);
}

export async function verifySignature(
  data: object,
  signature: string,
  publicKey: CryptoKey
): Promise<boolean> {
  const payload = textEncoder.encode(canonicalStringify(data));
  const sigBuf = base64UrlToBuffer(signature);
  return crypto.subtle.verify('Ed25519', publicKey, sigBuf, payload);
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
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

/** Import PKCS#8 DER private key (base64) for Ed25519 signing. */
export async function importEd25519PrivateKey(pkcs8Base64: string): Promise<CryptoKey> {
  const raw = Uint8Array.from(atob(pkcs8Base64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'pkcs8',
    raw,
    { name: 'Ed25519' },
    false,
    ['sign']
  );
}

/** Import SPKI DER public key (base64) for Ed25519 verification. */
export async function importEd25519PublicKey(spkiBase64: string): Promise<CryptoKey> {
  const raw = Uint8Array.from(atob(spkiBase64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    'spki',
    raw,
    { name: 'Ed25519' },
    false,
    ['verify']
  );
}
