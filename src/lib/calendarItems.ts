// Stored appointments and tasks, and how they turn into what the calendar shows: one entry per
// occurrence of a repeating item, with one-off changes, ticks and overdue tasks applied.
// No React or storage imports, so Node's test runner can run it.
import { addDays, DAY_MS, startOfDay } from './dates.ts';
import { dateKey, lastPossibleDay, occurrences, parseDateKey, type RepeatRule } from './recurrence.ts';
import type { CalendarEvent, EventSource, ItemKind } from '../types.ts';

/** What an appointment or task stores (the 'events' collection). */
export interface ItemFields {
  kind: ItemKind;
  title: string;
  /** Start (appointment) or due time (task), in ms. For all-day items, local midnight. */
  start: number;
  /** End in ms (exclusive). A task's end equals its start. */
  end: number;
  allDay: boolean;
  memberIds: string[];
  location?: string;
  notes?: string;
  repeat?: RepeatRule | null;
  /** A task that doesn't repeat: ticked off. */
  done?: boolean;
  source?: EventSource;
}

/** One occurrence's own changes ("this one only"), stored under `x@YYYY-MM-DD`. */
export interface OccurrenceChange {
  deleted?: true;
  title?: string;
  start?: number;
  end?: number;
  allDay?: boolean;
  memberIds?: string[];
  /** Null: cleared for this one, even if the series has one. */
  location?: string | null;
  notes?: string | null;
}

export const doneField = (occurrence: string) => `done@${occurrence}`;
export const changeField = (occurrence: string) => `x@${occurrence}`;

/** The one-off changes of a repeating item, by occurrence. */
function changesOf(f: Record<string, unknown>): [string, OccurrenceChange][] {
  const out: [string, OccurrenceChange][] = [];
  for (const [k, v] of Object.entries(f)) if (k.startsWith('x@') && v && typeof v === 'object') out.push([k.slice(2), v as OccurrenceChange]);
  return out;
}

/**
 * The span to index an item by, so a screen can load just its dates. A never-ending repeat runs to
 * the end of time. One-off changes count too: a single repeat can be moved outside the series.
 */
export function itemRange(f: Partial<ItemFields>): { start: number; end: number } | null {
  if (typeof f.start !== 'number') return null;
  const itemEnd = typeof f.end === 'number' ? Math.max(f.end, f.start) : f.start;
  if (!f.repeat) return { start: f.start, end: itemEnd };
  const last = lastPossibleDay(new Date(f.start), f.repeat);
  let start = f.start;
  let end = last ? addDays(parseDateKey(last), 1).getTime() + (itemEnd - f.start) : 8.64e15;
  for (const [, c] of changesOf(f as Record<string, unknown>)) {
    if (typeof c.start !== 'number') continue;
    start = Math.min(start, c.start);
    end = Math.max(end, c.end ?? c.start, c.start);
  }
  return { start, end };
}

export interface StoredItem {
  id: string;
  fields: Record<string, unknown>;
  isPrivate: boolean;
  split: boolean;
}

/** A task past its due time (or, with no set time, past its due day) and not ticked off. */
export function isOverdue(e: Pick<CalendarEvent, 'kind' | 'start' | 'allDay' | 'done'>, now: Date): boolean {
  if (e.kind !== 'task' || e.done) return false;
  return e.allDay ? startOfDay(now) > startOfDay(e.start) : e.start < now;
}

/** Everything one stored item shows between `from` and `to`. */
export function expandItem(item: StoredItem, from: Date, to: Date, now: Date): CalendarEvent[] {
  const f = item.fields as unknown as ItemFields & Record<string, unknown>;
  if (typeof f.title !== 'string' || typeof f.start !== 'number') return [];
  const kind: ItemKind = f.kind === 'task' ? 'task' : 'appointment';
  const first = new Date(f.start);
  const endMs = typeof f.end === 'number' ? Math.max(f.end, f.start) : f.start;
  const allDayDays = Math.max(1, Math.round((endMs - f.start) / DAY_MS));
  const duration = f.allDay && kind === 'appointment' ? allDayDays * DAY_MS : endMs - f.start;
  const repeat = f.repeat ?? null;
  const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

  const build = (s: Date): CalendarEvent | null => {
    const occurrence = repeat ? dateKey(s) : null;
    const c = ((occurrence ? f[changeField(occurrence)] : null) ?? {}) as OccurrenceChange;
    if (c.deleted) return null;
    const allDay = c.allDay ?? f.allDay === true;
    const start = new Date(c.start ?? s.getTime());
    let end: Date;
    if (kind === 'task') end = start;
    else if (c.end !== undefined) end = new Date(c.end);
    else if (allDay) end = addDays(startOfDay(start), allDayDays);
    else end = new Date(start.getTime() + duration);
    const done = kind === 'task' && (occurrence ? f[doneField(occurrence)] === true : f.done === true);
    const members = c.memberIds ?? f.memberIds;
    return {
      id: occurrence ? `${item.id}@${occurrence}` : item.id,
      recordId: item.id,
      occurrence,
      kind,
      title: c.title ?? f.title,
      start,
      end,
      allDay,
      memberIds: (Array.isArray(members) ? members : []).filter((m): m is string => typeof m === 'string'),
      location: text(c.location !== undefined ? c.location : f.location),
      notes: text(c.notes !== undefined ? c.notes : f.notes),
      source: f.source === 'google' || f.source === 'icloud' ? f.source : 'app',
      repeat,
      done,
      overdue: isOverdue({ kind, start, allDay, done }, now),
      private: item.isPrivate,
      split: item.split,
    };
  };

  const byId = new Map<string, CalendarEvent>();
  const add = (s: Date) => {
    const e = build(s);
    // One-off changes can move an occurrence out of the window, or into it.
    if (e && e.start < to && (e.end > from || e.start >= from)) byId.set(e.id, e);
  };
  for (const s of occurrences(first, repeat, from, to, duration)) add(s);
  if (repeat) {
    for (const [key, c] of changesOf(f)) {
      if (c.start === undefined || c.start >= to.getTime() || byId.has(`${item.id}@${key}`)) continue;
      const day = parseDateKey(key);
      const s = occurrences(first, repeat, day, addDays(day, 1)).find((x) => dateKey(x) === key);
      if (s) add(s);
    }
  }
  return [...byId.values()];
}
