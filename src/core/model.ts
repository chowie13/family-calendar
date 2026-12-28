// The data model shared by every device. Plain types only.
// Decisions behind it: docs/decisions/family-devices.md, sync.md and history.md.
import type { Json, JsonObject } from './json.ts';

export type RecordId = string;
export type PersonId = string;
export type DeviceId = string;

export type Role = 'parent' | 'child';
export type DeviceMode = 'mobile' | 'stationary';

/** How long history is kept. A parent chooses; 1 year is the default (Greg, 2026-12-12). */
export type HistoryRetention = '3m' | '1y' | 'forever';
export const DEFAULT_HISTORY_RETENTION: HistoryRetention = '1y';

/** Items deleted "for everyone" within this long of being created are removed quietly (Greg, 2026-12-12). */
export const QUIET_DELETE_MS = 10 * 60 * 1000;

/**
 * Who can see a record.
 * - family: everyone in the family, on every device.
 * - private: only its owner, on their own Mobile devices. Never on Stationary devices.
 * - system: technical records for some devices only (e.g. parents' PIN checks live on Stationary
 *   devices, join requests go to the devices that can approve them).
 */
export type Visibility =
  | { kind: 'family' }
  | { kind: 'private'; ownerId: PersonId }
  | { kind: 'system'; audience: 'stationary' | 'approvers' };

export const FAMILY: Visibility = { kind: 'family' };

/**
 * One synced item. Every area stores its data as records: people, devices and the family itself
 * are records too, and future areas (events, chores, lists…) add their own collections.
 *
 * `rev` numbers come from the sync device (the hub), which numbers every change in order.
 * A record with rev 0 was made on this device and hasn't reached the hub yet.
 */
export interface SyncRecord {
  id: RecordId;
  collection: string;
  fields: JsonObject;
  /** The hub revision at which each field last changed. Used to spot the same detail changed two ways. */
  fieldRevs: Record<string, number>;
  rev: number;
  /** The hub revision at which `visibility` last changed. */
  visRev: number;
  visibility: Visibility;
  createdAt: number;
  createdBy: PersonId | null;
  createdOn: DeviceId;
  /** Set when deleted for everyone. The record stays as a small marker (no details) so every device learns of it. */
  deleted: DeletedMark | null;
  /** Set when the same detail was changed two ways and the item was split in two. */
  conflict: ConflictMark | null;
  /** Time span for date-range queries (e.g. events), in ms. Filled from the collection's rules. */
  range: { start: number; end: number } | null;
}

export interface DeletedMark {
  at: number;
  by: PersonId | null;
  device: DeviceId;
  /** Removed with no notification (under 10 minutes old, or a merged duplicate). */
  quiet: boolean;
  /** The person record of someone permanently deleted. */
  purged?: boolean;
}

export interface ConflictMark {
  /** All the versions split from one item share a group id. */
  groupId: string;
  /** The details that were changed two ways. */
  fields: string[];
}

// ---------- Built-in collections ----------

export const C = {
  family: 'family',
  people: 'people',
  devices: 'devices',
  joinRequests: 'joinRequests',
  pins: 'pins',
  /** "Just me" deletes: one private record per hidden item. */
  hidden: 'hidden',
  /** Appointments and scheduled tasks (docs/decisions/calendar.md). */
  events: 'events',
  /** A person's personal settings (week start, clock), private to them. Follows their primary account. */
  settings: 'settings',
} as const;

/** The single family record's id. */
export const FAMILY_RECORD_ID = 'family';

/** Fields of the family record. */
export interface FamilyFields {
  name: string;
  /** Random id of the family (useful once many families share a server). */
  familyId: string;
  syncDeviceId: DeviceId;
  historyRetention: HistoryRetention;
}

/** A photo reference. The image itself is stored separately, shrunk to a small circle. */
export interface PhotoRef {
  /** Content hash of the shrunk image, used to fetch it from another device. */
  hash: string;
  width: number;
  height: number;
}

/** Fields of a person record (Greg, 2026-12-02). */
export interface PersonFields {
  name: string;
  /** Unique within the family. Only parents change it. */
  color: string;
  photo: PhotoRef | null;
  /** YYYY-MM-DD, or null if not entered. */
  birthday: string | null;
  role: Role;
  /** Set when removed: the person is hidden, with their history kept, until a parent restores them. */
  archivedAt: number | null;
}

/** Fields of a device record. */
export interface DeviceFields {
  name: string;
  mode: DeviceMode;
  /** The person a Mobile device belongs to. Null for Stationary devices. */
  ownerId: PersonId | null;
  /** Ed25519 public key (hex), the device's identity for encrypted sync. */
  signPub: string;
  platform: string;
  approvedBy: PersonId | null;
  approvedAt: number;
  /** Set when a parent removes the device: it can no longer sync and erases its data. */
  removedAt: number | null;
}

export interface JoinRequestFields {
  deviceId: DeviceId;
  deviceName: string;
  platform: string;
  signPub: string;
  /** Six digits shown on both the joining device and the approving screen, so the parent can check they match. */
  code: string;
  requestedAt: number;
  status: 'pending' | 'approved' | 'denied';
}

