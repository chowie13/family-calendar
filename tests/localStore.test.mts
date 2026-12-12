/// <reference types="node" />
// The calendar screen's store, reading the local copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C } from '../src/core/model.ts';
import { createLocalCalendarStore } from '../src/data/localStore.ts';
import { makeFamily } from './helpers.mts';

test('the calendar store reads members and one range of events, and updates live', () => {
  const f = makeFamily();
  const dad = f.phones.d_dadphone;
  const store = createLocalCalendarStore(dad.replica);
  const dentist = dad.actions.create(f.dad, C.events, { title: 'Dentist', start: 100, end: 200, allDay: false, memberIds: [f.emma], location: 'Smile' });
  dad.actions.create(f.dad, C.events, { title: 'Later', start: 5000, end: 6000, allDay: false, memberIds: [] });
  dad.actions.create(f.dad, C.events, { title: 'Gift shopping', start: 150, end: 160, allDay: false, memberIds: [] }, { kind: 'private', ownerId: f.dad });

  let members: string[] = [];
  store.subscribeMembers((m) => (members = m.map((x) => x.name)));
  assert.deepEqual(members.sort(), ['Dad', 'Emma', 'Jack', 'Mom']);

  let titles: string[] = [];
  const stop = store.subscribeEvents(new Date(0), new Date(1000), (e) => (titles = e.map((x) => x.title).sort()));
  assert.deepEqual(titles, ['Dentist', 'Gift shopping']); // Dad's own private event shows on his phone

  dad.actions.delete(f.dad, dentist, 'justMe');
  assert.deepEqual(titles, ['Gift shopping']);
  f.wall.archivePerson(f.mom, f.jack);
  dad.sync();
  assert.deepEqual(members.sort(), ['Dad', 'Emma', 'Mom']);
  stop();

  // The wall never shows Dad's private event.
  const wallStore = createLocalCalendarStore(f.hub);
  let wallTitles: string[] = [];
  wallStore.subscribeEvents(new Date(0), new Date(1000), (e) => (wallTitles = e.map((x) => x.title).sort()));
  assert.deepEqual(wallTitles, ['Dentist']);
});
