// An item as a bar: in the month, and in the strip above the hours. One lasting several days is a
// single unbroken bar across them (Greg, 2026-12-28).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../data/AppContext';
import { textOn } from '../lib/agenda';
import { formatTime } from '../lib/dates';
import { eventColors } from '../lib/events';
import { isStripItem, type Bar } from '../lib/layout';
import { colors, tint } from '../theme';
import type { CalendarEvent, Member } from '../types';

export function ItemBar(p: { bar: Bar; dayCount: number; height: number; top: number; members: Member[]; wide: boolean }) {
  const { openItem, settings } = useApp();
  const { event: e, from, to, startsBefore, endsAfter } = p.bar;
  const [main, ...others] = eventColors(e, p.members, colors.family);
  const filled = isStripItem(e) && e.kind !== 'task';
  const text = e.overdue ? colors.overdue : filled ? textOn(main) : colors.text;
  const time = p.wide && !isStripItem(e) ? `${formatTime(e.start, settings.clock24)} ` : '';
  const pct = 100 / p.dayCount;
  return (
    <View style={[styles.slot, { top: p.top, height: p.height, left: `${from * pct}%`, width: `${(to - from + 1) * pct}%` }]} pointerEvents="box-none">
      <Pressable
        onPress={() => openItem(e)}
        accessibilityRole="button"
        accessibilityLabel={e.title}
        style={[
          styles.bar,
          { backgroundColor: filled ? main : tint(main, 0.16), borderLeftColor: e.overdue ? colors.overdue : main },
          filled || e.kind === 'task' ? null : styles.edge,
          startsBefore ? styles.openLeft : null,
          endsAfter ? styles.openRight : null,
        ]}
      >
        {e.kind === 'task' ? <TaskMark event={e} color={e.overdue ? colors.overdue : main} size={p.wide ? 11 : 8} /> : null}
        <Text numberOfLines={1} ellipsizeMode="clip" style={[styles.text, { color: text, fontSize: p.wide ? 12 : 10, lineHeight: p.height - 3 }, filled && styles.bold, e.done && styles.done]}>
          {time}
          {e.title}
        </Text>
        {p.wide || to > from ? <Dots colors={others} /> : null}
      </Pressable>
    </View>
  );
}

/** The other people an item is for, after the one whose color it has. */
export function Dots(p: { colors: string[] }) {
  return (
    <>
      {p.colors.map((c) => (
        <View key={c} style={[styles.dot, { backgroundColor: c }]} />
      ))}
    </>
  );
}

export function TaskMark(p: { event: CalendarEvent; color: string; size: number }) {
  return <View style={[styles.mark, { width: p.size, height: p.size, borderColor: p.color }, p.event.done && { backgroundColor: p.color }]} />;
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', paddingBottom: 1 },
  bar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 4, marginHorizontal: 1, paddingHorizontal: 3, overflow: 'hidden' },
  edge: { borderLeftWidth: 3, paddingLeft: 2 },
  openLeft: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, marginLeft: 0 },
  openRight: { borderTopRightRadius: 0, borderBottomRightRadius: 0, marginRight: 0 },
  text: { flex: 1, fontWeight: '500' },
  bold: { fontWeight: '700' },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
  dot: { width: 7, height: 7, borderRadius: 4, borderWidth: 1, borderColor: '#FFFFFF' },
  mark: { borderWidth: 1.5, borderRadius: 2, backgroundColor: colors.surface },
});
