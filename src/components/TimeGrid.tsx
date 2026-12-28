// The hours of one or more columns (days, or people on one day). Each item is as tall as it is
// long; ones on at the same time step in slightly so each start and end shows (Greg, 2026-12-28).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent, type ScrollViewInstance } from 'react-native';
import { canTick } from '../core/rights';
import { useApp } from '../data/AppContext';
import { setDone } from '../data/itemActions';
import { formatTime, isSameDay } from '../lib/dates';
import { eventColors } from '../lib/events';
import { blocksForDay, type Bar, type Block } from '../lib/layout';
import { colors, tint } from '../theme';
import type { CalendarEvent, Member } from '../types';
import { Dots, ItemBar, TaskMark } from './ItemBar';

export interface GridColumn {
  key: string;
  header: ReactNode;
  day: Date;
  events: CalendarEvent[];
}

interface Props {
  columns: GridColumn[];
  /** All-day and multi-day items, above the hours. */
  bars: Bar[];
  members: Member[];
  now: Date;
  wide: boolean;
  /** Pressing an empty time adds there, rounded down to the half hour. */
  onAdd: (column: GridColumn, minutes: number) => void;
}

/** After this long untouched, the wall moves back to the current time each hour. */
const IDLE_MS = 10 * 60 * 1000;

