/// <reference types="node" />
// History (docs/decisions/history.md), people and devices (family-devices.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Actions } from '../src/core/actions.ts';
import { Hub, HubError, importHubState, joinRequestId } from '../src/core/hub.ts';
import { retentionCutoff } from '../src/core/history.ts';
import { C } from '../src/core/model.ts';
import { Replica } from '../src/core/replica.ts';
import { createMemoryDatabase } from '../src/core/storage/memory.ts';
import { DAY, makeFamily, nodeRandom, syncAll } from './helpers.mts';

test('each history entry shows who, when, which device, and the old and new value', () => {
  const f = makeFamily();
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, C.events, { title: 'Dentist', start: 15, end: 16, allDay: false, memberIds: [] });
  mom.sync();
  f.clock.advance(60_000);
  mom.actions.update(f.mom, id, { start: 16 });
  mom.sync();
  f.phones.d_dadphone.sync();
  const [create, update] = f.phones.d_dadphone.replica.db.queryHistory({ itemId: id });
  assert.equal(create.action, 'create');
  assert.equal(update.action, 'update');
  assert.equal(update.actor, f.mom);
  assert.equal(update.device, 'd_momphone');
  assert.equal(update.at, f.clock.now());
  assert.deepEqual(update.changes, [{ field: 'start', old: 15, new: 16 }]);
});

test('history retention: 1 year by default, or 3 months, or forever; cleanup is automatic', () => {
  const now = Date.UTC(2026, 11, 12);
  assert.equal(retentionCutoff('1y', now), Date.UTC(2025, 11, 12));
  assert.equal(retentionCutoff('3m', now), Date.UTC(2026, 8, 12));
  assert.equal(retentionCutoff('forever', now), null);

  const f = makeFamily();
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, 'lists', { name: 'Old' });
  mom.sync();
  f.clock.advance(200 * DAY);
  mom.actions.update(f.mom, id, { name: 'Newer' });
  mom.sync();
  const count = () => f.hub.db.queryHistory({ itemId: id }).length;
  assert.equal(count(), 2);

  // Children can't change the setting.
  assert.throws(() => f.phones.d_emmaphone.actions.setHistoryRetention(f.emma, '3m'), /parents-only/);
  f.wall.setHistoryRetention(f.mom, '3m');
  mom.sync(); // the cleanup runs on every sync, on the hub and on the device
  assert.equal(count(), 1);
  assert.equal(mom.replica.db.queryHistory({ itemId: id }).length, 1);

  f.wall.setHistoryRetention(f.mom, 'forever');
  f.clock.advance(5 * 365 * DAY);
  mom.sync();
  assert.equal(count(), 1);
});

test('history is visible to whoever can see the item; the wall gets family items’ history only', () => {
  const f = makeFamily();
  const dad = f.phones.d_dadphone;
  const gift = dad.actions.create(f.dad, 'giftIdeas', { name: 'Bike' }, { kind: 'private', ownerId: f.dad });
  dad.sync();
  const wallDevice = f.addDevice('d_kitchen', 'stationary', null);
  syncAll(f);
  assert.equal(wallDevice.replica.db.queryHistory({ itemId: gift }).length, 0);
  assert.equal(f.phones.d_emmaphone.replica.db.queryHistory({ itemId: gift }).length, 0);
  assert.equal(dad.replica.db.queryHistory({ itemId: gift }).length, 1);
  // Family items' history reaches every device, children included.
  assert.ok(f.phones.d_emmaphone.replica.db.queryHistory({ itemId: f.dad }).length > 0);
  assert.ok(wallDevice.replica.db.queryHistory({ itemId: f.dad }).length > 0);
});

test('permanently deleting a person: archived first, then profile, history and private items erased; shared items stay without them', () => {
  const f = makeFamily();
  const emma = f.phones.d_emmaphone;
  const diary = emma.actions.create(f.emma, 'notes', { text: 'secret' }, { kind: 'private', ownerId: f.emma });
  const own = emma.actions.create(f.emma, 'lists', { name: 'Emma’s list' });
  emma.sync();
  const mom = f.phones.d_momphone;
  const ev = mom.actions.create(f.mom, C.events, { title: 'Recital', start: 1, end: 2, allDay: false, memberIds: [f.emma, f.jack] });
  mom.sync();
  syncAll(f);

  assert.throws(() => f.wall.purgePerson(f.mom, f.emma), /archive-first/);
  f.wall.archivePerson(f.mom, f.emma);
  assert.throws(() => f.phones.d_dadphone.actions.purgePerson(f.emma, f.emma));
  f.wall.purgePerson(f.mom, f.emma);
  for (const id of ['d_momphone', 'd_dadphone']) f.phones[id].sync();

  const hub = f.hub.db;
  assert.ok(hub.getRecord(f.emma)!.deleted?.purged);
  assert.deepEqual(hub.getRecord(f.emma)!.fields, {});
  assert.deepEqual(hub.getRecord(diary)!.fields, {});
  assert.equal(hub.queryHistory({}).filter((e) => e.actor === f.emma || e.itemId === f.emma || e.itemId === diary).length, 0);
  assert.deepEqual(hub.getRecord(ev)!.fields.memberIds, [f.jack]);
  assert.equal(hub.getRecord(own)!.fields.name, 'Emma’s list'); // shared items stay
  // Her phone is removed, so it can no longer sync.
  assert.throws(() => emma.sync(), (e: unknown) => e instanceof HubError && e.code === 'revoked');
  // Other devices erased her history too.
  const momDb = mom.replica.db;
  assert.equal(momDb.queryHistory({}).filter((e) => e.actor === f.emma || e.itemId === f.emma).length, 0);
  assert.ok(momDb.queryHistory({}).some((e) => e.action === 'purge'));
});

