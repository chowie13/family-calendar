// Who may do what. Checked by the hub (authoritative) and by each device before it queues an
// action, so people get an answer straight away.
//
// Decided (docs/decisions/family-devices.md, sync.md, history.md):
// - Parents can do everything. Children can't change other people's things.
// - Only parents change anyone's color; colors are unique. The device's owner changes their own photo.
// - Children delete "for everyone" only items they created (Claude's choice).
// - Undo from history: your own actions; parents can undo anyone's.
// - Only parents merge split items or keep them separate.
import type { CollectionRegistry } from './collections.ts';
import { rulesFor } from './collections.ts';
import type { JsonObject } from './json.ts';
import type { DeviceView, HistoryEntry, PersonFields, PersonId, Role, SyncRecord, Visibility } from './model.ts';
import { C } from './model.ts';
import { personCanSee } from './visibility.ts';

export interface Actor {
  personId: PersonId | null;
  /** Null when unidentified (someone at a Stationary device who didn't enter a PIN). */
  role: Role | null;
}

export type Check = { ok: true } | { ok: false; reason: string };
const OK: Check = { ok: true };
const no = (reason: string): Check => ({ ok: false, reason });

const isParent = (a: Actor) => a.role === 'parent';

/** The person fields only parents may set. A child (as the device owner) may only change their own photo. */
const PERSON_SELF_FIELDS = new Set(['photo']);

/** Checks that an op's actor is allowed on the device that sent it. */
export function checkActorOnDevice(view: DeviceView, actor: Actor): Check {
  if (view.mode === 'mobile') {
    return actor.personId === view.ownerId ? OK : no('actor-not-device-owner');
  }
  // Stationary: unidentified, or a parent identified by their PIN on that device.
  if (actor.personId === null || isParent(actor)) return OK;
  return no('stationary-actor-must-be-parent');
}

function canSee(actor: Actor, visibility: Visibility): boolean {
  return personCanSee(actor.personId, visibility);
}

export function canCreate(
  registry: CollectionRegistry,
  actor: Actor,
  collection: string,
  visibility: Visibility,
): Check {
  if (rulesFor(registry, collection).system) return no('system-collection');
  if (collection === C.family) return no('family-exists');
  if (visibility.kind === 'system' && collection !== C.pins) return no('system-visibility');
  if (collection === C.settings && visibility.kind !== 'private') return no('settings-are-private');
  if (visibility.kind === 'private' && visibility.ownerId !== actor.personId) return no('private-for-someone-else');
  if (collection === C.people) return isParent(actor) ? OK : no('parents-only');
  if (collection === C.pins) return isParent(actor) ? OK : no('parents-only');
  if (actor.personId === null && visibility.kind !== 'family') return no('unidentified');
  return OK;
}

export function canEdit(
  registry: CollectionRegistry,
  actor: Actor,
  record: SyncRecord,
  fields: string[],
): Check {
  if (rulesFor(registry, record.collection).system) return no('system-collection');
  if (record.collection === C.pins) {
    // Each parent sets their own PIN.
    return isParent(actor) && record.fields.personId === actor.personId ? OK : no('own-pin-only');
  }
  if (!canSee(actor, record.visibility)) return no('not-visible');
  if (record.collection === C.family) return isParent(actor) ? OK : no('parents-only');
  if (record.collection === C.people) {
    if (isParent(actor)) return OK;
    const own = actor.personId === record.id;
    return own && fields.every((f) => PERSON_SELF_FIELDS.has(f)) ? OK : no('parents-only');
  }
  if (isParent(actor)) return OK;
  if (record.visibility.kind === 'private') return OK; // the owner (canSee checked it)
  // Children (and unidentified people at the wall) change only things they created.
  // Areas may loosen this later, e.g. a child ticking off their own chore (still to decide per area).
  if (actor.personId !== null && record.createdBy === actor.personId) return OK;
  return no('not-your-item');
}

