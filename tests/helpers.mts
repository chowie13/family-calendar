/// <reference types="node" />
// Test harness: a family with a wall tablet (the hub) and phones, synced in memory.
import { randomBytes } from 'node:crypto';
import { Actions } from '../src/core/actions.ts';
import { Hub, joinRequestId, setupFamily } from '../src/core/hub.ts';
import type { DeviceMode, PersonId, SyncResponse } from '../src/core/model.ts';
import type { Clock, Random } from '../src/core/platform.ts';
import { Replica } from '../src/core/replica.ts';
import { createMemoryDatabase } from '../src/core/storage/memory.ts';
import type { LocalDatabase } from '../src/core/storage/types.ts';

export const MIN = 60 * 1000;
export const DAY = 24 * 60 * MIN;

export class FakeClock implements Clock {
  t: number;
  constructor(t = Date.UTC(2026, 11, 12, 15, 0)) {
    this.t = t;
  }
  now() {
    return this.t;
  }
  advance(ms: number) {
    this.t += ms;
  }
}

export const nodeRandom: Random = { bytes: (n) => new Uint8Array(randomBytes(n)) };

export interface Phone {
  replica: Replica;
  actions: Actions;
  owner: PersonId | null;
  sync(): SyncResponse;
}

export interface Family {
  clock: FakeClock;
  hub: Hub;
  wall: Actions;
  mom: PersonId;
  dad: PersonId;
  emma: PersonId;
  jack: PersonId;
  addDevice(id: string, mode: DeviceMode, owner: PersonId | null, db?: LocalDatabase): Phone;
  phones: Record<string, Phone>;
}

/**
 * Mom sets up the wall tablet; Dad (parent), Emma and Jack (children) are added;
 * Mom, Dad and Emma each get a phone.
 */
export function makeFamily(opts: { hubDb?: LocalDatabase; phoneDb?: () => LocalDatabase } = {}): Family {
  const clock = new FakeClock();
  const hubDb = opts.hubDb ?? createMemoryDatabase();
  const mom = 'p_mom';
  const hub = setupFamily({
    db: hubDb,
    clock,
    random: nodeRandom,
    deviceId: 'd_wall',
    setup: {
      familyName: 'Test family',
      device: { id: 'd_wall', name: 'Wall tablet', platform: 'android', signPub: 'aa', mode: 'stationary' },
      firstParent: { id: mom, name: 'Mom', color: '#c0392b' },
    },
  });
  const wall = new Actions(hub);
  const dad = wall.addPerson(mom, { name: 'Dad', color: '#2980b9', role: 'parent', birthday: null });
  const emma = wall.addPerson(mom, { name: 'Emma', color: '#27ae60', role: 'child', birthday: '2016-04-02' });
  const jack = wall.addPerson(mom, { name: 'Jack', color: '#8e44ad', role: 'child', birthday: null });

  const phones: Record<string, Phone> = {};
  const addDevice = (id: string, mode: DeviceMode, owner: PersonId | null, db?: LocalDatabase): Phone => {
    hub.registerJoinRequest({ deviceId: id, deviceName: id, platform: 'ios', signPub: id, code: '123456' });
    wall.approveJoin(mom, joinRequestId(id), mode, owner);
    const replica = new Replica({ db: db ?? opts.phoneDb?.() ?? createMemoryDatabase(), clock, random: nodeRandom, deviceId: id });
    const phone: Phone = {
      replica,
      actions: new Actions(replica),
      owner,
      sync() {
        try {
          const res = hub.handleSync(id, replica.startSync());
          replica.finishSync(res);
          return res;
        } catch (e) {
          replica.failSync();
          throw e;
        }
      },
    };
    phone.sync();
    phones[id] = phone;
    return phone;
  };
  addDevice('d_momphone', 'mobile', mom);
  addDevice('d_dadphone', 'mobile', dad);
  addDevice('d_emmaphone', 'mobile', emma);
  return { clock, hub, wall, mom, dad, emma, jack, addDevice, phones };
}

export function syncAll(f: Family) {
  for (const p of Object.values(f.phones)) p.sync();
}
