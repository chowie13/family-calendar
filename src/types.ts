import type { RepeatRule } from './lib/recurrence';

export type MemberId = string;
export type Role = 'parent' | 'child';

/** A person in the family. Each has a color used on their events and chores. */
export interface Member {
  id: MemberId;
  name: string;
  color: string;
}

/** A person with everything the People screen needs. */
export interface Person extends Member {
  role: Role;
  birthday: string | null;
  archived: boolean;
}

/** Where an event came from. Google and iCloud events are pulled in one way (not built yet). */
export type EventSource = 'app' | 'google' | 'icloud';

/** Appointments happen at a time; tasks are to-dos with a due date and a checkbox (Greg, 2026-12-27). */
export type ItemKind = 'appointment' | 'task';

/** One thing shown on the calendar: an appointment or task, or one occurrence of a repeating one. */
export interface CalendarEvent {
  /** Unique per occurrence: the record id, plus "@date" for a repeating item. */
  id: string;
  /** The stored item this comes from. */
  recordId: string;
  /** For a repeating item, the occurrence's original day (YYYY-MM-DD). Null if it doesn't repeat. */
  occurrence: string | null;
  kind: ItemKind;
  title: string;
  start: Date;
  /** Exclusive end. An all-day event on the 25th runs from the 25th 00:00 to the 26th 00:00. A task's end is its due time. */
  end: Date;
  allDay: boolean;
  /** Who it's for (or who a task is assigned to). Empty means the whole family. */
  memberIds: MemberId[];
  location?: string;
  notes?: string;
  source: EventSource;
  repeat: RepeatRule | null;
  /** Tasks: ticked off. */
  done: boolean;
  /** Tasks: past due and not ticked off. */
  overdue: boolean;
  /** Shown only on its owner's own devices. */
  private: boolean;
  /** The same detail was changed two ways, so it was split in two for a parent to sort out. */
  split: boolean;
}

/** 'all': everything in date order, overdue tasks included. */
export type CalendarView = 'day' | 'week' | 'month' | 'all';

/** Personal settings, which follow the primary account (Greg, 2026-12-27). */
export interface CalendarSettings {
  /** 0 = Sunday, 1 = Monday. */
  weekStartsOn: 0 | 1;
  clock24: boolean;
}

export const DEFAULT_SETTINGS: CalendarSettings = { weekStartsOn: 0, clock24: false };
