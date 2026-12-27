// The actions screens call, the same on the hub and on every other device. Each action checks the
// rights rules locally for a quick answer, then becomes an op for the hub (which checks again).
import { type Json, type JsonObject } from './json.ts';
import type {
  DeviceId,
  DeviceMode,
  FieldChange,
  HistoryRetention,
  Op,
  OpBody,
  OpResult,
  PersonFields,
  PinFields,
  PersonId,
  RecordId,
  SyncRecord,
  Visibility,
} from './model.ts';
import { C, FAMILY, FAMILY_RECORD_ID } from './model.ts';
import { newId } from './platform.ts';
import { pinRecordId } from './hub.ts';
import type { Engine } from './replica.ts';
import * as rights from './rights.ts';
import type { Actor, Check } from './rights.ts';
import { viewOf } from './visibility.ts';

export class ActionError extends Error {}

export function settingsRecordId(personId: PersonId): RecordId {
  return `settings:${personId}`;
}

const SEQ_KEY = 'local.opseq';

export class Actions {
  readonly engine: Engine;

  constructor(engine: Engine) {
    this.engine = engine;
  }

  private get db() {
    return this.engine.db;
  }

  /** The person's role as this device knows it. */
  actor(personId: PersonId | null): Actor {
    if (personId === null) return { personId: null, role: null };
    const p = this.db.getRecord(personId);
    return { personId, role: p && !p.deleted ? (p.fields as unknown as PersonFields).role : null };
  }

  private check(c: Check) {
    if (!c.ok) throw new ActionError(c.reason);
  }

  private checkDevice(actor: Actor) {
    const view = viewOf(this.db, this.engine.deviceId);
    if (view) this.check(rights.checkActorOnDevice(view, actor));
  }

  private record(id: RecordId): SyncRecord {
    const r = this.db.getRecord(id);
    if (!r || r.deleted) throw new ActionError('not-found');
    return r;
  }

  private send(personId: PersonId | null, body: OpBody): OpResult | null {
    const seq = Number(this.db.getMeta(SEQ_KEY) ?? '0') + 1;
    this.db.setMeta(SEQ_KEY, String(seq));
    const op = { ...body, opId: newId(this.engine.random, 'op_'), seq, at: this.engine.clock.now(), actor: personId } as Op;
    const result = this.engine.enqueue(op);
    if (result?.status === 'rejected') throw new ActionError(result.reason);
    return result;
  }

  // ---------- Items (any collection) ----------

  create(personId: PersonId | null, collection: string, fields: JsonObject, visibility: Visibility = FAMILY, id: RecordId = newId(this.engine.random, 'r_')): RecordId {
    const actor = this.actor(personId);
    this.checkDevice(actor);
    this.check(rights.canCreate(this.engine.registry, actor, collection, visibility));
    this.send(personId, { kind: 'create', id, collection, fields, visibility });
    return id;
  }

  update(personId: PersonId | null, id: RecordId, values: JsonObject): OpResult | null {
    return this.change(personId, id, Object.fromEntries(Object.entries(values).map(([f, v]) => [f, { value: v, mode: 'set' as const }])));
  }

  /** Ticks something off. Never clashes: ticked on two phones is just ticked. */
  tick(personId: PersonId | null, id: RecordId, field = 'done'): OpResult | null {
    return this.change(personId, id, { [field]: { value: true, mode: 'tick' } });
  }

  untick(personId: PersonId | null, id: RecordId, field = 'done'): OpResult | null {
    return this.change(personId, id, { [field]: { value: false, mode: 'untick' } });
  }

  private change(personId: PersonId | null, id: RecordId, changes: Record<string, { value: Json; mode: FieldChange['mode'] }>) {
    const rec = this.record(id);
    const actor = this.actor(personId);
    this.checkDevice(actor);
    this.check(
      rights.isTickOnly(changes)
        ? rights.canTick(this.engine.registry, actor, rec)
        : rights.canEdit(this.engine.registry, actor, rec, Object.keys(changes)),
    );
    const withBase: Record<string, FieldChange> = {};
    for (const [f, ch] of Object.entries(changes)) withBase[f] = { ...ch, base: rec.fieldRevs[f] ?? 0 };
    return this.send(personId, { kind: 'update', id, changes: withBase });
  }

  /** Delete: "Everyone" removes it for the whole family; "Just me" hides it from my own view. */
  delete(personId: PersonId | null, id: RecordId, scope: 'everyone' | 'justMe'): OpResult | null {
    const rec = this.record(id);
    const actor = this.actor(personId);
    this.checkDevice(actor);
    if (scope === 'justMe') {
      this.check(rights.canHide(actor, rec));
      return this.send(personId, { kind: 'hide', id });
    }
    this.check(rights.canDeleteForEveryone(this.engine.registry, actor, rec));
    return this.send(personId, { kind: 'delete', id, base: rec.rev });
  }

