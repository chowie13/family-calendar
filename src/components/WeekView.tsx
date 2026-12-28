import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { isSameDay, weekDays, WEEKDAY_NAMES } from '../lib/dates';
import { eventsOnDay } from '../lib/events';
import { colors, radius } from '../theme';
import type { CalendarEvent, Member } from '../types';
import { EventCard } from './EventCard';
import { useApp } from '../data/AppContext';

interface Props {
  anchor: Date;
  today: Date;
  events: CalendarEvent[];
  members: Member[];
  /** Tablet: seven columns side by side. Phone: one day under another. */
  wide: boolean;
}

export function WeekView({ anchor, today, events, members, wide }: Props) {
  const { settings } = useApp();
  const days = weekDays(anchor, settings.weekStartsOn);

  if (!wide) {
    return (
      <ScrollView contentContainerStyle={styles.list}>
        {days.map((day) => {
          const dayEvents = eventsOnDay(events, day);
          const isToday = isSameDay(day, today);
          return (
            <View key={day.toISOString()} style={styles.listDay}>
              <DayLabel day={day} isToday={isToday} />
              {dayEvents.length === 0 ? (
                <Text style={styles.empty}>Nothing planned</Text>
              ) : (
                dayEvents.map((e) => <EventCard key={e.id} event={e} members={members} day={day} />)
              )}
            </View>
          );
        })}
      </ScrollView>
    );
  }

  return (
    <View style={styles.columns}>
      {days.map((day) => {
        const isToday = isSameDay(day, today);
        return (
          <View key={day.toISOString()} style={[styles.column, isToday && styles.columnToday]}>
            <DayLabel day={day} isToday={isToday} />
            <ScrollView style={styles.columnScroll} showsVerticalScrollIndicator={false}>
              {eventsOnDay(events, day).map((e) => (
                <EventCard key={e.id} event={e} members={members} day={day} />
              ))}
            </ScrollView>
          </View>
        );
      })}
    </View>
  );
}

function DayLabel({ day, isToday }: { day: Date; isToday: boolean }) {
  return (
    <View style={styles.dayLabel}>
      <Text style={[styles.weekday, isToday && styles.todayText]}>{WEEKDAY_NAMES[day.getDay()].slice(0, 3)}</Text>
      <View style={[styles.dateBadge, isToday && styles.dateBadgeToday]}>
        <Text style={[styles.dateText, isToday && styles.dateTextToday]}>{day.getDate()}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flex: 1, flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  column: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  columnToday: { borderColor: colors.today, borderWidth: 2 },
  columnScroll: { flex: 1 },
  dayLabel: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  weekday: { fontSize: 14, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  todayText: { color: colors.today },
  dateBadge: { minWidth: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dateBadgeToday: { backgroundColor: colors.today },
  dateText: { fontSize: 18, fontWeight: '600', color: colors.text },
  dateTextToday: { color: colors.accentText },
  list: { paddingHorizontal: 12, paddingBottom: 24, gap: 10 },
  listDay: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 10, borderWidth: 1, borderColor: colors.border },
  empty: { fontSize: 13, color: colors.textMuted, paddingVertical: 4 },
});
