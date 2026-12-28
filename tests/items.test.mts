/// <reference types="node" />
// Appointments and tasks: adding, repeats, "this one / following / all", deleting, ticking off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Actions } from '../src/core/actions.ts';
import { setupFamily } from '../src/core/hub.ts';
import { createMemoryDatabase } from '../src/core/storage/memory.ts';
import { addItem, deleteItem, editItem, setDone, type ItemEdit } from '../src/data/itemActions.ts';
import { createLocalCalendarStore } from '../src/data/localStore.ts';
import { dateKey } from '../src/lib/recurrence.ts';
import type { CalendarEvent } from '../src/types.ts';
import { FakeClock, makeFamily, nodeRandom } from './helpers.mts';

function home(mode: 'mobile' | 'stationary' = 'mobile') {
  const clock = new FakeClock(new Date(2027, 0, 4, 12).getTime());
  const hub = setupFamily({
    db: createMemoryDatabase(), clock, random: nodeRandom, deviceId: 'd_me',
    setup: { familyName: 'Us', device: { id: 'd_me', name: 'Pixel', platform: 'android', signPub: 'aa', mode }, firstParent: { id: 'p_greg', name: 'Greg', color: '#3B7DD8' } },
  });
  const actions = new Actions(hub);
  const store = createLocalCalendarStore(hub, () => new Date(clock.now()));
  const read = (from: Date, to: Date) => {
    let got: CalendarEvent[] = [];
    store.subscribeEvents(from, to, (e) => (got = e))();
    return got.sort((a, b) => a.start.getTime() - b.start.getTime());
  };
  return { clock, hub, actions, store, read };
}

const at = (d: number, h = 0, m = 0) => new Date(2027, 0, d, h, m).getTime();
const appt = (over: Partial<ItemEdit> = {}): ItemEdit => ({
  kind: 'appointment', title: 'Soccer', start: at(5, 16, 30), end: at(5, 18), allDay: false, memberIds: [], location: 'Park', notes: '', repeat: null, ...over,
});
const weekly = { freq: 'weekly' as const, interval: 1, end: { type: 'never' as const } };

test('an appointment is saved and shown on its day', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt(), false);
  const got = h.read(new Date(2027, 0, 5), new Date(2027, 0, 6));
  assert.equal(got.length, 1);
  assert.equal(got[0].title, 'Soccer');
  assert.equal(got[0].location, 'Park');
  assert.equal(got[0].notes, undefined);
  assert.equal(got[0].kind, 'appointment');
});

test('a repeating appointment shows every week, found from any month', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: weekly }), false);
  assert.equal(h.read(new Date(2027, 0, 1), new Date(2027, 1, 1)).length, 4);
  const later = h.read(new Date(2028, 5, 1), new Date(2028, 6, 1));
  assert.ok(later.length >= 4);
  assert.ok(later.every((e) => e.start.getDay() === 2 && e.start.getHours() === 16));
});

test('changing one repeat only changes that one', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: weekly }), false);
  const [, second] = h.read(new Date(2027, 0, 1), new Date(2027, 0, 20));
  editItem(h.actions, 'p_greg', second, { ...appt({ repeat: weekly }), title: 'Soccer (away game)', start: at(12, 10), end: at(12, 12) }, 'one');
  const got = h.read(new Date(2027, 0, 1), new Date(2027, 0, 20));
  assert.deepEqual(got.map((e) => e.title), ['Soccer', 'Soccer (away game)', 'Soccer']);
  assert.equal(got[1].start.getHours(), 10);
});

test('deleting one repeat, or this and the following ones', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: weekly }), false);
  const jan = () => h.read(new Date(2027, 0, 1), new Date(2027, 1, 1));
  const [, second, third] = jan();
  deleteItem(h.actions, 'p_greg', second, 'one', 'everyone');
  assert.deepEqual(jan().map((e) => dateKey(e.start)), ['2027-01-05', '2027-01-19', '2027-01-26']);
  deleteItem(h.actions, 'p_greg', third, 'following', 'everyone');
  assert.deepEqual(jan().map((e) => dateKey(e.start)), ['2027-01-05']);
});

