// Opening the app: this device's database and identity, and first setup.
// In this build every device is its own sync device: the phone and the computer don't sync with
// each other yet (that needs home-network syncing, still to build).
import { bytesToHex } from '@noble/ciphers/utils.js';
import { Actions } from '../core/actions';
import { deviceIdFromKey, loadOrCreateIdentity, makePinVerifier } from '../core/crypto/keys';
import { Hub, setupFamily } from '../core/hub';
import { C, FAMILY_RECORD_ID, type DeviceFields, type DeviceMode, type PersonFields } from '../core/model';
import { newId, systemClock } from '../core/platform';
import type { LocalDatabase } from '../core/storage/types';
import { expoRandom } from '../platform/expo/random';
import { createLocalCalendarStore } from './localStore';
import { openLocalDatabase } from './openLocalDatabase';
import type { CalendarStore } from './store';

export interface Session {
  db: LocalDatabase;
  hub: Hub;
  actions: Actions;
  store: CalendarStore;
  deviceId: string;
  mode: DeviceMode;
  /** The device's primary account: a person on a Mobile device, the family account (null) on a Stationary one. */
  ownerId: string | null;
}

export interface SetupInput {
  familyName: string;
  name: string;
  color: string;
  birthday: string | null;
  pin: string;
  mode: DeviceMode;
  deviceName: string;
  platform: string;
}

function makeSession(db: LocalDatabase, deviceId: string): Session {
  const hub = new Hub({ db, clock: systemClock, random: expoRandom, deviceId });
  const dev = db.getRecord(deviceId)?.fields as unknown as DeviceFields;
  return {
    db,
    hub,
    actions: new Actions(hub),
    store: createLocalCalendarStore(hub),
    deviceId,
    mode: dev.mode,
    ownerId: dev.mode === 'mobile' ? dev.ownerId : null,
  };
}

export interface Boot {
  db: LocalDatabase;
  deviceId: string;
  session: Session | null;
}

export function openApp(): Boot {
  const db = openLocalDatabase();
  const identity = loadOrCreateIdentity(db, expoRandom);
  const deviceId = deviceIdFromKey(identity.publicKey);
  if (db.getRecord(FAMILY_RECORD_ID) && !db.getRecord(deviceId)) {
    // A family this device isn't part of: the sample data from test build 1. Clear it; keep the device's key.
    db.clearAll({ keepMeta: true });
  }
  const ready = db.getRecord(FAMILY_RECORD_ID) && db.getRecord(deviceId);
  return { db, deviceId, session: ready ? makeSession(db, deviceId) : null };
}

/** First setup on this device (family-devices.md): the family, the first parent with their PIN, and this device as the sync device. */
export function runFirstSetup(boot: Boot, input: SetupInput): Session {
  const identity = loadOrCreateIdentity(boot.db, expoRandom);
  const parentId = newId(expoRandom, 'p_');
  setupFamily({
    db: boot.db,
    clock: systemClock,
    random: expoRandom,
    deviceId: boot.deviceId,
    setup: {
      familyName: input.familyName.trim(),
      device: { id: boot.deviceId, name: input.deviceName, platform: input.platform, signPub: bytesToHex(identity.publicKey), mode: input.mode },
      firstParent: { id: parentId, name: input.name.trim(), color: input.color, birthday: input.birthday },
      pin: makePinVerifier(expoRandom, input.pin),
    },
  });
  return makeSession(boot.db, boot.deviceId);
}

/** An active person's role. Archived people have none: they can't act or unlock a device. */
export function personRole(db: LocalDatabase, personId: string | null): PersonFields['role'] | null {
  if (!personId) return null;
  const p = db.getRecord(personId);
  if (!p || p.deleted || p.collection !== C.people) return null;
  const f = p.fields as unknown as PersonFields;
  return f.archivedAt ? null : f.role;
}
