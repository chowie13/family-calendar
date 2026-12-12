// A LocalDatabase on SQLite. The same SQL runs on phones and tablets (expo-sqlite), on Windows
// and in tests (node:sqlite): each platform only provides a tiny SqlDriver.
//
// Only what a screen needs is loaded: records are indexed by collection and by time range, so the
// calendar can ask for one month without reading every event (the wall tablet has 2 GB of RAM).
import type { AppNotification, HistoryEntry, PersonId, RecordId, SyncRecord } from '../model.ts';
import type { HistoryQuery, LocalDatabase, RecordQuery } from './types.ts';

export type SqlValue = string | number | null;

export interface SqlDriver {
  exec(sql: string): void;
  run(sql: string, params: SqlValue[]): { changes: number };
  all<T>(sql: string, params: SqlValue[]): T[];
}

const SCHEMA_VERSION = '1';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY NOT NULL,
  collection TEXT NOT NULL,
  rev INTEGER NOT NULL,
  deleted INTEGER NOT NULL,
  range_start REAL,
  range_end REAL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS records_collection_range ON records (collection, range_start);
CREATE INDEX IF NOT EXISTS records_rev ON records (rev);
CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY NOT NULL,
  seq INTEGER NOT NULL,
  at REAL NOT NULL,
  actor TEXT,
  item_id TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_seq ON history (seq);
CREATE INDEX IF NOT EXISTS history_item ON history (item_id, seq);
CREATE INDEX IF NOT EXISTS history_at ON history (at);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY NOT NULL,
  seq INTEGER NOT NULL,
  to_person TEXT NOT NULL,
  by_person TEXT,
  at REAL NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_to ON notifications (to_person, seq);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

export function createSqlDatabase(driver: SqlDriver): LocalDatabase {
  driver.exec(SCHEMA);
  driver.run(`INSERT OR IGNORE INTO meta (key, value) VALUES ('schemaVersion', ?)`, [SCHEMA_VERSION]);

  const parse = <T>(rows: { data: string }[]): T[] => rows.map((r) => JSON.parse(r.data) as T);
  let depth = 0;

  const db: LocalDatabase = {
    getRecord(id) {
      return parse<SyncRecord>(driver.all(`SELECT data FROM records WHERE id = ?`, [id]))[0];
    },
    putRecord(r) {
      driver.run(
        `INSERT OR REPLACE INTO records (id, collection, rev, deleted, range_start, range_end, data) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.collection, r.rev, r.deleted ? 1 : 0, r.range?.start ?? null, r.range?.end ?? null, JSON.stringify(r)],
      );
    },
    removeRecord(id) {
      driver.run(`DELETE FROM records WHERE id = ?`, [id]);
    },
    queryRecords(q: RecordQuery) {
      const where: string[] = [];
      const params: SqlValue[] = [];
      if (q.collection !== undefined) (where.push('collection = ?'), params.push(q.collection));
      if (q.changedAfter !== undefined) (where.push('rev > ?'), params.push(q.changedAfter));
      if (!q.includeDeleted) where.push('deleted = 0');
      if (q.unconfirmedOnly) where.push('rev = 0');
      if (q.overlaps) {
        where.push('range_start IS NOT NULL AND range_start < ? AND (range_end > ? OR range_start >= ?)');
        params.push(q.overlaps.to, q.overlaps.from, q.overlaps.from);
      }
      const sql = `SELECT data FROM records${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY rev, id`;
      return parse<SyncRecord>(driver.all(sql, params));
    },

    addHistory(e) {
      driver.run(`INSERT OR REPLACE INTO history (id, seq, at, actor, item_id, data) VALUES (?, ?, ?, ?, ?, ?)`, [
        e.id,
        e.seq,
        e.at,
        e.actor,
        e.itemId,
        JSON.stringify(e),
      ]);
    },
    getHistory(id) {
      return parse<HistoryEntry>(driver.all(`SELECT data FROM history WHERE id = ?`, [id]))[0];
    },
    queryHistory(q: HistoryQuery) {
      const where: string[] = [];
      const params: SqlValue[] = [];
      if (q.itemId !== undefined) (where.push('item_id = ?'), params.push(q.itemId));
      if (q.afterSeq !== undefined) (where.push('seq > ?'), params.push(q.afterSeq));
      let sql = `SELECT data FROM history${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY seq ${q.newestFirst ? 'DESC' : 'ASC'}`;
      if (q.limit !== undefined) (sql += ' LIMIT ?'), params.push(q.limit);
      return parse<HistoryEntry>(driver.all(sql, params));
    },
    removeHistoryBefore(at) {
      return driver.run(`DELETE FROM history WHERE at < ?`, [at]).changes;
    },
    removeHistoryFor(actor: PersonId, itemIds: RecordId[]) {
      let n = driver.run(`DELETE FROM history WHERE actor = ?`, [actor]).changes;
      for (const id of itemIds) n += driver.run(`DELETE FROM history WHERE item_id = ?`, [id]).changes;
      return n;
    },

    addNotification(n: AppNotification) {
      driver.run(`INSERT OR REPLACE INTO notifications (id, seq, to_person, by_person, at, data) VALUES (?, ?, ?, ?, ?, ?)`, [
        n.id,
        n.seq,
        n.to,
        n.by,
        n.at,
        JSON.stringify(n),
      ]);
    },
    queryNotifications(q) {
      const where: string[] = [];
      const params: SqlValue[] = [];
      if (q.to !== undefined) (where.push('to_person = ?'), params.push(q.to));
      if (q.afterSeq !== undefined) (where.push('seq > ?'), params.push(q.afterSeq));
      const sql = `SELECT data FROM notifications${where.length ? ' WHERE ' + where.join(' AND ') : ''} ORDER BY seq`;
      return parse<AppNotification>(driver.all(sql, params));
    },
    removeNotificationsBefore(at) {
      return driver.run(`DELETE FROM notifications WHERE at < ?`, [at]).changes;
    },
    removeNotificationsFor(person) {
      return driver.run(`DELETE FROM notifications WHERE to_person = ? OR by_person = ?`, [person, person]).changes;
    },

    getMeta(key) {
      return driver.all<{ value: string }>(`SELECT value FROM meta WHERE key = ?`, [key])[0]?.value;
    },
    setMeta(key, value) {
      if (value === undefined) driver.run(`DELETE FROM meta WHERE key = ?`, [key]);
      else driver.run(`INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)`, [key, value]);
    },

    transaction<T>(fn: () => T): T {
      // The outer level is a transaction; nested levels are savepoints, so they roll back on their own.
      const name = `sp${depth}`;
      driver.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${name}`);
      depth++;
      try {
        const result = fn();
        depth--;
        driver.exec(depth === 0 ? 'COMMIT' : `RELEASE ${name}`);
        return result;
      } catch (e) {
        depth--;
        driver.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${name}; RELEASE ${name}`);
        throw e;
      }
    },
    clearAll(options) {
      driver.exec(`DELETE FROM records; DELETE FROM history; DELETE FROM notifications;`);
      if (!options?.keepMeta) driver.exec(`DELETE FROM meta;`);
      driver.run(`INSERT OR IGNORE INTO meta (key, value) VALUES ('schemaVersion', ?)`, [SCHEMA_VERSION]);
    },
  };
  return db;
}