test('changing this and the following ones splits the series in two', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: weekly }), false);
  const [, , third] = h.read(new Date(2027, 0, 1), new Date(2027, 1, 1));
  editItem(h.actions, 'p_greg', third, { ...appt({ repeat: weekly }), start: at(19, 17), end: at(19, 18, 30), location: 'School gym' }, 'following');
  const got = h.read(new Date(2027, 0, 1), new Date(2027, 1, 10));
  assert.deepEqual(got.map((e) => `${dateKey(e.start)} ${e.start.getHours()} ${e.location}`), [
    '2027-01-05 16 Park', '2027-01-12 16 Park', '2027-01-19 17 School gym', '2027-01-26 17 School gym', '2027-02-02 17 School gym', '2027-02-09 17 School gym',
  ]);
  assert.equal(new Set(got.map((e) => e.recordId)).size, 2);
});

test('changing all of them moves the whole series', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: weekly }), false);
  const [, second] = h.read(new Date(2027, 0, 1), new Date(2027, 1, 1));
  editItem(h.actions, 'p_greg', second, { ...appt({ repeat: weekly }), start: at(12, 15), end: at(12, 16, 30) }, 'all');
  const got = h.read(new Date(2027, 0, 1), new Date(2027, 0, 20));
  assert.deepEqual(got.map((e) => `${dateKey(e.start)} ${e.start.getHours()}:${e.start.getMinutes()}`), ['2027-01-05 15:0', '2027-01-12 15:0', '2027-01-19 15:0']);
});

test('a counted repeat stays counted when split', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: { ...weekly, end: { type: 'count', count: 4 } } }), false);
  const [, second] = h.read(new Date(2027, 0, 1), new Date(2027, 2, 1));
  editItem(h.actions, 'p_greg', second, { ...appt({ repeat: { ...weekly, end: { type: 'count', count: 4 } } }), start: at(12, 9), end: at(12, 10) }, 'following');
  assert.equal(h.read(new Date(2027, 0, 1), new Date(2027, 5, 1)).length, 4);
});

test('tasks: ticked off, repeating ticks are per occurrence, and overdue stays on its date', () => {
  const h = home();
  const task = (over: Partial<ItemEdit>) => appt({ kind: 'task', title: 'Renew registration', start: at(2), end: at(2), allDay: true, ...over });
  addItem(h.actions, 'p_greg', task({}), false);
  let [t] = h.read(new Date(2027, 0, 2), new Date(2027, 0, 3));
  assert.equal(t.overdue, true); // due Jan 2, now Jan 4
  assert.equal(h.read(new Date(2027, 0, 4), new Date(2027, 0, 5)).length, 0); // stays on its own date
  setDone(h.actions, 'p_greg', t, true);
  [t] = h.read(new Date(2027, 0, 2), new Date(2027, 0, 3));
  assert.equal(t.done, true);
  assert.equal(t.overdue, false);

  addItem(h.actions, 'p_greg', task({ title: 'Water plants', start: at(4), end: at(4), repeat: { freq: 'daily', interval: 1, end: { type: 'never' } } }), false);
  const [today, tomorrow] = h.read(new Date(2027, 0, 4), new Date(2027, 0, 6)).filter((e) => e.title === 'Water plants');
  setDone(h.actions, 'p_greg', today, true);
  const after = h.read(new Date(2027, 0, 4), new Date(2027, 0, 6)).filter((e) => e.title === 'Water plants');
  assert.deepEqual(after.map((e) => e.done), [true, false]);
  void tomorrow;
});

