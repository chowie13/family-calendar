/// <reference types="node" />
// The SQLite storage (the same SQL as on phones and the wall tablet), run on node:sqlite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C, type SyncRecord } from '../src/core/model.ts';
import { createMemoryDatabase } from '../src/core/storage/memory.ts';
import type { LocalDatabase } from '../src/core/storage/types.ts';
import { openNodeDatabase } from '../src/platform/node/sqlite.ts';
import { makeFamily, MIN, syncAll } from './helpers.mts';

function rec(id: string, start: number | null, end: number | null, rev = 1): SyncRecord {
  return {
    id, collection: C.events, fields: { title: id }, fieldRevs: {}, rev, visRev: rev, visibility: { kind: 'family' },
    createdAt: 0, createdBy: null, createdOn: 'd', deleted: null, conflict: null,
    range: start === null ? null : { start, end: end ?? start },
  };
}

for (const [name, open] of [['memory', createMemoryDatabase], ['sqlite', () => openNodeDatabase()]] as const) {
  test(`${name}: range queries load only the records a screen needs`, () => {
    const db: LocalDatabase = open();
    db.putRecord(rec('before', 0, 10));
    db.putRecord(rec('spanning', 5, 50));
    db.putRecord(rec('inside', 20, 30));
    db.putRecord(rec('zeroLength', 20, 20));
    db.putRecord(rec('after', 100, 110));
    db.putRecord(rec('noRange', null, null));
    const ids = db.queryRecords({ collection: C.events, overlaps: { from: 10, to: 100 } }).map((r) => r.id).sort();
    assert.deepEqual(ids, ['inside', 'spanning', 'zeroLength']);
  });

  test(`${name}: nested transactions roll back on their own`, () => {
    const db: LocalDatabase = open();
    db.transaction(() => {
      db.putRecord(rec('kept', 1, 2));
      assert.throws(() =>
        db.transaction(() => {
          db.putRecord(rec('dropped', 1, 2));
          db.setMeta('x', '1');
          throw new Error('no');
        }),
      );
    });
    assert.ok(db.getRecord('kept'));
    assert.equal(db.getRecord('dropped'), undefined);
    assert.equal(db.getMeta('x'), undefined);
  });

  test(`${name}: clearing can keep settings`, () => {
    const db: LocalDatabase = open();
    db.putRecord(rec('a', 1, 2));
    db.setMeta('key', 'v');
    db.clearAll({ keepMeta: true });
    assert.equal(db.getRecord('a'), undefined);
    assert.equal(db.getMeta('key'), 'v');
    db.clearAll();
    assert.equal(db.getMeta('key'), undefined);
  });
}

test('a whole family syncs the same on SQLite as in memory', () => {
  const f = makeFamily({ hubDb: openNodeDatabase(), phoneDb: () => openNodeDatabase() });
  const mom = f.phones.d_momphone;
  const id = mom.actions.create(f.mom, C.events, { title: 'Dentist', start: 1000, end: 2000, allDay: false, memberIds: [] });
  mom.sync();
  syncAll(f);
  f.phones.d_momphone.actions.update(f.mom, id, { start: 3000 });
  f.phones.d_dadphone.actions.update(f.dad, id, { start: 4000 });
  mom.sync();
  assert.equal(f.phones.d_dadphone.sync().results[0].status, 'split');
  f.clock.advance(30 * MIN);
  f.wall.delete(f.mom, id, 'everyone');
  syncAll(f);
  const left = f.phones.d_emmaphone.replica.db.queryRecords({ collection: C.events });
  assert.equal(left.length, 1);
  assert.equal(left[0].conflict, null);
  assert.ok(f.hub.db.queryNotifications({ to: f.emma }).length > 0);
});
