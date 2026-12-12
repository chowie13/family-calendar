// Secure random bytes on Android and iOS (expo-crypto).
import { getRandomBytes } from 'expo-crypto';
import type { Random } from '../../core/platform';

export const expoRandom: Random = { bytes: (n) => getRandomBytes(n) };
