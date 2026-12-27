/// <reference types="node" />
// Run with: npm test  (Node's built-in test runner; no extra packages)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  addMonths,
  formatTime,
  isSameDay,
  monthGridDays,
  overlapsDay,
  startOfWeek,
  weekDays,
} from '../src/lib/dates.ts';

test('startOfWeek goes back to Sunday by default', () => {
  const wed = new Date(2026, 10, 25, 15, 30); // Wed Nov 25 2026
  const start = startOfWeek(wed);
  assert.equal(start.getDay(), 0);
  assert.ok(isSameDay(start, new Date(2026, 10, 22)));
  assert.equal(start.getHours(), 0);
});

test('startOfWeek can start on Monday', () => {
  const sun = new Date(2026, 10, 29);
  assert.ok(isSameDay(startOfWeek(sun, 1), new Date(2026, 10, 23)));
});

test('weekDays returns 7 consecutive days', () => {
  const days = weekDays(new Date(2026, 10, 25));
  assert.equal(days.length, 7);
  assert.ok(isSameDay(days[6], new Date(2026, 10, 28)));
});

test('monthGridDays covers the month in whole weeks', () => {
  const days = monthGridDays(new Date(2026, 10, 15)); // November 2026 starts on a Sunday
  assert.equal(days.length % 7, 0);
  assert.ok(isSameDay(days[0], new Date(2026, 10, 1)));
  assert.ok(isSameDay(days[days.length - 1], new Date(2026, 11, 5)));
});

test('addMonths clamps to the end of shorter months', () => {
  assert.ok(isSameDay(addMonths(new Date(2026, 0, 31), 1), new Date(2026, 1, 28)));
  assert.ok(isSameDay(addMonths(new Date(2026, 11, 15), 1), new Date(2027, 0, 15)));
});

test('overlapsDay handles multi-day, all-day and zero-length events', () => {
  const day = new Date(2026, 10, 25);
  // All-day event on the 25th: midnight to the next midnight.
  assert.ok(overlapsDay(new Date(2026, 10, 25), new Date(2026, 10, 26), day));
  assert.ok(!overlapsDay(new Date(2026, 10, 25), new Date(2026, 10, 26), addDays(day, 1)));
  // Trip spanning three days.
  assert.ok(overlapsDay(new Date(2026, 10, 24, 18), new Date(2026, 10, 27, 10), day));
  // Reminder with no duration.
  const at = new Date(2026, 10, 25, 9);
  assert.ok(overlapsDay(at, at, day));
});

test('formatTime uses 12-hour clock', () => {
  assert.equal(formatTime(new Date(2026, 0, 1, 0, 0)), '12 AM');
  assert.equal(formatTime(new Date(2026, 0, 1, 9, 5)), '9:05 AM');
  assert.equal(formatTime(new Date(2026, 0, 1, 12, 0)), '12 PM');
  assert.equal(formatTime(new Date(2026, 0, 1, 18, 30)), '6:30 PM');
});

test('formatTime can use a 24-hour clock', () => {
  assert.equal(formatTime(new Date(2026, 0, 1, 9, 5), true), '09:05');
  assert.equal(formatTime(new Date(2026, 0, 1, 18, 30), true), '18:30');
});