/** Whether a change only ticks a task off or back on: its `done`, or one repeat's `done@YYYY-MM-DD`. */
export function isTickOnly(changes: Record<string, { mode?: string }>): boolean {
  const entries = Object.entries(changes);
  return entries.length > 0 && entries.every(([f, c]) => (f === 'done' || /^done@\d{4}-\d{2}-\d{2}$/.test(f)) && (c.mode === 'tick' || c.mode === 'untick'));
}

/**
 * Ticking tasks off. Children can tick off tasks others added (Greg, 2026-12-28): the ones assigned to
 * them, or to the whole family. At a Stationary device without a PIN the app can't tell who it is,
 * so any family task can be ticked there (Claude's choice).
 */
export function canTick(registry: CollectionRegistry, actor: Actor, record: SyncRecord): Check {
  const edit = canEdit(registry, actor, record, ['done']);
  if (edit.ok) return edit;
  if (record.collection !== C.events || record.fields.kind !== 'task' || !canSee(actor, record.visibility)) return edit;
  if (actor.personId === null) return OK;
  const assigned = Array.isArray(record.fields.memberIds) ? record.fields.memberIds : [];
  return assigned.length === 0 || assigned.includes(actor.personId) ? OK : no('not-your-task');
}

/** Delete for everyone. Children: only items they created (Claude's choice, sync.md). */
export function canDeleteForEveryone(registry: CollectionRegistry, actor: Actor, record: SyncRecord): Check {
  if (rulesFor(registry, record.collection).system) return no('system-collection');
  if (record.collection === C.family) return no('cannot-delete-family');
  if (record.collection === C.people) return no('archive-people-instead');
  if (!canSee(actor, record.visibility)) return no('not-visible');
  if (isParent(actor)) return OK;
  if (record.visibility.kind === 'private') return OK;
  if (actor.personId !== null && record.createdBy === actor.personId) return OK;
  return no('just-me-only');
}

/** "Just me" needs a known person (it hides the item from their own view). */
export function canHide(actor: Actor, record: SyncRecord): Check {
  if (actor.personId === null) return no('unidentified');
  if (!canSee(actor, record.visibility)) return no('not-visible');
  if (record.collection === C.people || record.collection === C.family) return no('not-hideable');
  return OK;
}

/** Undo from history: your own actions; parents can undo anyone's (Greg, 2026-12-12). */
export function canUndo(actor: Actor, entry: HistoryEntry): Check {
  if (!canSee(actor, entry.visibility)) return no('not-visible');
  if (isParent(actor)) return OK;
  if (actor.personId !== null && entry.actor === actor.personId) return OK;
  return no('not-your-action');
}

/** Merging split items, or keeping them separate: parents only. A private item's owner handles their own (Claude's choice). */
export function canResolveSplit(actor: Actor, record: SyncRecord): Check {
  if (!canSee(actor, record.visibility)) return no('not-visible');
  if (record.visibility.kind === 'private') return OK;
  return isParent(actor) ? OK : no('parents-only');
}

export function parentsOnly(actor: Actor): Check {
  return isParent(actor) ? OK : no('parents-only');
}

/** Person records: a valid role, and a color no one else in the family has. */
export function validatePerson(fields: JsonObject, others: SyncRecord[], selfId: string): Check {
  const f = fields as unknown as Partial<PersonFields>;
  if (typeof f.name !== 'string' || f.name.trim() === '') return no('name-required');
  if (f.role !== 'parent' && f.role !== 'child') return no('role-required');
  if (typeof f.color !== 'string' || f.color === '') return no('color-required');
  const color = f.color.toLowerCase();
  // Archived people keep their color, so restoring them never clashes (Claude's choice).
  const taken = others.some(
    (p) => p.id !== selfId && !p.deleted && typeof p.fields.color === 'string' && p.fields.color.toLowerCase() === color,
  );
  return taken ? no('color-taken') : OK;
}