test('a private event shows on its owner\u2019s Mobile device, never on a Stationary one', () => {
  const mine = home('mobile');
  addItem(mine.actions, 'p_greg', appt({ title: 'Gift shopping' }), true);
  const [e] = mine.read(new Date(2027, 0, 5), new Date(2027, 0, 6));
  assert.equal(e.private, true);
  const wall = home('stationary');
  assert.throws(() => addItem(wall.actions, null, appt(), true));
});

test('personal settings are private to the person; a parent sets the first PIN for another parent', () => {
  const h = home();
  let s = { weekStartsOn: 0, clock24: false };
  h.store.subscribeSettings('p_greg', (x) => (s = x))();
  assert.deepEqual(s, { weekStartsOn: 0, clock24: false });
  h.actions.setPersonalSettings('p_greg', { weekStartsOn: 1, clock24: true });
  h.store.subscribeSettings('p_greg', (x) => (s = x))();
  assert.deepEqual(s, { weekStartsOn: 1, clock24: true });
  assert.equal(h.hub.db.getRecord('settings:p_greg')!.visibility.kind, 'private');

  const partner = h.actions.addPerson('p_greg', { name: 'Sam', color: '#D9534F', role: 'parent', birthday: null });
  h.actions.setPin('p_greg', partner, { salt: '00', hash: '11', iterations: 1 });
  assert.ok(h.hub.db.getRecord(`pin:${partner}`));
  // Once set, only its owner changes it.
  assert.throws(() => h.actions.setPin('p_greg', partner, { salt: '22', hash: '33', iterations: 1 }), /own-pin-only/);
});

const days = (l: CalendarEvent[]) => l.map((e) => dateKey(e.start));
const tuesdays = { ...weekly, weekdays: [2] };

test('one repeat moved to another week or month still shows there, and not on its old day', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: tuesdays }), false);
  const [, second] = h.read(new Date(2027, 0, 1), new Date(2027, 1, 1));
  editItem(h.actions, 'p_greg', second, { ...appt({ repeat: tuesdays }), start: new Date(2027, 1, 3, 16, 30).getTime(), end: new Date(2027, 1, 3, 18).getTime() }, 'one');
  assert.deepEqual(days(h.read(new Date(2027, 0, 1), new Date(2027, 1, 1))), ['2027-01-05', '2027-01-19', '2027-01-26']);
  assert.deepEqual(days(h.read(new Date(2027, 1, 1), new Date(2027, 1, 8))), ['2027-02-02', '2027-02-03']);
});

test('one repeat moved past the end of its series is still found, but not once the series ends before it', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: { ...tuesdays, end: { type: 'count', count: 3 } } }), false);
  const [, second, third] = h.read(new Date(2027, 0, 1), new Date(2027, 1, 1));
  editItem(h.actions, 'p_greg', third, { ...appt({ repeat: third.repeat }), start: new Date(2027, 2, 3, 9).getTime(), end: new Date(2027, 2, 3, 10).getTime() }, 'one');
  const march = () => days(h.read(new Date(2027, 2, 1), new Date(2027, 3, 1)));
  assert.deepEqual(march(), ['2027-03-03']);
  deleteItem(h.actions, 'p_greg', second, 'following', 'everyone');
  assert.deepEqual(march(), []);
});

test('clearing the place on one repeat clears it only there', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: tuesdays }), false);
  const [first] = h.read(new Date(2027, 0, 1), new Date(2027, 0, 13));
  editItem(h.actions, 'p_greg', first, appt({ repeat: tuesdays, location: '' }), 'one');
  assert.deepEqual(h.read(new Date(2027, 0, 1), new Date(2027, 0, 13)).map((e) => e.location), [undefined, 'Park']);
});

