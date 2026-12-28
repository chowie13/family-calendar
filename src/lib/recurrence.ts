// Repeating appointments and tasks (docs/decisions/calendar.md, Greg 2026-12-28):
// daily, weekly on chosen days, every N weeks or months, monthly by date or weekday, yearly;
// ending never, on a date, or after a number of times. Everything is in the device's local time.
// Only imports dates.ts, so Node's test runner can run it directly.
import { addDays, startOfDay, startOfWeek } from './dates.ts';

export type RepeatEnd =
  | { type: 'never' }
  /** Last day it can happen on, inclusive, as YYYY-MM-DD. */
  | { type: 'until'; date: string }
  | { type: 'count'; count: number };

export interface RepeatRule {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  /** Every N days, weeks, months or years. */
  interval: number;
  /** Weekly: the weekdays (0 = Sunday). Defaults to the first one's weekday. */
  weekdays?: number[];
  /** Monthly: the same date (the 15th) or the same weekday (the 2nd Tuesday). */
  monthlyBy?: 'date' | 'weekday';
  end: RepeatEnd;
}

/** A day as YYYY-MM-DD, in local time. Identifies one occurrence of a repeating item. */
export function dateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Local midnight of a YYYY-MM-DD key. */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Which week of the month a date falls in: 1–4, or 5 meaning "last". */
export function weekOfMonth(d: Date): number {
  return Math.min(5, Math.ceil(d.getDate() / 7));
}

function withTime(day: Date, time: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes(), time.getSeconds(), time.getMilliseconds());
}

/** The nth (1–4) or last (5) given weekday of a month, or null. */
function nthWeekday(year: number, month: number, weekday: number, n: number): Date | null {
  if (n >= 5) {
    const last = new Date(year, month + 1, 0);
    return addDays(last, -((last.getDay() - weekday + 7) % 7));
  }
  const first = new Date(year, month, 1);
  const d = addDays(first, (weekday - first.getDay() + 7) % 7 + (n - 1) * 7);
  return d.getMonth() === month ? d : null;
}

/** Every start time the rule produces, in order, from the first one on. */
function* generate(first: Date, rule: RepeatRule): Generator<Date> {
  const interval = Math.max(1, Math.floor(rule.interval || 1));
  if (rule.freq === 'daily') {
    for (let k = 0; ; k++) yield addDays(first, k * interval);
  }
  if (rule.freq === 'weekly') {
    const days = [...new Set(rule.weekdays?.length ? rule.weekdays : [first.getDay()])].sort((a, b) => a - b);
    const week0 = startOfWeek(first, 0);
    const firstDay = startOfDay(first);
    for (let w = 0; ; w++) {
      const weekStart = addDays(week0, w * 7 * interval);
      for (const wd of days) {
        const day = addDays(weekStart, wd);
        if (day >= firstDay) yield withTime(day, first);
      }
    }
  }
  if (rule.freq === 'monthly') {
    const byWeekday = rule.monthlyBy === 'weekday';
    const n = weekOfMonth(first);
    for (let k = 0; ; k++) {
      const y = first.getFullYear();
      const m = first.getMonth() + k * interval;
      if (byWeekday) {
        const day = nthWeekday(new Date(y, m, 1).getFullYear(), new Date(y, m, 1).getMonth(), first.getDay(), n);
        if (day) yield withTime(day, first);
      } else {
        const d = new Date(y, m, first.getDate(), first.getHours(), first.getMinutes());
        // Months without that date (e.g. the 31st) are skipped (Claude's choice).
        if (d.getDate() === first.getDate()) yield d;
      }
    }
  }
  if (rule.freq === 'yearly') {
    for (let k = 0; ; k++) {
      const d = new Date(first.getFullYear() + k * interval, first.getMonth(), first.getDate(), first.getHours(), first.getMinutes());
      // February 29 only happens in leap years.
      if (d.getMonth() === first.getMonth()) yield d;
    }
  }
}

/** Safety limit on how many occurrences one item can produce. */
const MAX_STEPS = 20_000;

/**
 * Start times of the occurrences that touch [from, to). `durationMs` is how long each lasts.
 * A non-repeating item (rule null) is its one start time.
 */
