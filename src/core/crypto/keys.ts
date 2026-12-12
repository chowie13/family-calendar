// Device identity and PIN checks, with the @noble libraries (audited, pure JavaScript: they run the
// same on Android, iOS and Windows). Randomness comes from the platform, never Math.random.
import { ed25519 } from '@noble/curves/ed25519.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, equalBytes, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import type { DeviceId, PinFields } from '../model.ts';
import type { Random } from '../platform.ts';
import type { LocalDatabase } from '../storage/types.ts';

/** A device's long-term signing key. Its public half is the device's identity in the family. */
export interface DeviceIdentity {
  secretKey: Uint8Array;
  publicKey: Uint8Array;
}

export function generateIdentity(random: Random): DeviceIdentity {
  const secretKey = random.bytes(32);
  return { secretKey, publicKey: ed25519.getPublicKey(secretKey) };
}

/** A device's id comes from its public key, so the hub can tell which device is connecting. */
export function deviceIdFromKey(publicKey: Uint8Array): DeviceId {
  return 'd_' + bytesToHex(sha256(publicKey)).slice(0, 32);
}

export function sign(identity: DeviceIdentity, message: Uint8Array): Uint8Array {
  return ed25519.sign(message, identity.secretKey);
}

export function verify(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
  try {
    return ed25519.verify(signature, message, publicKey);
  } catch {
    return false;
  }
}

/**
 * Six digits shown on the joining device and on the approving screen. If they match, the parent
 * knows the request came from the device in their hand, through the real sync device, with no one
 * in between. (Claude's choice: whether to show it is an open question for Greg.)
 */
export function verificationCode(hubPublicKey: Uint8Array, devicePublicKey: Uint8Array): string {
  const h = sha256(concatBytes(utf8ToBytes('fc-code-v1'), hubPublicKey, devicePublicKey));
  const n = ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0;
  return String(n % 1_000_000).padStart(6, '0');
}

// ---------- Keeping the identity on the device ----------

const IDENTITY_KEY = 'device.identity';

/**
 * Loads this device's identity, or makes one on first run. Stored in the local database for now;
 * moving the secret half to the phone's secure storage (expo-secure-store) is a planned next step.
 */
export function loadOrCreateIdentity(db: LocalDatabase, random: Random): DeviceIdentity {
  const saved = db.getMeta(IDENTITY_KEY);
  if (saved) {
    const secretKey = hexToBytes(saved);
    return { secretKey, publicKey: ed25519.getPublicKey(secretKey) };
  }
  const identity = generateIdentity(random);
  db.setMeta(IDENTITY_KEY, bytesToHex(identity.secretKey));
  return identity;
}

// ---------- Parent PINs ----------

/**
 * PBKDF2-SHA256 rounds. Pure JavaScript on the 2 GB wall tablet is slow, so this is set so a PIN
 * check takes about a second there (Claude's estimate, to measure on the tablet). A short PIN can't
 * be made strong by hashing alone: the checks live only on Stationary devices and the sync device.
 */
export const PIN_ITERATIONS = 20_000;

export function makePinVerifier(random: Random, pin: string, iterations = PIN_ITERATIONS): Omit<PinFields, 'personId'> {
  const salt = random.bytes(16);
  const hash = pbkdf2(sha256, utf8ToBytes(pin), salt, { c: iterations, dkLen: 32 });
  return { salt: bytesToHex(salt), hash: bytesToHex(hash), iterations };
}

export function checkPin(verifier: Pick<PinFields, 'salt' | 'hash' | 'iterations'>, pin: string): boolean {
  const hash = pbkdf2(sha256, utf8ToBytes(pin), hexToBytes(verifier.salt), { c: verifier.iterations, dkLen: 32 });
  return equalBytes(hash, hexToBytes(verifier.hash));
}
