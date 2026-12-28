// The hub: the sync device's side of syncing (hub and spoke). Every device sends its changes here;
// the hub applies Greg's rules in one order, numbers each change, keeps the history log, and sends
// each device what it may see. A paid server later runs this same code as a hub reachable from anywhere.
//
// Rules (docs/decisions/sync.md, Greg 2026-12-11/12):
// - Different details changed while apart combine.
// - The same detail changed two ways splits the item in two, flagged for a parent to merge or keep separate.
// - Ticking off never clashes. Adding different items never clashes.
// - Delete for everyone beats an edit made while apart; the editor is notified and can restore their version.
// - Items deleted within 10 minutes of being created go quietly (no notifications).
import type { CollectionRegistry } from './collections.ts';
import { builtInCollections, labelFor, rangeFor, rulesFor } from './collections.ts';
import { pruneHistory } from './history.ts';
import { clone, deepEqual, type Json, type JsonObject } from './json.ts';
import type {
  AppNotification,
  DeviceFields,
  DeviceId,
  DeviceMode,
  DeviceView,
  FamilyFields,
  FieldDiff,
  HistoryEntry,
  JoinRequestFields,
  Op,
  OpBody,
  OpResult,
  PersonFields,
  PersonId,
  PinFields,
  RecordId,
  SyncRecord,
  SyncRequest,
  SyncResponse,
  Visibility,
} from './model.ts';
import { C, DEFAULT_HISTORY_RETENTION, FAMILY, FAMILY_RECORD_ID, QUIET_DELETE_MS } from './model.ts';
import { newId, type Clock, type Random } from './platform.ts';
import * as rights from './rights.ts';
import type { Actor, Check } from './rights.ts';
import type { LocalDatabase } from './storage/types.ts';
import { changeField } from '../lib/calendarItems.ts';
import { deviceCanReceive, hiddenRecordId, personCanSee, viewOf } from './visibility.ts';

export class HubError extends Error {
  readonly code: 'unknown-device' | 'revoked' | 'not-hub';
  constructor(code: 'unknown-device' | 'revoked' | 'not-hub') {
    super(code);
    this.code = code;
  }
}

export interface ChangeSet {
  collections: string[];
}

export interface HubOptions {
  db: LocalDatabase;
  clock: Clock;
  random: Random;
  /** This device's id. The hub's own screens submit ops as this device. */
  deviceId: DeviceId;
  collections?: CollectionRegistry;
}

class Rejected extends Error {}
function must(check: Check): void {
  if (!check.ok) throw new Rejected(check.reason);
}

const SEQ_KEY = 'hub.seq';
const NEVER_SPLIT = new Set<string>([C.people, C.family, C.pins]);
const devSeqKey = (d: DeviceId) => `hub.devseq.${d}`;

export class Hub {
  readonly db: LocalDatabase;
  readonly clock: Clock;
  readonly random: Random;
  readonly deviceId: DeviceId;
  readonly registry: CollectionRegistry;
  private listeners = new Set<(c: ChangeSet) => void>();
  private changed = new Set<string>();

  constructor(opts: HubOptions) {
    this.db = opts.db;
    this.clock = opts.clock;
    this.random = opts.random;
    this.deviceId = opts.deviceId;
    this.registry = { ...builtInCollections, ...opts.collections };
  }

