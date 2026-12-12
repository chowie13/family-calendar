// SqlDriver on Node's built-in SQLite (node:sqlite), for the Windows sync-device program and tests.
// Node only: the phone app never imports this file.
import { DatabaseSync } from 'node:sqlite';
import { createSqlDatabase, type SqlDriver, type SqlValue } from '../../core/storage/sql.ts';
import type { LocalDatabase } from '../../core/storage/types.ts';

export function nodeSqliteDriver(path = ':memory:'): SqlDriver {
  const db = new DatabaseSync(path);
  return {
    exec: (sql) => db.exec(sql),
    run: (sql, params: SqlValue[]) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    all: <T,>(sql: string, params: SqlValue[]) => db.prepare(sql).all(...params) as T[],
  };
}

export function openNodeDatabase(path = ':memory:'): LocalDatabase {
  return createSqlDatabase(nodeSqliteDriver(path));
}
