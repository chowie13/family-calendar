// A device's own copy of the family's data (every device that isn't the hub).
// Changes are saved on the device at once and queued; each sync sends the queue to the hub and
// takes back what changed, so the app works with no connection at all (docs/decisions/sync.md).
import type { CollectionRegistry } from './collections.ts';
import { builtInCollections, rangeFor } from './collections.ts';
import type { ChangeSet } from './hub.ts';
import { pruneHistory } from './history.ts';
import { clone } from './json.ts';
import type { Op, OpResult, RecordId, SyncRecord, SyncRequest, SyncResponse } from './model.ts';
import { C } from './model.ts';
import type { Clock, Random } from './platform.ts';
import type { LocalDatabase } from './storage/types.ts';
import { hiddenRecordId } from './visibility.ts';

/** What the action API and screens need from either the hub or a replica. */
export interface Engine {
  readonly db: LocalDatabase;
  readonly deviceId: string;
  readonly clock: Clock;
  readonly random: Random;
  readonly registry: CollectionRegistry;
  /** Applies (hub) or queues (replica) an op. Returns the hub's result, or null while it waits to sync. */
  enqueue(op: Op): OpResult | null;
  onChange(listener: (c: ChangeSet) => void): () => void;
}

export interface ReplicaOptions {
  db: LocalDatabase;
  clock: Clock;
  random: Random;
  deviceId: string;
  collections?: CollectionRegistry;
}

const OUTBOX_KEY = 'replica.outbox';
const CURSOR_KEY = 'replica.cursor';

export class Replica implements Engine {
  readonly db: LocalDatabase;
  readonly clock: Clock;
  readonly random: Random;
  readonly deviceId: string;
  readonly registry: CollectionRegistry;
  private listeners = new Set<(c: ChangeSet) => void>();
  private inFlight = 0;
  /** Results of the last sync, e.g. to tell someone their change was refused. */
  lastResults: OpResult[] = [];

  constructor(opts: ReplicaOptions) {
    this.db = opts.db;
    this.clock = opts.clock;
    this.random = opts.random;
    this.deviceId = opts.deviceId;
    this.registry = { ...builtInCollections, ...opts.collections };
  }

