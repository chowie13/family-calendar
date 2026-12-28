// Adding, changing, deleting and ticking off appointments and tasks, on top of the sync core's
// actions. Repeating items: a change or delete applies to this one only, this and the following
// ones, or all of them, as the person chooses (Greg, 2026-12-27).
//
// Only details the person changed are saved. Comparing with what they were shown (not with what's
// stored now) means a change that synced in meanwhile, or a one-off change to this repeat, isn't
// undone or spread to the whole series by accident.
import { Actions } from '../core/actions.ts';
import type { JsonObject } from '../core/json.ts';
import { C } from '../core/model.ts';
import { addDays, DAY_MS, startOfDay } from '../lib/dates.ts';
import { changeField, doneField, type ItemFields, type OccurrenceChange } from '../lib/calendarItems.ts';
import { countBefore, dateKey, firstOccurrence, parseDateKey, shiftRule, type RepeatRule } from '../lib/recurrence.ts';
import type { CalendarEvent } from '../types.ts';

export type RepeatScope = 'one' | 'following' | 'all';

/** The details the editor changes. */
export type ItemEdit = Pick<ItemFields, 'kind' | 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'location' | 'notes'> & {
  repeat: RepeatRule | null;
};

type Fields = Record<string, unknown>;
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as JsonObject;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const TIME_FIELDS = ['start', 'end', 'allDay'];

/** Empty place and notes are stored as null, so clearing them is a change like any other. */
function normalize(edit: ItemEdit): Fields {
  return { ...edit, location: edit.location || null, notes: edit.notes || null, repeat: edit.repeat ?? null };
}

export function addItem(actions: Actions, actor: string | null, edit: ItemEdit, isPrivate: boolean): string {
  if (isPrivate && !actor) throw new Error('private-needs-a-person');
  const fields: Fields = { ...normalize(edit), source: 'app' };
  if (edit.kind === 'task' && !edit.repeat) fields.done = false;
  const visibility = isPrivate && actor ? ({ kind: 'private', ownerId: actor } as const) : ({ kind: 'family' } as const);
  return actions.create(actor, C.events, json(fields), visibility);
}

/** What the person was shown, in the same form as an edit. */
function shownAs(e: CalendarEvent): Fields {
  return {
    kind: e.kind,
    title: e.title,
    start: e.start.getTime(),
    end: e.end.getTime(),
    allDay: e.allDay,
    memberIds: e.memberIds,
    location: e.location ?? null,
    notes: e.notes ?? null,
    repeat: e.repeat,
  };
}

const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);

/** A new start and end on `day`, with the time and length from the edit. */
function timesOn(day: Date, edit: ItemEdit): Fields {
  const from = new Date(edit.start);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), from.getHours(), from.getMinutes());
  const end =
    edit.kind === 'task'
      ? start
      : edit.allDay
        ? addDays(start, Math.max(1, daysBetween(from, new Date(edit.end))))
        : new Date(start.getTime() + (edit.end - edit.start));
  return { start: start.getTime(), end: end.getTime(), allDay: edit.allDay };
}

const PER_OCCURRENCE = /^(x|done)@(\d{4}-\d{2}-\d{2})$/;

/** One-off changes and ticks from `fromKey` on, moved along with the series. The edited repeat drops what was just changed. */
function carryOver(stored: Fields, fromKey: string, days: number, editedKey: string, changed: string[]): Fields {
  const out: Fields = {};
  for (const [k, v] of Object.entries(stored)) {
    const m = PER_OCCURRENCE.exec(k);
    if (!m || m[2] < fromKey || v === null) continue;
    let value = v;
    if (m[1] === 'x' && m[2] === editedKey) {
      const left = { ...(v as Fields) };
      for (const c of changed) delete left[c];
      if (Object.keys(left).length === 0) continue;
      value = left;
    }
    out[`${m[1]}@${dateKey(addDays(parseDateKey(m[2]), days))}`] = value;
  }
  return out;
}

