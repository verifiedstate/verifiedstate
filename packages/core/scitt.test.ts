/**
 * SCITT / COSE_Sign1 tests — run via: npx tsx shared/scitt.test.ts
 *
 * Uses Web Crypto Ed25519 (requires Node 20+ or Cloudflare Workers runtime).
 */

import {
  encodeCBOR,
  decodeCBOR,
  encodeSCITTStatement,
  encodeSCITTReceipt,
  decodeCOSESign1,
  verifyCOSESign1,
} from './scitt';

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`  PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  FAIL: ${msg}`);
    failed++;
  }
}

async function testCBORRoundtrip() {
  console.log('\n── CBOR round-trip tests ──');

  // Unsigned int
  const enc0 = encodeCBOR(0);
  assert(decodeCBOR(enc0) === 0, 'encode/decode 0');

  const enc42 = encodeCBOR(42);
  assert(decodeCBOR(enc42) === 42, 'encode/decode 42');

  const enc256 = encodeCBOR(256);
  assert(decodeCBOR(enc256) === 256, 'encode/decode 256');

  // Negative int
  const encNeg = encodeCBOR(-1);
  assert(decodeCBOR(encNeg) === -1, 'encode/decode -1');

  const encNeg8 = encodeCBOR(-8);
  assert(decodeCBOR(encNeg8) === -8, 'encode/decode -8 (EdDSA alg value)');

  // Text string
  const encStr = encodeCBOR('hello');
  assert(decodeCBOR(encStr) === 'hello', 'encode/decode text string');

  // Byte string
  const bytes = new Uint8Array([1, 2, 3]);
  const encBytes = encodeCBOR(bytes);
  const decBytes = decodeCBOR(encBytes);
  assert(
    decBytes instanceof Uint8Array && decBytes.length === 3 && decBytes[0] === 1,
    'encode/decode byte string',
  );

  // Array
  const encArr = encodeCBOR([1, 'two', new Uint8Array([3])]);
  const decArr = decodeCBOR(encArr) as unknown[];
  assert(Array.isArray(decArr) && decArr.length === 3, 'encode/decode array');

  // Map (integer keys — used by COSE)
  const map = new Map<unknown, unknown>();
  map.set(1, -8);
  const encMap = encodeCBOR(map as any);
  const decMap = decodeCBOR(encMap);
  assert(decMap instanceof Map && decMap.get(1) === -8, 'encode/decode map {1: -8}');

  // Null
  const encNull = encodeCBOR(null);
  assert(decodeCBOR(encNull) === null, 'encode/decode null');

  // Boolean
  assert(decodeCBOR(encodeCBOR(true)) === true, 'encode/decode true');
  assert(decodeCBOR(encodeCBOR(false)) === false, 'encode/decode false');
}

async function testCOSESign1() {
  console.log('\n── COSE_Sign1 encode/decode/verify tests ──');

  // Generate Ed25519 key pair
  const keyPair = await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ]) as CryptoKeyPair;

  const testPayload = {
    receipt_id: 'test-receipt-001',
    claim_hash: 'abc123def456',
    status: 'verified',
    confidence: 0.95,
    verified_at: '2026-04-19T12:00:00Z',
  };

  // Encode as COSE_Sign1
  const coseBytes = await encodeSCITTStatement(testPayload, keyPair.privateKey);
  assert(coseBytes.length > 0, 'encodeSCITTStatement produces non-empty output');

  // First byte should be tag 18 (0xd2 = major 6 | additional 18)
  assert(coseBytes[0] === 0xd2, 'COSE_Sign1 starts with CBOR tag 18');

  // Decode the structure
  const decoded = decodeCOSESign1(coseBytes);
  assert(decoded.protected['1'] === -8, 'protected header has alg=EdDSA (1: -8)');
  assert(decoded.payload.length > 0, 'payload is non-empty');
  assert(decoded.signature.length === 64, 'Ed25519 signature is 64 bytes');

  // Decode the payload CBOR to verify content
  const payloadDecoded = decodeCBOR(decoded.payload);
  assert(
    payloadDecoded instanceof Map
      ? payloadDecoded.get('receipt_id') === 'test-receipt-001'
      : false,
    'decoded payload contains original receipt_id',
  );

  // Verify signature
  const valid = await verifyCOSESign1(coseBytes, keyPair.publicKey);
  assert(valid === true, 'signature verifies with correct public key');

  // Verify fails with wrong key
  const wrongKey = await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ]) as CryptoKeyPair;
  const invalid = await verifyCOSESign1(coseBytes, wrongKey.publicKey);
  assert(invalid === false, 'signature fails with wrong public key');
}

async function testSCITTReceipt() {
  console.log('\n── SCITT receipt envelope tests ──');

  const keyPair = await crypto.subtle.generateKey('Ed25519', true, [
    'sign',
    'verify',
  ]) as CryptoKeyPair;

  const payload = { claim: 'test', status: 'verified' };
  const statement = await encodeSCITTStatement(payload, keyPair.privateKey);

  // Without inclusion proof
  const receipt1 = encodeSCITTReceipt(statement);
  assert(receipt1.length > 0, 'receipt envelope without proof is non-empty');

  const decoded1 = decodeCBOR(receipt1);
  assert(
    decoded1 instanceof Map && decoded1.get('inclusion_proof') === null,
    'receipt without proof has null inclusion_proof',
  );

  // With inclusion proof
  const receipt2 = encodeSCITTReceipt(statement, {
    leaf_hash: 'sha256:abc123',
    tree_size: 42,
  });
  const decoded2 = decodeCBOR(receipt2);
  assert(
    decoded2 instanceof Map && decoded2.get('inclusion_proof') instanceof Map,
    'receipt with proof has inclusion_proof map',
  );
}

// ── Run ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('SCITT / COSE_Sign1 test suite');
  console.log('='.repeat(50));

  await testCBORRoundtrip();
  await testCOSESign1();
  await testSCITTReceipt();

  console.log('\n' + '='.repeat(50));
  console.log(`Results: ${passed} passed, ${failed} failed`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
