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
export type OccurrenceChange = { deleted: true } | Partial<Pick<ItemFields, 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'location' | 'notes'>>;

export const doneField = (occurrence: string) => `done@${occurrence}`;
export const changeField = (occurrence: string) => `x@${occurrence}`;

/** The span to index an item by, so a screen can load just its dates. A never-ending repeat runs to the end of time. */
export function itemRange(f: Partial<ItemFields>): { start: number; end: number } | null {
  if (typeof f.start !== 'number') return null;
  const end = typeof f.end === 'number' ? Math.max(f.end, f.start) : f.start;
  if (!f.repeat) return { start: f.start, end };
  const last = lastPossibleDay(new Date(f.start), f.repeat);
  if (!last) return { start: f.start, end: 8.64e15 };
  return { start: f.start, end: addDays(parseDateKey(last), 1).getTime() + (end - f.start) };
}

export interface StoredItem {
  id: string;
  fields: Record<string, unknown>;
  isPrivate: boolean;
  split: boolean;
}

function isTaskOverdue(due: Date, allDay: boolean, done: boolean, now: Date): boolean {
  if (done) return false;
  return allDay ? startOfDay(now) > startOfDay(due) : due < now;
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
  const out: CalendarEvent[] = [];

  for (const s of occurrences(first, repeat, from, to, duration)) {
    const occurrence = repeat ? dateKey(s) : null;
    const change = (occurrence ? f[changeField(occurrence)] : undefined) as OccurrenceChange | undefined;
    if (change && 'deleted' in change && change.deleted) continue;
    const c = (change ?? {}) as Exclude<OccurrenceChange, { deleted: true }>;
    const allDay = c.allDay ?? f.allDay === true;
    const start = new Date(c.start ?? s.getTime());
    let end: Date;
    if (c.end !== undefined) end = new Date(c.end);
    else if (kind === 'task') end = start;
    else if (allDay) end = addDays(startOfDay(start), allDayDays);
    else end = new Date(start.getTime() + duration);
    const done = occurrence ? f[doneField(occurrence)] === true : f.done === true;
    out.push({
      id: occurrence ? `${item.id}@${occurrence}` : item.id,
      recordId: item.id,
      occurrence,
      kind,
      title: c.title ?? f.title,
      start,
      end,
      allDay,
      memberIds: (c.memberIds ?? (Array.isArray(f.memberIds) ? f.memberIds : [])).filter((m): m is string => typeof m === 'string'),
      location: c.location ?? (typeof f.location === 'string' && f.location ? f.location : undefined),
      notes: c.notes ?? (typeof f.notes === 'string' && f.notes ? f.notes : undefined),
      source: f.source === 'google' || f.source === 'icloud' ? f.source : 'app',
      repeat,
      done: kind === 'task' && done,
      overdue: kind === 'task' && isTaskOverdue(start, allDay, done, now),
      private: item.isPrivate,
      split: item.split,
    });
  }
  return out;
}
