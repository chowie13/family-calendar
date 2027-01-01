/// <reference types="node" />
// How items are laid out: bars across days, lengths by time, and overlapping items stepping in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barsForDays, blocksForDay, fitBars, lastDayOf } from '../src/lib/layout.ts';
import { addDays } from '../src/lib/dates.ts';
import type { CalendarEvent } from '../src/types.ts';

const at = (d: number, h = 0, m = 0) => new Date(2027, 0, d, h, m);
const ev = (title: string, start: Date, end: Date, o: Partial<CalendarEvent> = {}) =>
  ({ id: title, title, start, end, allDay: false, kind: 'appointment', memberIds: [], ...o }) as CalendarEvent;
const allDay = (title: string, from: number, to: number) => ev(title, at(from), at(to + 1), { allDay: true });
const week = Array.from({ length: 7 }, (_, i) => addDays(at(10), i)); // Sun Jan 10 – Sat Jan 16
const o = { width: 100, indent: 10, minMinutes: 30 };
const box = (e: CalendarEvent[], day = at(12)) => blocksForDay(e, day, o).map((b) => [b.event.title, b.top / 60, b.bottom / 60, b.left, b.width]);

test('an item lasting days is one bar on one line, cut at the edges of the week', () => {
  const bars = barsForDays([allDay('Trip', 8, 12), allDay('Visit', 15, 18), ev('Dentist', at(11, 9), at(11, 10))], week);
  const show = bars.map((b) => [b.event.title, b.from, b.to, b.lane, b.startsBefore, b.endsAfter]);
  assert.deepEqual(show, [['Trip', 0, 2, 0, true, false], ['Dentist', 1, 1, 1, false, false], ['Visit', 5, 6, 0, false, true]]);
});

test('a timed item over several days spans them; one just past midnight stays on its day', () => {
  assert.equal(lastDayOf(ev('Camp', at(15, 18), at(17, 10))).getDate(), 17);
  assert.equal(lastDayOf(ev('Sleepover', at(15, 18), at(16, 10))).getDate(), 16);
  assert.equal(lastDayOf(ev('Party', at(15, 20), at(16, 1))).getDate(), 15);
  assert.equal(lastDayOf(ev('Until midnight', at(15, 20), at(16))).getDate(), 15);
  assert.equal(lastDayOf(allDay('One day', 15, 15)).getDate(), 15);
});

test('when a day is full, its last line says how many more there are', () => {
  const five = ['a', 'b', 'c', 'd', 'e'].map((t, i) => ev(t, at(12, 8 + i), at(12, 9 + i)));
  const { shown, hidden } = fitBars(barsForDays(five, week), 3, 7);
  assert.equal(shown.length, 2);
  assert.deepEqual(hidden, [0, 0, 3, 0, 0, 0, 0]);
  assert.equal(fitBars(barsForDays(five.slice(0, 3), week), 3, 7).shown.length, 3); // exactly fits
});

test('items are as tall as they are long, and short ones stay readable', () => {
  assert.deepEqual(box([ev('Work', at(12, 9), at(12, 17)), ev('Call', at(12, 18), at(12, 18, 5))]), [['Work', 9, 17, 0, 100], ['Call', 18, 18.5, 0, 100]]);
});

test('an item starting during another steps in slightly, and again for a third', () => {
  assert.deepEqual(box([ev('Work', at(12, 9), at(12, 17)), ev('Lunch', at(12, 12), at(12, 14)), ev('Call', at(12, 13), at(12, 13, 30))]), [
    ['Work', 9, 17, 0, 100],
    ['Lunch', 12, 14, 10, 90],
    ['Call', 13, 13.5, 20, 80],
  ]);
  // Once lunch is over, the next one steps in only from work.
  assert.equal(box([ev('Work', at(12, 9), at(12, 17)), ev('Lunch', at(12, 12), at(12, 13)), ev('Pickup', at(12, 15), at(12, 16))])[2][3], 10);
});

test('items at the same time go side by side; back-to-back ones take the full width', () => {
  assert.deepEqual(box([ev('A', at(12, 9), at(12, 10)), ev('B', at(12, 9), at(12, 11))]).map((b) => [b[0], b[3], b[4]]), [['B', 0, 50], ['A', 50, 50]]);
  assert.deepEqual(box([ev('A', at(12, 9), at(12, 10)), ev('B', at(12, 10), at(12, 11))]).map((b) => [b[3], b[4]]), [[0, 100], [0, 100]]);
});

test('no two items ever hide each other completely', () => {
  const many = Array.from({ length: 40 }, (_, i) => ev(`e${i}`, at(12, (i * 7) % 20, (i * 25) % 60), at(12, Math.min(23, ((i * 7) % 20) + 1 + (i % 4)), 30)));
  const blocks = blocksForDay(many, at(12), { width: 160, indent: 10, minMinutes: 30 });
  for (const b of blocks) assert.ok(b.width > 5 && b.left >= 0 && b.left + b.width <= 160.01, `${b.event.title} fits`);
  assert.equal(new Set(blocks.map((b) => `${b.top}|${b.left.toFixed(2)}|${b.width.toFixed(2)}`)).size, blocks.length);
});

test('an item past midnight shows on both days, joined at the edge', () => {
  const night = ev('Night shift', at(12, 22), at(13, 6));
  assert.deepEqual(box([night], at(12)), [['Night shift', 22, 24, 0, 100]]);
  assert.deepEqual(box([night], at(13)), [['Night shift', 0, 6, 0, 100]]);
  assert.equal(blocksForDay([night], at(12), o)[0].endsAfter, true);
  assert.equal(blocksForDay([night], at(13), o)[0].startsBefore, true);
});

test('all-day items, untimed tasks and anything a day or longer go in the strip, not the hours', () => {
  assert.deepEqual(box([allDay('Trip', 11, 13), ev('Camp', at(11, 9), at(13, 9)), ev('Bins', at(12), at(12), { kind: 'task', allDay: true })]), []);
  assert.deepEqual(box([ev('Pay rent', at(12, 23, 50), at(12, 23, 50), { kind: 'task' })]), [['Pay rent', 23.5, 24, 0, 100]]);
});
