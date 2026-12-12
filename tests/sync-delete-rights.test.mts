/// <reference types="node" />
// Deleting (docs/decisions/sync.md) and who may do what (family-devices.md, history.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActionError } from '../src/core/actions.ts';
import { C } from '../src/core/model.ts';
import { showOnDevice, viewOf } from '../src/core/visibility.ts';
import { makeFamily, MIN, syncAll, type Family } from './helpers.mts';

function addItem(f: Family, by = 'd_momphone', person?: string) {
  const p = f.phones[by];
  const id = p.actions.create(person ?? p.owner, 'lists', { name: 'Paint the fence', note: '' });
  p.sync();
  syncAll(f);
  return id;
}

const notes = (f: Family, to: string) => f.hub.db.queryNotifications({ to });

test('delete for everyone: removed for the whole family, and the others are notified', () => {
  const f = makeFamily();
  const id = addItem(f);
  f.clock.advance(11 * MIN);
  f.phones.d_momphone.actions.delete(f.mom, id, 'everyone');
  f.phones.d_momphone.sync();
  syncAll(f);
  for (const p of Object.values(f.phones)) assert.equal(p.replica.db.queryRecords({ collection: 'lists' }).length, 0);
  assert.equal(notes(f, f.mom).length, 0);
  for (const who of [f.dad, f.emma, f.jack]) {
    const n = notes(f, who);
    assert.equal(n.length, 1);
    assert.equal(n[0].kind, 'deletedForEveryone');
    assert.equal(n[0].label, 'Paint the fence');
    assert.equal(n[0].by, f.mom);
  }
  // Each person's own phone receives only their own notifications.
  const emmaNotes = f.phones.d_emmaphone.replica.db.queryNotifications({});
  assert.deepEqual(emmaNotes.map((n) => n.to), [f.emma]);
  assert.equal(f.hub.db.getRecord(id)!.deleted!.quiet, false);
  assert.deepEqual(f.hub.db.getRecord(id)!.fields, {});
});

test('items under 10 minutes old (from creation) are deleted quietly', () => {
  const f = makeFamily();
  const id = addItem(f);
  f.clock.advance(9 * MIN);
  f.phones.d_momphone.actions.delete(f.mom, id, 'everyone');
  f.phones.d_momphone.sync();
  assert.equal(f.hub.db.queryNotifications({}).length, 0);
  assert.equal(f.hub.db.getRecord(id)!.deleted!.quiet, true);
});

test('delete beats an edit made while apart (edit reaches the hub first); the editor can restore it', () => {
  const f = makeFamily();
  const id = addItem(f);
  f.clock.advance(30 * MIN);
  f.phones.d_dadphone.actions.update(f.dad, id, { note: 'Use the white paint' });
  f.phones.d_momphone.actions.delete(f.mom, id, 'everyone');
  f.phones.d_dadphone.sync(); // Dad's edit arrives first
  f.phones.d_momphone.sync(); // then Mom's delete, made without seeing it
  syncAll(f);
  assert.ok(f.hub.db.getRecord(id)!.deleted);

  const dadNotes = notes(f, f.dad);
  assert.equal(dadNotes.length, 1);
  assert.equal(dadNotes[0].kind, 'yourEditLost');
  const lost = f.hub.db.getHistory(dadNotes[0].historyEntryId!)!;
  assert.equal(lost.action, 'editLost');
  assert.equal(lost.actor, f.dad);
  assert.equal(lost.snapshot!.note, 'Use the white paint');
  // Others get the usual "deleted" notification.
  assert.equal(notes(f, f.emma)[0].kind, 'deletedForEveryone');

  // Dad restores his version from the History page.
  const dad = f.phones.d_dadphone;
  dad.actions.undo(f.dad, lost.id);
  dad.sync();
  syncAll(f);
  const back = f.phones.d_emmaphone.replica.db.getRecord(id)!;
  assert.equal(back.deleted, null);
  assert.equal(back.fields.note, 'Use the white paint');
});

