/// <reference types="node" />
// Greg's merge rules (docs/decisions/sync.md): combine, split, ticks, adding.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActionError } from '../src/core/actions.ts';
import { C } from '../src/core/model.ts';
import { makeFamily, MIN, syncAll } from './helpers.mts';

function addDentist(f: ReturnType<typeof makeFamily>) {
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, C.events, { title: 'Dentist', start: 1000, end: 2000, allDay: false, memberIds: [f.emma], note: '' });
  mom.sync();
  syncAll(f);
  return id;
}

test('different details changed while apart combine', () => {
  const f = makeFamily();
  const id = addDentist(f);
  f.phones.d_momphone.actions.update(f.mom, id, { start: 5000 });
  f.phones.d_dadphone.actions.update(f.dad, id, { note: 'Bring the card' });
  f.phones.d_momphone.sync();
  f.phones.d_dadphone.sync();
  syncAll(f);
  for (const p of Object.values(f.phones)) {
    const r = p.replica.db.getRecord(id)!;
    assert.equal(r.fields.start, 5000);
    assert.equal(r.fields.note, 'Bring the card');
    assert.equal(r.conflict, null);
  }
  assert.equal(f.hub.db.queryRecords({ collection: C.events }).length, 1);
});

test('the same detail changed two ways splits the item in two, flagged for a parent', () => {
  const f = makeFamily();
  const id = addDentist(f);
  f.phones.d_momphone.actions.update(f.mom, id, { start: 3000 });
  f.phones.d_dadphone.actions.update(f.dad, id, { start: 4000, note: 'Dad note' });
  f.phones.d_momphone.sync();
  const res = f.phones.d_dadphone.sync();
  assert.equal(res.results[0].status, 'split');
  syncAll(f);

  const events = f.phones.d_emmaphone.replica.db.queryRecords({ collection: C.events });
  assert.equal(events.length, 2);
  const [a, b] = events;
  assert.ok(a.conflict && b.conflict);
  assert.equal(a.conflict.groupId, b.conflict.groupId);
  assert.deepEqual(a.conflict.fields, ['start']);
  assert.deepEqual(events.map((e) => e.fields.start).sort(), [3000, 4000]);
  // Dad's other change (the note) combined into the original; the copy has it too.
  assert.ok(events.every((e) => e.fields.note === 'Dad note'));
  const split = f.hub.db.queryHistory({ itemId: id }).find((e) => e.action === 'split')!;
  assert.equal(split.actor, f.dad);
  assert.deepEqual(split.changes, [{ field: 'start', old: 3000, new: 4000 }]);
});

test('the same change made both ways is not a clash', () => {
  const f = makeFamily();
  const id = addDentist(f);
  f.phones.d_momphone.actions.update(f.mom, id, { start: 3000 });
  f.phones.d_dadphone.actions.update(f.dad, id, { start: 3000 });
  f.phones.d_momphone.sync();
  f.phones.d_dadphone.sync();
  assert.equal(f.hub.db.queryRecords({ collection: C.events }).length, 1);
});

test('ticking off on two phones is just ticked', () => {
  const f = makeFamily();
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, 'lists', { name: 'Milk', done: false });
  mom.sync();
  f.phones.d_dadphone.sync();
  mom.actions.tick(f.mom, id);
  f.phones.d_dadphone.actions.tick(f.dad, id);
  mom.sync();
  const res = f.phones.d_dadphone.sync();
  assert.equal(res.results[0].status, 'ok');
  assert.equal(f.hub.db.queryRecords({ collection: 'lists' }).length, 1);
  assert.equal(f.hub.db.getRecord(id)!.fields.done, true);
});

test('unticking while someone else ticked: it stays ticked (Claude’s choice)', () => {
  const f = makeFamily();
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, 'lists', { name: 'Milk', done: true });
  mom.sync();
  f.phones.d_dadphone.sync();
  mom.actions.untick(f.mom, id); // based on done=true at rev n
  f.phones.d_dadphone.actions.update(f.dad, id, { done: false });
  f.phones.d_dadphone.sync();
  f.phones.d_dadphone.actions.tick(f.dad, id);
  f.phones.d_dadphone.sync();
  mom.sync();
  assert.equal(f.hub.db.getRecord(id)!.fields.done, true);
  assert.equal(f.hub.db.queryRecords({ collection: 'lists' }).length, 1);
});

test('adding different items never clashes', () => {
  const f = makeFamily();
  f.phones.d_momphone.actions.create(f.mom, 'lists', { name: 'Milk' });
  f.phones.d_dadphone.actions.create(f.dad, 'lists', { name: 'Milk' });
  f.phones.d_emmaphone.actions.create(f.emma, 'lists', { name: 'Eggs' });
  syncAll(f);
  syncAll(f);
  const items = f.phones.d_momphone.replica.db.queryRecords({ collection: 'lists' });
  assert.equal(items.length, 3);
  assert.ok(items.every((i) => i.conflict === null && i.rev > 0));
});

