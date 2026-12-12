/// <reference types="node" />
// Pairing, encryption and syncing over a network: in memory, and over real TCP on this machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bytesToHex } from '@noble/ciphers/utils.js';
import { Actions } from '../src/core/actions.ts';
import { ChannelError, clientHandshake, makeRevokedNotice } from '../src/core/crypto/channel.ts';
import { checkPin, deviceIdFromKey, generateIdentity, makePinVerifier, verificationCode } from '../src/core/crypto/keys.ts';
import { Hub, importHubState, joinRequestId, setupFamily } from '../src/core/hub.ts';
import { HubServer } from '../src/core/net/hubServer.ts';
import { createMemoryNetwork } from '../src/core/net/memoryTransport.ts';
import {
  expectedHubKey,
  fetchHandover,
  handleRevoked,
  HubConnection,
  joinStatus,
  requestToJoin,
  syncOnce,
} from '../src/core/net/syncClient.ts';
import type { Connection, Dialer, Listener } from '../src/core/net/transport.ts';
import { Replica } from '../src/core/replica.ts';
import { createMemoryDatabase } from '../src/core/storage/memory.ts';
import { listenTcp, tcpDialer } from '../src/platform/node/tcp.ts';
import { FakeClock, nodeRandom } from './helpers.mts';

async function makeHome(transport: 'memory' | 'tcp', tap?: (data: Uint8Array) => void) {
  const clock = new FakeClock();
  const wallId = generateIdentity(nodeRandom);
  const wallDeviceId = deviceIdFromKey(wallId.publicKey);
  const hub = setupFamily({
    db: createMemoryDatabase(),
    clock,
    random: nodeRandom,
    deviceId: wallDeviceId,
    setup: {
      familyName: 'Home',
      device: { id: wallDeviceId, name: 'Wall', platform: 'android', signPub: bytesToHex(wallId.publicKey), mode: 'stationary' },
      firstParent: { id: 'p_mom', name: 'Mom', color: '#c0392b' },
      pin: makePinVerifier(nodeRandom, '2468', 1000),
    },
  });
  const wall = new Actions(hub);
  const dad = wall.addPerson('p_mom', { name: 'Dad', color: '#2980b9', role: 'parent', birthday: null });

  let listener: Listener;
  let dialer: Dialer;
  if (transport === 'memory') {
    const netw = createMemoryNetwork();
    listener = netw.listen('wall:1');
    dialer = netw.dialer;
  } else {
    listener = await listenTcp(0, '127.0.0.1');
    dialer = tcpDialer;
  }
  if (tap) {
    const inner = dialer;
    dialer = {
      async connect(a) {
        const c = await inner.connect(a);
        const wrapped: Connection = { ...c, send: (d) => (tap(d), c.send(d)) };
        return wrapped;
      },
    };
  }
  const server = new HubServer({ hub, identity: wallId, listener, random: nodeRandom });
  return { clock, hub, wall, dad, server, dialer, wallId };
}

async function joinPhone(home: Awaited<ReturnType<typeof makeHome>>, owner: string) {
  const identity = generateIdentity(nodeRandom);
  const deviceId = deviceIdFromKey(identity.publicKey);
  const db = createMemoryDatabase();
  const replica = new Replica({ db, clock: home.clock, random: nodeRandom, deviceId });
  const opened = await HubConnection.open({ dialer: home.dialer, address: home.server.address, identity, hubKey: null, random: nodeRandom });
  assert.equal(opened.kind, 'open');
  const conn = (opened as { connection: HubConnection }).connection;
  const asked = await requestToJoin(conn, db, identity, 'Dad’s phone', 'ios');
  assert.equal(asked.status, 'pending');
  assert.match(asked.code, /^\d{6}$/);
  // The approving screen shows the same code.
  assert.equal(home.hub.db.getRecord(joinRequestId(deviceId))!.fields.code, asked.code);
  assert.equal((await conn.request({ t: 'sync', req: { cursor: 0, ops: [] } })).t, 'error'); // not approved yet
  home.wall.approveJoin('p_mom', joinRequestId(deviceId), 'mobile', owner);
  assert.equal(await joinStatus(conn), 'approved');
  conn.close();
  return { identity, deviceId, db, replica };
}

