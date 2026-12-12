// Development setup: until first setup and joining have screens, the app runs as its own sync
// device with the sample family, and puts the sample events around today's date on every launch.
// The screens read it all through the real local store, exactly as they will with real data.
import { Hub, setupFamily } from '../core/hub';
import { C, FAMILY, FAMILY_RECORD_ID, type PersonFields } from '../core/model';
import type { LocalDatabase } from '../core/storage/types';
import { systemClock } from '../core/platform';
import { expoRandom } from '../platform/expo/random';
import { createLocalCalendarStore } from './localStore';
import { openLocalDatabase } from './openLocalDatabase';
import { buildSampleEvents, sampleMembers } from './sampleStore';
import type { CalendarStore } from './store';

const DEV_DEVICE = 'dev-device';
const SAMPLE_PREFIX = 'sample-';

export function seedSampleData(db: LocalDatabase, today = new Date()): Hub {
  const opts = { db, clock: systemClock, random: expoRandom, deviceId: DEV_DEVICE };
  const [first, ...others] = sampleMembers;
  const hub = db.getRecord(FAMILY_RECORD_ID)
    ? new Hub(opts)
    : setupFamily({
        ...opts,
        setup: {
          familyName: 'Sample family',
          device: { id: DEV_DEVICE, name: 'This device', platform: 'dev', signPub: '', mode: 'stationary' },
          firstParent: { id: first.id, name: first.name, color: first.color },
        },
      });
  const at = systemClock.now();
  const ctx = { at, by: first.id, device: DEV_DEVICE };
  db.transaction(() => {
    others.forEach((m, i) => {
      if (db.getRecord(m.id)) return;
      const person: PersonFields = { name: m.name, color: m.color, photo: null, birthday: null, role: i === 0 ? 'parent' : 'child', archivedAt: null };
      hub.put(hub.makeRecord(m.id, C.people, person as unknown as Record<string, never>, FAMILY, ctx));
    });
    for (const r of db.queryRecords({ collection: C.events, includeDeleted: true })) {
      if (r.id.startsWith(SAMPLE_PREFIX)) db.removeRecord(r.id);
    }
    for (const e of buildSampleEvents(today)) {
      const fields = {
        title: e.title,
        start: e.start.getTime(),
        end: e.end.getTime(),
        allDay: e.allDay,
        memberIds: e.memberIds,
        source: e.source,
        ...(e.location ? { location: e.location } : {}),
      };
      hub.put(hub.makeRecord(e.id, C.events, fields, FAMILY, ctx));
    }
  });
  return hub;
}

export function createDevCalendarStore(): CalendarStore {
  return createLocalCalendarStore(seedSampleData(openLocalDatabase()));
}