test('delete beats an edit made while apart (delete reaches the hub first)', () => {
  const f = makeFamily();
  const id = addItem(f);
  f.clock.advance(30 * MIN);
  f.phones.d_momphone.actions.delete(f.mom, id, 'everyone');
  f.phones.d_dadphone.actions.update(f.dad, id, { note: 'Use the white paint' });
  f.phones.d_momphone.sync();
  const res = f.phones.d_dadphone.sync();
  assert.deepEqual(res.results[0], { opId: res.results[0].opId, status: 'rejected', reason: 'deleted' });
  assert.equal(f.phones.d_dadphone.replica.db.queryRecords({ collection: 'lists' }).length, 0);
  const n = notes(f, f.dad);
  assert.deepEqual(n.map((x) => x.kind), ['deletedForEveryone', 'yourEditLost']);
  const lost = f.hub.db.getHistory(n[1].historyEntryId!)!;
  assert.equal(lost.snapshot!.note, 'Use the white paint');
  assert.equal(lost.snapshot!.name, 'Paint the fence');
  // Restorable by Dad (his own entry), refused for Emma.
  f.phones.d_emmaphone.sync();
  assert.throws(() => f.phones.d_emmaphone.actions.undo(f.emma, lost.id), ActionError);
  f.phones.d_dadphone.sync();
  f.phones.d_dadphone.actions.undo(f.dad, lost.id);
  f.phones.d_dadphone.sync();
  assert.equal(f.hub.db.getRecord(id)!.fields.note, 'Use the white paint');
});

test('"Just me" hides the item from my view only, and I can unhide it', () => {
  const f = makeFamily();
  const id = addItem(f);
  const dad = f.phones.d_dadphone;
  dad.actions.delete(f.dad, id, 'justMe');
  const dadView = viewOf(dad.replica.db, 'd_dadphone')!;
  assert.equal(showOnDevice(dad.replica.db, dadView, dad.replica.db.getRecord(id)!), false); // hidden at once
  dad.sync();
  syncAll(f);
  assert.equal(showOnDevice(dad.replica.db, dadView, dad.replica.db.getRecord(id)!), false);
  const mom = f.phones.d_momphone;
  assert.equal(showOnDevice(mom.replica.db, viewOf(mom.replica.db, 'd_momphone')!, mom.replica.db.getRecord(id)!), true);
  // Nobody else even receives Dad's hide marker, nor the wall.
  assert.equal(mom.replica.db.queryRecords({ collection: C.hidden }).length, 0);
  assert.equal(notes(f, f.mom).length, 0);
  // Dad's history of hiding is private to Dad.
  assert.ok(dad.replica.db.queryHistory({ itemId: id }).some((e) => e.action === 'hide'));
  assert.ok(!mom.replica.db.queryHistory({ itemId: id }).some((e) => e.action === 'hide'));

  dad.actions.unhide(f.dad, id);
  dad.sync();
  assert.equal(showOnDevice(dad.replica.db, dadView, dad.replica.db.getRecord(id)!), true);
});

test('children delete for everyone only what they created; otherwise "Just me"', () => {
  const f = makeFamily();
  const momsItem = addItem(f);
  const emma = f.phones.d_emmaphone;
  const emmasItem = addItem(f, 'd_emmaphone');
  assert.deepEqual(emma.actions.deleteChoices(f.emma, momsItem), ['justMe']);
  assert.deepEqual(emma.actions.deleteChoices(f.emma, emmasItem), ['everyone', 'justMe']);
  assert.throws(() => emma.actions.delete(f.emma, momsItem, 'everyone'), /just-me-only/);
  emma.actions.delete(f.emma, emmasItem, 'everyone');
  emma.sync();
  assert.ok(f.hub.db.getRecord(emmasItem)!.deleted);
  // Parents can delete anything for everyone.
  assert.deepEqual(f.phones.d_dadphone.actions.deleteChoices(f.dad, emmasItem === momsItem ? '' : momsItem), ['everyone', 'justMe']);
});

