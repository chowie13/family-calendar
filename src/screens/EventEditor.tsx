// Adding and changing appointments and tasks (docs/decisions/calendar.md).
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionError } from '../core/actions';
import { canEdit, canTick } from '../core/rights';
import { DateField, TimeField } from '../components/DateTimeFields';
import { Button, ChoiceDialog, ErrorText, Field, Input, Segmented, Sheet, type Choice } from '../components/ui';
import { useApp, usePeople } from '../data/AppContext';
import { addItem, deleteItem, editItem, setDone, type ItemEdit, type RepeatScope } from '../data/itemActions';
import { addDays, startOfDay, WEEKDAY_NAMES } from '../lib/dates';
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

function newDraft(day: Date): Draft {
  const now = new Date();
  const start = startOfDay(day);
  start.setHours(Math.min(23, now.getHours() + 1), 0, 0, 0);
  return { kind: 'appointment', title: '', start, end: new Date(start.getTime() + HOUR), allDay: false, hasTime: true, memberIds: [], location: '', notes: '', repeat: null, isPrivate: false };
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

type Pending =
  | { step: 'saveScope' }
  | { step: 'deleteScope' }
  | { step: 'deleteWho'; scope: RepeatScope }
  | null;

export function EventEditor(p: { event?: CalendarEvent; day?: Date; onClose: () => void }) {
  const app = useApp();
  const { session, actor, settings } = app;
  const people = usePeople(session).filter((x) => !x.archived);
  const existing = p.event ?? null;
  const [draft, setDraft] = useState<Draft>(() => (existing ? draftFrom(existing) : newDraft(p.day ?? new Date())));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const record = existing ? session.db.getRecord(existing.recordId) : undefined;
  const actorInfo = session.actions.actor(actor);
  const editable = !record || canEdit(session.hub.registry, actorInfo, record, ['title']).ok;
  const deleteChoices = useMemo(() => {
    if (!record) return [] as ('everyone' | 'justMe')[];
    try {
      return session.actions.deleteChoices(actor, record.id);
    } catch {
      return [];
    }
  }, [record, actor, session]);
  const canMakePrivate = session.mode === 'mobile' && !!actor;
  const mayTick = !!record && existing?.kind === 'task' && canTick(session.hub.registry, actorInfo, record).ok;
  const repeating = !!existing?.occurrence;
  const withStart = (start: Date): Partial<Draft> => ({ start, ...(repeating ? {} : { repeat: followDate(draft.repeat, draft.start, start) }) });

  const run = (fn: () => void) => {
    try {
      fn();
      p.onClose();
    } catch (e) {
      setPending(null);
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
      setPending({ step: 'saveScope' });
    } else save();
  };

  const repeatChanged = JSON.stringify(draft.repeat) !== JSON.stringify(existing?.repeat ?? null);
  const scopeChoices: Choice<RepeatScope>[] = [
    ...(pending?.step === 'saveScope' && repeatChanged ? [] : [{ value: 'one' as const, label: 'This one only' }]),
    { value: 'following', label: 'This and the following ones' },
    { value: 'all', label: 'All of them' },
  ];

  const startDelete = () => {
    setError(null);
    // Choosing which repeats to delete changes the item, so it needs edit rights; otherwise it's all of them, just for me.
    if (repeating && editable) setPending({ step: 'deleteScope' });
    else setPending({ step: 'deleteWho', scope: 'all' });
  };
  const whoChoices: Choice<'everyone' | 'justMe'>[] = existing?.private
    ? [{ value: 'everyone', label: 'Delete', kind: 'danger', detail: 'Only you can see this.' }]
    : deleteChoices.map((w) =>
    w === 'everyone'
      ? { value: 'everyone', label: 'Delete for everyone', kind: 'danger' as const, detail: 'Removed for the whole family. Others are told it was deleted.' }
      : { value: 'justMe', label: 'Delete just for me', detail: 'Hidden from your view only; everyone else still has it. You can bring it back in Settings.' },
  );

  const title = existing ? (editable ? `Edit ${draft.kind === 'task' ? 'task' : 'appointment'}` : draft.title) : 'New';

  return (
    <Sheet
      visible
      title={title}
      onClose={p.onClose}
      footer={
        <>
          {existing && (deleteChoices.length > 0 || editable) ? <Button label="Delete" kind="danger" onPress={startDelete} /> : null}
          {existing && mayTick ? (
            <Button label={existing.done ? 'Mark not done' : 'Mark done'} onPress={() => run(() => setDone(session.actions, actor, existing, !existing.done))} />
          ) : null}
          <Button label={editable ? 'Cancel' : 'Close'} onPress={p.onClose} />
          {editable ? <Button label="Save" kind="primary" onPress={onSave} /> : null}
        </>
      }
    >
      {!editable && <Text style={styles.note}>Only parents, or the person who added it, can change this.</Text>}
      {existing?.split && <Text style={styles.note}>This was changed two ways at once and split in two. A parent can merge the versions.</Text>}

      <View pointerEvents={editable ? 'auto' : 'none'} style={[styles.form, !editable && styles.readOnly]}>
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
          <Input value={draft.title} onChangeText={(title) => set({ title })} placeholder={draft.kind === 'task' ? 'e.g. Renew car registration' : 'e.g. Dentist'} accessibilityLabel="Title" autoFocus={!existing} />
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
            <Toggle label="Due at a set time" value={draft.hasTime} onChange={(hasTime) => set({ hasTime })} />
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
                  accessibilityState={{ selected: on }}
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
        visible={pending?.step === 'saveScope'}
        title="Change which ones?"
        message="This repeats."
        choices={scopeChoices}
        onChoose={(scope) => save(scope)}
        onCancel={() => setPending(null)}
      />
      <ChoiceDialog
        visible={pending?.step === 'deleteScope'}
        title="Delete which ones?"
        message="This repeats."
        choices={[
          { value: 'one' as const, label: 'This one only' },
          { value: 'following' as const, label: 'This and the following ones' },
          { value: 'all' as const, label: 'All of them' },
        ]}
        onChoose={(scope) => {
          if (scope === 'all') setPending({ step: 'deleteWho', scope });
          else run(() => deleteItem(session.actions, actor, existing as CalendarEvent, scope, 'everyone'));
        }}
        onCancel={() => setPending(null)}
      />
      <ChoiceDialog
        visible={pending?.step === 'deleteWho'}
        title="Delete"
        message={whoChoices.length ? undefined : 'You can’t delete this.'}
        choices={whoChoices}
        onChoose={(who) => run(() => deleteItem(session.actions, actor, existing as CalendarEvent, pending && 'scope' in pending ? pending.scope : 'all', who))}
        onCancel={() => setPending(null)}
      />
    </Sheet>
  );
}

function Toggle(p: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable style={styles.toggle} onPress={() => p.onChange(!p.value)} accessibilityRole="checkbox" accessibilityState={{ checked: p.value }}>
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
                    accessibilityState={{ selected: on }}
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
  readOnly: { opacity: 0.85 },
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
