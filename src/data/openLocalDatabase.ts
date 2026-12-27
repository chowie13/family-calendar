// The Windows app (Electron) keeps the copy in SQLite on the computer, through a small bridge to
// Node's built-in SQLite (desktop/preload.cjs). In a plain browser (the development preview) it's in memory.
import { createMemoryDatabase } from '../core/storage/memory';
import { createSqlDatabase, type SqlDriver } from '../core/storage/sql';
import type { LocalDatabase } from '../core/storage/types';

interface DesktopBridge {
  sql(op: 'exec' | 'run' | 'all', sql: string, params?: unknown[]): unknown;
}

export function openLocalDatabase(): LocalDatabase {
  const bridge = (globalThis as { familyCalendarDesktop?: DesktopBridge }).familyCalendarDesktop;
  if (!bridge) return createMemoryDatabase();
  const driver: SqlDriver = {
    exec: (sql) => void bridge.sql('exec', sql),
    run: (sql, params) => bridge.sql('run', sql, params) as { changes: number },
    all: <T,>(sql: string, params: unknown[]) => bridge.sql('all', sql, params) as T[],
  };
  return createSqlDatabase(driver);
}
