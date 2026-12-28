import { Pressable, StyleSheet, Text } from 'react-native';
import { isStripItem, lastDayOf, type Bar } from '../lib/layout';
import { compareItems, longDate } from '../lib/agenda';
import { colors } from '../theme';
import type { CalendarEvent, Member } from '../types';
import { TimeGrid } from './TimeGrid';

interface Props {
  day: Date;
  now: Date;
  events: CalendarEvent[];
  members: Member[];
  /** Tablet: a column per family member. Phone: one column. */
  wide: boolean;
  /** Pressing an empty time adds then; in a person's column, for that person. */
  onAdd: (day: Date, more?: { memberIds?: string[]; minutes?: number }) => void;
}

const FAMILY = 'family';

export function DayView({ day, now, events, members, wide, onAdd }: Props) {
  const people = wide
    ? [
        { key: FAMILY, name: 'Family', color: colors.family, events: events.filter((e) => e.memberIds.length === 0) },
        ...members.map((m) => ({ key: m.id, name: m.name, color: m.color, events: events.filter((e) => e.memberIds.includes(m.id)) })),
      ]
    : [{ key: FAMILY, name: '', color: colors.family, events }];

  const bars: Bar[] = people.flatMap((c, i) =>
    c.events
      .filter((e) => isStripItem(e) && lastDayOf(e) >= day)
      .sort(compareItems)
      .map((event, lane) => ({ event, from: i, to: i, lane, startsBefore: event.start < day, endsAfter: lastDayOf(event) > day })),
  );
  const forPerson = (key: string) => (key === FAMILY ? {} : { memberIds: [key] });

  return (
    <TimeGrid
      wide={wide}
      now={now}
      members={members}
      bars={bars}
      columns={people.map((c) => ({
        key: c.key,
        day,
        events: c.events,
        header: wide ? (
          <Pressable
            onPress={() => onAdd(day, forPerson(c.key))}
            style={[styles.person, { backgroundColor: c.color }]}
            accessibilityRole="button"
            accessibilityLabel={`Add for ${c.name}`}
          >
            <Text style={styles.personText}>{c.name}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => onAdd(day)} style={styles.date} accessibilityRole="button" accessibilityLabel={`Add on ${day.toDateString()}`}>
            <Text style={styles.dateText}>{longDate(day, now)}</Text>
          </Pressable>
        ),
      }))}
      onAdd={(c, minutes) => onAdd(day, { ...forPerson(c.key), minutes })}
    />
  );
}

const styles = StyleSheet.create({
  person: { paddingVertical: 9, paddingHorizontal: 10, borderLeftWidth: 1, borderLeftColor: colors.surface },
  personText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  date: { paddingVertical: 8 },
  dateText: { fontSize: 15, fontWeight: '700', color: colors.text },
});
