// Date helpers for the calendar. Everything works in the device's local time.
// This file has no imports so the tests can run it directly with Node.

/** 0 = Sunday (US style). Change to 1 to start weeks on Monday. */
export const WEEK_STARTS_ON = 0;

export const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Adds calendar days, staying at the same clock time across daylight saving changes. */
export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export function addMonths(d: Date, months: number): Date {
  // Clamp to the last day of the target month (Jan 31 + 1 month = Feb 28/29).
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), lastDay));
  return target;
}

export function startOfWeek(d: Date, weekStartsOn = WEEK_STARTS_ON): Date {
  const day = startOfDay(d);
  const diff = (day.getDay() - weekStartsOn + 7) % 7;
  return addDays(day, -diff);
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** The days shown in a week view: 7 days from the start of the week. */
export function weekDays(d: Date, weekStartsOn = WEEK_STARTS_ON): Date[] {
  const start = startOfWeek(d, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * The days shown in a month grid: whole weeks covering the month,
 * so the grid starts and ends on the edges of a week (5 or 6 rows).
 */
export function monthGridDays(d: Date, weekStartsOn = WEEK_STARTS_ON): Date[] {
  const first = startOfMonth(d);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const start = startOfWeek(first, weekStartsOn);
  const end = addDays(startOfWeek(last, weekStartsOn), 6);
  const days: Date[] = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/** True when the time range [start, end) touches the given day. */
export function overlapsDay(start: Date, end: Date, day: Date): boolean {
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  // A zero-length event (start === end) still shows on its day.
  if (start.getTime() === end.getTime()) return start >= dayStart && start < dayEnd;
  return start < dayEnd && end > dayStart;
}

/** "9:30 AM", or "9 AM" on the hour; with the 24-hour clock, "09:30". */
export function formatTime(d: Date, clock24 = false): string {
  const h = d.getHours();
  const m = d.getMinutes();
  if (clock24) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const suffix = h < 12 ? 'AM' : 'PM';
  return m === 0 ? `${hour12} ${suffix}` : `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
