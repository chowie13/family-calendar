/// <reference types="node" />
// The All view (date order, overdue included) and how dates and times are written out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Actions } from '../src/core/actions.ts';
import { setupFamily } from '../src/core/hub.ts';
import { createMemoryDatabase } from '../src/core/storage/memory.ts';
import { addItem, setDone, type ItemEdit } from '../src/data/itemActions.ts';
import { createLocalCalendarStore } from '../src/data/localStore.ts';
import { agendaDays, describeWhen, relativeDay, textOn } from '../src/lib/agenda.ts';
import type { CalendarEvent } from '../src/types.ts';
import { FakeClock, nodeRandom } from './helpers.mts';

const at = (d: number, h = 0, m = 0) => new Date(2027, 0, d, h, m).getTime();
const now = new Date(2027, 0, 10, 12);
const today = new Date(2027, 0, 10);

function home() {
  const clock = new FakeClock(now.getTime());
  const hub = setupFamily({
    db: createMemoryDatabase(), clock, random: nodeRandom, deviceId: 'd',
    setup: { familyName: 'F', device: { id: 'd', name: 'x', platform: 'a', signPub: 'aa', mode: 'mobile' }, firstParent: { id: 'g', name: 'G', color: '#3B7DD8' } },
  });
  const actions = new Actions(hub);
  const store = createLocalCalendarStore(hub, () => new Date(clock.now()));
  const add = (o: Partial<ItemEdit>) => addItem(actions, 'g', { kind: 'task', title: 'T', start: at(5), end: at(5), allDay: true, memberIds: [], location: '', notes: '', repeat: null, ...o }, false);
  const all = () => {
    let overdue: CalendarEvent[] = [];
    let upcoming: CalendarEvent[] = [];
    store.subscribeOverdue(today, (e) => (overdue = e))();
    store.subscribeEvents(today, new Date(2027, 3, 11), (e) => (upcoming = e))();
    return agendaDays(overdue, upcoming, today).map((d) => `${d.key}${d.overdue ? '!' : ''}: ${d.items.map((e) => e.title).join(', ')}`);
  };
  return { actions, store, add, all };
}

test('everything in date order: overdue tasks first, then today, then later', () => {
  const h = home();
  h.add({ title: 'Later task', start: at(20), end: at(20) });
  h.add({ title: 'Missed second', start: at(8), end: at(8) });
  h.add({ title: 'Missed first', start: at(3, 9), end: at(3, 9), allDay: false });
  h.add({ title: 'Old appointment', kind: 'appointment', start: at(4, 9), end: at(4, 10), allDay: false });
  h.add({ title: 'Dentist', kind: 'appointment', start: at(12, 9), end: at(12, 10), allDay: false });
  h.add({ title: 'Trip', kind: 'appointment', start: at(9), end: at(13), allDay: true });
  assert.deepEqual(h.all(), ['2027-01-03!: Missed first', '2027-01-08!: Missed second', '2027-01-10: Trip', '2027-01-12: Dentist', '2027-01-20: Later task']);
});

test('ticked-off tasks leave the overdue list; today is always there', () => {
  const h = home();
  h.add({ title: 'Missed' });
  let overdue: CalendarEvent[] = [];
  h.store.subscribeOverdue(today, (e) => (overdue = e));
  assert.equal(overdue.length, 1);
  assert.equal(overdue[0].overdue, true);
  setDone(h.actions, 'g', overdue[0], true);
  assert.equal(overdue.length, 0);
  assert.deepEqual(h.all(), ['2027-01-10: ']);
});

test('a repeating task shows only its latest missed one, and none once that is done', () => {
  const h = home();
  h.add({ title: 'Plants', start: at(1), end: at(1), repeat: { freq: 'daily', interval: 1, end: { type: 'until', date: '2027-01-09' } } });
  assert.deepEqual(h.all(), ['2027-01-09!: Plants', '2027-01-10: ']);
  let overdue: CalendarEvent[] = [];
  h.store.subscribeOverdue(today, (e) => (overdue = e))();
  setDone(h.actions, 'g', overdue[0], true);
  assert.deepEqual(h.all(), ['2027-01-10: ']);
});

test('dates and times for the details screen', () => {
  const e = (o: Partial<CalendarEvent>) => ({ kind: 'appointment', allDay: false, start: new Date(at(12, 16, 30)), end: new Date(at(12, 18)), ...o }) as CalendarEvent;
  assert.deepEqual(describeWhen(e({}), now, false), { date: 'Tuesday, January 12', time: '4:30 PM – 6 PM', relative: 'In 2 days' });
  assert.equal(describeWhen(e({}), now, true).time, '16:30 – 18:00');
  assert.equal(describeWhen(e({ end: new Date(at(13, 1)) }), now, false).time, '4:30 PM – Wed, Jan 13, 1 AM');
  assert.deepEqual(describeWhen(e({ allDay: true, start: new Date(at(12)), end: new Date(at(15)) }), now, false), { date: 'Tue, Jan 12 – Thu, Jan 14', time: 'All day, 3 days', relative: 'In 2 days' });
  assert.equal(describeWhen(e({ allDay: true, start: new Date(at(12)), end: new Date(at(13)) }), now, false).time, 'All day');
  assert.deepEqual(describeWhen(e({ kind: 'task', allDay: true, start: new Date(at(9)), end: new Date(at(9)) }), now, false), { date: 'Saturday, January 9', time: null, relative: 'Yesterday' });
  assert.equal(describeWhen(e({ start: new Date(2028, 0, 4, 9), end: new Date(2028, 0, 4, 9) }), now, false).date, 'Tuesday, January 4, 2028');
  assert.equal(relativeDay(new Date(at(11)), now), 'Tomorrow');
  assert.equal(relativeDay(new Date(at(5)), now), '5 days ago');
});

test('text is dark on light colors and white on dark ones', () => {
  assert.equal(textOn('#E0A21B'), '#2B2A28');
  assert.equal(textOn('#3B7DD8'), '#FFFFFF');
  assert.equal(textOn('#D9534F'), '#FFFFFF');
});
