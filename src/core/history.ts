// History retention (Greg, 2026-12-12): a parent chooses 3 months, 1 year or forever (default 1 year).
// Only this automatic cleanup removes entries; there is no way to clear history by hand.
import type { FamilyFields, HistoryRetention } from './model.ts';
import { DEFAULT_HISTORY_RETENTION } from './model.ts';
import type { LocalDatabase } from './storage/types.ts';
import { familyRecord } from './visibility.ts';

/** Entries done before this time are removed. Null = keep forever. Calendar months, in UTC (Claude's choice). */
export function retentionCutoff(retention: HistoryRetention, now: number): number | null {
  if (retention === 'forever') return null;
  const d = new Date(now);
  if (retention === '3m') d.setUTCMonth(d.getUTCMonth() - 3);
  else d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.getTime();
}

export function currentRetention(db: LocalDatabase): HistoryRetention {
  const fam = familyRecord(db);
  const r = (fam?.fields as unknown as FamilyFields | undefined)?.historyRetention;
  return r === '3m' || r === '1y' || r === 'forever' ? r : DEFAULT_HISTORY_RETENTION;
}

/** The automatic cleanup. Runs on every device after syncing, and on the hub. Notifications follow the same rule. */
export function pruneHistory(db: LocalDatabase, now: number): number {
  const cutoff = retentionCutoff(currentRetention(db), now);
  if (cutoff === null) return 0;
  return db.transaction(() => db.removeHistoryBefore(cutoff) + db.removeNotificationsBefore(cutoff));
}
