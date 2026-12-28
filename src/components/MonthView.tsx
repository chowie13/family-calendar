import { Pressable, StyleSheet, Text, View } from 'react-native';
import { isSameDay, monthGridDays, WEEKDAY_NAMES } from '../lib/dates';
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
  wide: boolean;
  /** Tapping a day opens it in day view. */
  onSelectDay: (day: Date) => void;
}

export function MonthView({ anchor, today, events, members, wide, onSelectDay }: Props) {
  const { settings } = useApp();
  const days = monthGridDays(anchor, settings.weekStartsOn);
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const maxShown = wide ? (weeks.length > 5 ? 3 : 4) : 0;

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        {weeks[0].map((d) => (
          <Text key={d.getDay()} style={styles.headerText}>
            {WEEKDAY_NAMES[d.getDay()].slice(0, wide ? 3 : 1)}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].toISOString()} style={styles.weekRow}>
          {week.map((day) => {
            const dayEvents = eventsOnDay(events, day);
            const inMonth = day.getMonth() === anchor.getMonth();
            const isToday = isSameDay(day, today);
            const extra = dayEvents.length - maxShown;
            return (
              <Pressable
                key={day.toISOString()}
                onPress={() => onSelectDay(day)}
                style={[styles.cell, !inMonth && styles.cellOut]}
                accessibilityRole="button"
                accessibilityLabel={`${day.toDateString()}, ${dayEvents.length} events`}
              >
                <View style={[styles.dateBadge, isToday && styles.dateBadgeToday]}>
                  <Text style={[styles.dateText, !inMonth && styles.dateTextOut, isToday && styles.dateTextToday]}>
                    {day.getDate()}
                  </Text>
                </View>
                {wide ? (
                  <>
                    {dayEvents.slice(0, maxShown).map((e) => (
                      <EventCard key={e.id} event={e} members={members} day={day} compact />
                    ))}
                    {extra > 0 && <Text style={styles.more}>+{extra} more</Text>}
                  </>
                ) : (
                  <View style={styles.dots}>
                    {dayEvents.slice(0, 4).map((e) => (
                      <View
                        key={e.id}
                        style={[
                          styles.dot,
                          { backgroundColor: members.find((m) => m.id === e.memberIds[0])?.color ?? colors.family },
                        ]}
                      />
                    ))}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 12, paddingBottom: 12 },
  headerRow: { flexDirection: 'row', marginBottom: 4 },
  headerText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  weekRow: { flex: 1, flexDirection: 'row', gap: 4, marginBottom: 4 },
  cell: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  cellOut: { backgroundColor: colors.surfaceMuted },
  dateBadge: { alignSelf: 'flex-start', minWidth: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  dateBadgeToday: { backgroundColor: colors.today },
  dateText: { fontSize: 13, fontWeight: '600', color: colors.text },
  dateTextOut: { color: colors.textMuted },
  dateTextToday: { color: colors.accentText },
  more: { fontSize: 11, color: colors.textMuted, fontWeight: '600', paddingLeft: 4 },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, paddingLeft: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