test('children change only their own things', () => {
  const f = makeFamily();
  const momsItem = addItem(f);
  const emma = f.phones.d_emmaphone;
  assert.throws(() => emma.actions.update(f.emma, momsItem, { name: 'x' }), /not-your-item/);
  const own = addItem(f, 'd_emmaphone');
  emma.actions.update(f.emma, own, { name: 'Feed the cat' });
  emma.sync();
  assert.equal(f.hub.db.getRecord(own)!.fields.name, 'Feed the cat');
  // Parents change anyone's.
  f.phones.d_dadphone.sync();
  f.phones.d_dadphone.actions.update(f.dad, own, { note: 'Twice a day' });
  assert.equal(f.phones.d_dadphone.sync().results[0].status, 'ok');
});

test('colors: unique, and only parents change them; the device owner changes their own photo', () => {
  const f = makeFamily();
  const emma = f.phones.d_emmaphone;
  assert.throws(() => emma.actions.update(f.emma, f.emma, { color: '#000000' }), /parents-only/);
  assert.throws(() => emma.actions.update(f.emma, f.emma, { name: 'Em' }), /parents-only/);
  assert.throws(() => emma.actions.update(f.emma, f.jack, { photo: { hash: 'x', width: 1, height: 1 } }), /parents-only/);
  emma.actions.update(f.emma, f.emma, { photo: { hash: 'abc', width: 256, height: 256 } });
  assert.equal(emma.sync().results[0].status, 'ok');

  const dad = f.phones.d_dadphone;
  dad.sync();
  dad.actions.update(f.dad, f.emma, { color: '#C0392B' }); // Mom's color, different case
  assert.deepEqual(dad.sync().results[0], { opId: dad.replica.lastResults[0].opId, status: 'rejected', reason: 'color-taken' });
  dad.actions.update(f.dad, f.emma, { color: '#f1c40f' });
  assert.equal(dad.sync().results[0].status, 'ok');
  assert.throws(() => f.wall.addPerson(f.mom, { name: 'Baby', color: '#f1c40f', role: 'child', birthday: null }), /color-taken/);
});

test('a Mobile device acts only as its owner; a Stationary device as a parent or someone unidentified', () => {
  const f = makeFamily();
  const emma = f.phones.d_emmaphone;
  assert.throws(() => emma.actions.create(f.mom, 'lists', { name: 'x' }), /actor-not-device-owner/);
  assert.throws(() => f.wall.create(f.emma, 'lists', { name: 'x' }), /stationary-actor-must-be-parent/);
  const id = f.wall.create(null, 'lists', { name: 'Bananas' });
  assert.equal(f.hub.db.getRecord(id)!.createdBy, null);
  // Someone unidentified at the wall can't delete it for everyone (Claude's choice: child-level rights).
  assert.throws(() => f.wall.delete(null, id, 'everyone'), /just-me-only/);
});

test('private items reach only their owner’s own devices, never the wall', () => {
  const f = makeFamily();
  const dad = f.phones.d_dadphone;
  const gift = dad.actions.create(f.dad, 'giftIdeas', { name: 'Necklace for Mom' }, { kind: 'private', ownerId: f.dad });
  dad.sync();
  syncAll(f);
  assert.ok(dad.replica.db.getRecord(gift));
  assert.equal(f.phones.d_momphone.replica.db.getRecord(gift), undefined);
  assert.equal(f.phones.d_emmaphone.replica.db.getRecord(gift), undefined);
  assert.ok(!f.phones.d_momphone.replica.db.queryHistory({ itemId: gift }).length);
  // The wall (the hub) stores it to serve Dad's devices, but never shows it.
  const wallView = viewOf(f.hub.db, 'd_wall')!;
  assert.equal(showOnDevice(f.hub.db, wallView, f.hub.db.getRecord(gift)!), false);
  // Nobody can create a private item for someone else, parents included.
  assert.throws(() => dad.actions.create(f.dad, 'giftIdeas', { name: 'x' }, { kind: 'private', ownerId: f.emma }), /private-for-someone-else/);
  // Others can't edit it, even a parent.
  f.phones.d_momphone.replica.enqueue({ kind: 'update', id: gift, changes: { name: { value: 'x', base: 0 } }, opId: 'o', seq: 900, at: 0, actor: f.mom });
  assert.equal(f.phones.d_momphone.sync().results[0].status, 'rejected');
});

