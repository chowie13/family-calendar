// Adding and changing appointments and tasks (docs/decisions/calendar.md).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionError } from '../core/actions';
import { DateField, TimeField } from '../components/DateTimeFields';
import { Button, ChoiceDialog, ErrorText, Field, Input, Segmented, Sheet, type Choice } from '../components/ui';
import { EventCard } from '../components/EventCard';
import { useApp, usePeople, type AddTarget } from '../data/AppContext';
import { useEvents, useMembers } from '../data/StoreContext';
import { addItem, editItem, type ItemEdit, type RepeatScope } from '../data/itemActions';
import { longDate } from '../lib/agenda';
import { addDays, isSameDay, startOfDay, WEEKDAY_NAMES } from '../lib/dates';
import { eventsOnDay } from '../lib/events';
import { dateKey, describeRepeat, parseDateKey, type RepeatRule } from '../lib/recurrence';
import { colors, radius } from '../theme';
import type { CalendarEvent, ItemKind } from '../types';

const HOUR = 3600_000;

/** Plain-language messages for what the sync core refuses. */
export function friendlyError(e: unknown): string {
  const code = e instanceof Error ? e.message : String(e);
  const map: Record<string, string> = {
    'not-your-item': 'Only parents, or the person who added it, can change this.',
    'not-your-task': 'This task is for someone else.',
    'just-me-only': 'You can only delete this for yourself.',
    'parents-only': 'Only parents can do that.',
    'stationary-actor-must-be-parent': 'Enter a parent PIN first.',
    'private-needs-a-person': 'Private events need a person: use your own device.',
    unidentified: 'Enter a parent PIN first.',
    'color-taken': 'Someone else already has that color.',
    'last-parent': 'The family needs at least one parent.',
  };
  return map[code] ?? `That didn't work (${code}).`;
}

/** A new weekly item follows its date: moving it from Tuesday to Wednesday makes it repeat on Wednesdays. */
function followDate(rule: RepeatRule | null, from: Date, to: Date): RepeatRule | null {
  if (!rule?.weekdays || rule.weekdays.includes(to.getDay())) return rule;
  return { ...rule, weekdays: [...rule.weekdays.filter((d) => d !== from.getDay()), to.getDay()] };
}

interface Draft {
  kind: ItemKind;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  hasTime: boolean;
  memberIds: string[];
  location: string;
  notes: string;
  repeat: RepeatRule | null;
  isPrivate: boolean;
}

/** At the pressed time, if there was one. Otherwise the next full hour today, or 9:00 on another day. A task starts with no set time. */
function newDraft({ day, minutes, memberIds = [] }: AddTarget): Draft {
  const now = new Date();
  const start = startOfDay(day);
  if (minutes !== undefined) start.setHours(0, minutes, 0, 0);
  else start.setHours(isSameDay(day, now) ? Math.min(23, now.getHours() + 1) : 9, 0, 0, 0);
  return { kind: 'appointment', title: '', start, end: new Date(start.getTime() + HOUR), allDay: false, hasTime: false, memberIds, location: '', notes: '', repeat: null, isPrivate: false };
}

function draftFrom(e: CalendarEvent): Draft {
  const end = e.allDay && e.kind === 'appointment' ? addDays(e.end, -1) : e.end;
  return {
    kind: e.kind,
    title: e.title,
    start: e.start,
    end,
    allDay: e.allDay,
    hasTime: !e.allDay,
    memberIds: e.memberIds,
    location: e.location ?? '',
    notes: e.notes ?? '',
    repeat: e.repeat,
    isPrivate: e.private,
  };
}

/** Turning "All day" off: all-day items have no time, so start at 9:00 for an hour. */
function withTime(d: Draft): Partial<Draft> {
  if (d.end.getTime() > d.start.getTime()) return {};
  const start = new Date(d.start);
  if (start.getHours() === 0) start.setHours(9, 0, 0, 0);
  return { start, end: new Date(start.getTime() + HOUR) };
}

/** A date with no time yet (midnight) becomes 9:00. */
function atNine(d: Date): Date {
  return d.getHours() === 0 && d.getMinutes() === 0 ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9) : d;
}

function toEdit(d: Draft): ItemEdit {
  const task = d.kind === 'task';
  const allDay = task ? !d.hasTime : d.allDay;
  let start = d.start.getTime();
  let end = d.end.getTime();
  if (allDay) {
    start = startOfDay(d.start).getTime();
    end = task ? start : addDays(startOfDay(d.end), 1).getTime();
  }
  if (task) end = start;
  return {
    kind: d.kind,
    title: d.title.trim(),
    start,
    end,
    allDay,
    memberIds: d.memberIds,
    location: task ? '' : d.location.trim(),
    notes: d.notes.trim(),
    repeat: d.repeat,
  };
}