  onChange(listener: (c: ChangeSet) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  private emit(collections: Iterable<string>) {
    const set = { collections: [...new Set(collections)] };
    if (set.collections.length) for (const l of this.listeners) l(set);
  }

  get cursor(): number {
    return Number(this.db.getMeta(CURSOR_KEY) ?? '0');
  }

  outbox(): Op[] {
    return JSON.parse(this.db.getMeta(OUTBOX_KEY) ?? '[]') as Op[];
  }

  private saveOutbox(ops: Op[]) {
    this.db.setMeta(OUTBOX_KEY, JSON.stringify(ops));
  }

  enqueue(op: Op): null {
    this.db.transaction(() => {
      const ops = this.outbox();
      if (!coalesce(ops, op, this.inFlight)) ops.push(op);
      this.saveOutbox(ops);
      this.applyOptimistic(op);
    });
    this.emit(collectionsOf(this.db, op));
    return null;
  }

  /** Starts a sync round: everything queued so far goes to the hub. */
  startSync(): SyncRequest {
    const ops = this.outbox();
    this.inFlight = ops.length;
    return { cursor: this.cursor, ops };
  }

  /** The round failed (e.g. lost connection): the queue is kept and sent again next time. */
  failSync() {
    this.inFlight = 0;
  }

  /** Takes in the hub's answer. */
  finishSync(res: SyncResponse) {
    const changed = new Set<string>();
    this.db.transaction(() => {
      const all = this.outbox();
      const acked = all.slice(0, this.inFlight);
      const pending = all.slice(this.inFlight);
      this.inFlight = 0;

      if (res.reset) {
        // Start over (first sync, or this device's mode or owner changed): only what the hub sends stays.
        for (const r of this.db.queryRecords({ includeDeleted: true })) changed.add(r.collection);
        this.db.clearAll({ keepMeta: true });
      }
      for (const id of res.gone) {
        const r = this.db.getRecord(id);
        if (r) (changed.add(r.collection), this.db.removeRecord(id));
      }
      for (const r of res.records) {
        this.db.putRecord(r);
        changed.add(r.collection);
      }
      for (const e of res.history) this.db.addHistory(e);
      for (const n of res.notifications) this.db.addNotification(n);
      for (const r of res.records) if (r.collection === C.people && r.deleted?.purged) this.erasePerson(r.id);

      rebase(pending, acked, res.results, this.db);
      for (const op of pending) {
        this.applyOptimistic(op);
        for (const c of collectionsOf(this.db, op)) changed.add(c);
      }
      this.saveOutbox(pending);
      this.db.setMeta(CURSOR_KEY, String(res.cursor));
      pruneHistory(this.db, this.clock.now());
    });
    this.lastResults = res.results;
    this.emit(changed);
  }

  /** A removed device erases its copy of the family's data (Greg, 2026-12-02). */
  eraseAll() {
    this.db.clearAll();
    this.emit(Object.values(C));
  }

  /** Mirrors the hub's permanent delete of a person on this device. */
  private erasePerson(personId: string) {
    const items: RecordId[] = [personId];
    for (const r of this.db.queryRecords({ includeDeleted: true })) {
      if (r.visibility.kind === 'private' && r.visibility.ownerId === personId) {
        items.push(r.id);
        this.db.removeRecord(r.id);
      }
    }
    this.db.removeHistoryFor(personId, items);
    this.db.removeNotificationsFor(personId);
  }

  /** Shows a queued change on this device straight away. Only simple changes are shown early; the rest wait for the hub. */
  private applyOptimistic(op: Op) {
    const now = op.at;
    const put = (r: SyncRecord) => {
      r.range = r.deleted ? null : rangeFor(this.registry, r.collection, r.fields);
      this.db.putRecord(r);
    };
    switch (op.kind) {
      case 'create': {
        if (this.db.getRecord(op.id)) return;
        put({
          id: op.id,
          collection: op.collection,
          fields: clone(op.fields),
          fieldRevs: {},
          rev: 0,
          visRev: 0,
          visibility: op.visibility,
          createdAt: now,
          createdBy: op.actor,
          createdOn: this.deviceId,
          deleted: null,
          conflict: null,
          range: null,
        });
        return;
      }
      case 'update': {
        const r = this.db.getRecord(op.id);
        if (!r || r.deleted) return;
        for (const [f, ch] of Object.entries(op.changes)) {
          r.fields[f] = ch.mode === 'tick' ? true : ch.mode === 'untick' ? false : clone(ch.value);
        }
        put(r);
        return;
      }
      case 'delete': {
        const r = this.db.getRecord(op.id);
        if (!r || r.deleted) return;
        r.deleted = { at: now, by: op.actor, device: this.deviceId, quiet: false };
        put(r);
        return;
      }
      case 'hide':
      case 'unhide': {
        if (!op.actor) return;
        const id = hiddenRecordId(op.actor, op.id);
        const existing = this.db.getRecord(id);
        put({
          id,
          collection: C.hidden,
          fields: op.kind === 'hide' ? { itemId: op.id } : {},
          fieldRevs: existing?.fieldRevs ?? {},
          rev: existing?.rev ?? 0,
          visRev: existing?.visRev ?? 0,
          visibility: { kind: 'private', ownerId: op.actor },
          createdAt: existing?.createdAt ?? now,
          createdBy: op.actor,
          createdOn: this.deviceId,
          deleted: op.kind === 'hide' ? null : { at: now, by: op.actor, device: this.deviceId, quiet: true },
          conflict: null,
          range: null,
        });
        return;
      }
      default:
        return;
    }
  }
}

function collectionsOf(db: LocalDatabase, op: Op): string[] {
  if (op.kind === 'create') return [op.collection];
  if (op.kind === 'hide' || op.kind === 'unhide') return [C.hidden];
  if (op.kind === 'update' || op.kind === 'delete') {
    const r = db.getRecord(op.id);
    return r ? [r.collection] : [];
  }
  return [];
}

/**
 * Folds a new change into the last queued change of the same item, when it's still waiting and
 * nothing else touched that item after it. Two quick edits of one item offline then reach the
 * hub as one change, based on what the hub last sent (Claude's choice: History shows the combined change).
 */
function coalesce(ops: Op[], op: Op, inFlight: number): boolean {
  if (op.kind !== 'update') return false;
  for (let i = ops.length - 1; i >= inFlight; i--) {
    const prev = ops[i];
    const touches = 'id' in prev && prev.id === op.id;
    if (!touches) continue;
    if (prev.actor !== op.actor) return false;
    if (prev.kind === 'create') {
      for (const [f, ch] of Object.entries(op.changes)) {
        prev.fields[f] = ch.mode === 'tick' ? true : ch.mode === 'untick' ? false : clone(ch.value);
      }
      return true;
    }
    if (prev.kind === 'update') {
      for (const [f, ch] of Object.entries(op.changes)) {
        const earlier = prev.changes[f];
        prev.changes[f] = earlier ? { ...ch, base: earlier.base } : ch;
      }
      prev.at = op.at;
      return true;
    }
    return false;
  }
  return false;
}

/**
 * Changes queued while a sync was on its way were based on what the device saw before. Where they
 * build on this device's own changes the hub just accepted, move their base forward, so a device
 * never clashes with itself.
 */
function rebase(pending: Op[], acked: Op[], results: OpResult[], db: LocalDatabase) {
  // For each item: the revision of our accepted change, and which details it set ('all' for a create).
  const accepted = new Map<RecordId, { rev: number; fields: Set<string> | 'all' }>();
  for (const op of acked) {
    if (op.kind !== 'create' && op.kind !== 'update') continue;
    const res = results.find((r) => r.opId === op.opId);
    if (!res) continue;
    const rev = res.status === 'ok' ? res.rev : res.status === 'duplicate' ? (db.getRecord(op.id)?.rev ?? 0) : null;
    if (rev === null) continue;
    const prev = accepted.get(op.id);
    const fields = op.kind === 'create' ? 'all' : new Set(Object.keys(op.changes));
    const merged = prev?.fields === 'all' || fields === 'all' ? 'all' : new Set([...(prev?.fields ?? []), ...fields]);
    accepted.set(op.id, { rev: Math.max(rev, prev?.rev ?? 0), fields: merged });
  }
  for (const op of pending) {
    if (op.kind !== 'update' && op.kind !== 'delete') continue;
    const acc = accepted.get(op.id);
    if (!acc) continue;
    if (op.kind === 'delete') {
      op.base = Math.max(op.base, acc.rev);
      continue;
    }
    for (const [f, ch] of Object.entries(op.changes)) {
      if (acc.fields === 'all' || acc.fields.has(f)) ch.base = Math.max(ch.base, acc.rev);
    }
  }
}
