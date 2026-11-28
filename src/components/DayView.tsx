import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { eventsOnDay } from '../lib/events';
import { colors, radius } from '../theme';
import type { CalendarEvent, Member } from '../types';
import { EventCard } from './EventCard';

interface Props {
  day: Date;
  events: CalendarEvent[];
  members: Member[];
  /** Tablet: a column per family member. Phone: one list. */
  wide: boolean;
}

export function DayView({ day, events, members, wide }: Props) {
  const dayEvents = eventsOnDay(events, day);

  if (!wide) {
    return (
      <ScrollView contentContainerStyle={styles.list}>
        {dayEvents.length === 0 ? (
          <Text style={styles.empty}>Nothing planned</Text>
        ) : (
          dayEvents.map((e) => <EventCard key={e.id} event={e} members={members} day={day} />)
        )}
      </ScrollView>
    );
  }

  const columns = [
    { key: 'family', name: 'Family', color: colors.family, events: dayEvents.filter((e) => e.memberIds.length === 0) },
    ...members.map((m) => ({
      key: m.id,
      name: m.name,
      color: m.color,
      events: dayEvents.filter((e) => e.memberIds.includes(m.id)),
    })),
  ];

  return (
    <View style={styles.columns}>
      {columns.map((c) => (
        <View key={c.key} style={styles.column}>
          <View style={[styles.columnHeader, { backgroundColor: c.color }]}>
            <Text style={styles.columnTitle}>{c.name}</Text>
          </View>
          <ScrollView style={styles.columnBody} showsVerticalScrollIndicator={false}>
            {c.events.length === 0 ? (
              <Text style={styles.empty}>Free</Text>
            ) : (
              c.events.map((e) => <EventCard key={e.id} event={e} members={members} day={day} />)
            )}
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flex: 1, flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  column: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  columnHeader: { paddingVertical: 10, paddingHorizontal: 12 },
  columnTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  columnBody: { flex: 1, padding: 8 },
  list: { paddingHorizontal: 12, paddingBottom: 24 },
  empty: { fontSize: 14, color: colors.textMuted, padding: 4 },
});
