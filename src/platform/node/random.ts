// Secure random bytes on Node (Windows sync-device program, tests).
import { randomBytes } from 'node:crypto';
import type { Random } from '../../core/platform.ts';

export const nodeRandom: Random = { bytes: (n) => new Uint8Array(randomBytes(n)) };
