import { StyleSheet, Text, View } from 'react-native';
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

function timeLabel(event: CalendarEvent, day: Date): string {
  if (event.allDay) return 'All day';
  if (!isSameDay(event.start, day)) return `until ${formatTime(event.end)}`;
  return formatTime(event.start);
}

export function EventCard({ event, members, day, compact }: Props) {
  const eventMembers = members.filter((m) => event.memberIds.includes(m.id));
  const [main] = eventColors(event, members, colors.family);
  const label = timeLabel(event, day);

  if (compact) {
    return (
      <View style={[styles.compact, event.allDay && { backgroundColor: main }]}>
        {!event.allDay && <View style={[styles.dot, { backgroundColor: main }]} />}
        <Text numberOfLines={1} style={[styles.compactText, event.allDay && styles.allDayText]}>
          {event.allDay ? event.title : `${formatTime(event.start)} ${event.title}`}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        { borderLeftColor: main, backgroundColor: event.allDay ? main : tint(main, 0.14) },
      ]}
    >
      <Text style={[styles.time, event.allDay && styles.allDayText]}>{label}</Text>
      <Text style={[styles.title, event.allDay && styles.allDayText]} numberOfLines={2}>
        {event.title}
      </Text>
      {event.location ? (
        <Text style={[styles.meta, event.allDay && styles.allDayText]} numberOfLines={1}>
          {event.location}
        </Text>
      ) : null}
      <View style={styles.people}>
        {eventMembers.length === 0 ? (
          <Text style={[styles.meta, event.allDay && styles.allDayText]}>Family</Text>
        ) : (
          eventMembers.map((m) => (
            <View key={m.id} style={[styles.avatar, { backgroundColor: m.color }]}>
              <Text style={styles.avatarText}>{m.name.charAt(0)}</Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderLeftWidth: 4,
    borderRadius: radius.sm,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 6,
  },
  time: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  title: { fontSize: 15, fontWeight: '600', color: colors.text, marginTop: 1 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  allDayText: { color: '#FFFFFF' },
  people: { flexDirection: 'row', marginTop: 4, gap: 3 },
  avatar: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginBottom: 2,
  },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 4 },
  compactText: { flex: 1, fontSize: 11, color: colors.text },
});
