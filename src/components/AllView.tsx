// Everything in date order: overdue tasks first, then today and what's coming (Greg, 2026-12-27).
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../data/AppContext';
import { agendaDays, longDate, relativeDay, type AgendaDay } from '../lib/agenda';
import { colors, radius } from '../theme';
import type { CalendarEvent, Member } from '../types';
import { EventCard } from './EventCard';
import { Button } from './ui';

interface Props {
  today: Date;
  overdue: CalendarEvent[];
  upcoming: CalendarEvent[];
  members: Member[];
  /** The last day loaded so far; "Show more" loads further. */
  until: Date;
  onMore: () => void;
}

export function AllView({ today, overdue, upcoming, members, until, onMore }: Props) {
  const { openAdd } = useApp();
  const days = useMemo(() => agendaDays(overdue, upcoming, today), [overdue, upcoming, today.getTime()]);

  const renderDay = ({ item: d }: { item: AgendaDay }) => {
    const isToday = d.date.getTime() === today.getTime();
    return (
      <View style={[styles.day, isToday && styles.dayToday]}>
        <Pressable onPress={() => openAdd({ day: d.overdue ? today : d.date })} accessibilityRole="button" accessibilityLabel={`Add on ${longDate(d.overdue ? today : d.date, today)}`} style={styles.heading}>
          <Text style={[styles.date, isToday && styles.todayText, d.overdue && styles.overdueText]}>{longDate(d.date, today)}</Text>
          <Text style={[styles.relative, d.overdue && styles.overdueText]}>{relativeDay(d.date, today)}</Text>
        </Pressable>
        {d.items.length === 0 ? (
          <Pressable onPress={() => openAdd({ day: d.date })} accessibilityRole="button">
            <Text style={styles.empty}>Nothing planned. Press to add.</Text>
          </Pressable>
        ) : (
          d.items.map((e) => <EventCard key={e.id} event={e} members={members} day={d.date} />)
        )}
      </View>
    );
  };

  return (
    <FlatList
      data={days}
      keyExtractor={(d) => d.key}
      renderItem={renderDay}
      style={styles.fill}
      contentContainerStyle={styles.list}
      initialNumToRender={12}
      windowSize={7}
      ListFooterComponent={
        <View style={styles.footer}>
          <Text style={styles.empty}>Showing up to {longDate(until, today)}</Text>
          <Button small label="Show more" onPress={onMore} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: 12, paddingBottom: 24, gap: 10, width: '100%', maxWidth: 760, alignSelf: 'center' },
  day: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 10, borderWidth: 1, borderColor: colors.border },
  dayToday: { borderColor: colors.today, borderWidth: 2 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, paddingBottom: 8 },
  date: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  relative: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  todayText: { color: colors.today },
  overdueText: { color: colors.overdue },
  empty: { fontSize: 13, color: colors.textMuted, paddingVertical: 4 },
  footer: { alignItems: 'center', gap: 6, paddingTop: 8 },
});
