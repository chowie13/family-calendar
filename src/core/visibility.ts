// Who sees what (docs/decisions/family-devices.md and history.md):
// - Stationary devices show family items only. Private items never reach them.
// - A Mobile device shows family items and its owner's private items.
// - History follows its item. Notifications go to their person's own devices.
import type { DeviceFields, DeviceView, PersonFields, PersonId, SyncRecord, Visibility } from './model.ts';
import { C, FAMILY_RECORD_ID } from './model.ts';
import type { LocalDatabase } from './storage/types.ts';

/** Whether a device may receive (and store) something with this visibility. */
export function deviceCanReceive(view: DeviceView, visibility: Visibility): boolean {
  switch (visibility.kind) {
    case 'family':
      return true;
    case 'private':
      return view.mode === 'mobile' && view.ownerId === visibility.ownerId;
    case 'system':
      if (view.mode === 'stationary') return true;
      return visibility.audience === 'approvers' && view.ownerRole === 'parent';
  }
}

/** Whether a person may see something with this visibility. Null = unidentified person at a Stationary device. */
export function personCanSee(personId: PersonId | null, visibility: Visibility): boolean {
  if (visibility.kind === 'family') return true;
  if (visibility.kind === 'private') return personId !== null && visibility.ownerId === personId;
  return false;
}

export function hiddenRecordId(personId: PersonId, itemId: string): string {
  return `hidden:${personId}:${itemId}`;
}

/**
 * Whether a record should show on this device's screens: received by it, not deleted, not hidden
 * "just for me" by the device's owner, and not a private item of an archived person.
 */
export function showOnDevice(db: LocalDatabase, view: DeviceView, record: SyncRecord): boolean {
  if (record.deleted) return false;
  if (!deviceCanReceive(view, record.visibility)) return false;
  if (record.visibility.kind === 'private') {
    const owner = db.getRecord(record.visibility.ownerId);
    if (!owner || owner.deleted || (owner.fields as unknown as PersonFields).archivedAt) return false;
  }
  if (view.ownerId) {
    const hide = db.getRecord(hiddenRecordId(view.ownerId, record.id));
    if (hide && !hide.deleted) return false;
  }
  return true;
}

/** Reads a device's view from its device record. */
export function viewOf(db: LocalDatabase, deviceId: string): DeviceView | null {
  const rec = db.getRecord(deviceId);
  if (!rec || rec.deleted || rec.collection !== C.devices) return null;
  const f = rec.fields as unknown as DeviceFields;
  const owner = f.ownerId ? db.getRecord(f.ownerId) : undefined;
  return {
    deviceId,
    mode: f.mode,
    ownerId: f.mode === 'mobile' ? f.ownerId : null,
    ownerRole: owner && !owner.deleted ? (owner.fields as unknown as PersonFields).role : null,
  };
}

export function familyRecord(db: LocalDatabase) {
  return db.getRecord(FAMILY_RECORD_ID);
}
