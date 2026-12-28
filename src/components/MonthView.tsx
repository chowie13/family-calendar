import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../data/AppContext';
import { isSameDay, monthGridDays, WEEKDAY_NAMES } from '../lib/dates';
import { barsForDays, fitBars } from '../lib/layout';
import { colors } from '../theme';
import type { CalendarEvent, Member } from '../types';
import { ItemBar } from './ItemBar';

interface Props {
  anchor: Date;
  today: Date;
  events: CalendarEvent[];
  members: Member[];
  wide: boolean;
  /** Pressing a date adds on it, with what's already there listed above. */
  onAdd: (day: Date) => void;
}

/** The items themselves, on the phone too; ones lasting days run across them unbroken (Greg, 2026-12-28). */
export function MonthView({ anchor, today, events, members, wide, onAdd }: Props) {
  const { settings } = useApp();
  const [rowHeight, setRowHeight] = useState(0);
  const days = monthGridDays(anchor, settings.weekStartsOn);
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const lane = wide ? 19 : 16;
  const lanes = Math.max(1, Math.floor((rowHeight - TOP - 2) / lane));

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        {weeks[0].map((d) => (
          <Text key={d.getDay()} style={styles.headerText}>
            {WEEKDAY_NAMES[d.getDay()].slice(0, wide ? 3 : 1)}
          </Text>
        ))}
      </View>
      {weeks.map((week, w) => {
        const { shown, hidden } = fitBars(barsForDays(events, week), lanes, 7);
        return (
          <View key={week[0].toISOString()} style={styles.week} onLayout={w === 0 ? (e) => setRowHeight(e.nativeEvent.layout.height) : undefined}>
            {week.map((day, i) => {
              const inMonth = day.getMonth() === anchor.getMonth();
              const isToday = isSameDay(day, today);
              return (
                <Pressable key={day.toISOString()} onPress={() => onAdd(day)} style={[styles.cell, i > 0 && styles.cellLine, !inMonth && styles.cellOut]} accessible={false} focusable={false}>
                  <Pressable
                    onPress={() => onAdd(day)}
                    style={[styles.badge, isToday && styles.badgeToday]}
                    accessibilityRole="button"
                    accessibilityLabel={`Add on ${day.toDateString()}`}
                  >
                    <Text style={[styles.date, !inMonth && styles.dateOut, isToday && styles.dateToday]}>{day.getDate()}</Text>
                  </Pressable>
                  {hidden[i] > 0 ? (
                    <Text style={[styles.more, { top: TOP + (lanes - 1) * lane, lineHeight: lane }]} numberOfLines={1}>
                      +{hidden[i]}
                      {wide ? ' more' : ''}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
            {rowHeight > 0 && shown.map((b) => <ItemBar key={b.event.id} bar={b} dayCount={7} height={lane} top={TOP + b.lane * lane} members={members} wide={wide} />)}
          </View>
        );
      })}
    </View>
  );
}

/** Space for the date at the top of each day. */
const TOP = 26;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border },
  headerRow: { flexDirection: 'row', paddingVertical: 4 },
  headerText: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  week: { flex: 1, flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, overflow: 'hidden' },
  cell: { flex: 1 },
  cellLine: { borderLeftWidth: 1, borderLeftColor: colors.border },
  cellOut: { backgroundColor: colors.background },
  badge: { alignSelf: 'center', minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  badgeToday: { backgroundColor: colors.today },
  date: { fontSize: 13, fontWeight: '600', color: colors.text },
  dateOut: { color: colors.textMuted },
  dateToday: { color: colors.accentText },
  more: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 11, color: colors.textMuted, fontWeight: '700' },
});