  /** Which delete choices to offer this person. Children get "Just me" for items they didn't create. */
  deleteChoices(personId: PersonId | null, id: RecordId): ('everyone' | 'justMe')[] {
    const rec = this.record(id);
    const actor = this.actor(personId);
    const out: ('everyone' | 'justMe')[] = [];
    if (rights.canDeleteForEveryone(this.engine.registry, actor, rec).ok) out.push('everyone');
    if (rights.canHide(actor, rec).ok) out.push('justMe');
    return out;
  }

  unhide(personId: PersonId, id: RecordId): OpResult | null {
    return this.send(personId, { kind: 'unhide', id });
  }

  /** Parents: merge split versions into one, with the chosen values. */
  merge(personId: PersonId, keepId: RecordId, otherIds: RecordId[], fields: JsonObject = {}): OpResult | null {
    this.check(rights.canResolveSplit(this.actor(personId), this.record(keepId)));
    return this.send(personId, { kind: 'merge', keepId, otherIds, fields });
  }

  keepSeparate(personId: PersonId, groupId: string): OpResult | null {
    return this.send(personId, { kind: 'keepSeparate', groupId });
  }

  /** Undo from history (your own actions; parents: anyone's). Also restores a lost edit. */
  undo(personId: PersonId, entryId: string): OpResult | null {
    const entry = this.db.getHistory(entryId);
    if (!entry) throw new ActionError('not-found');
    this.check(rights.canUndo(this.actor(personId), entry));
    return this.send(personId, { kind: 'undo', entryId });
  }

  // ---------- People ----------

  addPerson(parentId: PersonId, person: Omit<PersonFields, 'archivedAt' | 'photo'> & { photo?: PersonFields['photo'] }): PersonId {
    const fields: PersonFields = { photo: null, ...person, archivedAt: null };
    this.check(rights.validatePerson(fields as unknown as JsonObject, this.db.queryRecords({ collection: C.people }), ''));
    return this.create(parentId, C.people, fields as unknown as JsonObject);
  }

  /** Removing a person archives them: hidden, history kept, restorable. */
  archivePerson(parentId: PersonId, personId: PersonId) {
    return this.update(parentId, personId, { archivedAt: this.engine.clock.now() });
  }

  restorePerson(parentId: PersonId, personId: PersonId) {
    return this.update(parentId, personId, { archivedAt: null });
  }

  /** Permanently deletes an archived person. The screen must show a clear "can't be undone" warning first. */
  purgePerson(parentId: PersonId, personId: PersonId) {
    this.check(rights.parentsOnly(this.actor(parentId)));
    return this.send(parentId, { kind: 'purgePerson', personId });
  }

  /** Sets a parent's PIN check (see crypto/keys.ts makePinVerifier). A parent sets their own, or the first one for another parent. */
  setPin(parentId: PersonId, forPersonId: PersonId, verifier: Omit<PinFields, 'personId'>) {
    const id = pinRecordId(forPersonId);
    const existing = this.db.getRecord(id);
    if (existing && !existing.deleted) return this.update(parentId, id, verifier as unknown as JsonObject);
    this.create(parentId, C.pins, { ...verifier, personId: forPersonId } as unknown as JsonObject, { kind: 'system', audience: 'stationary' }, id);
    return null;
  }

  /** Saves a person's own settings (week start, clock), private to them. */
  setPersonalSettings(personId: PersonId, values: JsonObject) {
    const id = settingsRecordId(personId);
    const existing = this.db.getRecord(id);
    if (existing && !existing.deleted) return this.update(personId, id, values);
    this.create(personId, C.settings, values, { kind: 'private', ownerId: personId }, id);
    return null;
  }

  setHistoryRetention(parentId: PersonId, retention: HistoryRetention) {
    return this.update(parentId, FAMILY_RECORD_ID, { historyRetention: retention });
  }

  // ---------- Devices ----------

  approveJoin(parentId: PersonId, requestId: RecordId, mode: DeviceMode, ownerId: PersonId | null, name?: string) {
    this.check(rights.parentsOnly(this.actor(parentId)));
    return this.send(parentId, { kind: 'approveJoin', requestId, mode, ownerId, name });
  }

  denyJoin(parentId: PersonId, requestId: RecordId) {
    this.check(rights.parentsOnly(this.actor(parentId)));
    return this.send(parentId, { kind: 'denyJoin', requestId });
  }

  removeDevice(parentId: PersonId, deviceId: DeviceId) {
    this.check(rights.parentsOnly(this.actor(parentId)));
    return this.send(parentId, { kind: 'removeDevice', deviceId });
  }

  setDeviceMode(parentId: PersonId, deviceId: DeviceId, mode: DeviceMode, ownerId: PersonId | null) {
    this.check(rights.parentsOnly(this.actor(parentId)));
    return this.send(parentId, { kind: 'setDeviceMode', deviceId, mode, ownerId });
  }

  setSyncDevice(parentId: PersonId, deviceId: DeviceId) {
    this.check(rights.parentsOnly(this.actor(parentId)));
    return this.send(parentId, { kind: 'setSyncDevice', deviceId });
  }
}
