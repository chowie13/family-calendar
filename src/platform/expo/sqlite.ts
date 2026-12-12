// SqlDriver on expo-sqlite, for the phones and the wall tablet (Android and iOS).
import { openDatabaseSync } from 'expo-sqlite';
import { createSqlDatabase, type SqlDriver, type SqlValue } from '../../core/storage/sql';
import type { LocalDatabase } from '../../core/storage/types';

export function openExpoDatabase(name = 'family.db'): LocalDatabase {
  const db = openDatabaseSync(name);
  // Write-ahead logging: faster writes, and reads don't wait for them.
  db.execSync('PRAGMA journal_mode = WAL;');
  const driver: SqlDriver = {
    exec: (sql) => db.execSync(sql),
    run: (sql, params: SqlValue[]) => ({ changes: db.runSync(sql, params).changes }),
    all: <T,>(sql: string, params: SqlValue[]) => db.getAllSync<T>(sql, params),
  };
  return createSqlDatabase(driver);
}
