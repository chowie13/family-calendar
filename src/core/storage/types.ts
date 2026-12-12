// The on-device database the sync core uses. Synchronous on purpose: merge rules run inside one
// transaction, and the data is small. Implementations: memory.ts (tests), sql.ts (SQLite through
// expo-sqlite on phones and tablets, node:sqlite on Windows).
import type { AppNotification, HistoryEntry, PersonId, RecordId, SyncRecord } from '../model.ts';

export interface RecordQuery {
  collection?: string;
  /** Only records changed at the hub after this revision. */
  changedAfter?: number;
  /** Only records whose range overlaps [from, to). A zero-length range at `from` counts. */
  overlaps?: { from: number; to: number };
  /** Include delete-for-everyone markers. Default false. */
  includeDeleted?: boolean;
  /** Only records not yet confirmed by the hub (rev 0). */
  unconfirmedOnly?: boolean;
}

export interface HistoryQuery {
  itemId?: RecordId;
  afterSeq?: number;
  limit?: number;
  /** Newest first. Default: oldest first. */
  newestFirst?: boolean;
}

export interface LocalDatabase {
  getRecord(id: RecordId): SyncRecord | undefined;
  putRecord(record: SyncRecord): void;
  /** Removes a record entirely (used when a record is no longer visible to this device, or on erase). */
  removeRecord(id: RecordId): void;
  queryRecords(query: RecordQuery): SyncRecord[];

  addHistory(entry: HistoryEntry): void;
  getHistory(id: string): HistoryEntry | undefined;
  queryHistory(query: HistoryQuery): HistoryEntry[];
  /** Automatic cleanup: removes entries done before `at`. Returns how many. */
  removeHistoryBefore(at: number): number;
  /** Permanent delete of a person: removes entries they did, or about the given items. */
  removeHistoryFor(actor: PersonId, itemIds: RecordId[]): number;

  addNotification(n: AppNotification): void;
  queryNotifications(query: { to?: PersonId; afterSeq?: number }): AppNotification[];
  removeNotificationsBefore(at: number): number;
  removeNotificationsFor(person: PersonId): number;

  getMeta(key: string): string | undefined;
  setMeta(key: string, value: string | undefined): void;

  /** Runs `fn` atomically: if it throws, nothing it wrote is kept. Nested calls roll back on their own (savepoints). */
  transaction<T>(fn: () => T): T;
  /** Erases everything (a removed device erases its copy). With keepMeta, keeps settings such as the device's keys. */
  clearAll(options?: { keepMeta?: boolean }): void;
}

export function overlapsRange(range: { start: number; end: number } | null, from: number, to: number): boolean {
  if (!range) return false;
  return range.start < to && (range.end > from || range.start >= from);
}
