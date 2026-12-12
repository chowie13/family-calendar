import type { CalendarEvent, Member } from '../types';

/**
 * Where the app gets its data. Screens only talk to this interface. Today it reads the device's
 * local copy (localStore.ts), kept up to date by Wi-Fi sync, and later by the paid server.
 * Subscriptions call back immediately with the current data, then on every change.
 */
export interface CalendarStore {
  subscribeMembers(onChange: (members: Member[]) => void): () => void;
  /** Events that overlap [from, to). */
  subscribeEvents(from: Date, to: Date, onChange: (events: CalendarEvent[]) => void): () => void;
}
