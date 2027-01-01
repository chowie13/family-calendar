// The "All" view (everything in date order, overdue tasks included) and how an item's date and
// time are written out. Plain date logic, so Node's test runner can run it.
import { addDays, DAY_MS, formatTime, isSameDay, MONTH_NAMES, startOfDay, WEEKDAY_NAMES } from './dates.ts';
import { dateKey } from './recurrence.ts';
import type { CalendarEvent } from '../types.ts';

export interface AgendaDay {
  key: string;
  date: Date;
  /** Before today: tasks that weren't ticked off. */
  overdue: boolean;
  items: CalendarEvent[];
}

/** All-day first, then by time, then by title. */
export function compareItems(a: CalendarEvent, b: CalendarEvent): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title);
}

/**
 * Tasks missed before today, from all of one stored item's past occurrences. A repeating task shows
 * only its latest one, and only if that wasn't done, so a daily task doesn't fill the list (Claude's choice).
 */
export function missedTasks(past: CalendarEvent[], today: Date): CalendarEvent[] {
  const tasks = past.filter((e) => e.kind === 'task' && e.start < today).sort((a, b) => a.start.getTime() - b.start.getTime());
  const latest = tasks[tasks.length - 1];
  return latest && !latest.done ? [latest] : [];
}

/** Days in order: overdue ones first, then today (always there), then every later day with something on it. */
export function agendaDays(overdue: CalendarEvent[], upcoming: CalendarEvent[], today: Date): AgendaDay[] {
  const days = new Map<string, AgendaDay>();
  const day = (date: Date) => {
    const key = dateKey(date);
    let d = days.get(key);
    if (!d) days.set(key, (d = { key, date: startOfDay(date), overdue: date < today, items: [] }));
    return d;
  };
  day(today);
  for (const e of overdue) day(e.start).items.push(e);
  // Something that started earlier and is still going shows under today.
  for (const e of upcoming) if (!(e.kind === 'task' && e.start < today)) day(e.start < today ? today : e.start).items.push(e);
  const out = [...days.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const d of out) d.items.sort(compareItems);
  return out;
}

const daysApart = (from: Date, to: Date) => Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);

/** "Today", "Tomorrow", "In 5 days", "Yesterday", "3 days ago". */
export function relativeDay(d: Date, now: Date): string {
  const n = daysApart(now, d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

/** "Tuesday, January 5", with the year when it isn't this one. */
export function longDate(d: Date, now: Date): string {
  const year = d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`;
  return `${WEEKDAY_NAMES[d.getDay()]}, ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}${year}`;
}

function shortDate(d: Date): string {
  return `${WEEKDAY_NAMES[d.getDay()].slice(0, 3)}, ${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}

/** When an item is, for its details: the date, the time, and how far off it is. */
export function describeWhen(e: CalendarEvent, now: Date, clock24: boolean): { date: string; time: string | null; relative: string } {
  const relative = relativeDay(e.start, now);
  if (e.kind === 'task') {
    return { date: longDate(e.start, now), time: e.allDay ? null : `By ${formatTime(e.start, clock24)}`, relative };
  }
  if (e.allDay) {
    const last = addDays(e.end, -1);
    const n = daysApart(e.start, last) + 1;
    return n > 1
      ? { date: `${shortDate(e.start)} – ${shortDate(last)}`, time: `All day, ${n} days`, relative }
      : { date: longDate(e.start, now), time: 'All day', relative };
  }
  const from = formatTime(e.start, clock24);
  const to = formatTime(e.end, clock24);
  if (e.end.getTime() === e.start.getTime()) return { date: longDate(e.start, now), time: from, relative };
  return { date: longDate(e.start, now), time: isSameDay(e.start, e.end) ? `${from} – ${to}` : `${from} – ${shortDate(e.end)}, ${to}`, relative };
}

/** Black or white, whichever is easier to read on a color. */
export function textOn(hex: string): string {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.36 ? '#2B2A28' : '#FFFFFF';
}
