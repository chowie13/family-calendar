import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../data/AppContext';
import { isSameDay, weekDays, WEEKDAY_NAMES } from '../lib/dates';
import { barsForDays, isStripItem } from '../lib/layout';
import { colors } from '../theme';
import type { CalendarEvent, Member } from '../types';
import { TimeGrid } from './TimeGrid';

interface Props {
  anchor: Date;
  now: Date;
  events: CalendarEvent[];
  members: Member[];
  wide: boolean;
  /** Pressing a date adds on that day; pressing an empty time adds at that time. */
  onAdd: (day: Date, more?: { minutes?: number }) => void;
}

/** Seven days side by side, by the hour. */
export function WeekView({ anchor, now, events, members, wide, onAdd }: Props) {
  const { settings } = useApp();
  const days = weekDays(anchor, settings.weekStartsOn);
  return (
    <TimeGrid
      wide={wide}
      now={now}
      members={members}
      bars={barsForDays(events.filter(isStripItem), days)}
      columns={days.map((day) => ({
        key: String(day.getDay()),
        day,
        events,
        header: <DayLabel day={day} isToday={isSameDay(day, now)} wide={wide} onPress={() => onAdd(day)} />,
      }))}
      onAdd={(c, minutes) => onAdd(c.day, { minutes })}
    />
  );
}

function DayLabel({ day, isToday, wide, onPress }: { day: Date; isToday: boolean; wide: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.label, wide && styles.labelWide]} accessibilityRole="button" accessibilityLabel={`Add on ${day.toDateString()}`}>
      <Text style={[styles.weekday, isToday && styles.todayText]}>{WEEKDAY_NAMES[day.getDay()].slice(0, 3)}</Text>
      <View style={[styles.badge, isToday && styles.badgeToday]}>
        <Text style={[styles.date, isToday && styles.dateToday]}>{day.getDate()}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { alignItems: 'center', paddingVertical: 4 },
  labelWide: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  weekday: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  todayText: { color: colors.today },
  badge: { minWidth: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  badgeToday: { backgroundColor: colors.today },
  date: { fontSize: 17, fontWeight: '600', color: colors.text },
  dateToday: { color: colors.accentText },
});
