// The web preview keeps data in memory (web isn't a target; see CLAUDE.md).
import { createMemoryDatabase } from '../core/storage/memory';
import type { LocalDatabase } from '../core/storage/types';

export function openLocalDatabase(): LocalDatabase {
  return createMemoryDatabase();
}