  /** Called after every change (e.g. to update screens and tell connected devices to sync). */
  onChange(listener: (c: ChangeSet) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  currentSeq(): number {
    return Number(this.db.getMeta(SEQ_KEY) ?? '0');
  }

  private nextSeq(): number {
    const n = this.currentSeq() + 1;
    this.db.setMeta(SEQ_KEY, String(n));
    return n;
  }

  /** Whether this device still holds the sync role. */
  isActiveHub(): boolean {
    const fam = this.db.getRecord(FAMILY_RECORD_ID);
    return (fam?.fields as unknown as FamilyFields | undefined)?.syncDeviceId === this.deviceId;
  }

  // ---------------------------------------------------------------------------------------------
  // Syncing

  /** One sync round with a device: apply its changes, then send what changed since its cursor. */
  handleSync(deviceId: DeviceId, req: SyncRequest): SyncResponse {
    if (!this.isActiveHub()) throw new HubError('not-hub');
    const device = this.db.getRecord(deviceId);
    if (!device || device.collection !== C.devices || device.deleted) throw new HubError('unknown-device');
    if ((device.fields as unknown as DeviceFields).removedAt) throw new HubError('revoked');

    const response = this.db.transaction(() => {
      const results = this.applyOps(deviceId, req.ops);
      const touched = new Set<RecordId>();
      for (const op of req.ops) for (const id of touchedIds(op)) touched.add(id);
      for (const r of results) if (r.status === 'split') touched.add(r.copyId);
      pruneHistory(this.db, this.clock.now());
      return this.feed(deviceId, req.cursor, touched, results);
    });
    this.flush();
    return response;
  }

  /** The hub's own screens act through here, like any other device. */
  submit(ops: Op[]): OpResult[] {
    const results = this.db.transaction(() => this.applyOps(this.deviceId, ops));
    this.flush();
    return results;
  }

  /** The Engine interface: the hub's own actions apply straight away. */
  enqueue(op: Op): OpResult {
    return this.submit([op])[0];
  }

  private flush() {
    if (this.changed.size === 0) return;
    const set = { collections: [...this.changed] };
    this.changed.clear();
    for (const l of this.listeners) l(set);
  }

  private applyOps(deviceId: DeviceId, ops: Op[]): OpResult[] {
    const results: OpResult[] = [];
    let lastSeq = Number(this.db.getMeta(devSeqKey(deviceId)) ?? '0');
    for (const op of ops) {
      if (op.seq <= lastSeq) {
        results.push({ opId: op.opId, status: 'duplicate' });
        continue;
      }
      lastSeq = op.seq;
      this.db.setMeta(devSeqKey(deviceId), String(lastSeq));
      const view = viewOf(this.db, deviceId);
      if (!view) {
        results.push({ opId: op.opId, status: 'rejected', reason: 'unknown-device' });
        continue;
      }
      // Each op is all-or-nothing: a rejected op leaves nothing behind except what rejecting records
      // (e.g. a lost edit's history entry), which is written after the rollback point.
      let deferred: (() => void) | null = null;
      try {
        const result = this.db.transaction(() => this.applyOp(deviceId, view, op, (fn) => (deferred = fn)));
        results.push(result);
      } catch (e) {
        if (!(e instanceof Rejected)) throw e;
        results.push({ opId: op.opId, status: 'rejected', reason: e.message });
      }
      if (deferred) (deferred as () => void)();
    }
    return results;
  }

  private resolveActor(view: DeviceView, personId: PersonId | null): Actor {
    let actor: Actor = { personId: null, role: null };
    if (personId !== null) {
      const p = this.db.getRecord(personId);
      if (!p || p.collection !== C.people || p.deleted) throw new Rejected('unknown-person');
      const f = p.fields as unknown as PersonFields;
      if (f.archivedAt) throw new Rejected('person-archived');
      actor = { personId, role: f.role };
    }
    must(rights.checkActorOnDevice(view, actor));
    return actor;
  }

  private applyOp(deviceId: DeviceId, view: DeviceView, op: Op, defer: (fn: () => void) => void): OpResult {
    const actor = this.resolveActor(view, op.actor);
    const ctx: OpContext = { deviceId, actor, op, defer };
    switch (op.kind) {
      case 'create':
        return this.opCreate(ctx, op);
      case 'update':
        return this.opUpdate(ctx, op);
      case 'delete':
        return this.opDelete(ctx, op.id, op.base);
      case 'hide':
        return this.opHide(ctx, op.id, true);
      case 'unhide':
        return this.opHide(ctx, op.id, false);
      case 'merge':
        return this.opMerge(ctx, op);
      case 'keepSeparate':
        return this.opKeepSeparate(ctx, op.groupId);
      case 'undo':
        return this.opUndo(ctx, op.entryId);
      case 'purgePerson':
        return this.opPurgePerson(ctx, op.personId);
      case 'approveJoin':
        return this.opApproveJoin(ctx, op);
      case 'denyJoin':
        return this.opDenyJoin(ctx, op.requestId);
      case 'removeDevice':
        return this.opRemoveDevice(ctx, op.deviceId);
      case 'setDeviceMode':
        return this.opSetDeviceMode(ctx, op.deviceId, op.mode, op.ownerId);
      case 'setSyncDevice':
        return this.opSetSyncDevice(ctx, op.deviceId);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Records and history helpers

  private get(id: RecordId): SyncRecord | undefined {
    return this.db.getRecord(id);
  }

  /** @internal */
  put(rec: SyncRecord) {
    rec.range = rec.deleted ? null : rangeFor(this.registry, rec.collection, rec.fields);
    this.db.putRecord(rec);
    this.changed.add(rec.collection);
  }

  /** @internal */
  makeRecord(
    id: RecordId,
    collection: string,
    fields: JsonObject,
    visibility: Visibility,
    ctx: { at: number; by: PersonId | null; device: DeviceId },
  ): SyncRecord {
    const rev = this.nextSeq();
    const fieldRevs: Record<string, number> = {};
    for (const k of Object.keys(fields)) fieldRevs[k] = rev;
    return {
      id,
      collection,
      fields: clone(fields),
      fieldRevs,
      rev,
      visRev: rev,
      visibility,
      createdAt: ctx.at,
      createdBy: ctx.by,
      createdOn: ctx.device,
      deleted: null,
      conflict: null,
      range: null,
    };
  }

  /** Sets fields on a record with a new revision. Returns the diffs. */
  private setFields(rec: SyncRecord, values: JsonObject): { rev: number; diffs: FieldDiff[] } {
    const rev = this.nextSeq();
    const diffs: FieldDiff[] = [];
    for (const [k, v] of Object.entries(values)) {
      diffs.push({ field: k, old: rec.fields[k] ?? null, new: v });
      rec.fields[k] = clone(v);
      rec.fieldRevs[k] = rev;
    }
    rec.rev = rev;
    this.put(rec);
    return { rev, diffs };
  }

  /** @internal */
  log(ctx: OpContext | SystemCtx, rec: SyncRecord, e: Partial<HistoryEntry> & Pick<HistoryEntry, 'action'>): HistoryEntry {
    const redact = rulesFor(this.registry, rec.collection).redactHistory;
    const entry: HistoryEntry = {
      id: newId(this.random, 'h_'),
      seq: this.nextSeq(),
      at: 'op' in ctx ? ctx.op.at : ctx.at,
      actor: 'op' in ctx ? ctx.actor.personId : ctx.actor,
      device: ctx.deviceId,
      itemId: rec.id,
      collection: rec.collection,
      visibility: rec.visibility,
      changes: [],
      ...e,
    };
    if (redact) {
      entry.changes = entry.changes.map((c) => ({ field: c.field, old: null, new: null }));
      delete entry.snapshot;
    }
    this.db.addHistory(entry);
    return entry;
  }

  private notify(n: Omit<AppNotification, 'id' | 'seq'>) {
    this.db.addNotification({ ...n, id: newId(this.random, 'n_'), seq: this.nextSeq() });
  }

  /**
   * When a child ticks a task assigned to someone else, that person is notified (Greg, 2026-12-28).
   * The same goes for someone at the wall without a PIN, and for ticking it back off (Claude's choice).
   */
  private notifyTicks(ctx: OpContext, rec: SyncRecord, diffs: FieldDiff[]) {
    const by = ctx.actor.personId;
    if (rec.collection !== C.events || rec.fields.kind !== 'task' || ctx.actor.role === 'parent') return;
    for (const d of diffs) {
      const m = /^done(?:@(\d{4}-\d{2}-\d{2}))?$/.exec(d.field);
      if (!m || (d.new === true) === (d.old === true)) continue;
      // One repeat can have its own title and people ("this one only").
      const own = m[1] ? (rec.fields[changeField(m[1])] as JsonObject | undefined) : undefined;
      const fields: JsonObject = { ...rec.fields, ...own };
      const assigned = Array.isArray(fields.memberIds) ? fields.memberIds : [];
      if (by !== null && assigned.includes(by)) continue; // it's their task too
      for (const to of this.peopleWhoSee(rec.visibility)) {
        if (!assigned.includes(to)) continue;
        this.notify({
          to,
          at: ctx.op.at,
          kind: d.new === true ? 'yourTaskTicked' : 'yourTaskUnticked',
          itemId: rec.id,
          collection: rec.collection,
          by,
          label: labelFor(this.registry, rec.collection, fields),
          ...(m[1] ? { occurrence: m[1] } : {}),
        });
      }
    }
  }

  /** People who can see something with this visibility (not archived or permanently deleted). */
  private peopleWhoSee(visibility: Visibility): PersonId[] {
    return this.db
      .queryRecords({ collection: C.people })
      .filter((p) => !(p.fields as unknown as PersonFields).archivedAt && personCanSee(p.id, visibility))
      .map((p) => p.id);
  }

  // ---------------------------------------------------------------------------------------------
  // Create, update, delete, hide

  private opCreate(ctx: OpContext, op: Extract<OpBody, { kind: 'create' }>): OpResult {
    if (this.get(op.id)) throw new Rejected('id-exists');
    must(rights.canCreate(this.registry, ctx.actor, op.collection, op.visibility));
    if (op.collection === C.people) {
      must(rights.validatePerson(op.fields, this.db.queryRecords({ collection: C.people }), op.id));
    }
    if (op.collection === C.pins && op.fields.personId !== ctx.actor.personId) {
      // A parent may set the first PIN for another parent who has none yet; after that, only
      // its owner changes it (Claude's choice).
      const target = this.get(String(op.fields.personId));
      const hasPin = this.get(pinRecordId(String(op.fields.personId)));
      if (!target || target.deleted || target.fields.role !== 'parent' || (hasPin && !hasPin.deleted)) throw new Rejected('own-pin-only');
    }
    const visibility: Visibility = op.collection === C.pins ? { kind: 'system', audience: 'stationary' } : op.visibility;
    const rec = this.makeRecord(op.id, op.collection, op.fields, visibility, { at: ctx.op.at, by: ctx.actor.personId, device: ctx.deviceId });
    this.put(rec);
    this.log(ctx, rec, {
      action: 'create',
      changes: Object.entries(op.fields).map(([field, v]) => ({ field, old: null, new: v })),
    });
    return { opId: ctx.op.opId, status: 'ok', rev: rec.rev };
  }

  private opUpdate(ctx: OpContext, op: Extract<OpBody, { kind: 'update' }>): OpResult {
    const rec = this.get(op.id);
    if (!rec) throw new Rejected('not-found');
    if (rec.deleted) {
      if (rec.deleted.purged) throw new Rejected('deleted');
      // Delete for everyone wins over an edit made while apart. Keep the editor's version in
      // history so they can restore it, and tell them (unless it was a quiet delete).
      const deletion = this.db.queryHistory({ itemId: rec.id, newestFirst: true }).find((e) => e.action === 'delete');
      const snapshot = clone(deletion?.snapshot ?? {});
      for (const [k, ch] of Object.entries(op.changes)) snapshot[k] = changeValue(ch, snapshot[k]);
      const quiet = rec.deleted.quiet;
      ctx.defer(() => this.recordLostEdit(ctx, rec, snapshot, quiet, op.changes));
      throw new Rejected('deleted');
    }
    const fieldNames = Object.keys(op.changes);
    must(
      rights.isTickOnly(op.changes)
        ? rights.canTick(this.registry, ctx.actor, rec)
        : rights.canEdit(this.registry, ctx.actor, rec, fieldNames),
    );

    const apply: JsonObject = {};
    const clash: JsonObject = {};
    for (const [field, ch] of Object.entries(op.changes)) {
      const current = rec.fields[field];
      const changedSince = (rec.fieldRevs[field] ?? 0) > ch.base;
      const mode = ch.mode ?? 'set';
      if (mode === 'tick') {
        if (current !== true) apply[field] = true; // ticked on two phones: just ticked
      } else if (mode === 'untick') {
        // Someone else ticked it meanwhile: it stays ticked (Claude's choice, sync.md).
        if (current === true && changedSince) continue;
        if (current !== false) apply[field] = false;
      } else if (deepEqual(current, ch.value)) {
        // Same change made both ways: nothing to do, no clash.
      } else if (!changedSince) {
        apply[field] = ch.value;
      } else {
        clash[field] = ch.value;
      }
    }

    if (NEVER_SPLIT.has(rec.collection)) {
      // A person, the family settings or a PIN is one thing: it isn't split in two.
      // The change that reaches the sync device last wins (Claude's choice).
      Object.assign(apply, clash);
      for (const k of Object.keys(clash)) delete clash[k];
    }
    if (rec.collection === C.people) {
      const next = { ...rec.fields, ...apply };
      must(rights.validatePerson(next, this.db.queryRecords({ collection: C.people }), rec.id));
      this.keepAParent(rec, next);
    }
    if (rec.collection === C.family) {
      const r = apply.historyRetention;
      if (r !== undefined && r !== '3m' && r !== '1y' && r !== 'forever') throw new Rejected('bad-retention');
      if ('syncDeviceId' in apply || 'familyId' in apply) throw new Rejected('use-setSyncDevice');
    }

    let rev = rec.rev;
    if (Object.keys(apply).length > 0) {
      const res = this.setFields(rec, apply);
      rev = res.rev;
      this.log(ctx, rec, { action: 'update', changes: res.diffs });
      this.notifyTicks(ctx, rec, res.diffs);
    }
    if (Object.keys(clash).length === 0) return { opId: ctx.op.opId, status: 'ok', rev };

    // The same detail was changed two ways: split the item in two so both versions show.
    const groupId = rec.conflict?.groupId ?? newId(this.random, 'g_');
    const clashFields = Object.keys(clash);
    const copyId = newId(this.random, 'r_');
    const copy = this.makeRecord(copyId, rec.collection, { ...rec.fields, ...clash }, rec.visibility, {
      at: rec.createdAt,
      by: rec.createdBy,
      device: rec.createdOn,
    });
    copy.conflict = { groupId, fields: clashFields };
    rec.conflict = { groupId, fields: [...new Set([...(rec.conflict?.fields ?? []), ...clashFields])] };
    rec.rev = this.nextSeq();
    this.put(rec);
    this.put(copy);
    this.log(ctx, rec, {
      action: 'split',
      changes: clashFields.map((f) => ({ field: f, old: rec.fields[f] ?? null, new: clash[f] })),
      relatedIds: [copyId],
    });
    return { opId: ctx.op.opId, status: 'split', rev: copy.rev, copyId };
  }

  /** The family always keeps at least one active parent, or nobody could approve or manage anything (Claude's choice). */
  private keepAParent(rec: SyncRecord, next: JsonObject) {
    const wasActiveParent = rec.fields.role === 'parent' && !rec.fields.archivedAt;
    const staysActiveParent = next.role === 'parent' && !next.archivedAt;
    if (!wasActiveParent || staysActiveParent) return;
    const others = this.db
      .queryRecords({ collection: C.people })
      .filter((p) => p.id !== rec.id && p.fields.role === 'parent' && !p.fields.archivedAt);
    if (others.length === 0) throw new Rejected('last-parent');
  }

  private recordLostEdit(ctx: OpContext, rec: SyncRecord, snapshot: JsonObject, quiet: boolean, changes: Record<string, { value: Json }>) {
    const entry = this.log(ctx, rec, {
      action: 'editLost',
      snapshot,
      changes: Object.entries(changes).map(([field, ch]) => ({ field, old: null, new: ch.value })),
    });
    if (!quiet && ctx.actor.personId) {
      this.notify({
        to: ctx.actor.personId,
        at: ctx.op.at,
        kind: 'yourEditLost',
        itemId: rec.id,
        collection: rec.collection,
        by: rec.deleted?.by ?? null,
        label: labelFor(this.registry, rec.collection, snapshot),
        historyEntryId: entry.id,
      });
    }
  }

  /** Delete for everyone. */
  private opDelete(ctx: OpContext | SystemCtx, id: RecordId, base: number, opts: { quiet?: boolean; check?: boolean } = {}): OpResult {
    const rec = this.get(id);
    const opId = 'op' in ctx ? ctx.op.opId : '';
    const at = 'op' in ctx ? ctx.op.at : ctx.at;
    const actorId = 'op' in ctx ? ctx.actor.personId : ctx.actor;
    if (!rec) throw new Rejected('not-found');
    if (rec.deleted) return { opId, status: 'ok', rev: rec.rev };
    if ('op' in ctx && opts.check !== false) must(rights.canDeleteForEveryone(this.registry, ctx.actor, rec));

    const quiet = opts.quiet ?? at - rec.createdAt < QUIET_DELETE_MS;
    const snapshot = clone(rec.fields);
    const label = labelFor(this.registry, rec.collection, snapshot);

    // Edits by others since this device last saw the item were made "while apart": the delete wins,
    // and each editor gets their version kept in history and a notification.
    const lostBy = new Map<string, HistoryEntry>();
    for (const e of this.db.queryHistory({ itemId: id, afterSeq: base })) {
      if ((e.action === 'update' || e.action === 'split') && e.device !== ctx.deviceId && e.actor !== actorId) {
        lostBy.set(`${e.actor}|${e.device}`, e);
      }
    }

    const groupId = rec.conflict?.groupId;
    rec.fields = {};
    rec.fieldRevs = {};
    rec.deleted = { at, by: actorId, device: ctx.deviceId, quiet };
    rec.conflict = null;
    rec.rev = this.nextSeq();
    this.put(rec);
    this.log(ctx, rec, { action: 'delete', snapshot });

    const editors = new Set<PersonId>();
    for (const e of lostBy.values()) {
      const entry = this.log({ deviceId: e.device, actor: e.actor, at }, rec, {
        action: 'editLost',
        snapshot,
        changes: e.changes,
      });
      if (!quiet && e.actor) {
        editors.add(e.actor);
        this.notify({ to: e.actor, at, kind: 'yourEditLost', itemId: id, collection: rec.collection, by: actorId, label, historyEntryId: entry.id });
      }
    }
    if (!quiet) {
      for (const person of this.peopleWhoSee(rec.visibility)) {
        if (person === actorId || editors.has(person)) continue;
        this.notify({ to: person, at, kind: 'deletedForEveryone', itemId: id, collection: rec.collection, by: actorId, label });
      }
    }
    if (groupId) this.settleGroup(groupId);
    return { opId, status: 'ok', rev: rec.rev };
  }

  private opHide(ctx: OpContext, itemId: RecordId, hide: boolean): OpResult {
    const item = this.get(itemId);
    if (!item || item.deleted) throw new Rejected('not-found');
    must(rights.canHide(ctx.actor, item));
    const personId = ctx.actor.personId as PersonId;
    const id = hiddenRecordId(personId, itemId);
    const existing = this.get(id);
    const isHidden = !!existing && !existing.deleted;
    if (isHidden === hide) return { opId: ctx.op.opId, status: 'ok', rev: existing?.rev ?? 0 };
    const visibility: Visibility = { kind: 'private', ownerId: personId };
    let rec: SyncRecord;
    if (hide) {
      rec = this.makeRecord(id, C.hidden, { itemId }, visibility, { at: ctx.op.at, by: personId, device: ctx.deviceId });
    } else {
      rec = existing as SyncRecord;
      rec.fields = {};
      rec.fieldRevs = {};
      rec.deleted = { at: ctx.op.at, by: personId, device: ctx.deviceId, quiet: true };
      rec.rev = this.nextSeq();
    }
    this.put(rec);
    // Logged privately: only the person who hid it sees this entry.
    this.log(ctx, { ...item, visibility }, { action: hide ? 'hide' : 'unhide' });
    return { opId: ctx.op.opId, status: 'ok', rev: rec.rev };
  }

  // ---------------------------------------------------------------------------------------------
  // Split items: merge or keep separate (parents)

  private groupMembers(groupId: string): SyncRecord[] {
    return this.db.queryRecords({}).filter((r) => r.conflict?.groupId === groupId);
  }

  /** Clears the split flag once only one version is left. */
  private settleGroup(groupId: string) {
    const members = this.groupMembers(groupId);
    if (members.length === 1) {
      members[0].conflict = null;
      members[0].rev = this.nextSeq();
      this.put(members[0]);
    }
  }

  private opMerge(ctx: OpContext, op: Extract<OpBody, { kind: 'merge' }>): OpResult {
    const keep = this.get(op.keepId);
    if (!keep || keep.deleted || !keep.conflict) throw new Rejected('not-split');
    must(rights.canResolveSplit(ctx.actor, keep));
    const groupId = keep.conflict.groupId;
    const others = op.otherIds.map((id) => this.get(id));
    if (others.length === 0 || others.some((o) => !o || o.deleted || o.conflict?.groupId !== groupId)) {
      throw new Rejected('not-same-split');
    }
    const changes: JsonObject = {};
    for (const [k, v] of Object.entries(op.fields)) if (!deepEqual(keep.fields[k], v)) changes[k] = v;
    const { diffs } = Object.keys(changes).length ? this.setFields(keep, changes) : { diffs: [] };
    for (const other of others as SyncRecord[]) {
      const snapshot = clone(other.fields);
      other.fields = {};
      other.fieldRevs = {};
      other.deleted = { at: ctx.op.at, by: ctx.actor.personId, device: ctx.deviceId, quiet: true };
      other.conflict = null;
      other.rev = this.nextSeq();
      this.put(other);
      this.log(ctx, other, { action: 'merge', snapshot, relatedIds: [keep.id] });
    }
    const rest = this.groupMembers(groupId).filter((r) => r.id !== keep.id);
    if (rest.length === 0) keep.conflict = null;
    keep.rev = this.nextSeq();
    this.put(keep);
    this.log(ctx, keep, { action: 'merge', changes: diffs, relatedIds: op.otherIds });
    return { opId: ctx.op.opId, status: 'ok', rev: keep.rev };
  }

  private opKeepSeparate(ctx: OpContext, groupId: string): OpResult {
    const members = this.groupMembers(groupId);
    if (members.length === 0) throw new Rejected('not-split');
    for (const m of members) must(rights.canResolveSplit(ctx.actor, m));
    let rev = 0;
    for (const m of members) {
      m.conflict = null;
      m.rev = rev = this.nextSeq();
      this.put(m);
      this.log(ctx, m, { action: 'keepSeparate', relatedIds: members.filter((x) => x.id !== m.id).map((x) => x.id) });
    }
    return { opId: ctx.op.opId, status: 'ok', rev };
  }

  // ---------------------------------------------------------------------------------------------
  // Undo from history

  private opUndo(ctx: OpContext, entryId: string): OpResult {
    const entry = this.db.getHistory(entryId);
    if (!entry) throw new Rejected('not-found');
    must(rights.canUndo(ctx.actor, entry));
    const rec = this.get(entry.itemId);
    if (!rec) throw new Rejected('not-found');
    const opId = ctx.op.opId;

    switch (entry.action) {
      case 'create': {
        if (rec.deleted) throw new Rejected('already-deleted');
        const res = this.opDelete(ctx, rec.id, rec.rev, { check: false });
        this.log(ctx, rec, { action: 'undo', undoes: entry.id });
        return res;
      }
      case 'update': {
        if (rec.deleted) throw new Rejected('deleted');
        const revert: JsonObject = {};
        // Only details that still hold the value this entry set; later changes are left alone (Claude's choice).
        for (const c of entry.changes) if (deepEqual(rec.fields[c.field] ?? null, c.new)) revert[c.field] = c.old;
        if (Object.keys(revert).length === 0) throw new Rejected('changed-since');
        if (rec.collection === C.people) {
          const next = { ...rec.fields, ...revert };
          must(rights.validatePerson(next, this.db.queryRecords({ collection: C.people }), rec.id));
          this.keepAParent(rec, next);
        }
        const { rev, diffs } = this.setFields(rec, revert);
        this.log(ctx, rec, { action: 'undo', undoes: entry.id, changes: diffs });
        this.notifyTicks(ctx, rec, diffs);
        return { opId, status: 'ok', rev };
      }
      case 'delete':
      case 'editLost':
      case 'merge': {
        // Restore the version kept in history.
        if (!rec.deleted) throw new Rejected('not-deleted');
        if (rec.deleted.purged || !entry.snapshot) throw new Rejected('not-restorable');
        const rev = this.nextSeq();
        rec.fields = clone(entry.snapshot);
        rec.fieldRevs = {};
        for (const k of Object.keys(rec.fields)) rec.fieldRevs[k] = rev;
        rec.deleted = null;
        rec.rev = rev;
        this.put(rec);
        this.log(ctx, rec, {
          action: 'undo',
          undoes: entry.id,
          changes: Object.entries(rec.fields).map(([field, v]) => ({ field, old: null, new: v })),
        });
        return { opId, status: 'ok', rev };
      }
      case 'hide':
      case 'unhide':
        if (entry.actor !== ctx.actor.personId) throw new Rejected('not-your-action');
        return this.opHide(ctx, rec.id, entry.action === 'unhide');
      default:
        throw new Rejected('not-undoable');
    }
  }

  // ---------------------------------------------------------------------------------------------
  // People

  /**
   * Permanently deletes an archived person (Greg, 2026-12-11): erases their profile, history and
   * private items. Shared items stay, without that person.
   */
  private opPurgePerson(ctx: OpContext, personId: PersonId): OpResult {
    must(rights.parentsOnly(ctx.actor));
    const person = this.get(personId);
    if (!person || person.collection !== C.people || person.deleted) throw new Rejected('not-found');
    if (!(person.fields as unknown as PersonFields).archivedAt) throw new Rejected('archive-first');
    const at = ctx.op.at;
    const erased: RecordId[] = [personId];

    for (const r of this.db.queryRecords({ includeDeleted: true })) {
      const isTheirs =
        (r.visibility.kind === 'private' && r.visibility.ownerId === personId) ||
        (r.collection === C.pins && r.fields.personId === personId);
      if (isTheirs) {
        erased.push(r.id);
        if (r.deleted && !Object.keys(r.fields).length) continue;
        r.fields = {};
        r.fieldRevs = {};
        r.deleted = { at, by: ctx.actor.personId, device: ctx.deviceId, quiet: true };
        r.conflict = null;
        r.rev = this.nextSeq();
        this.put(r);
        continue;
      }
      if (r.deleted) continue;
      // Shared items stay, without that person.
      const listFields = rulesFor(this.registry, r.collection).personListFields ?? [];
      const strip: JsonObject = {};
      for (const f of listFields) {
        const v = r.fields[f];
        if (Array.isArray(v) && v.includes(personId)) strip[f] = v.filter((x) => x !== personId);
      }
      if (r.collection === C.devices && r.fields.ownerId === personId && !r.fields.removedAt) {
        strip.removedAt = at;
      }
      if (Object.keys(strip).length) this.setFields(r, strip);
    }

    this.db.removeHistoryFor(personId, erased);
    this.db.removeNotificationsFor(personId);
    person.fields = {};
    person.fieldRevs = {};
    person.deleted = { at, by: ctx.actor.personId, device: ctx.deviceId, quiet: true, purged: true };
    person.rev = this.nextSeq();
    this.put(person);
    // The log keeps only that someone was permanently deleted, with no details.
    const fam = this.get(FAMILY_RECORD_ID) as SyncRecord;
    this.log(ctx, { ...fam, collection: C.people }, { action: 'purge' });
    return { opId: ctx.op.opId, status: 'ok', rev: person.rev };
  }

  // ---------------------------------------------------------------------------------------------
  // Devices

  /** Records a device's request to join (called by the network layer, not an op). */
  registerJoinRequest(req: { deviceId: DeviceId; deviceName: string; platform: string; signPub: string; code: string }): JoinRequestFields['status'] {
    const id = joinRequestId(req.deviceId);
    const result = this.db.transaction(() => {
      const existing = this.get(id);
      const now = this.clock.now();
      if (existing && !existing.deleted) {
        const status = existing.fields.status as JoinRequestFields['status'];
        if (status !== 'denied') return status;
        // Asked again after a denial: pending again.
        this.setFields(existing, { status: 'pending', requestedAt: now, deviceName: req.deviceName });
        return 'pending' as const;
      }
      const fields: JoinRequestFields = { ...req, requestedAt: now, status: 'pending' };
      const rec = this.makeRecord(id, C.joinRequests, fields as unknown as JsonObject, { kind: 'system', audience: 'approvers' }, {
        at: now,
        by: null,
        device: req.deviceId,
      });
      this.put(rec);
      return 'pending' as const;
    });
    this.flush();
    return result;
  }

  joinStatus(deviceId: DeviceId): JoinRequestFields['status'] | 'unknown' {
    const rec = this.get(joinRequestId(deviceId));
    return rec && !rec.deleted ? (rec.fields.status as JoinRequestFields['status']) : 'unknown';
  }

  private checkMode(mode: DeviceMode, ownerId: PersonId | null) {
    if (mode === 'stationary') return;
    const owner = ownerId ? this.get(ownerId) : undefined;
    if (!owner || owner.collection !== C.people || owner.deleted || (owner.fields as unknown as PersonFields).archivedAt) {
      throw new Rejected('mobile-needs-owner');
    }
  }

  private opApproveJoin(ctx: OpContext, op: Extract<OpBody, { kind: 'approveJoin' }>): OpResult {
    must(rights.parentsOnly(ctx.actor));
    const req = this.get(op.requestId);
    if (!req || req.collection !== C.joinRequests || req.deleted) throw new Rejected('not-found');
    const f = req.fields as unknown as JoinRequestFields;
    if (f.status !== 'pending') throw new Rejected('not-pending');
    this.checkMode(op.mode, op.ownerId);
    if (this.get(f.deviceId)) throw new Rejected('device-exists');
    const fields: DeviceFields = {
      name: op.name ?? f.deviceName,
      mode: op.mode,
      ownerId: op.mode === 'mobile' ? op.ownerId : null,
      signPub: f.signPub,
      platform: f.platform,
      approvedBy: ctx.actor.personId,
      approvedAt: ctx.op.at,
      removedAt: null,
    };
    const dev = this.makeRecord(f.deviceId, C.devices, fields as unknown as JsonObject, FAMILY, { at: ctx.op.at, by: ctx.actor.personId, device: ctx.deviceId });
    this.put(dev);
    this.log(ctx, dev, { action: 'create', changes: [{ field: 'mode', old: null, new: fields.mode }, { field: 'ownerId', old: null, new: fields.ownerId }] });
    const { diffs } = this.setFields(req, { status: 'approved' });
    this.log(ctx, req, { action: 'update', changes: diffs });
    return { opId: ctx.op.opId, status: 'ok', rev: dev.rev };
  }

  private opDenyJoin(ctx: OpContext, requestId: RecordId): OpResult {
    must(rights.parentsOnly(ctx.actor));
    const req = this.get(requestId);
    if (!req || req.collection !== C.joinRequests || req.deleted) throw new Rejected('not-found');
    if (req.fields.status !== 'pending') throw new Rejected('not-pending');
    const { rev, diffs } = this.setFields(req, { status: 'denied' });
    this.log(ctx, req, { action: 'update', changes: diffs });
    return { opId: ctx.op.opId, status: 'ok', rev };
  }

  private device(id: DeviceId): SyncRecord {
    const d = this.get(id);
    if (!d || d.collection !== C.devices || d.deleted) throw new Rejected('not-found');
    return d;
  }

  /** Removes a lost, sold or departing device: it can't sync, and erases its copy next time it opens the app. */
  private opRemoveDevice(ctx: OpContext, deviceId: DeviceId): OpResult {
    must(rights.parentsOnly(ctx.actor));
    const d = this.device(deviceId);
    if (deviceId === this.syncDeviceId()) throw new Rejected('move-sync-device-first');
    if (d.fields.removedAt) return { opId: ctx.op.opId, status: 'ok', rev: d.rev };
    const { rev, diffs } = this.setFields(d, { removedAt: ctx.op.at });
    this.log(ctx, d, { action: 'update', changes: diffs });
    return { opId: ctx.op.opId, status: 'ok', rev };
  }

  /** Mobile ↔ Stationary. The device's next sync starts over, so a new Stationary device drops private items. */
  private opSetDeviceMode(ctx: OpContext, deviceId: DeviceId, mode: DeviceMode, ownerId: PersonId | null): OpResult {
    must(rights.parentsOnly(ctx.actor));
    const d = this.device(deviceId);
    if (d.fields.removedAt) throw new Rejected('device-removed');
    this.checkMode(mode, ownerId);
    const { rev, diffs } = this.setFields(d, { mode, ownerId: mode === 'mobile' ? ownerId : null });
    this.log(ctx, d, { action: 'update', changes: diffs });
    return { opId: ctx.op.opId, status: 'ok', rev };
  }

  private syncDeviceId(): DeviceId | undefined {
    return (this.get(FAMILY_RECORD_ID)?.fields as unknown as FamilyFields | undefined)?.syncDeviceId;
  }

  /** Any parent can move the sync role (Greg, 2026-12-11). The data moves with `exportHubState`. */
  private opSetSyncDevice(ctx: OpContext, deviceId: DeviceId): OpResult {
    must(rights.parentsOnly(ctx.actor));
    const d = this.device(deviceId);
    if (d.fields.removedAt) throw new Rejected('device-removed');
    const fam = this.get(FAMILY_RECORD_ID) as SyncRecord;
    const { rev, diffs } = this.setFields(fam, { syncDeviceId: deviceId });
    this.log(ctx, fam, { action: 'update', changes: diffs });
    return { opId: ctx.op.opId, status: 'ok', rev };
  }

  // ---------------------------------------------------------------------------------------------
  // What each device receives

  private feed(deviceId: DeviceId, cursor: number, touched: Set<RecordId>, results: OpResult[]): SyncResponse {
    const view = viewOf(this.db, deviceId) as DeviceView;
    const dev = this.get(deviceId) as SyncRecord;
    // Start over on first sync, or when the device's mode or owner changed since its cursor.
    const reset =
      cursor <= 0 ||
      cursor > this.currentSeq() || dev.visRev > cursor || (dev.fieldRevs.mode ?? 0) > cursor || (dev.fieldRevs.ownerId ?? 0) > cursor;
    const since = reset ? 0 : cursor;
    const records: SyncRecord[] = [];
    const gone: RecordId[] = [];
    const sent = new Set<RecordId>();

    for (const r of this.db.queryRecords({ changedAfter: since, includeDeleted: !reset })) {
      if (deviceCanReceive(view, r.visibility)) {
        records.push(r);
        sent.add(r.id);
      } else if (!reset && r.visRev > since) {
        gone.push(r.id);
        sent.add(r.id);
      }
    }
    for (const id of touched) {
      if (sent.has(id)) continue;
      const r = this.get(id);
      if (r && deviceCanReceive(view, r.visibility)) records.push(r);
      else gone.push(id);
    }
    const history = this.db
      .queryHistory({ afterSeq: since })
      .filter((e) => deviceCanReceive(view, e.visibility));
    const notifications = view.ownerId ? this.db.queryNotifications({ to: view.ownerId, afterSeq: since }) : [];
    return { cursor: this.currentSeq(), reset, records, gone, history, notifications, results };
  }

  // ---------------------------------------------------------------------------------------------
  // Moving the sync role

  /** Everything the hub holds, for handing the sync role to another device. */
  exportHubState(): HubState {
    const deviceSeqs: Record<string, number> = {};
    for (const d of this.db.queryRecords({ collection: C.devices })) {
      const s = this.db.getMeta(devSeqKey(d.id));
      if (s) deviceSeqs[d.id] = Number(s);
    }
    return {
      seq: this.currentSeq(),
      deviceSeqs,
      records: this.db.queryRecords({ includeDeleted: true }),
      history: this.db.queryHistory({}),
      notifications: this.db.queryNotifications({}),
    };
  }
}

export interface HubState {
  seq: number;
  deviceSeqs: Record<string, number>;
  records: SyncRecord[];
  history: HistoryEntry[];
  notifications: AppNotification[];
}

/** Loads a hub's state onto the device taking over the sync role. Replaces its own copy. */
export function importHubState(db: LocalDatabase, state: HubState): void {
  db.transaction(() => {
    db.clearAll();
    for (const r of state.records) db.putRecord(r);
    for (const e of state.history) db.addHistory(e);
    for (const n of state.notifications) db.addNotification(n);
    db.setMeta(SEQ_KEY, String(state.seq));
    for (const [d, s] of Object.entries(state.deviceSeqs)) db.setMeta(devSeqKey(d), String(s));
  });
}

export function joinRequestId(deviceId: DeviceId): RecordId {
  return `join:${deviceId}`;
}

interface OpContext {
  deviceId: DeviceId;
  actor: Actor;
  op: Op;
  defer: (fn: () => void) => void;
}

/** For changes made by the hub itself on someone's behalf. */
interface SystemCtx {
  deviceId: DeviceId;
  actor: PersonId | null;
  at: number;
}

function changeValue(ch: { value: Json; mode?: string }, current: Json | undefined): Json {
  if (ch.mode === 'tick') return true;
  if (ch.mode === 'untick') return false;
  return ch.value ?? current ?? null;
}

function touchedIds(op: Op): RecordId[] {
  switch (op.kind) {
    case 'create':
    case 'update':
    case 'delete':
      return [op.id];
    case 'merge':
      return [op.keepId, ...op.otherIds];
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------------------------
// First setup

export interface FamilySetup {
  familyName: string;
  /** The sync device. Usually Stationary (the wall tablet); a phone works too. */
  device: { id: DeviceId; name: string; platform: string; signPub: string; mode: DeviceMode };
  firstParent: { id: PersonId; name: string; color: string; birthday?: string | null };
  /** The first parent's PIN check (see crypto/keys.ts makePinVerifier). */
  pin?: Omit<PinFields, 'personId'>;
}

/**
 * First setup, on the sync device (Greg, 2026-12-02): creates the family, the first parent and the
 * sync device itself. Everyone else's device then asks to join.
 */
export function setupFamily(opts: HubOptions & { setup: FamilySetup }): Hub {
  const { db, clock, random, setup } = opts;
  if (db.getRecord(FAMILY_RECORD_ID)) throw new Error('This device already has a family');
  const hub = new Hub(opts);
  db.transaction(() => {
    const at = clock.now();
    const parentId = setup.firstParent.id;
    const sys = { at, by: parentId, device: setup.device.id };
    const make = (id: string, collection: string, fields: object, visibility: Visibility = FAMILY) => {
      const rec = hub.makeRecord(id, collection, fields as JsonObject, visibility, sys);
      hub.put(rec);
      hub.log({ deviceId: setup.device.id, actor: parentId, at }, rec, {
        action: 'create',
        changes: rulesFor(hub.registry, collection).redactHistory
          ? []
          : Object.entries(fields).map(([field, v]) => ({ field, old: null, new: v as Json })),
      });
    };
    const person: PersonFields = {
      name: setup.firstParent.name,
      color: setup.firstParent.color,
      photo: null,
      birthday: setup.firstParent.birthday ?? null,
      role: 'parent',
      archivedAt: null,
    };
    make(parentId, C.people, person);
    const family: FamilyFields = {
      name: setup.familyName,
      familyId: newId(random, 'f_'),
      syncDeviceId: setup.device.id,
      historyRetention: DEFAULT_HISTORY_RETENTION,
    };
    make(FAMILY_RECORD_ID, C.family, family);
    const device: DeviceFields = {
      name: setup.device.name,
      mode: setup.device.mode,
      ownerId: setup.device.mode === 'mobile' ? parentId : null,
      signPub: setup.device.signPub,
      platform: setup.device.platform,
      approvedBy: parentId,
      approvedAt: at,
      removedAt: null,
    };
    make(setup.device.id, C.devices, device);
    if (setup.pin) {
      make(pinRecordId(parentId), C.pins, { ...setup.pin, personId: parentId }, { kind: 'system', audience: 'stationary' });
    }
  });
  return hub;
}

export function pinRecordId(personId: PersonId): RecordId {
  return `pin:${personId}`;
}