async function connect(home: Awaited<ReturnType<typeof makeHome>>, phone: Awaited<ReturnType<typeof joinPhone>>) {
  const opened = await HubConnection.open({ dialer: home.dialer, address: home.server.address, identity: phone.identity, hubKey: expectedHubKey(phone.db), random: nodeRandom });
  return opened;
}

for (const transport of ['memory', 'tcp'] as const) {
  test(`${transport}: join, approve, sync, and live updates`, async () => {
    const home = await makeHome(transport);
    try {
      const phone = await joinPhone(home, home.dad);
      const opened = await connect(home, phone);
      assert.equal(opened.kind, 'open');
      const conn = (opened as { connection: HubConnection }).connection;
      assert.equal(await syncOnce(conn, phone.replica, phone.identity), 'synced');
      assert.equal(phone.db.getRecord(home.dad)!.fields.name, 'Dad');
      // The PIN check stays on Stationary devices: it never reaches a phone.
      assert.equal(phone.db.queryRecords({ collection: 'pins' }).length, 0);

      // A change on the wall reaches the open app at once.
      const changed = new Promise<void>((r) => conn.onChanged(() => r()));
      const id = home.wall.create('p_mom', 'lists', { name: 'Milk' });
      await changed;
      await syncOnce(conn, phone.replica, phone.identity);
      assert.equal(phone.db.getRecord(id)!.fields.name, 'Milk');

      // And the phone's change reaches the wall.
      const phoneActions = new Actions(phone.replica);
      phoneActions.update(home.dad, id, { name: 'Oat milk' });
      await syncOnce(conn, phone.replica, phone.identity);
      assert.equal(home.hub.db.getRecord(id)!.fields.name, 'Oat milk');
      conn.close();
    } finally {
      await home.server.close();
    }
  });

  test(`${transport}: a removed device is told so, verifiably, and erases its copy`, async () => {
    const home = await makeHome(transport);
    try {
      const phone = await joinPhone(home, home.dad);
      const opened = (await connect(home, phone)) as { connection: HubConnection };
      await syncOnce(opened.connection, phone.replica, phone.identity);
      // Removed while connected: the next sync gets the notice.
      home.wall.removeDevice('p_mom', phone.deviceId);
      assert.equal(await syncOnce(opened.connection, phone.replica, phone.identity), 'revoked');
      assert.equal(phone.db.queryRecords({ includeDeleted: true }).length, 0);
      opened.connection.close();
    } finally {
      await home.server.close();
    }
  });
}

test('a removed device that connects again gets a signed notice', async () => {
  const home = await makeHome('memory');
  const phone = await joinPhone(home, home.dad);
  const opened = (await connect(home, phone)) as { connection: HubConnection };
  await syncOnce(opened.connection, phone.replica, phone.identity);
  opened.connection.close();
  home.wall.removeDevice('p_mom', phone.deviceId);
  const again = await connect(home, phone);
  assert.equal(again.kind, 'revoked');
  assert.ok(handleRevoked(phone.replica, phone.identity, (again as Extract<typeof again, { kind: 'revoked' }>).notice));
  assert.equal(phone.db.queryRecords({}).length, 0);
});

test('a removal notice signed by anyone but our sync device is ignored', async () => {
  const home = await makeHome('memory');
  const phone = await joinPhone(home, home.dad);
  const opened = (await connect(home, phone)) as { connection: HubConnection };
  await syncOnce(opened.connection, phone.replica, phone.identity);
  const stranger = generateIdentity(nodeRandom);
  const fake = makeRevokedNotice(stranger, phone.identity.publicKey, 0);
  assert.equal(handleRevoked(phone.replica, phone.identity, fake), false);
  assert.ok(phone.db.queryRecords({}).length > 0);
  // A real notice, but for another device, is ignored too.
  const other = makeRevokedNotice(home.wallId, generateIdentity(nodeRandom).publicKey, 0);
  assert.equal(handleRevoked(phone.replica, phone.identity, other), false);
});