test('joining: a device asks, a parent approves, and a child can’t approve', () => {
  const f = makeFamily();
  assert.equal(f.hub.registerJoinRequest({ deviceId: 'd_new', deviceName: 'Jack’s iPad', platform: 'ios', signPub: 'bb', code: '654321' }), 'pending');
  // The request reaches the devices that can approve: Stationary devices and parents' phones.
  syncAll(f);
  assert.ok(f.phones.d_dadphone.replica.db.getRecord(joinRequestId('d_new')));
  assert.equal(f.phones.d_emmaphone.replica.db.getRecord(joinRequestId('d_new')), undefined);
  assert.throws(() => f.hub.handleSync('d_new', { cursor: 0, ops: [] }), /unknown-device/);

  const dad = f.phones.d_dadphone;
  dad.actions.approveJoin(f.dad, joinRequestId('d_new'), 'mobile', f.jack);
  dad.sync();
  assert.equal(f.hub.joinStatus('d_new'), 'approved');
  const jack = new Replica({ db: createMemoryDatabase(), clock: f.clock, random: nodeRandom, deviceId: 'd_new' });
  jack.finishSync(f.hub.handleSync('d_new', jack.startSync()));
  assert.equal(jack.db.getRecord('d_new')!.fields.ownerId, f.jack);
  assert.equal(jack.db.getRecord('d_new')!.fields.approvedBy, f.dad);
});

test('a denied device can ask again', () => {
  const f = makeFamily();
  f.hub.registerJoinRequest({ deviceId: 'd_x', deviceName: 'x', platform: 'android', signPub: 'cc', code: '1' });
  f.wall.denyJoin(f.mom, joinRequestId('d_x'));
  assert.equal(f.hub.joinStatus('d_x'), 'denied');
  assert.equal(f.hub.registerJoinRequest({ deviceId: 'd_x', deviceName: 'x', platform: 'android', signPub: 'cc', code: '1' }), 'pending');
});

test('removing a device stops it syncing; it erases its copy when told', () => {
  const f = makeFamily();
  f.wall.removeDevice(f.mom, 'd_emmaphone');
  assert.throws(() => f.phones.d_emmaphone.sync(), (e: unknown) => e instanceof HubError && e.code === 'revoked');
  f.phones.d_emmaphone.replica.eraseAll();
  assert.equal(f.phones.d_emmaphone.replica.db.queryRecords({ includeDeleted: true }).length, 0);
  // The sync device itself can't be removed without moving the role first.
  assert.throws(() => f.wall.removeDevice(f.mom, 'd_wall'), /move-sync-device-first/);
});

test('switching a phone to Stationary removes its owner’s private items from it', () => {
  const f = makeFamily();
  const dad = f.phones.d_dadphone;
  const gift = dad.actions.create(f.dad, 'giftIdeas', { name: 'Bike' }, { kind: 'private', ownerId: f.dad });
  dad.sync();
  assert.ok(dad.replica.db.getRecord(gift));
  f.wall.setDeviceMode(f.mom, 'd_dadphone', 'stationary', null);
  const res = dad.sync();
  assert.equal(res.reset, true);
  assert.equal(dad.replica.db.getRecord(gift), undefined);
  assert.equal(dad.replica.db.queryHistory({ itemId: gift }).length, 0);
  // And back to Mobile: it asks whose it is.
  assert.throws(() => f.wall.setDeviceMode(f.mom, 'd_dadphone', 'mobile', null), /mobile-needs-owner/);
  f.wall.setDeviceMode(f.mom, 'd_dadphone', 'mobile', f.dad);
  dad.sync();
  assert.ok(dad.replica.db.getRecord(gift));
});

test('moving the sync role to another device keeps all the data', () => {
  const f = makeFamily();
  const dad = f.phones.d_dadphone;
  const gift = dad.actions.create(f.dad, 'giftIdeas', { name: 'Bike' }, { kind: 'private', ownerId: f.dad });
  dad.sync();
  assert.throws(() => f.phones.d_emmaphone.actions.setSyncDevice(f.emma, 'd_momphone'), /parents-only/);
  f.wall.setSyncDevice(f.mom, 'd_momphone');
  // The old hub stops serving and hands its data over.
  assert.throws(() => dad.sync(), (e: unknown) => e instanceof HubError && e.code === 'not-hub');
  const state = f.hub.exportHubState();
  const momDb = f.phones.d_momphone.replica.db;
  importHubState(momDb, state);
  const newHub = new Hub({ db: momDb, clock: f.clock, random: nodeRandom, deviceId: 'd_momphone' });
  assert.ok(newHub.isActiveHub());

  // Dad keeps syncing, now with Mom's phone, and nothing is lost or repeated.
  dad.actions.update(f.dad, gift, { name: 'Red bike' });
  const res = newHub.handleSync('d_dadphone', dad.replica.startSync());
  dad.replica.finishSync(res);
  assert.equal(res.results[0].status, 'ok');
  assert.equal(momDb.getRecord(gift)!.fields.name, 'Red bike');
  // Mom's phone holds Dad's private item as the hub, but doesn't show it to Mom.
  const momActions = new Actions(newHub);
  assert.throws(() => momActions.update(f.mom, gift, { name: 'x' }), /not-visible/);
});

test('a first sync gets only the current state, not every old change', () => {
  const f = makeFamily();
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, 'lists', { name: 'A' });
  mom.sync();
  f.clock.advance(20 * 60_000);
  mom.actions.delete(f.mom, id, 'everyone');
  mom.sync();
  const late = f.addDevice('d_late', 'stationary', null);
  assert.equal(late.replica.db.queryRecords({ collection: 'lists', includeDeleted: true }).length, 0);
});
