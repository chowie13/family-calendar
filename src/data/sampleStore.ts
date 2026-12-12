// Made-up family and events, placed around today's date so every view has something to show.
// The app seeds them into the local store during development (devStore.ts); createSampleStore
// is the old in-memory version, kept for quick previews.
import { addDays, startOfDay, startOfWeek } from '../lib/dates';
import { memberPalette } from '../theme';
import type { CalendarEvent, Member } from '../types';
import type { CalendarStore } from './store';

export const sampleMembers: Member[] = [
  { id: 'mom', name: 'Mom', color: memberPalette[0] },
  { id: 'dad', name: 'Dad', color: memberPalette[1] },
  { id: 'emma', name: 'Emma', color: memberPalette[2] },
  { id: 'jack', name: 'Jack', color: memberPalette[3] },
];

function at(day: Date, hour: number, minute = 0): Date {
  const d = new Date(day);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export function buildSampleEvents(today: Date): CalendarEvent[] {
  const week = startOfWeek(today);
  const events: CalendarEvent[] = [];
  let n = 0;
  const add = (e: Omit<CalendarEvent, 'id' | 'source'> & { source?: CalendarEvent['source'] }) =>
    events.push({ source: 'app', ...e, id: `sample-${n++}` });

  // Repeat the pattern for the previous, current and next few weeks so month view is filled in.
  for (let w = -5; w <= 6; w++) {
    const sun = addDays(week, w * 7);
    const day = (i: number) => addDays(sun, i);
    add({ title: 'Soccer practice', start: at(day(2), 16, 30), end: at(day(2), 18), allDay: false, memberIds: ['jack'], location: 'Riverside Park', source: 'google' });
    add({ title: 'Soccer practice', start: at(day(4), 16, 30), end: at(day(4), 18), allDay: false, memberIds: ['jack'], location: 'Riverside Park', source: 'google' });
    add({ title: 'Piano lesson', start: at(day(1), 15, 45), end: at(day(1), 16, 30), allDay: false, memberIds: ['emma'], source: 'icloud' });
    add({ title: 'Team standup', start: at(day(1), 9), end: at(day(1), 9, 30), allDay: false, memberIds: ['dad'], source: 'google' });
    add({ title: 'Team standup', start: at(day(3), 9), end: at(day(3), 9, 30), allDay: false, memberIds: ['dad'], source: 'google' });
    add({ title: 'Yoga', start: at(day(3), 18, 30), end: at(day(3), 19, 30), allDay: false, memberIds: ['mom'], source: 'icloud' });
    add({ title: 'Pizza night', start: at(day(5), 18), end: at(day(5), 19, 30), allDay: false, memberIds: [] });
    add({ title: 'Grocery run', start: at(day(6), 10), end: at(day(6), 11), allDay: false, memberIds: ['mom', 'emma'] });
  }

  const t = startOfDay(today);
  add({ title: 'Trash day', start: t, end: addDays(t, 1), allDay: true, memberIds: [] });
  add({ title: 'Dentist', start: at(t, 8, 15), end: at(t, 9), allDay: false, memberIds: ['emma', 'mom'], location: 'Smile Dental' });
  add({ title: 'Science fair project due', start: addDays(t, 2), end: addDays(t, 3), allDay: true, memberIds: ['emma'], source: 'icloud' });
  add({ title: 'Grandma visiting', start: addDays(t, 3), end: addDays(t, 6), allDay: true, memberIds: [] });
  add({ title: 'Book club', start: at(addDays(t, 1), 19), end: at(addDays(t, 1), 21), allDay: false, memberIds: ['mom'] });
  add({ title: 'Car service', start: at(addDays(t, 1), 7, 30), end: at(addDays(t, 1), 8, 30), allDay: false, memberIds: ['dad'] });

  return events;
}

export function createSampleStore(today = new Date()): CalendarStore {
  const events = buildSampleEvents(today);
  return {
    subscribeMembers(onChange) {
      onChange(sampleMembers);
      return () => {};
    },
    subscribeEvents(from, to, onChange) {
      onChange(events.filter((e) => e.start < to && (e.end > from || e.start >= from)));
      return () => {};
    },
  };
}
