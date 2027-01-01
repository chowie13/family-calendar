// Where items go in the calendar (Greg, 2026-12-28): anything lasting hours is drawn as long as it
// lasts, anything lasting days is one unbroken bar, and items at the same time step in slightly so
// each one's start and end can be seen. Plain logic, so Node's test runner can run it.
import { addDays, DAY_MS, startOfDay } from './dates.ts';
import type { CalendarEvent } from '../types.ts';

/** The last day an item shows on. One that runs a little past midnight (before 6 AM) stays on its first day. */
export function lastDayOf(e: CalendarEvent): Date {
  const first = startOfDay(e.start);
  if (e.kind === 'task' || e.end <= e.start) return first;
  const last = startOfDay(new Date(e.end.getTime() - 1));
  if (e.allDay || last <= first) return last < first ? first : last;
  const nextMorning = new Date(last.getFullYear(), last.getMonth(), last.getDate(), 6);
  return e.end < nextMorning && last.getTime() === addDays(first, 1).getTime() ? first : last;
}

/** Goes in the strip above the hours: all-day items, tasks with no set time, and anything 24 hours or longer. */
export function isStripItem(e: CalendarEvent): boolean {
  return e.allDay || e.end.getTime() - e.start.getTime() >= DAY_MS;
}

export interface Bar {
  event: CalendarEvent;
  /** First and last column it covers, within the row. */
  from: number;
  to: number;
  /** Which line of the row it's on, from the top. */
  lane: number;
  /** It started before this row, or goes on after it, so that end is drawn open. */
  startsBefore: boolean;
  endsAfter: boolean;
}

/** Bars for a row of consecutive days (a week). Each keeps one line across all its days, so it's never broken up. */
export function barsForDays(events: CalendarEvent[], days: Date[]): Bar[] {
  const rowStart = startOfDay(days[0]).getTime();
  const col = (d: Date) => Math.round((startOfDay(d).getTime() - rowStart) / DAY_MS);
  const spans = events
    .map((event) => ({ event, a: col(event.start), b: col(lastDayOf(event)) }))
    .filter((s) => s.b >= 0 && s.a < days.length)
    // Longer ones first within a day, so bars sit at the top and single items fill in below.
    .sort(
      (x, y) =>
        Math.max(0, x.a) - Math.max(0, y.a) ||
        y.b - y.a - (x.b - x.a) ||
        Number(isStripItem(y.event)) - Number(isStripItem(x.event)) ||
        x.event.start.getTime() - y.event.start.getTime() ||
        x.event.title.localeCompare(y.event.title),
    );
  const laneEnds: number[] = [];
  return spans.map(({ event, a, b }) => {
    const from = Math.max(0, a);
    const to = Math.min(days.length - 1, b);
    let lane = laneEnds.findIndex((end) => end < from);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = to;
    return { event, from, to, lane, startsBefore: a < 0, endsAfter: b > days.length - 1 };
  });
}

/** With room for `lanes` lines, how many items each day can't show ("+2"). The last line is kept free for that note. */
export function fitBars(bars: Bar[], lanes: number, dayCount: number): { shown: Bar[]; hidden: number[] } {
  const total = Array.from({ length: dayCount }, () => 0);
  for (const b of bars) for (let i = b.from; i <= b.to; i++) total[i] = Math.max(total[i], b.lane + 1);
  // A bar that lands on a full day's last line would cover its note, so it's counted there instead.
  const shown = bars.filter((b) => {
    if (b.lane >= lanes) return false;
    if (b.lane < lanes - 1) return true;
    for (let i = b.from; i <= b.to; i++) if (total[i] > lanes) return false;
    return true;
  });
  const hidden = total.map((_, i) => bars.filter((b) => b.from <= i && b.to >= i && !shown.includes(b)).length);
  return { shown, hidden };
}

export interface Block {
  event: CalendarEvent;
  /** Minutes from midnight, cut to this day. */
  top: number;
  bottom: number;
  left: number;
  width: number;
  startsBefore: boolean;
  endsAfter: boolean;
}

export interface BlockOptions {
  /** Column width and the step for overlapping items, in dp. */
  width: number;
  indent: number;
  /** The shortest a block is drawn, in minutes, so short items stay readable. */
  minMinutes: number;
}

/** Items starting this close together would hide each other's title, so they share the width instead of stepping in. */
const SAME_TIME_MIN = 30;

/**
 * Timed items for one day. One that starts while another is on steps in slightly and sits on top,
 * leaving the first one's edge visible down to its end. Ones starting at about the same time go
 * side by side.
 */
export function blocksForDay(events: CalendarEvent[], day: Date, o: BlockOptions): Block[] {
  const d0 = startOfDay(day);
  const d1 = addDays(d0, 1);
  // Wall-clock minutes, so days with a clock change still line up with the hour lines.
  const minutes = (t: Date) => (t <= d0 ? 0 : t >= d1 ? 1440 : t.getHours() * 60 + t.getMinutes());
  const items = events
    .filter((e) => !isStripItem(e) && (e.start < d1 && (e.end > d0 || e.start >= d0)))
    .map((event) => {
      const end = event.kind === 'task' ? event.start : event.end;
      const top = Math.min(minutes(event.start), 1440 - o.minMinutes);
      return { event, top, bottom: Math.max(top + o.minMinutes, minutes(end)), startsBefore: event.start < d0, endsAfter: end > d1 };
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom || a.event.title.localeCompare(b.event.title));

  type Item = (typeof items)[number];
  type Group = { first: number; members: Item[]; under: Item | null };
  const groups: Group[] = [];
  for (const it of items) {
    const on = (g: Group) => g.members.filter((m) => m.bottom > it.top);
    const last = groups[groups.length - 1];
    if (last && it.top - last.first < SAME_TIME_MIN && on(last).length > 0) {
      last.members.push(it);
      continue;
    }
    // Step in from the rightmost item still on, so every one's left edge stays visible.
    let under: Item | null = null;
    for (const g of groups) for (const m of on(g)) under = m;
    groups.push({ first: it.top, members: [it], under });
  }

  const placed = new Map<Item, Block>();
  const out: Block[] = [];
  for (const g of groups) {
    const base = g.under ? (placed.get(g.under) as Block).left + o.indent : 0;
    const left = Math.min(base, o.width * 0.6);
    const share = (o.width - left) / g.members.length;
    g.members.forEach((m, i) => {
      const b: Block = { ...m, left: left + i * share, width: share };
      placed.set(m, b);
      out.push(b);
    });
  }
  return out;
}
