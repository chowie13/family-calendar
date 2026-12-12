// The CalendarStore on top of the device's local copy of the family's data (src/core).
// Reads only what the screen asks for (one week or month of events), and updates live on changes.
import type { ChangeSet } from '../core/hub';
import { C, type PersonFields, type SyncRecord } from '../core/model.ts';
import type { Engine } from '../core/replica';
import { showOnDevice, viewOf } from '../core/visibility.ts';
import type { CalendarEvent, EventSource, Member } from '../types';
import type { CalendarStore } from './store';

const WATCHED = new Set<string>([C.events, C.people, C.hidden, C.devices]);

function toMember(r: SyncRecord): Member {
  const f = r.fields as unknown as PersonFields;
  return { id: r.id, name: f.name, color: f.color };
}

function toEvent(r: SyncRecord): CalendarEvent | null {
  const f = r.fields;
  if (typeof f.title !== 'string' || typeof f.start !== 'number' || typeof f.end !== 'number') return null;
  return {
    id: r.id,
    title: f.title,
    start: new Date(f.start),
    end: new Date(f.end),
    allDay: f.allDay === true,
    memberIds: Array.isArray(f.memberIds) ? f.memberIds.filter((m): m is string => typeof m === 'string') : [],
    location: typeof f.location === 'string' ? f.location : undefined,
    source: (f.source === 'google' || f.source === 'icloud' ? f.source : 'app') as EventSource,
  };
}

export function createLocalCalendarStore(engine: Engine): CalendarStore {
  const { db } = engine;
  const visible = (r: SyncRecord) => {
    const view = viewOf(db, engine.deviceId);
    return view ? showOnDevice(db, view, r) : r.visibility.kind === 'family' && !r.deleted;
  };
  const watch = (read: () => void) => {
    read();
    return engine.onChange((c: ChangeSet) => {
      if (c.collections.some((x) => WATCHED.has(x))) read();
    });
  };

  return {
    subscribeMembers(onChange) {
      return watch(() =>
        onChange(
          db
            .queryRecords({ collection: C.people })
            .filter((r) => !(r.fields as unknown as PersonFields).archivedAt && visible(r))
            .map(toMember),
        ),
      );
    },
    subscribeEvents(from, to, onChange) {
      return watch(() =>
        onChange(
          db
            .queryRecords({ collection: C.events, overlaps: { from: from.getTime(), to: to.getTime() } })
            .filter(visible)
            .map(toEvent)
            .filter((e): e is CalendarEvent => e !== null),
        ),
      );
    },
  };
}
