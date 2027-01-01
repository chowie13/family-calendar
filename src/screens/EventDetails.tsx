// One appointment or task, with its details. Edit switches to edit mode (Greg, 2026-12-27).
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { canEdit, canTick } from '../core/rights';
import { Avatar, Button, ChoiceDialog, ErrorText, Sheet, type Choice } from '../components/ui';
import { useApp } from '../data/AppContext';
import { deleteItem, setDone, type RepeatScope } from '../data/itemActions';
import { useEvents, useMembers } from '../data/StoreContext';
import { describeWhen, textOn } from '../lib/agenda';
import { isOverdue } from '../lib/calendarItems';
import { addDays, startOfDay } from '../lib/dates';
import { eventColors } from '../lib/events';
import { describeRepeat } from '../lib/recurrence';
import { colors, radius } from '../theme';
import type { CalendarEvent } from '../types';
import { friendlyError } from './EventEditor';

type Pending = { step: 'which' } | { step: 'who'; scope: RepeatScope } | null;

export function EventDetails(p: { event: CalendarEvent; onClose: () => void; onEdit: (e: CalendarEvent) => void }) {
  const { session, actor, settings } = useApp();
  const members = useMembers();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  // Follow changes while it's open (ticking it off, or a change from another device).
  const day = startOfDay(p.event.start);
  const event = useEvents(day, addDays(day, 1)).find((e) => e.id === p.event.id) ?? p.event;

  const now = new Date();
  const [main] = eventColors(event, members, colors.family);
  const onMain = textOn(main);
  const overdue = isOverdue(event, now);
  const when = describeWhen(event, now, settings.clock24);
  const people = members.filter((m) => event.memberIds.includes(m.id));
  const record = session.db.getRecord(event.recordId);
  const who = session.actions.actor(actor);
  const editable = !!record && !record.deleted && canEdit(session.hub.registry, who, record, ['title']).ok;
  const mayTick = !!record && event.kind === 'task' && canTick(session.hub.registry, who, record).ok;
  const deleteChoices = useMemo(() => {
    try {
      return session.actions.deleteChoices(actor, event.recordId);
    } catch {
      return [];
    }
  }, [session, actor, event.recordId]);

  const run = (fn: () => void, close = true) => {
    try {
      setError(null);
      fn();
      if (close) p.onClose();
    } catch (e) {
      setPending(null);
      setError(friendlyError(e));
    }
  };

  const whoChoices: Choice<'everyone' | 'justMe'>[] = event.private
    ? [{ value: 'everyone', label: 'Delete', kind: 'danger', detail: 'Only you can see this.' }]
    : deleteChoices.map((w) =>
        w === 'everyone'
          ? { value: w, label: 'Delete for everyone', kind: 'danger' as const, detail: 'Removed for the whole family.' }
          : { value: w, label: 'Delete just for me', detail: 'Hidden from your view only; everyone else still has it. You can bring it back in Settings.' },
      );

  return (
    <Sheet
      visible
      title={event.title}
      onClose={p.onClose}
      header={
        <View style={[styles.hero, { backgroundColor: main }]}>
          <View style={styles.heroTop}>
            <Text style={[styles.kind, { color: onMain }]}>{event.kind === 'task' ? 'Task' : 'Appointment'}</Text>
            <Pressable onPress={p.onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
              <Text style={[styles.closeText, { color: onMain }]}>×</Text>
            </Pressable>
          </View>
          <Text style={[styles.title, { color: onMain }, event.done && styles.doneTitle]}>{event.title}</Text>
          <View style={styles.pills}>
            {event.done ? <Pill text="Done" /> : overdue ? <Pill text="Overdue" color={colors.overdue} /> : null}
            <Pill text={when.relative} />
            {event.private ? <Pill text="Private" /> : null}
          </View>
        </View>
      }
      footer={
        <>
          {deleteChoices.length > 0 ? (
            <Button
              label="Delete"
              onPress={() => {
                setError(null);
                // Picking which repeats to delete changes the item, so it needs the right to edit it.
                setPending(event.occurrence && editable ? { step: 'which' } : { step: 'who', scope: 'all' });
              }}
            />
          ) : null}
          {mayTick ? <Button label={event.done ? 'Mark not done' : 'Mark done'} onPress={() => run(() => setDone(session.actions, actor, event, !event.done), false)} /> : null}
          {editable ? <Button label="Edit" kind="primary" onPress={() => p.onEdit(event)} /> : null}
        </>
      }
    >
      <View style={styles.card}>
        <Row label={event.kind === 'task' ? 'Due' : 'When'} first>
          <Text style={styles.value}>{when.date}</Text>
          {when.time ? <Text style={styles.sub}>{when.time}</Text> : null}
        </Row>
        {event.repeat ? (
          <Row label="Repeats">
            <Text style={styles.value}>{describeRepeat(event.repeat, event.start)}</Text>
          </Row>
        ) : null}
        {event.location ? (
          <Row label="Where">
            <Text style={styles.value}>{event.location}</Text>
          </Row>
        ) : null}
        <Row label={event.kind === 'task' ? 'Assigned to' : 'Who'}>
          {people.length === 0 ? (
            <Text style={styles.value}>The whole family</Text>
          ) : (
            <View style={styles.people}>
              {people.map((m) => (
                <View key={m.id} style={styles.person}>
                  <Avatar name={m.name} color={m.color} size={30} />
                  <Text style={styles.value}>{m.name}</Text>
                </View>
              ))}
            </View>
          )}
        </Row>
        {event.notes ? (
          <Row label="Notes">
            <Text style={styles.notes}>{event.notes}</Text>
          </Row>
        ) : null}
      </View>
      {event.split ? <Text style={styles.hint}>This was changed two ways at once, so both versions are kept. A parent can merge them.</Text> : null}
      {!editable ? <Text style={styles.hint}>Only parents, or the person who added it, can change this.</Text> : null}
      <ErrorText text={error} />

      <ChoiceDialog
        visible={pending?.step === 'which'}
        title="Delete which ones?"
        message="This repeats."
        choices={[
          { value: 'one' as const, label: 'This one only' },
          { value: 'following' as const, label: 'This and the following ones' },
          { value: 'all' as const, label: 'All of them' },
        ]}
        onChoose={(scope) => (scope === 'all' ? setPending({ step: 'who', scope }) : run(() => deleteItem(session.actions, actor, event, scope, 'everyone')))}
        onCancel={() => setPending(null)}
      />
      <ChoiceDialog
        visible={pending?.step === 'who'}
        title={`Delete "${event.title}"?`}
        choices={whoChoices}
        onChoose={(w) => run(() => deleteItem(session.actions, actor, event, 'all', w))}
        onCancel={() => setPending(null)}
      />
    </Sheet>
  );
}

function Pill(p: { text: string; color?: string }) {
  return (
    <View style={[styles.pill, p.color ? { backgroundColor: p.color } : null]}>
      <Text style={[styles.pillText, p.color ? { color: '#FFFFFF' } : null]}>{p.text}</Text>
    </View>
  );
}

function Row(p: { label: string; first?: boolean; children: React.ReactNode }) {
  return (
    <View style={[styles.row, !p.first && styles.rowLine]}>
      <Text style={styles.label}>{p.label}</Text>
      <View style={styles.rowBody}>{p.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18, gap: 8 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kind: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, opacity: 0.85 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 28, lineHeight: 30, fontWeight: '400' },
  title: { fontSize: 28, fontWeight: '700' },
  doneTitle: { textDecorationLine: 'line-through', opacity: 0.8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { backgroundColor: 'rgba(255, 255, 255, 0.92)', borderRadius: 12, paddingVertical: 3, paddingHorizontal: 10 },
  pillText: { fontSize: 13, fontWeight: '700', color: colors.text },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16 },
  row: { paddingVertical: 14, gap: 4 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  rowBody: { gap: 2 },
  label: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  value: { fontSize: 18, color: colors.text, fontWeight: '500' },
  sub: { fontSize: 16, color: colors.text },
  notes: { fontSize: 16, lineHeight: 23, color: colors.text },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hint: { fontSize: 14, color: colors.textMuted },
});
