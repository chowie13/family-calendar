// Per-collection rules. Future areas register their collection here (time range for queries,
// which fields name people, extra edit rules) without changing the sync engine.
import type { JsonObject } from './json.ts';
import { C } from './model.ts';

export interface CollectionRules {
  /** The time span to index, for date-range queries. */
  range?(fields: JsonObject): { start: number; end: number } | null;
  /** Fields holding a list of person ids. Permanently deleting a person removes them from these. */
  personListFields?: string[];
  /** Managed by the sync core only: devices can't create or edit these with plain create/update ops. */
  system?: boolean;
  /** Hide values in history (e.g. PIN checks). */
  redactHistory?: boolean;
  /** The field shown as the item's name in notifications. */
  labelField?: string;
}

export type CollectionRegistry = Record<string, CollectionRules>;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const builtInCollections: CollectionRegistry = {
  [C.family]: { labelField: 'name' },
  [C.people]: { labelField: 'name' },
  [C.devices]: { system: true, labelField: 'name' },
  [C.joinRequests]: { system: true, labelField: 'deviceName' },
  [C.pins]: { redactHistory: true },
  [C.hidden]: { system: true },
  // The calendar screen's current event shape (start/end in ms). The calendar area's own design
  // is still open (docs/decisions/calendar.md); this only keeps today's screen working.
  [C.events]: {
    labelField: 'title',
    personListFields: ['memberIds'],
    range(f) {
      const start = num(f.start);
      const end = num(f.end);
      return start === null ? null : { start, end: end ?? start };
    },
  },
};

export function rulesFor(registry: CollectionRegistry, collection: string): CollectionRules {
  return registry[collection] ?? {};
}

export function rangeFor(registry: CollectionRegistry, collection: string, fields: JsonObject) {
  return rulesFor(registry, collection).range?.(fields) ?? null;
}

export function labelFor(registry: CollectionRegistry, collection: string, fields: JsonObject | undefined): string | null {
  if (!fields) return null;
  // Collections that don't name a label field fall back to a "title" or "name" field.
  const field = rulesFor(registry, collection).labelField;
  for (const f of field ? [field] : ['title', 'name']) if (typeof fields[f] === 'string') return fields[f] as string;
  return null;
}