test('moving all of them to another day moves the weekday, deleted ones and ticks too', () => {
  const h = home();
  const task = (o: Partial<ItemEdit> = {}) => appt({ kind: 'task', title: 'Bins', start: at(5), end: at(5), allDay: true, repeat: tuesdays, ...o });
  addItem(h.actions, 'p_greg', task(), false);
  const jan = () => h.read(new Date(2027, 0, 1), new Date(2027, 1, 1));
  const [first, second] = jan();
  setDone(h.actions, 'p_greg', first, true);
  deleteItem(h.actions, 'p_greg', second, 'one', 'everyone');
  editItem(h.actions, 'p_greg', jan()[0], task({ start: at(6), end: at(6) }), 'all');
  assert.deepEqual(jan().map((e) => [dateKey(e.start), e.done]), [['2027-01-06', true], ['2027-01-20', false], ['2027-01-27', false]]);
});

test('changing one detail for all of them leaves a one-off change alone', () => {
  const h = home();
  addItem(h.actions, 'p_greg', appt({ repeat: tuesdays }), false);
  const jan = () => h.read(new Date(2027, 0, 1), new Date(2027, 0, 20));
  editItem(h.actions, 'p_greg', jan()[1], { ...appt({ repeat: tuesdays }), title: 'Cup final', start: at(12, 10), end: at(12, 12) }, 'one');
  editItem(h.actions, 'p_greg', jan()[1], { ...appt({ repeat: tuesdays }), title: 'Cup final', start: at(12, 10), end: at(12, 12), notes: 'Bring water' }, 'all');
  assert.deepEqual(jan().map((e) => `${e.title} ${e.start.getHours()} ${e.notes}`), ['Soccer 16 Bring water', 'Cup final 10 Bring water', 'Soccer 16 Bring water']);
});

test('deleting this and the following ones from the first one leaves nothing', () => {
  const h = home();
  // Starts on a Monday but repeats on Tuesdays: the first one is the day after the start date.
  addItem(h.actions, 'p_greg', appt({ start: at(4, 9), end: at(4, 10), repeat: { ...tuesdays, end: { type: 'count', count: 3 } } }), false);
  const all = () => h.read(new Date(2027, 0, 1), new Date(2027, 5, 1));
  assert.equal(all().length, 3);
  deleteItem(h.actions, 'p_greg', all()[0], 'following', 'everyone');
  assert.equal(all().length, 0);
});

test('saving without changing anything, or changing one detail, never overwrites someone else\u2019s change', () => {
  const h = home();
  const id = addItem(h.actions, 'p_greg', appt(), false);
  const [opened] = h.read(new Date(2027, 0, 5), new Date(2027, 0, 6));
  h.actions.update('p_greg', id, { location: 'Arena' }); // arrives while the editor is open
  editItem(h.actions, 'p_greg', opened, appt({ title: 'Soccer cup' }), 'all');
  const [now] = h.read(new Date(2027, 0, 5), new Date(2027, 0, 6));
  assert.equal(now.title, 'Soccer cup');
  assert.equal(now.location, 'Arena');
});

test('children tick off any family task, but can\u2019t change them (Greg, 2026-12-28)', () => {
  const f = makeFamily();
  const emma = f.phones.d_emmaphone;
  const task = (memberIds: string[], kind: 'task' | 'appointment' = 'task') =>
    f.wall.create(f.mom, 'events', { kind, title: 'Dishes', start: 1, end: 1, allDay: false, memberIds, done: false });
  const hers = task([f.emma]);
  const everyones = task([]);
  const dads = task([f.dad]);
  const appointment = task([f.emma], 'appointment');
  emma.sync();
  emma.actions.tick(f.emma, hers);
  emma.actions.tick(f.emma, everyones);
  emma.actions.tick(f.emma, everyones, 'done@2027-01-05');
  assert.ok(emma.sync().results.every((r) => r.status === 'ok'));
  assert.equal(f.hub.db.getRecord(hers)!.fields.done, true);
  emma.actions.untick(f.emma, hers);
  emma.sync();
  assert.equal(f.hub.db.getRecord(hers)!.fields.done, false);
  emma.actions.tick(f.emma, dads);
  assert.equal(emma.sync().results[0].status, 'ok');
  assert.equal(f.hub.db.getRecord(dads)!.fields.done, true);
  assert.throws(() => emma.actions.tick(f.emma, appointment), /not-your-item/);
  assert.throws(() => emma.actions.update(f.emma, hers, { title: 'No dishes' }), /not-your-item/);
  // Ticking can't be used to change another detail, even from an app that skips the check.
  emma.replica.enqueue({ kind: 'update', id: hers, changes: { title: { value: true, base: 0, mode: 'tick' } }, opId: 'x', seq: 900, at: 0, actor: f.emma });
  assert.equal(emma.sync().results[0].status, 'rejected');
  // At the wall without a PIN, any family task can be ticked.
  f.wall.untick(null, dads);
  assert.equal(f.hub.db.getRecord(dads)!.fields.done, false);
  assert.throws(() => f.wall.update(null, dads, { title: 'x' }), /not-your-item/);
});

