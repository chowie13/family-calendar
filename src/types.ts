export type MemberId = string;

/** A person in the family. Each has a color used on their events and chores. */
export interface Member {
  id: MemberId;
  name: string;
  color: string;
}

/** Where an event came from. Events from Google or iCloud are synced by the server. */
export type EventSource = 'app' | 'google' | 'icloud';

export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  /** Exclusive end. An all-day event on the 25th runs from the 25th 00:00 to the 26th 00:00. */
  end: Date;
  allDay: boolean;
  /** Who the event is for. Empty means the whole family. */
  memberIds: MemberId[];
  location?: string;
  source: EventSource;
}

export type CalendarView = 'day' | 'week' | 'month';