export interface PinFields {
  personId: PersonId;
  salt: string;
  hash: string;
  iterations: number;
}

export interface HiddenFields {
  itemId: RecordId;
}

// ---------- Operations: what devices send to the hub ----------

export interface FieldChange {
  value: Json;
  /** The field's revision this device saw when it made the change (0 if it never saw one). */
  base: number;
  /** 'tick'/'untick' mark something done or not done: ticking never clashes. */
  mode?: 'set' | 'tick' | 'untick';
}

export type OpBody =
  | { kind: 'create'; id: RecordId; collection: string; fields: JsonObject; visibility: Visibility }
  | { kind: 'update'; id: RecordId; changes: Record<string, FieldChange> }
  /** Delete for everyone. `base` is the record revision this device saw. */
  | { kind: 'delete'; id: RecordId; base: number }
  /** "Just me": hide from my own view. */
  | { kind: 'hide'; id: RecordId }
  | { kind: 'unhide'; id: RecordId }
  /** Parents: merge split versions into `keepId`, with the chosen values. */
  | { kind: 'merge'; keepId: RecordId; otherIds: RecordId[]; fields: JsonObject }
  /** Parents: keep split versions as separate items. */
  | { kind: 'keepSeparate'; groupId: string }
  /** Undo a history entry (own actions; parents: anyone's). Also restores a lost edit. */
  | { kind: 'undo'; entryId: string }
  | { kind: 'purgePerson'; personId: PersonId }
  | { kind: 'approveJoin'; requestId: RecordId; mode: DeviceMode; ownerId: PersonId | null; name?: string }
  | { kind: 'denyJoin'; requestId: RecordId }
  | { kind: 'removeDevice'; deviceId: DeviceId }
  | { kind: 'setDeviceMode'; deviceId: DeviceId; mode: DeviceMode; ownerId: PersonId | null }
  | { kind: 'setSyncDevice'; deviceId: DeviceId };

export type Op = OpBody & {
  opId: string;
  /** Per-device counter, so the hub applies each op once even if it's sent again. */
  seq: number;
  /** When it was done, on the device's clock. */
  at: number;
  /** Who did it. Null: someone at a Stationary device who didn't enter a PIN. */
  actor: PersonId | null;
};

export type OpResult =
  | { opId: string; status: 'ok'; rev: number }
  | { opId: string; status: 'split'; rev: number; copyId: RecordId }
  | { opId: string; status: 'duplicate' }
  | { opId: string; status: 'rejected'; reason: string };

// ---------- History and notifications ----------

export type HistoryAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'hide'
  | 'unhide'
  | 'split'
  | 'merge'
  | 'keepSeparate'
  /** An edit that lost to a delete made while apart. Its snapshot is the editor's version, restorable. */
  | 'editLost'
  | 'undo'
  | 'purge';

export interface FieldDiff {
  field: string;
  old: Json | null;
  new: Json | null;
}

/** One line of the History page (Greg, 2026-12-12): who, when, on which device, old and new value. */
export interface HistoryEntry {
  id: string;
  /** Hub revision: orders the log and drives syncing it. */
  seq: number;
  at: number;
  actor: PersonId | null;
  device: DeviceId;
  action: HistoryAction;
  itemId: RecordId;
  collection: string;
  /** Copied from the item, so private items' history stays private. */
  visibility: Visibility;
  changes: FieldDiff[];
  /** The item's details at the time, for restoring (delete, editLost). */
  snapshot?: JsonObject;
  /** Other items involved (split copies, merged duplicates). */
  relatedIds?: RecordId[];
  /** For undo entries: the entry that was undone. */
  undoes?: string;
}

export type NotificationKind = 'deletedForEveryone' | 'yourEditLost' | 'yourTaskTicked' | 'yourTaskUnticked';

/** A notification for one person, delivered to their own devices. */
export interface AppNotification {
  id: string;
  seq: number;
  to: PersonId;
  at: number;
  kind: NotificationKind;
  itemId: RecordId;
  collection: string;
  by: PersonId | null;
  /** The item's title or name at the time, if it had one, so the notification can say what it was. */
  label: string | null;
  /** Which one of a repeating task was ticked, as YYYY-MM-DD (for yourTaskTicked and yourTaskUnticked). */
  occurrence?: string;
  /** The history entry to restore from (for yourEditLost). */
  historyEntryId?: string;
}

// ---------- Sync messages ----------

export interface SyncRequest {
  /** The last hub revision this device has. 0 = never synced. */
  cursor: number;
  ops: Op[];
}

export interface SyncResponse {
  cursor: number;
  /** True when the device must drop its copy and start over (first sync, or its mode or owner changed). */
  reset: boolean;
  records: SyncRecord[];
  /** Records this device should drop: no longer visible to it, or never created at the hub. */
  gone: RecordId[];
  history: HistoryEntry[];
  notifications: AppNotification[];
  results: OpResult[];
}

/** What a device may see and receive. */
export interface DeviceView {
  deviceId: DeviceId;
  mode: DeviceMode;
  /** The owner of a Mobile device. */
  ownerId: PersonId | null;
  /** The owner's role, for 'approvers' records. */
  ownerRole: Role | null;
}
