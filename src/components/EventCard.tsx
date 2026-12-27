import { Pressable, StyleSheet, Text, View } from 'react-native';
import { canEdit } from '../core/rights';
import { useApp } from '../data/AppContext';
import { setDone } from '../data/itemActions';
import { formatTime, isSameDay } from '../lib/dates';
import { eventColors } from '../lib/events';
import { colors, radius, tint } from '../theme';
import type { CalendarEvent, Member } from '../types';

interface Props {
  event: CalendarEvent;
  members: Member[];
  /** The day the card is shown on, to label multi-day events. */
  day: Date;
  /** Month view: one line, smaller text. */
  compact?: boolean;
}

const OVERDUE = '#B5443B';

function timeLabel(event: CalendarEvent, day: Date, clock24: boolean): string {
  if (event.kind === 'task') return event.allDay ? 'Due today' : `Due ${formatTime(event.start, clock24)}`;
  if (event.allDay) return 'All day';
  if (!isSameDay(event.start, day)) return `until ${formatTime(event.end, clock24)}`;
  return formatTime(event.start, clock24);
}

export function EventCard({ event, members, day, compact }: Props) {
  const { session, actor, settings, openEditor } = useApp();
  const eventMembers = members.filter((m) => event.memberIds.includes(m.id));
  const [main] = eventColors(event, members, colors.family);
  const label = timeLabel(event, day, settings.clock24);
  const isTask = event.kind === 'task';
  const filled = event.allDay && !isTask;
  const record = isTask ? session.db.getRecord(event.recordId) : undefined;
  const canTick = !!record && canEdit(session.hub.registry, session.actions.actor(actor), record, ['done']).ok;
  const toggle = () => {
    try {
      setDone(session.actions, actor, event, !event.done);
    } catch {
      // Refused (e.g. not allowed): nothing changes.
    }
  };
  const open = () => openEditor({ event });

  const box = isTask ? (
    <Pressable
      onPress={canTick ? toggle : open}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: event.done, disabled: !canTick }}
      accessibilityLabel={`${event.title}: ${event.done ? 'done' : 'not done'}`}
      style={[styles.box, compact && styles.boxSmall, { borderColor: event.overdue ? OVERDUE : main }, event.done && { backgroundColor: main }]}
    >
      {event.done ? <Text style={[styles.tick, compact && styles.tickSmall]}>✓</Text> : null}
    </Pressable>
  ) : null;

  const badges = (
    <>
      {event.overdue ? <Text style={styles.overdue}>Overdue</Text> : null}
      {event.private ? <Text style={[styles.badge, filled && styles.onColor]}>Private</Text> : null}
      {event.split ? <Text style={[styles.badge, filled && styles.onColor]}>Split: two versions</Text> : null}
      {event.repeat ? <Text style={[styles.badge, filled && styles.onColor]}>↻</Text> : null}
    </>
  );

  if (compact) {
    return (
      <Pressable onPress={open} style={[styles.compact, filled && { backgroundColor: main }]} accessibilityRole="button" accessibilityLabel={event.title}>
        {box ?? (!filled && <View style={[styles.dot, { backgroundColor: main }]} />)}
        <Text numberOfLines={1} style={[styles.compactText, filled && styles.onColor, event.done && styles.doneText, event.overdue && { color: OVERDUE }]}>
          {filled || isTask ? event.title : `${formatTime(event.start, settings.clock24)} ${event.title}`}
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={event.title}
      style={[styles.card, { borderLeftColor: event.overdue ? OVERDUE : main, backgroundColor: filled ? main : tint(main, 0.14) }]}
    >
      <View style={styles.top}>
        {box}
        <View style={styles.grow}>
          <Text style={[styles.time, filled && styles.onColor, event.overdue && { color: OVERDUE }]}>{label}</Text>
          <Text style={[styles.title, filled && styles.onColor, event.done && styles.doneText]} numberOfLines={2}>
            {event.title}
          </Text>
        </View>
      </View>
      {event.location ? (
        <Text style={[styles.meta, filled && styles.onColor]} numberOfLines={1}>
          {event.location}
        </Text>
      ) : null}
      <View style={styles.people}>
        {eventMembers.length === 0 ? (
          <Text style={[styles.meta, filled && styles.onColor]}>Family</Text>
        ) : (
          eventMembers.map((m) => (
            <View key={m.id} style={[styles.avatar, { backgroundColor: m.color }]}>
              <Text style={styles.avatarText}>{m.name.charAt(0)}</Text>
            </View>
          ))
        )}
        {badges}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderLeftWidth: 4, borderRadius: radius.sm, paddingVertical: 6, paddingHorizontal: 8, marginBottom: 6 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  grow: { flex: 1 },
  time: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  title: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 1 },
  doneText: { textDecorationLine: 'line-through', opacity: 0.6 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  onColor: { color: '#FFFFFF' },
  people: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 4, gap: 4 },
  avatar: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  badge: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  overdue: { fontSize: 11, fontWeight: '800', color: '#FFFFFF', backgroundColor: OVERDUE, borderRadius: 4, paddingHorizontal: 5, overflow: 'hidden' },
  box: { width: 22, height: 22, borderRadius: 5, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 2, backgroundColor: colors.surface },
  boxSmall: { width: 14, height: 14, borderRadius: 3, borderWidth: 1.5, marginTop: 0, marginRight: 4 },
  tick: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  tickSmall: { fontSize: 9 },
  compact: { flexDirection: 'row', alignItems: 'center', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1, marginBottom: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 4 },
  compactText: { flex: 1, fontSize: 11, color: colors.text },
});
