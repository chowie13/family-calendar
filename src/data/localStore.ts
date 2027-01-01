// The CalendarStore on top of the device's local copy of the family's data (src/core).
// Reads only what the screen asks for (one week or month), and updates live on changes.
import type { ChangeSet } from '../core/hub';
import { C, FAMILY_RECORD_ID, type PersonFields, type SyncRecord } from '../core/model.ts';
import type { Engine } from '../core/replica';
import { showOnDevice, viewOf } from '../core/visibility.ts';
import { settingsRecordId } from '../core/actions.ts';
import { missedTasks } from '../lib/agenda.ts';
import { expandItem, type ItemFields } from '../lib/calendarItems.ts';
import { DEFAULT_SETTINGS, type CalendarEvent, type CalendarSettings, type Member, type Person } from '../types.ts';
import type { CalendarStore } from './store';

const WATCHED = new Set<string>([C.events, C.people, C.hidden, C.devices, C.settings, C.family]);

function toPerson(r: SyncRecord): Person {
  const f = r.fields as unknown as PersonFields;
  return { id: r.id, name: f.name, color: f.color, role: f.role, birthday: f.birthday ?? null, archived: !!f.archivedAt };
}

function readSettings(fields: Record<string, unknown> | undefined): CalendarSettings {
  return {
    weekStartsOn: fields?.weekStartsOn === 1 ? 1 : DEFAULT_SETTINGS.weekStartsOn,
    clock24: typeof fields?.clock24 === 'boolean' ? fields.clock24 : DEFAULT_SETTINGS.clock24,
  };
}

export function createLocalCalendarStore(engine: Engine, now: () => Date = () => new Date()): CalendarStore {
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
  const people = () => db.queryRecords({ collection: C.people }).filter(visible).map(toPerson);

  return {
    subscribeMembers(onChange) {
      return watch(() => onChange(people().filter((p) => !p.archived).map(({ id, name, color }): Member => ({ id, name, color }))));
    },
    subscribePeople(onChange) {
      return watch(() => onChange(people()));
    },
    subscribeEvents(from, to, onChange) {
      return watch(() => {
        const out: CalendarEvent[] = [];
        for (const r of db.queryRecords({ collection: C.events, overlaps: { from: from.getTime(), to: to.getTime() } })) {
          if (!visible(r)) continue;
          out.push(...expandItem({ id: r.id, fields: r.fields, isPrivate: r.visibility.kind === 'private', split: !!r.conflict }, from, to, now()));
        }
        onChange(out);
      });
    },
    subscribeOverdue(today, onChange) {
      return watch(() => {
        const out: CalendarEvent[] = [];
        for (const r of db.queryRecords({ collection: C.events, overlaps: { from: 0, to: today.getTime() } })) {
          if (r.fields.kind !== 'task' || (!r.fields.repeat && r.fields.done === true) || !visible(r)) continue;
          const past = expandItem({ id: r.id, fields: r.fields, isPrivate: r.visibility.kind === 'private', split: !!r.conflict }, new Date(0), today, now());
          out.push(...missedTasks(past, today));
        }
        onChange(out);
      });
    },
    subscribeSettings(personId, onChange) {
      return watch(() => {
        const rec = db.getRecord(personId ? settingsRecordId(personId) : FAMILY_RECORD_ID);
        onChange(readSettings(rec && !rec.deleted ? rec.fields : undefined));
      });
    },
    subscribeHidden(personId, onChange) {
      return watch(() => {
        const out: { id: string; title: string }[] = [];
        for (const h of db.queryRecords({ collection: C.hidden })) {
          if (h.visibility.kind !== 'private' || h.visibility.ownerId !== personId) continue;
          const item = db.getRecord(String(h.fields.itemId));
          if (item && !item.deleted && item.collection === C.events) out.push({ id: item.id, title: String(item.fields.title ?? '') });
        }
        onChange(out);
      });
    },
    getItem(recordId) {
      const r = db.getRecord(recordId);
      if (!r || r.deleted || r.collection !== C.events || !visible(r)) return null;
      return { id: r.id, fields: r.fields as unknown as ItemFields & Record<string, unknown>, isPrivate: r.visibility.kind === 'private', createdBy: r.createdBy };
    },
  };
}