export function occurrences(first: Date, rule: RepeatRule | null, from: Date, to: Date, durationMs = 0): Date[] {
  const touches = (s: Date) => {
    const e = s.getTime() + durationMs;
    return s < to && (e > from.getTime() || s >= from);
  };
  if (!rule) return touches(first) ? [first] : [];
  const out: Date[] = [];
  const until = rule.end.type === 'until' ? rule.end.date : null;
  const count = rule.end.type === 'count' ? Math.max(1, rule.end.count) : Infinity;
  let made = 0;
  for (const s of generate(first, rule)) {
    if (made >= count || made >= MAX_STEPS) break;
    if (until && dateKey(s) > until) break;
    if (s >= to) break;
    made++;
    if (touches(s)) out.push(s);
  }
  return out;
}

/** The last day a rule can produce, as a key, or null if it never ends. Used to index items by date. */
export function lastPossibleDay(first: Date, rule: RepeatRule): string | null {
  if (rule.end.type === 'never') return null;
  if (rule.end.type === 'until') return rule.end.date;
  let last = first;
  let n = 0;
  for (const s of generate(first, rule)) {
    last = s;
    if (++n >= Math.min(rule.end.count, MAX_STEPS)) break;
  }
  return dateKey(last);
}

/** The day of the first occurrence, which can be after the start date (e.g. weekly on Tuesdays, starting on a Monday). */
export function firstOccurrence(first: Date, rule: RepeatRule): string {
  for (const s of generate(first, rule)) return dateKey(s);
  return dateKey(first);
}

/** The same rule moved by some days: Tuesdays become Wednesdays, and its last day moves along. */
export function shiftRule(rule: RepeatRule, days: number): RepeatRule {
  if (days === 0) return rule;
  return {
    ...rule,
    ...(rule.weekdays ? { weekdays: rule.weekdays.map((d) => (((d + days) % 7) + 7) % 7).sort((a, b) => a - b) } : {}),
    end: rule.end.type === 'until' ? { type: 'until', date: dateKey(addDays(parseDateKey(rule.end.date), days)) } : rule.end,
  };
}

/** The occurrences before a given one: how many of a counted rule are used up. */
export function countBefore(first: Date, rule: RepeatRule, beforeKey: string): number {
  let n = 0;
  for (const s of generate(first, rule)) {
    if (dateKey(s) >= beforeKey || n >= MAX_STEPS) break;
    n++;
  }
  return n;
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORDINAL = ['', '1st', '2nd', '3rd', '4th', 'last'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function nth(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

/** A short description, e.g. "Every 2 weeks on Tue, Thu, until Mar 1, 2027". */
export function describeRepeat(rule: RepeatRule, first: Date): string {
  const i = Math.max(1, rule.interval || 1);
  let s: string;
  switch (rule.freq) {
    case 'daily':
      s = i === 1 ? 'Every day' : `Every ${i} days`;
      break;
    case 'weekly': {
      const days = (rule.weekdays?.length ? rule.weekdays : [first.getDay()]).slice().sort((a, b) => a - b);
      s = `${i === 1 ? 'Every week' : `Every ${i} weeks`} on ${days.map((d) => DAY_SHORT[d]).join(', ')}`;
      break;
    }
    case 'monthly':
      s = `${i === 1 ? 'Every month' : `Every ${i} months`} on the ${
        rule.monthlyBy === 'weekday' ? `${ORDINAL[weekOfMonth(first)]} ${DAY_LONG[first.getDay()]}` : nth(first.getDate())
      }`;
      break;
    case 'yearly':
      s = i === 1 ? `Every year on ${MONTH_SHORT[first.getMonth()]} ${first.getDate()}` : `Every ${i} years on ${MONTH_SHORT[first.getMonth()]} ${first.getDate()}`;
      break;
  }
  if (rule.end.type === 'until') {
    const d = parseDateKey(rule.end.date);
    s += `, until ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  } else if (rule.end.type === 'count') {
    s += `, ${rule.end.count} ${rule.end.count === 1 ? 'time' : 'times'}`;
  }
  return s;
}
