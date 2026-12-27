// Adding, changing, deleting and ticking off appointments and tasks, on top of the sync core's
// actions. Repeating items: a change or delete applies to this one only, this and the following
// ones, or all of them, as the person chooses (Greg, 2026-12-27).
import { Actions } from '../core/actions.ts';
import type { JsonObject } from '../core/json.ts';
import { C } from '../core/model.ts';
import { addDays } from '../lib/dates.ts';
import { changeField, doneField, type ItemFields, type OccurrenceChange } from '../lib/calendarItems.ts';
import { countBefore, dateKey, parseDateKey, type RepeatRule } from '../lib/recurrence.ts';
import type { CalendarEvent } from '../types.ts';

export type RepeatScope = 'one' | 'following' | 'all';

/** The details the editor changes. */
export type ItemEdit = Pick<ItemFields, 'kind' | 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'location' | 'notes'> & {
  repeat: RepeatRule | null;
};

const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as JsonObject;

export function addItem(actions: Actions, actor: string | null, edit: ItemEdit, isPrivate: boolean): string {
  const fields: ItemFields = { ...edit, source: 'app' };
  if (edit.kind === 'task' && !edit.repeat) fields.done = false;
  if (isPrivate && !actor) throw new Error('private-needs-a-person');
  const visibility = isPrivate && actor ? ({ kind: 'private', ownerId: actor } as const) : ({ kind: 'family' } as const);
  return actions.create(actor, C.events, json(stripEmpty(fields)), visibility);
}

/** Empty place and notes are stored as null, so clearing them is a change like any other. */
function stripEmpty<T extends object>(f: T): T {
  const out = { ...f } as Record<string, unknown>;
  for (const k of ['location', 'notes']) if (out[k] === '' || out[k] === undefined) out[k] = null;
  return out as T;
}

/** The fields that differ between the stored item and the edit. */
function diff(stored: Record<string, unknown>, next: Record<string, unknown>): JsonObject {
  const out: JsonObject = {};
  for (const [k, v] of Object.entries(next)) {
    if (JSON.stringify(stored[k] ?? null) !== JSON.stringify(v ?? null)) out[k] = (v ?? null) as never;
  }
  return out;
}

export function editItem(
  actions: Actions,
  actor: string | null,
  event: CalendarEvent,
  edit: ItemEdit,
  scope: RepeatScope,
): void {
  const rec = actions.engine.db.getRecord(event.recordId);
  if (!rec) throw new Error('not-found');
  const stored = rec.fields as unknown as ItemFields & Record<string, unknown>;
  const next = stripEmpty({ ...edit }) as unknown as Record<string, unknown>;

  if (!event.occurrence || !stored.repeat) {
    const changes = diff(stored, next);
    if (Object.keys(changes).length) actions.update(actor, rec.id, changes);
    return;
  }

  const occ = event.occurrence;
  if (scope === 'one') {
    // Only what's different for this one; the repeat itself can't change here.
    const change: Record<string, unknown> = {};
    for (const k of ['title', 'start', 'end', 'allDay', 'memberIds', 'location', 'notes'] as const) {
      const before = k === 'start' ? event.start.getTime() : k === 'end' ? event.end.getTime() : (event as unknown as Record<string, unknown>)[k];
      if (JSON.stringify(before ?? null) !== JSON.stringify(next[k] ?? null)) change[k] = next[k] ?? null;
    }
    if (!Object.keys(change).length) return;
    const prev = (stored[changeField(occ)] ?? {}) as OccurrenceChange;
    actions.update(actor, rec.id, { [changeField(occ)]: json({ ...prev, ...change }) });
    return;
  }

  const firstKey = dateKey(new Date(stored.start));
  if (scope === 'all' || occ === firstKey) {
    // Moving this occurrence moves the whole series by the same amount.
    const shift = (next.start as number) - event.start.getTime();
    const all = { ...next, start: stored.start + shift, end: stored.start + shift + ((next.end as number) - (next.start as number)) };
    const changes = diff(stored, all);
    if (Object.keys(changes).length) actions.update(actor, rec.id, changes);
    return;
  }

  // This and the following ones: the old series stops the day before, and a new one starts here.
  const rule = stored.repeat;
  const used = rule.end.type === 'count' ? countBefore(new Date(stored.start), rule, occ) : 0;
  const before = endBefore(rule, occ, used);
  actions.update(actor, rec.id, { repeat: json(before) });
  const newRule: RepeatRule | null = edit.repeat
    ? rule.end.type === 'count' && edit.repeat.end.type === 'count'
      ? { ...edit.repeat, end: { type: 'count', count: Math.max(1, edit.repeat.end.count - used) } }
      : edit.repeat
    : null;
  const carried: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(stored)) {
    const m = /^(x|done)@(\d{4}-\d{2}-\d{2})$/.exec(k);
    if (m && m[2] >= occ) carried[k] = v;
  }
  const fields = { ...stored, ...carried, ...next, repeat: newRule } as unknown as Record<string, unknown>;
  for (const k of Object.keys(fields)) {
    const m = /^(x|done)@(\d{4}-\d{2}-\d{2})$/.exec(k);
    if (m && m[2] < occ) delete fields[k];
  }
  actions.create(actor, C.events, json(fields), rec.visibility);
}

function endBefore(rule: RepeatRule, occ: string, used: number): RepeatRule {
  if (rule.end.type === 'count') return { ...rule, end: { type: 'count', count: Math.max(1, used) } };
  return { ...rule, end: { type: 'until', date: dateKey(addDays(parseDateKey(occ), -1)) } };
}

/** Deleting. A repeating item asks which ones; deleting all of them (or a single item) is "Just me" or "Everyone". */
export function deleteItem(
  actions: Actions,
  actor: string | null,
  event: CalendarEvent,
  scope: RepeatScope,
  who: 'everyone' | 'justMe',
): void {
  const rec = actions.engine.db.getRecord(event.recordId);
  if (!rec) throw new Error('not-found');
  const stored = rec.fields as unknown as ItemFields;
  if (!event.occurrence || !stored.repeat || scope === 'all') {
    actions.delete(actor, rec.id, who);
    return;
  }
  const occ = event.occurrence;
  if (scope === 'one') {
    actions.update(actor, rec.id, { [changeField(occ)]: { deleted: true } });
    return;
  }
  if (occ === dateKey(new Date(stored.start))) {
    actions.delete(actor, rec.id, who);
    return;
  }
  const used = stored.repeat.end.type === 'count' ? countBefore(new Date(stored.start), stored.repeat, occ) : 0;
  actions.update(actor, rec.id, { repeat: json(endBefore(stored.repeat, occ, used)) });
}

/** Ticks a task off, or back on. Ticking never clashes (sync.md). */
export function setDone(actions: Actions, actor: string | null, event: CalendarEvent, done: boolean): void {
  const field = event.occurrence ? doneField(event.occurrence) : 'done';
  if (done) actions.tick(actor, event.recordId, field);
  else actions.untick(actor, event.recordId, field);
}
