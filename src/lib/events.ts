import { overlapsDay } from './dates';
import type { CalendarEvent, Member, MemberId } from '../types';

/** Events on a day: all-day first, then by start time, then by title. */
export function eventsOnDay(events: CalendarEvent[], day: Date): CalendarEvent[] {
  return events
    .filter((e) => overlapsDay(e.start, e.end, day))
    .sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return a.start.getTime() - b.start.getTime() || a.title.localeCompare(b.title);
    });
}

/**
 * Applies the member filter. No members selected shows everything.
 * Whole-family events (no members) always show.
 */
export function filterByMembers(events: CalendarEvent[], selected: ReadonlySet<MemberId>): CalendarEvent[] {
  if (selected.size === 0) return events;
  return events.filter((e) => e.memberIds.length === 0 || e.memberIds.some((id) => selected.has(id)));
}

/** The colors of an event's members, or the family color for whole-family events. */
export function eventColors(event: CalendarEvent, members: Member[], familyColor: string): string[] {
  const found = event.memberIds
    .map((id) => members.find((m) => m.id === id)?.color)
    .filter((c): c is string => Boolean(c));
  return found.length > 0 ? found : [familyColor];
}