export function EventEditor(p: { event?: CalendarEvent; add?: AddTarget; onCancel: () => void; onSaved: () => void }) {
  const app = useApp();
  const { session, actor, settings } = app;
  const people = usePeople(session).filter((x) => !x.archived);
  const existing = p.event ?? null;
  const [draft, setDraft] = useState<Draft>(() => (existing ? draftFrom(existing) : newDraft(p.add ?? { day: new Date() })));
  const [error, setError] = useState<string | null>(null);
  const [askWhich, setAskWhich] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const canMakePrivate = session.mode === 'mobile' && !!actor;
  const repeating = !!existing?.occurrence;
  const withStart = (start: Date): Partial<Draft> => ({ start, ...(repeating ? {} : { repeat: followDate(draft.repeat, draft.start, start) }) });

  const run = (fn: () => void) => {
    try {
      fn();
      p.onSaved();
    } catch (e) {
      setAskWhich(false);
      setError(e instanceof ActionError || e instanceof Error ? friendlyError(e) : String(e));
    }
  };

  const save = (scope: RepeatScope = 'all') => {
    const edit = toEdit(draft);
    if (!edit.title) return setError(draft.kind === 'task' ? 'Give the task a name.' : 'Give the appointment a title.');
    const endsBefore = draft.allDay ? startOfDay(draft.end) < startOfDay(draft.start) : draft.end < draft.start;
    if (edit.kind === 'appointment' && endsBefore) return setError('The end is before the start.');
    if (!existing) return run(() => addItem(session.actions, actor, edit, draft.isPrivate && canMakePrivate));
    run(() => editItem(session.actions, actor, existing, edit, scope));
  };

  const onSave = () => {
    if (repeating) {
      setError(null);
      setAskWhich(true);
    } else save();
  };

  const repeatChanged = JSON.stringify(draft.repeat) !== JSON.stringify(existing?.repeat ?? null);
  const scopeChoices: Choice<RepeatScope>[] = [
    ...(repeatChanged ? [] : [{ value: 'one' as const, label: 'This one only' }]),
    { value: 'following', label: 'This and the following ones' },
    { value: 'all', label: 'All of them' },
  ];

  const title = existing ? `Edit ${draft.kind === 'task' ? 'task' : 'appointment'}` : 'New';

  return (
    <Sheet
      visible
      title={title}
      onClose={p.onCancel}
      footer={
        <>
          <Button label="Cancel" onPress={p.onCancel} />
          <Button label="Save" kind="primary" onPress={onSave} />
        </>
      }
    >
      {p.add?.showDay ? <AlreadyOnDay day={p.add.day} /> : null}

      <View style={styles.form}>
        {!existing && (
          <Segmented
            value={draft.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { value: 'appointment', label: 'Appointment' },
              { value: 'task', label: 'Task (to-do)' },
            ]}
          />
        )}
        <Field label={draft.kind === 'task' ? 'Task' : 'Title'}>
          <Input value={draft.title} onChangeText={(title) => set({ title })} placeholder={draft.kind === 'task' ? 'e.g. Renew car registration' : 'e.g. Dentist'} accessibilityLabel="Title" autoFocus={!existing && !p.add?.showDay} />
        </Field>

        {draft.kind === 'appointment' ? (
          <>
            <Toggle label="All day" value={draft.allDay} onChange={(allDay) => set(allDay ? { allDay } : { allDay, ...withTime(draft) })} />
            <Field label={draft.allDay ? 'From' : 'Starts'}>
              <View style={styles.row}>
                <View style={styles.grow}>
                  <DateField
                    value={draft.start}
                    weekStartsOn={settings.weekStartsOn}
                    label="Start date"
                    onChange={(start) => {
                      const len = draft.end.getTime() - draft.start.getTime();
                      set({ ...withStart(start), end: new Date(start.getTime() + Math.max(0, len)) });
                    }}
                  />
                </View>
                {!draft.allDay && (
                  <TimeField
                    value={draft.start}
                    clock24={settings.clock24}
                    label="Start time"
                    onChange={(start) => {
                      const len = draft.end.getTime() - draft.start.getTime();
                      set({ ...withStart(start), end: new Date(start.getTime() + Math.max(0, len)) });
                    }}
                  />
                )}
              </View>
            </Field>
            <Field label={draft.allDay ? 'To' : 'Ends'}>
              <View style={styles.row}>
                <View style={styles.grow}>
                  <DateField value={draft.end} weekStartsOn={settings.weekStartsOn} label="End date" onChange={(end) => set({ end })} />
                </View>
                {!draft.allDay && <TimeField value={draft.end} clock24={settings.clock24} label="End time" onChange={(end) => set({ end })} />}
              </View>
            </Field>
            <Field label="Place (optional)">
              <Input value={draft.location} onChangeText={(location) => set({ location })} placeholder="e.g. Smile Dental" accessibilityLabel="Place" />
            </Field>
          </>
        ) : (
          <>
            <Field label="Due">
              <View style={styles.row}>
                <View style={styles.grow}>
                  <DateField value={draft.start} weekStartsOn={settings.weekStartsOn} label="Due date" onChange={(start) => set({ ...withStart(start), end: start })} />
                </View>
                {draft.hasTime && <TimeField value={draft.start} clock24={settings.clock24} label="Due time" onChange={(start) => set({ ...withStart(start), end: start })} />}
              </View>
            </Field>
            <Toggle label="Due at a set time" value={draft.hasTime} onChange={(hasTime) => set(hasTime ? { hasTime, start: atNine(draft.start) } : { hasTime })} />
          </>
        )}

        <Field label={draft.kind === 'task' ? 'Assigned to' : "Who it's for"} hint={draft.memberIds.length === 0 ? 'Nobody picked: it’s for the whole family.' : undefined}>
          <View style={styles.chips}>
            {people.map((m) => {
              const on = draft.memberIds.includes(m.id);
              return (
                <Pressable
                  key={m.id}
                  onPress={() => set({ memberIds: on ? draft.memberIds.filter((x) => x !== m.id) : [...draft.memberIds, m.id] })}
                  style={[styles.chip, { borderColor: m.color }, on && { backgroundColor: m.color }]}
                  accessibilityRole="button"
                  aria-selected={on}
                >
                  <Text style={[styles.chipText, { color: on ? '#FFFFFF' : m.color }]}>{m.name}</Text>
                </Pressable>
              );
            })}
          </View>
        </Field>

        <RepeatEditor rule={draft.repeat} first={draft.start} weekStartsOn={settings.weekStartsOn} onChange={(repeat) => set({ repeat })} />

        <Field label="Notes (optional)">
          <Input value={draft.notes} onChangeText={(notes) => set({ notes })} multiline accessibilityLabel="Notes" />
        </Field>

        {!existing && canMakePrivate && (
          <Toggle label="Private: only on my own devices" value={draft.isPrivate} onChange={(isPrivate) => set({ isPrivate })} />
        )}
        {existing?.private && <Text style={styles.note}>Private: only on your own devices.</Text>}
      </View>

      <ErrorText text={error} />

      <ChoiceDialog
        visible={askWhich}
        title="Change which ones?"
        message="This repeats."
        choices={scopeChoices}
        onChoose={(scope) => save(scope)}
        onCancel={() => setAskWhich(false)}
      />
    </Sheet>
  );
}