export function editItem(actions: Actions, actor: string | null, event: CalendarEvent, edit: ItemEdit, scope: RepeatScope): void {
  const { db } = actions.engine;
  const rec = db.getRecord(event.recordId);
  if (!rec || rec.deleted) throw new Error('not-found');
  const stored = rec.fields as unknown as ItemFields & Fields;
  const next = normalize(edit);
  const shown = shownAs(event);
  const changed = Object.keys(next).filter((k) => !same(shown[k], next[k]));
  if (changed.length === 0) return;
  const timesChanged = changed.some((k) => TIME_FIELDS.includes(k));
  if (timesChanged) for (const k of TIME_FIELDS) if (!changed.includes(k)) changed.push(k);
  const pick = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, next[k]]));

  const occ = event.occurrence;
  const rule = stored.repeat;
  if (!occ || !rule) {
    actions.update(actor, rec.id, json(pick(changed)));
    return;
  }

  if (scope === 'one') {
    // The repeat itself can't change for just one.
    const own = changed.filter((k) => k !== 'repeat' && k !== 'kind');
    if (own.length === 0) return;
    const before = (stored[changeField(occ)] ?? {}) as OccurrenceChange;
    actions.update(actor, rec.id, { [changeField(occ)]: json({ ...before, ...pick(own) }) });
    return;
  }

  // Moving this one moves the others by the same number of days, and gives them the same time.
  const days = daysBetween(event.start, new Date(edit.start));
  const ruleChanged = changed.includes('repeat');
  const details = pick(changed.filter((k) => k !== 'repeat' && !TIME_FIELDS.includes(k)));

  if (scope === 'all' || occ === firstOccurrence(new Date(stored.start), rule)) {
    const patch: Fields = { ...details };
    if (timesChanged) Object.assign(patch, timesOn(addDays(new Date(stored.start), days), edit));
    if (ruleChanged) patch.repeat = next.repeat;
    else if (days !== 0) patch.repeat = shiftRule(rule, days);
    const kept = carryOver(stored, '', days, occ, changed);
    for (const k of Object.keys(stored)) if (PER_OCCURRENCE.test(k) && stored[k] !== null && !(k in kept)) patch[k] = null;
    for (const [k, v] of Object.entries(kept)) if (!same(stored[k], v)) patch[k] = v;
    for (const k of Object.keys(patch)) if (same(stored[k], patch[k])) delete patch[k];
    if (Object.keys(patch).length) actions.update(actor, rec.id, json(patch));
    return;
  }

  // This and the following ones: the old series stops before this one, and a new one starts here.
  const used = countBefore(new Date(stored.start), rule, occ);
  let newRule: RepeatRule | null = ruleChanged ? edit.repeat : shiftRule(rule, days);
  if (newRule && newRule.end.type === 'count' && rule.end.type === 'count' && newRule.end.count === rule.end.count) {
    newRule = { ...newRule, end: { type: 'count', count: Math.max(1, rule.end.count - used) } };
  }
  const base = Object.fromEntries(Object.entries(stored).filter(([k]) => !PER_OCCURRENCE.test(k)));
  const keep: ItemEdit = { ...edit, kind: stored.kind, start: stored.start, end: stored.end, allDay: stored.allDay };
  const fields = {
    ...base,
    ...details,
    ...timesOn(addDays(parseDateKey(occ), days), timesChanged ? edit : keep),
    repeat: newRule,
    ...(newRule ? carryOver(stored, occ, days, occ, changed) : {}),
  };
  db.transaction(() => {
    actions.update(actor, rec.id, { repeat: json(endBefore(rule, occ, used)) });
    actions.create(actor, C.events, json(fields), rec.visibility);
  });
}

function endBefore(rule: RepeatRule, occ: string, used: number): RepeatRule {
  if (rule.end.type === 'count') return { ...rule, end: { type: 'count', count: Math.max(1, used) } };
  return { ...rule, end: { type: 'until', date: dateKey(addDays(parseDateKey(occ), -1)) } };
}

/** Deleting. A repeating item asks which ones; deleting all of them (or a single item) is "Just me" or "Everyone". */
export function deleteItem(actions: Actions, actor: string | null, event: CalendarEvent, scope: RepeatScope, who: 'everyone' | 'justMe'): void {
  const rec = actions.engine.db.getRecord(event.recordId);
  if (!rec || rec.deleted) throw new Error('not-found');
  const stored = rec.fields as unknown as ItemFields;
  const occ = event.occurrence;
  const first = new Date(stored.start);
  if (!occ || !stored.repeat || scope === 'all' || (scope === 'following' && occ === firstOccurrence(first, stored.repeat))) {
    actions.delete(actor, rec.id, who);
  } else if (scope === 'one') {
    actions.update(actor, rec.id, { [changeField(occ)]: { deleted: true } });
  } else {
    actions.update(actor, rec.id, { repeat: json(endBefore(stored.repeat, occ, countBefore(first, stored.repeat, occ))) });
  }
}

/** Ticks a task off, or back on. Ticking never clashes (sync.md). */
export function setDone(actions: Actions, actor: string | null, event: CalendarEvent, done: boolean): void {
  const field = event.occurrence ? doneField(event.occurrence) : 'done';
  if (done) actions.tick(actor, event.recordId, field);
  else actions.untick(actor, event.recordId, field);
}
