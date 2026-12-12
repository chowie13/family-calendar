// An in-memory LocalDatabase, for tests and the web preview.
import { clone } from '../json.ts';
import type { AppNotification, HistoryEntry, PersonId, RecordId, SyncRecord } from '../model.ts';
import { overlapsRange, type HistoryQuery, type LocalDatabase, type RecordQuery } from './types.ts';

export function createMemoryDatabase(): LocalDatabase {
  let records = new Map<RecordId, SyncRecord>();
  let history = new Map<string, HistoryEntry>();
  let notifications = new Map<string, AppNotification>();
  let meta = new Map<string, string>();

  return {
    getRecord: (id) => clone(records.get(id)),
    putRecord: (r) => void records.set(r.id, clone(r)),
    removeRecord: (id) => void records.delete(id),
    queryRecords(q: RecordQuery) {
      const out: SyncRecord[] = [];
      for (const r of records.values()) {
        if (q.collection !== undefined && r.collection !== q.collection) continue;
        if (q.changedAfter !== undefined && !(r.rev > q.changedAfter)) continue;
        if (!q.includeDeleted && r.deleted) continue;
        if (q.unconfirmedOnly && r.rev !== 0) continue;
        if (q.overlaps && !overlapsRange(r.range, q.overlaps.from, q.overlaps.to)) continue;
        out.push(clone(r));
      }
      return out.sort((a, b) => a.rev - b.rev || (a.id < b.id ? -1 : 1));
    },

    addHistory: (e) => void history.set(e.id, clone(e)),
    getHistory: (id) => clone(history.get(id)),
    queryHistory(q: HistoryQuery) {
      let list = [...history.values()].filter(
        (e) => (q.itemId === undefined || e.itemId === q.itemId) && (q.afterSeq === undefined || e.seq > q.afterSeq),
      );
      list.sort((a, b) => a.seq - b.seq);
      if (q.newestFirst) list.reverse();
      if (q.limit !== undefined) list = list.slice(0, q.limit);
      return list.map(clone);
    },
    removeHistoryBefore(at) {
      let n = 0;
      for (const [id, e] of history) if (e.at < at) (history.delete(id), n++);
      return n;
    },
    removeHistoryFor(actor: PersonId, itemIds: RecordId[]) {
      const items = new Set(itemIds);
      let n = 0;
      for (const [id, e] of history) if (e.actor === actor || items.has(e.itemId)) (history.delete(id), n++);
      return n;
    },

    addNotification: (n) => void notifications.set(n.id, clone(n)),
    queryNotifications(q) {
      return [...notifications.values()]
        .filter((n) => (q.to === undefined || n.to === q.to) && (q.afterSeq === undefined || n.seq > q.afterSeq))
        .sort((a, b) => a.seq - b.seq)
        .map(clone);
    },
    removeNotificationsBefore(at) {
      let n = 0;
      for (const [id, x] of notifications) if (x.at < at) (notifications.delete(id), n++);
      return n;
    },
    removeNotificationsFor(person) {
      let n = 0;
      for (const [id, x] of notifications) if (x.to === person || x.by === person) (notifications.delete(id), n++);
      return n;
    },

    getMeta: (k) => meta.get(k),
    setMeta: (k, v) => void (v === undefined ? meta.delete(k) : meta.set(k, v)),

    transaction<T>(fn: () => T): T {
      // Every level keeps a copy to roll back to, so nested transactions work like savepoints.
      const saved = [new Map(records), new Map(history), new Map(notifications), new Map(meta)] as const;
      try {
        return fn();
      } catch (e) {
        [records, history, notifications, meta] = saved;
        throw e;
      }
    },
    clearAll(options) {
      records.clear();
      history.clear();
      notifications.clear();
      if (!options?.keepMeta) meta.clear();
    },
  };
}
