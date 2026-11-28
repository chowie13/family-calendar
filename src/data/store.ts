import type { CalendarEvent, Member } from '../types';

/**
 * Where the app gets its data. Screens only talk to this interface, so the
 * sample data used now can be swapped for Firebase without changing them.
 * Subscriptions call back immediately with the current data, then on every change.
 */
export interface CalendarStore {
  subscribeMembers(onChange: (members: Member[]) => void): () => void;
  /** Events that overlap [from, to). */
  subscribeEvents(from: Date, to: Date, onChange: (events: CalendarEvent[]) => void): () => void;
}
