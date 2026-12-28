import type { CalendarEvent, CalendarSettings, Member, Person } from '../types';
import type { ItemFields } from '../lib/calendarItems';

/** A stored appointment or task, for the editor. */
export interface StoredItemInfo {
  id: string;
  fields: ItemFields & Record<string, unknown>;
  isPrivate: boolean;
  createdBy: string | null;
}

/**
 * Where screens get their data. Screens only talk to this interface; it reads the device's own
 * copy of the family's data (localStore.ts), which Wi-Fi sync and later the paid server keep up to date.
 * Subscriptions call back at once with the current data, then on every change.
 */
export interface CalendarStore {
  /** Active people (not archived), for colors and filters. */
  subscribeMembers(onChange: (members: Member[]) => void): () => void;
  /** Everyone, archived included, for the People screen. */
  subscribePeople(onChange: (people: Person[]) => void): () => void;
  /** Appointments and tasks touching [from, to), one entry per occurrence. */
  subscribeEvents(from: Date, to: Date, onChange: (events: CalendarEvent[]) => void): () => void;
  /** Tasks missed before `today`. A repeating task gives only its latest one. */
  subscribeOverdue(today: Date, onChange: (tasks: CalendarEvent[]) => void): () => void;
  /** Personal settings of a person, or the family account's (null) on a Stationary device. */
  subscribeSettings(personId: string | null, onChange: (s: CalendarSettings) => void): () => void;
  getItem(recordId: string): StoredItemInfo | null;
  /** Items this device's owner deleted "just for me", to bring back. */
  subscribeHidden(personId: string, onChange: (items: { id: string; title: string }[]) => void): () => void;
}