export function TimeGrid({ columns, bars, members, now, wide, onAdd }: Props) {
  const { settings } = useApp();
  const hour = wide ? 52 : 48;
  const gutter = wide ? 56 : 40;
  const lane = wide ? 22 : 19;
  const [width, setWidth] = useState(0);
  const colWidth = width / columns.length;
  const scroll = useRef<ScrollViewInstance>(null);
  const touched = useRef(0);
  const jumpedTo = useRef(0);
  const todayAt = columns.findIndex((c) => isSameDay(c.day, now));
  // Columns of people share one day, so none of them stands out as today.
  const sameDay = columns.every((c) => isSameDay(c.day, columns[0].day));
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const range = columns.map((c) => c.day.getTime()).join();

  // Open at the current time, or at 7:00 on other days. Untouched, it keeps up through the day.
  const goTo = () => {
    // A little above the hour, so its label isn't cut off.
    jumpedTo.current = Math.max(0, (Math.max(0, todayAt >= 0 ? minutesNow - 90 : 7 * 60) / 60) * hour - 12);
    scroll.current?.scrollTo({ y: jumpedTo.current, animated: false });
  };
  // Dragging, a mouse wheel and a scrollbar all count as touching it.
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
    if (Math.abs(e.nativeEvent.contentOffset.y - jumpedTo.current) > 2) touched.current = Date.now();
  };
  useEffect(goTo, [range]);
  useEffect(() => {
    if (todayAt >= 0 && Date.now() - touched.current > IDLE_MS) goTo();
  }, [now.getHours()]);

  const press = (c: GridColumn) => (e: GestureResponderEvent) => {
    // The web build reports the position as offsetY.
    const n = e.nativeEvent as unknown as { locationY?: number; offsetY?: number };
    const y = n.locationY ?? n.offsetY ?? 0;
    onAdd(c, Math.min(23 * 60 + 30, Math.max(0, Math.floor((y / hour) * 2) * 30)));
  };

  const lanes = bars.reduce((n, b) => Math.max(n, b.lane + 1), 0);
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={{ width: gutter }} />
        {columns.map((c) => (
          <View key={c.key} style={styles.head}>
            {c.header}
          </View>
        ))}
      </View>
      {lanes > 0 && (
        <ScrollView style={[styles.strip, { maxHeight: lane * (wide ? 5 : 4) + lane / 2 }]}>
          <View style={styles.row}>
            <Text numberOfLines={1} style={[styles.gutterText, { width: gutter, paddingTop: 4 }, !wide && styles.gutterTight]}>
              All day
            </Text>
            <View style={[styles.fill, { height: lanes * lane + 4 }]}>
              {bars.map((b) => (
                <ItemBar key={b.event.id + b.from} bar={b} dayCount={columns.length} height={lane} top={b.lane * lane + 2} members={members} wide={wide} />
              ))}
            </View>
          </View>
        </ScrollView>
      )}
      <ScrollView ref={scroll} style={styles.hours} onLayout={goTo} onScroll={onScroll} scrollEventThrottle={250}>
        <View style={[styles.row, { height: 24 * hour }]}>
          <View style={{ width: gutter }}>
            {HOURS.map((h) => (
              <Text key={h} style={[styles.gutterText, styles.hourText, { top: h * hour - 7 }]}>
                {hourLabel(h, settings.clock24, wide)}
              </Text>
            ))}
          </View>
          <View style={styles.fill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {HOURS.map((h) => (
              <View key={h} pointerEvents="none" style={[styles.line, { top: h * hour }]} />
            ))}
            {width > 0 &&
              columns.map((c, i) => (
                <View key={c.key} style={[styles.column, { left: i * colWidth, width: colWidth }, i > 0 && styles.columnLine, i === todayAt && !sameDay && styles.today]}>
                  <Pressable style={StyleSheet.absoluteFill} onPress={press(c)} accessible={false} focusable={false} testID={`times-${c.key}`} />
                  {blocksForDay(c.events, c.day, { width: colWidth - (wide ? 8 : 3), indent: wide ? 14 : 8, minMinutes: 30 }).map((b) => (
                    <TimeBlock key={b.event.id} block={b} hour={hour} members={members} />
                  ))}
                  {isSameDay(c.day, now) && (
                    <View pointerEvents="none" style={[styles.now, { top: (minutesNow / 60) * hour }]}>
                      <View style={styles.nowDot} />
                    </View>
                  )}
                </View>
              ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function TimeBlock({ block: b, hour, members }: { block: Block; hour: number; members: Member[] }) {
  const { session, actor, settings, openItem } = useApp();
  const e = b.event;
  const [main, ...others] = eventColors(e, members, colors.family);
  const edge = e.overdue ? colors.overdue : main;
  const height = ((b.bottom - b.top) / 60) * hour;
  const roomy = b.width >= 90;
  const record = e.kind === 'task' && roomy ? session.db.getRecord(e.recordId) : undefined;
  const mayTick = !!record && canTick(session.hub.registry, session.actions.actor(actor), record).ok;
  const titleLines = Math.max(1, Math.floor((height - 4 - (roomy && height > 40 ? 15 : 0)) / (roomy ? 17 : 12)));
  const times = e.kind === 'task' ? `Due ${formatTime(e.start, settings.clock24)}` : `${formatTime(e.start, settings.clock24)} – ${formatTime(e.end, settings.clock24)}`;
  return (
    <View style={[styles.block, { top: (b.top / 60) * hour, height, left: b.left, width: b.width }]}>
      <Pressable
        onPress={() => openItem(e)}
        accessibilityRole="button"
        accessibilityLabel={e.title}
        style={[
          styles.blockBody,
          { backgroundColor: tint(main, 0.2), borderLeftColor: edge },
          b.startsBefore && styles.openTop,
          b.endsAfter && styles.openBottom,
          !roomy && styles.blockTight,
        ]}
      >
        {e.kind === 'task' &&
          (mayTick ? (
            <Pressable
              onPress={() => {
                try {
                  setDone(session.actions, actor, e, !e.done);
                } catch {
                  // Refused: nothing changes.
                }
              }}
              hitSlop={8}
              accessibilityRole="checkbox"
              aria-checked={e.done}
              accessibilityLabel={`${e.title}: ${e.done ? 'done' : 'not done'}`}
              style={styles.check}
            >
              <TaskMark event={e} color={edge} size={16} />
            </Pressable>
          ) : (
            <TaskMark event={e} color={edge} size={roomy ? 14 : 8} />
          ))}
        <View style={styles.blockText}>
          <Text numberOfLines={titleLines} ellipsizeMode={roomy ? 'tail' : 'clip'} style={[roomy ? styles.title : styles.titleTight, e.done && styles.done, e.overdue && { color: colors.overdue }]}>
            {e.title}
          </Text>
          {roomy && height > 40 ? (
            <Text numberOfLines={1} style={styles.meta}>
              {times}
            </Text>
          ) : null}
          {roomy && height > 72 && e.location ? (
            <Text numberOfLines={1} style={styles.meta}>
              {e.location}
            </Text>
          ) : null}
        </View>
        {roomy && others.length > 0 ? (
          <View style={styles.dots}>
            <Dots colors={others} />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

function hourLabel(h: number, clock24: boolean, wide: boolean): string {
  if (h === 0) return '';
  if (clock24) return `${String(h).padStart(2, '0')}:00`;
  return `${h % 12 === 0 ? 12 : h % 12}${wide ? ' ' : ''}${h < 12 ? (wide ? 'AM' : 'am') : wide ? 'PM' : 'pm'}`;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row' },
  fill: { flex: 1 },
  head: { flex: 1 },
  strip: { flexGrow: 0, borderTopWidth: 1, borderTopColor: colors.border },
  hours: { flex: 1, borderTopWidth: 1, borderTopColor: colors.border },
  gutterText: { fontSize: 11, color: colors.textMuted, textAlign: 'right', paddingRight: 6 },
  gutterTight: { fontSize: 10, paddingRight: 4 },
  hourText: { position: 'absolute', right: 0, left: 0 },
  line: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border },
  column: { position: 'absolute', top: 0, bottom: 0 },
  columnLine: { borderLeftWidth: 1, borderLeftColor: colors.border },
  today: { backgroundColor: 'rgba(47, 111, 98, 0.05)' },
  now: { position: 'absolute', left: 0, right: 0, height: 2, marginTop: -1, backgroundColor: colors.overdue },
  nowDot: { position: 'absolute', left: -4, top: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.overdue },
  // White underneath and around, so a stepped-in item stands out from the one it's on top of.
  block: { position: 'absolute', backgroundColor: colors.surface, borderRadius: 6, borderWidth: 1, borderColor: colors.surface, overflow: 'hidden' },
  blockBody: { flex: 1, flexDirection: 'row', gap: 5, borderLeftWidth: 4, borderRadius: 5, paddingHorizontal: 5, paddingTop: 2, overflow: 'hidden' },
  blockTight: { borderLeftWidth: 3, paddingHorizontal: 2, gap: 2 },
  openTop: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  openBottom: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  blockText: { flex: 1 },
  check: { paddingTop: 1 },
  title: { fontSize: 14, lineHeight: 17, fontWeight: '600', color: colors.text },
  titleTight: { fontSize: 10, lineHeight: 12, fontWeight: '600', color: colors.text },
  meta: { fontSize: 12, lineHeight: 15, color: colors.textMuted },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
  dots: { flexDirection: 'row', gap: 2, paddingTop: 4 },
});