test('a device refuses a sync device whose key it wasn’t paired with', async () => {
  const home = await makeHome('memory');
  const conn = await home.dialer.connect(home.server.address);
  await assert.rejects(clientHandshake(conn, generateIdentity(nodeRandom), generateIdentity(nodeRandom).publicKey, nodeRandom), (e) => e instanceof ChannelError && e.message === 'wrong-hub');
});

test('nothing readable crosses the network, and a tampered message ends the connection', async () => {
  const sent: Uint8Array[] = [];
  const home = await makeHome('memory', (d) => sent.push(d));
  const phone = await joinPhone(home, home.dad);
  home.wall.create('p_mom', 'lists', { name: 'Birthday cake for Dad' });
  const opened = (await connect(home, phone)) as { connection: HubConnection };
  const phoneActions = new Actions(phone.replica);
  await syncOnce(opened.connection, phone.replica, phone.identity);
  phoneActions.create(home.dad, 'lists', { name: 'Secret surprise party' });
  await syncOnce(opened.connection, phone.replica, phone.identity);
  const all = Buffer.concat(sent.map((d) => Buffer.from(d))).toString('latin1');
  assert.ok(!all.includes('Secret surprise'));
  assert.ok(sent.length > 3);

  // Flip one bit in a message from the phone: the hub drops the connection.
  const conn = await home.dialer.connect(home.server.address);
  const res = await clientHandshake(conn, phone.identity, expectedHubKey(phone.db), nodeRandom);
  assert.equal(res.kind, 'open');
  const closed = new Promise<void>((r) => conn.onClose(() => r()));
  const sealedSend = conn.send;
  conn.send = (d) => {
    const bad = d.slice();
    bad[bad.length - 1] ^= 1;
    sealedSend(bad);
  };
  (res as { channel: { send(m: unknown): void } }).channel.send({ id: 1, body: { t: 'joinStatus' } });
  await closed;
});

test('moving the sync role over the network: the new sync device fetches everything', async () => {
  const home = await makeHome('memory');
  const phone = await joinPhone(home, home.dad);
  const opened = (await connect(home, phone)) as { connection: HubConnection };
  await syncOnce(opened.connection, phone.replica, phone.identity);
  // Not allowed before a parent moves the role.
  await assert.rejects(fetchHandover(opened.connection), /not-allowed/);
  home.wall.setSyncDevice('p_mom', phone.deviceId);
  const state = await fetchHandover(opened.connection);
  importHubState(phone.db, state);
  const newHub = new Hub({ db: phone.db, clock: home.clock, random: nodeRandom, deviceId: phone.deviceId });
  assert.ok(newHub.isActiveHub());
  assert.ok(phone.db.queryRecords({ collection: 'pins' }).length === 1);
  // The old sync device no longer accepts syncs.
  const res = await opened.connection.request({ t: 'sync', req: { cursor: 0, ops: [] } });
  assert.deepEqual(res, { t: 'error', code: 'not-hub' });
});

test('PINs and verification codes', () => {
  const v = makePinVerifier(nodeRandom, '1234', 1000);
  assert.ok(checkPin(v, '1234'));
  assert.ok(!checkPin(v, '1235'));
  assert.notEqual(makePinVerifier(nodeRandom, '1234', 1000).hash, v.hash); // salted
  const a = generateIdentity(nodeRandom).publicKey;
  const b = generateIdentity(nodeRandom).publicKey;
  assert.equal(verificationCode(a, b), verificationCode(a, b));
  assert.match(verificationCode(a, b), /^\d{6}$/);
  assert.notEqual(verificationCode(a, b), verificationCode(b, a));
});