/** What's already on the day, from the month view: press one to open it. */
function AlreadyOnDay({ day }: { day: Date }) {
  const members = useMembers();
  const events = eventsOnDay(useEvents(startOfDay(day), addDays(startOfDay(day), 1)), day);
  if (events.length === 0) return null;
  return (
    <View>
      <Text style={styles.dayTitle}>{longDate(day, new Date())}</Text>
      {events.map((e) => (
        <EventCard key={e.id} event={e} members={members} day={day} />
      ))}
      <Text style={styles.dayTitle}>Add something new</Text>
    </View>
  );
}

function Toggle(p: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable style={styles.toggle} onPress={() => p.onChange(!p.value)} accessibilityRole="checkbox" aria-checked={p.value}>
      <View style={[styles.box, p.value && styles.boxOn]}>{p.value ? <Text style={styles.tick}>✓</Text> : null}</View>
      <Text style={styles.toggleText}>{p.label}</Text>
    </Pressable>
  );
}

type Freq = 'none' | RepeatRule['freq'];

function RepeatEditor(p: { rule: RepeatRule | null; first: Date; weekStartsOn: number; onChange: (r: RepeatRule | null) => void }) {
  const r = p.rule;
  const freq: Freq = r ? r.freq : 'none';
  const update = (patch: Partial<RepeatRule>) => r && p.onChange({ ...r, ...patch });
  const order = Array.from({ length: 7 }, (_, i) => (i + p.weekStartsOn) % 7);
  const unit = { daily: 'days', weekly: 'weeks', monthly: 'months', yearly: 'years' } as const;

  return (
    <Field label="Repeats" hint={r ? describeRepeat(r, p.first) : undefined}>
      <Segmented
        value={freq}
        onChange={(f) => p.onChange(f === 'none' ? null : { freq: f, interval: 1, weekdays: f === 'weekly' ? [p.first.getDay()] : undefined, monthlyBy: f === 'monthly' ? 'date' : undefined, end: r?.end ?? { type: 'never' } })}
        options={[
          { value: 'none', label: 'Never' },
          { value: 'daily', label: 'Daily' },
          { value: 'weekly', label: 'Weekly' },
          { value: 'monthly', label: 'Monthly' },
          { value: 'yearly', label: 'Yearly' },
        ]}
      />
      {r && (
        <View style={styles.repeatBox}>
          <View style={styles.row}>
            <Text style={styles.inline}>Every</Text>
            <Stepper value={r.interval} min={1} max={99} onChange={(interval) => update({ interval })} />
            <Text style={styles.inline}>{r.interval === 1 ? unit[r.freq].slice(0, -1) : unit[r.freq]}</Text>
          </View>
          {r.freq === 'weekly' && (
            <View style={styles.chips}>
              {order.map((wd) => {
                const days = r.weekdays?.length ? r.weekdays : [p.first.getDay()];
                const on = days.includes(wd);
                return (
                  <Pressable
                    key={wd}
                    onPress={() => {
                      const next = on ? days.filter((x) => x !== wd) : [...days, wd];
                      if (next.length) update({ weekdays: next });
                    }}
                    style={[styles.dayChip, on && styles.dayChipOn]}
                    accessibilityRole="button"
                    aria-selected={on}
                  >
                    <Text style={[styles.dayChipText, on && styles.dayChipTextOn]}>{WEEKDAY_NAMES[wd].slice(0, 3)}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {r.freq === 'monthly' && (
            <Segmented
              value={r.monthlyBy ?? 'date'}
              onChange={(monthlyBy) => update({ monthlyBy })}
              options={[
                { value: 'date', label: 'Same date' },
                { value: 'weekday', label: 'Same weekday' },
              ]}
            />
          )}
          <Text style={styles.small}>Ends</Text>
          <Segmented
            value={r.end.type}
            onChange={(type) =>
              update({
                end:
                  type === 'never'
                    ? { type: 'never' }
                    : type === 'until'
                      ? { type: 'until', date: dateKey(addDays(p.first, 30)) }
                      : { type: 'count', count: 10 },
              })
            }
            options={[
              { value: 'never', label: 'Never' },
              { value: 'until', label: 'On a date' },
              { value: 'count', label: 'After a number of times' },
            ]}
          />
          {r.end.type === 'until' && (
            <DateField value={parseDateKey(r.end.date)} weekStartsOn={p.weekStartsOn} label="Repeat until" onChange={(d) => update({ end: { type: 'until', date: dateKey(d) } })} />
          )}
          {r.end.type === 'count' && (
            <View style={styles.row}>
              <Stepper value={r.end.count} min={1} max={999} onChange={(count) => update({ end: { type: 'count', count } })} />
              <Text style={styles.inline}>times</Text>
            </View>
          )}
        </View>
      )}
    </Field>
  );
}

function Stepper(p: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.stepper}>
      <Pressable style={styles.stepBtn} onPress={() => p.onChange(Math.max(p.min, p.value - 1))} accessibilityLabel="Less">
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>{p.value}</Text>
      <Pressable style={styles.stepBtn} onPress={() => p.onChange(Math.min(p.max, p.value + 1))} accessibilityLabel="More">
        <Text style={styles.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  dayTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8, marginTop: 4 },
  note: { fontSize: 14, color: colors.textMuted, backgroundColor: colors.surfaceMuted, padding: 10, borderRadius: radius.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' },
  grow: { flexGrow: 1, minWidth: 180 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 2, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 14 },
  chipText: { fontSize: 14, fontWeight: '700' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.accent },
  tick: { color: '#FFFFFF', fontWeight: '800' },
  toggleText: { fontSize: 16, color: colors.text },
  repeatBox: { gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginTop: 6 },
  inline: { fontSize: 16, color: colors.text, alignSelf: 'center' },
  small: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  dayChip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingVertical: 6, paddingHorizontal: 10 },
  dayChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayChipText: { fontSize: 14, color: colors.text },
  dayChipTextOn: { color: '#FFFFFF', fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  stepBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, color: colors.text },
  stepValue: { minWidth: 32, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.text },
});