test('undo from history: your own actions; parents can undo anyone’s', () => {
  const f = makeFamily();
  const emma = f.phones.d_emmaphone;
  const id = addItem(f, 'd_emmaphone');
  emma.actions.update(f.emma, id, { name: 'Walk the dog' });
  emma.sync();
  const dad = f.phones.d_dadphone;
  dad.sync();
  dad.actions.update(f.dad, id, { note: 'After school' });
  dad.sync();
  emma.sync();

  const hist = emma.replica.db.queryHistory({ itemId: id });
  const dadsEdit = hist.find((e) => e.actor === f.dad && e.action === 'update')!;
  const emmasEdit = hist.find((e) => e.actor === f.emma && e.action === 'update')!;
  assert.throws(() => emma.actions.undo(f.emma, dadsEdit.id), /not-your-action/);
  emma.actions.undo(f.emma, emmasEdit.id);
  emma.sync();
  assert.equal(f.hub.db.getRecord(id)!.fields.name, 'Paint the fence');
  dad.sync();
  dad.actions.undo(f.dad, emmasEdit.id); // nothing left to undo: it already holds the old value
  assert.equal(dad.sync().results[0].status, 'rejected');
  f.wall.undo(f.mom, dadsEdit.id); // a parent undoes another parent's change
  assert.equal(f.hub.db.getRecord(id)!.fields.note, '');
  const undo = f.hub.db.queryHistory({ itemId: id, newestFirst: true })[0];
  assert.equal(undo.action, 'undo');
  assert.equal(undo.undoes, dadsEdit.id);
});

test('undoing a create deletes the item; undoing that restores it', () => {
  const f = makeFamily();
  const id = f.wall.create(f.mom, 'lists', { name: 'Batteries' });
  const created = f.hub.db.queryHistory({ itemId: id })[0];
  f.wall.undo(f.mom, created.id);
  assert.ok(f.hub.db.getRecord(id)!.deleted);
  const del = f.hub.db.queryHistory({ itemId: id }).find((e) => e.action === 'delete')!;
  f.wall.undo(f.mom, del.id);
  assert.equal(f.hub.db.getRecord(id)!.fields.name, 'Batteries');
});

test('the family always keeps an active parent', () => {
  const f = makeFamily();
  f.wall.archivePerson(f.mom, f.dad);
  assert.throws(() => f.wall.archivePerson(f.mom, f.mom), /last-parent/);
  assert.throws(() => f.wall.update(f.mom, f.mom, { role: 'child' }), /last-parent/);
  f.wall.restorePerson(f.mom, f.dad);
  f.wall.archivePerson(f.mom, f.mom);
});

test('an archived person can’t act, and their private items stay hidden until restored', () => {
  const f = makeFamily();
  const emma = f.phones.d_emmaphone;
  const diary = emma.actions.create(f.emma, 'notes', { text: 'secret' }, { kind: 'private', ownerId: f.emma });
  emma.sync();
  f.wall.archivePerson(f.mom, f.emma);
  emma.actions.create(f.emma, 'lists', { name: 'x' });
  const res = emma.sync();
  assert.equal(res.results[0].status, 'rejected');
  const view = viewOf(emma.replica.db, 'd_emmaphone')!;
  assert.equal(showOnDevice(emma.replica.db, view, emma.replica.db.getRecord(diary)!), false);
  f.wall.restorePerson(f.mom, f.emma);
  emma.sync();
  assert.equal(showOnDevice(emma.replica.db, view, emma.replica.db.getRecord(diary)!), true);
});
