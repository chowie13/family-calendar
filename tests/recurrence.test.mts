/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countBefore, dateKey, describeRepeat, lastPossibleDay, occurrences, type RepeatRule } from '../src/lib/recurrence.ts';

const keys = (ds: Date[]) => ds.map(dateKey);
const rule = (r: Partial<RepeatRule>): RepeatRule => ({ freq: 'daily', interval: 1, end: { type: 'never' }, ...r });
const Y = 2027;

test('daily and every N days, keeping the clock time', () => {
  const first = new Date(Y, 0, 1, 9, 30);
  const got = occurrences(first, rule({}), new Date(Y, 0, 1), new Date(Y, 0, 4));
  assert.deepEqual(keys(got), ['2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(got[2].getHours(), 9);
  assert.equal(got[2].getMinutes(), 30);
  assert.deepEqual(keys(occurrences(first, rule({ interval: 3 }), new Date(Y, 0, 1), new Date(Y, 0, 11))), ['2027-01-01', '2027-01-04', '2027-01-07', '2027-01-10']);
});

test('weekly on chosen days, and every 2 weeks', () => {
  const first = new Date(Y, 0, 5, 16, 30); // Tue Jan 5 2027
  const tueThu = rule({ freq: 'weekly', weekdays: [2, 4] });
  assert.deepEqual(keys(occurrences(first, tueThu, new Date(Y, 0, 1), new Date(Y, 0, 17))), ['2027-01-05', '2027-01-07', '2027-01-12', '2027-01-14']);
  const biweekly = rule({ freq: 'weekly', interval: 2 });
  assert.deepEqual(keys(occurrences(first, biweekly, new Date(Y, 0, 1), new Date(Y, 1, 3))), ['2027-01-05', '2027-01-19', '2027-02-02']);
  // Days before the first one in its own week don't count.
  const monFri = rule({ freq: 'weekly', weekdays: [1, 5] });
  assert.deepEqual(keys(occurrences(first, monFri, new Date(Y, 0, 1), new Date(Y, 0, 12))), ['2027-01-08', '2027-01-11']);
});

test('monthly by date skips months without that date', () => {
  const first = new Date(Y, 0, 31, 10);
  const got = occurrences(first, rule({ freq: 'monthly' }), new Date(Y, 0, 1), new Date(Y, 4, 1));
  assert.deepEqual(keys(got), ['2027-01-31', '2027-03-31']);
  const q = rule({ freq: 'monthly', interval: 3 });
  assert.deepEqual(keys(occurrences(new Date(Y, 0, 15), q, new Date(Y, 0, 1), new Date(Y, 11, 31))), ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']);
});

test('monthly by weekday: the 2nd Tuesday, or the last one', () => {
  const second = new Date(Y, 0, 12); // 2nd Tuesday of Jan 2027
  const r = rule({ freq: 'monthly', monthlyBy: 'weekday' });
  assert.deepEqual(keys(occurrences(second, r, new Date(Y, 0, 1), new Date(Y, 3, 1))), ['2027-01-12', '2027-02-09', '2027-03-09']);
  const last = new Date(Y, 0, 29); // 5th Friday of Jan 2027 = last Friday
  assert.deepEqual(keys(occurrences(last, r, new Date(Y, 0, 1), new Date(Y, 3, 1))), ['2027-01-29', '2027-02-26', '2027-03-26']);
  assert.equal(describeRepeat(r, last), 'Every month on the last Friday');
});

test('yearly, with February 29 only in leap years', () => {
  const leap = new Date(2028, 1, 29);
  assert.deepEqual(keys(occurrences(leap, rule({ freq: 'yearly' }), new Date(2028, 0, 1), new Date(2033, 0, 1))), ['2028-02-29', '2032-02-29']);
});

test('ending on a date or after a number of times', () => {
  const first = new Date(Y, 0, 1);
  const until = rule({ end: { type: 'until', date: '2027-01-03' } });
  assert.deepEqual(keys(occurrences(first, until, new Date(Y, 0, 1), new Date(Y, 1, 1))), ['2027-01-01', '2027-01-02', '2027-01-03']);
  const three = rule({ freq: 'weekly', end: { type: 'count', count: 3 } });
  assert.deepEqual(keys(occurrences(first, three, new Date(Y, 0, 10), new Date(Y, 5, 1))), ['2027-01-15']);
  assert.equal(lastPossibleDay(first, three), '2027-01-15');
  assert.equal(lastPossibleDay(first, rule({})), null);
  assert.equal(countBefore(first, three, '2027-01-15'), 2);
});

test('an occurrence that started before the window but is still going counts', () => {
  const first = new Date(Y, 0, 1, 22);
  const got = occurrences(first, rule({}), new Date(Y, 0, 3), new Date(Y, 0, 4), 4 * 3600_000);
  assert.deepEqual(keys(got), ['2027-01-02', '2027-01-03']);
});

test('no rule: just the one time', () => {
  const at = new Date(Y, 0, 5, 9);
  assert.equal(occurrences(at, null, new Date(Y, 0, 5), new Date(Y, 0, 6)).length, 1);
  assert.equal(occurrences(at, null, new Date(Y, 0, 6), new Date(Y, 0, 7)).length, 0);
});

test('descriptions', () => {
  const tue = new Date(Y, 0, 5);
  assert.equal(describeRepeat(rule({ freq: 'weekly', weekdays: [4, 2] }), tue), 'Every week on Tue, Thu');
  assert.equal(describeRepeat(rule({ freq: 'monthly', interval: 3, end: { type: 'count', count: 4 } }), new Date(Y, 0, 15)), 'Every 3 months on the 15th, 4 times');
  assert.equal(describeRepeat(rule({ end: { type: 'until', date: '2027-03-01' } }), tue), 'Every day, until Mar 1, 2027');
});