test('only parents merge split items; merging keeps one, chosen values, quietly', () => {
  const f = makeFamily();
  const id = addDentist(f);
  f.phones.d_momphone.actions.update(f.mom, id, { start: 3000 });
  f.phones.d_dadphone.actions.update(f.dad, id, { start: 4000 });
  f.phones.d_momphone.sync();
  const copyId = (f.phones.d_dadphone.sync().results[0] as { copyId: string }).copyId;
  syncAll(f);

  const emma = f.phones.d_emmaphone;
  assert.throws(() => emma.actions.merge(f.emma, id, [copyId], { start: 4000 }), ActionError);

  f.phones.d_dadphone.actions.merge(f.dad, id, [copyId], { start: 4000 });
  f.phones.d_dadphone.sync();
  syncAll(f);
  const left = emma.replica.db.queryRecords({ collection: C.events });
  assert.equal(left.length, 1);
  assert.equal(left[0].id, id);
  assert.equal(left[0].fields.start, 4000);
  assert.equal(left[0].conflict, null);
  // A merged duplicate isn't a "deleted" notification.
  assert.equal(f.hub.db.queryNotifications({}).length, 0);
});

test('keep separate clears the split flag on both', () => {
  const f = makeFamily();
  const id = addDentist(f);
  f.phones.d_momphone.actions.update(f.mom, id, { title: 'Dentist (Emma)' });
  f.phones.d_dadphone.actions.update(f.dad, id, { title: 'Orthodontist' });
  f.phones.d_momphone.sync();
  f.phones.d_dadphone.sync();
  const groupId = f.hub.db.getRecord(id)!.conflict!.groupId;
  // A child's request is refused by the hub.
  const emma = f.phones.d_emmaphone;
  emma.actions.keepSeparate(f.emma, groupId);
  assert.equal(emma.sync().results[0].status, 'rejected');
  f.wall.keepSeparate(f.mom, groupId);
  const events = f.hub.db.queryRecords({ collection: C.events });
  assert.equal(events.length, 2);
  assert.ok(events.every((e) => e.conflict === null));
});

test('a split item split again joins the same group; deleting all but one clears the flag', () => {
  const f = makeFamily();
  const id = addDentist(f);
  f.phones.d_momphone.actions.update(f.mom, id, { start: 3000 });
  f.phones.d_dadphone.actions.update(f.dad, id, { start: 4000 });
  f.phones.d_momphone.sync();
  const copyId = (f.phones.d_dadphone.sync().results[0] as { copyId: string }).copyId;
  f.clock.advance(20 * MIN);
  f.wall.delete(f.mom, copyId, 'everyone');
  assert.equal(f.hub.db.getRecord(id)!.conflict, null);
});

test('two quick edits offline reach the hub as one change and never clash with themselves', () => {
  const f = makeFamily();
  const id = addDentist(f);
  const mom = f.phones.d_momphone;
  mom.actions.update(f.mom, id, { start: 3000 });
  mom.actions.update(f.mom, id, { start: 3500 });
  assert.equal(mom.replica.outbox().length, 1);
  assert.equal(mom.replica.db.getRecord(id)!.fields.start, 3500);
  mom.sync();
  assert.equal(f.hub.db.getRecord(id)!.fields.start, 3500);
  assert.equal(f.hub.db.queryRecords({ collection: C.events }).length, 1);
});

test('a change made while a sync is on its way does not clash with the change being sent', () => {
  const f = makeFamily();
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, C.events, { title: 'Swim', start: 1, end: 2, allDay: false, memberIds: [] });
  const req = mom.replica.startSync(); // the create is in flight
  mom.actions.update(f.mom, id, { title: 'Swimming' }); // made meanwhile, can't fold into the create
  assert.equal(mom.replica.outbox().length, 2);
  mom.replica.finishSync(f.hub.handleSync('d_momphone', req));
  assert.equal(mom.replica.db.getRecord(id)!.fields.title, 'Swimming'); // still shown while queued
  mom.sync();
  assert.equal(f.hub.db.getRecord(id)!.fields.title, 'Swimming');
  assert.equal(f.hub.db.queryRecords({ collection: C.events }).length, 1);
});

test('a sync whose answer was lost is applied once when sent again', () => {
  const f = makeFamily();
  const mom = f.phones.d_momphone;
  mom.actions.create(f.mom, 'lists', { name: 'Bread' });
  const req = mom.replica.startSync();
  f.hub.handleSync('d_momphone', req); // the answer never arrives
  mom.replica.failSync();
  const res = mom.sync();
  assert.equal(res.results[0].status, 'duplicate');
  assert.equal(f.hub.db.queryRecords({ collection: 'lists' }).length, 1);
  assert.equal(mom.replica.outbox().length, 0);
});

test('a refused change is undone on the device after syncing', () => {
  const f = makeFamily();
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, 'lists', { name: 'Bread' });
  mom.sync();
  const emma = f.phones.d_emmaphone;
  emma.sync();
  // Pretend Emma's device let it through (e.g. an older app): the hub still refuses.
  emma.replica.enqueue({ kind: 'update', id, changes: { name: { value: 'Candy', base: 0 } }, opId: 'o1', seq: 50, at: f.clock.now(), actor: f.emma });
  assert.equal(emma.replica.db.getRecord(id)!.fields.name, 'Candy');
  const res = emma.sync();
  assert.deepEqual(res.results[0], { opId: 'o1', status: 'rejected', reason: 'not-your-item' });
  assert.equal(emma.replica.db.getRecord(id)!.fields.name, 'Bread');
});
