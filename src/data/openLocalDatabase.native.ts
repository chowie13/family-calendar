// Phones and the wall tablet keep their copy in SQLite (expo-sqlite), on the device.
import { createMemoryDatabase } from '../core/storage/memory';
import type { LocalDatabase } from '../core/storage/types';
import { openExpoDatabase } from '../platform/expo/sqlite';

export function openLocalDatabase(): LocalDatabase {
  try {
    return openExpoDatabase();
  } catch (e) {
    // Never leave the wall blank: fall back to memory for this session.
    console.warn('Could not open the local database, using memory for now', e);
    return createMemoryDatabase();
  }
}