test('a child ticking someone else\u2019s task notifies that person, on their own devices only (Greg, 2026-12-28)', () => {
  const f = makeFamily();
  const emma = f.phones.d_emmaphone;
  const task = (memberIds: string[], more = {}) =>
    f.wall.create(f.mom, 'events', { kind: 'task', title: 'Dishes', start: 1, end: 1, allDay: false, memberIds, done: false, ...more });
  const notes = (to: string) => f.hub.db.queryNotifications({ to }).map((n) => [n.kind, n.by, n.label, n.occurrence]);
  const dads = task([f.dad]);
  const hers = task([f.emma]);
  const both = task([f.emma, f.dad]);
  const everyones = task([]);
  emma.sync();
  for (const id of [dads, hers, both, everyones]) emma.actions.tick(f.emma, id);
  emma.sync();
  assert.deepEqual(notes(f.dad), [['yourTaskTicked', f.emma, 'Dishes', undefined]]);
  for (const who of [f.mom, f.emma, f.jack]) assert.deepEqual(notes(who), []);
  for (const p of Object.values(f.phones)) p.sync();
  assert.equal(f.phones.d_dadphone.replica.db.queryNotifications({}).length, 1);
  assert.equal(emma.replica.db.queryNotifications({}).length, 0);

  // Ticking what's already ticked says nothing; ticking it back off does.
  f.wall.tick(null, dads);
  assert.equal(notes(f.dad).length, 1);
  emma.actions.untick(f.emma, dads);
  emma.sync();
  assert.deepEqual(notes(f.dad)[1], ['yourTaskUnticked', f.emma, 'Dishes', undefined]);
  // Parents ticking each other's tasks, or their own: nothing.
  f.wall.tick(f.mom, dads);
  assert.equal(notes(f.dad).length, 2);

  // One repeat given to someone else, with its own title: that person is told, not the usual one.
  const weekly = task([f.dad], { 'x@2027-01-05': { memberIds: [f.mom], title: 'Big dishes' } });
  f.wall.tick(null, weekly, 'done@2027-01-05');
  assert.equal(notes(f.dad).length, 2);
  assert.deepEqual(notes(f.mom), [['yourTaskTicked', null, 'Big dishes', '2027-01-05']]);

  // Undoing a tick from history counts as ticking it back off.
  const bins = task([f.dad], { title: 'Bins' });
  emma.sync();
  emma.actions.tick(f.emma, bins);
  emma.sync();
  const entry = f.hub.db.queryHistory({ itemId: bins, newestFirst: true })[0];
  emma.actions.undo(f.emma, entry.id);
  emma.sync();
  assert.deepEqual(notes(f.dad).slice(2), [['yourTaskTicked', f.emma, 'Bins', undefined], ['yourTaskUnticked', f.emma, 'Bins', undefined]]);

  // Nobody is told about an archived person's task.
  f.wall.archivePerson(f.mom, f.dad);
  f.wall.tick(null, bins);
  assert.equal(notes(f.dad).length, 4);
});
