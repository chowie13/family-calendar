// The small platform interfaces the sync core depends on. The phone app, the Windows
// sync-device program and the tests each provide their own implementations.

/** Milliseconds since 1970 (like Date.now()). Tests use a fake clock. */
export interface Clock {
  now(): number;
}

/** Cryptographically secure random bytes (expo-crypto on phones, node:crypto on Windows). */
export interface Random {
  bytes(length: number): Uint8Array;
}

export const systemClock: Clock = { now: () => Date.now() };

const HEX = '0123456789abcdef';

export function toHex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += HEX[b >> 4] + HEX[b & 15];
  return s;
}

/** A random id: 16 random bytes as hex, so ids made on different devices never collide. */
export function newId(random: Random, prefix = ''): string {
  return prefix + toHex(random.bytes(16));
}
