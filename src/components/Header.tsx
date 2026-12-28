import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatTime, MONTH_NAMES, WEEKDAY_NAMES } from '../lib/dates';
import { colors, radius } from '../theme';
import type { CalendarView, Member, MemberId } from '../types';

interface Props {
  now: Date;
  title: string;
  view: CalendarView;
  onViewChange: (view: CalendarView) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  members: Member[];
  selected: ReadonlySet<MemberId>;
  onToggleMember: (id: MemberId) => void;
  wide: boolean;
  clock24: boolean;
  /** Buttons: people, settings, parent PIN. */
  toolbar: ReactNode;
}

const VIEWS: { key: CalendarView; label: string }[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'all', label: 'All' },
];

export function Header(props: Props) {
  const { now, wide } = props;
  return (
    <View style={styles.wrap}>
      <View style={[styles.row, !wide && styles.rowNarrow]}>
        <View style={styles.clock}>
          <Text style={[styles.time, !wide && styles.timeNarrow]}>{formatTime(now, props.clock24)}</Text>
          <Text style={styles.date}>
            {WEEKDAY_NAMES[now.getDay()]}, {MONTH_NAMES[now.getMonth()]} {now.getDate()}
          </Text>
        </View>

        <View style={[styles.controls, !wide && styles.controlsNarrow]}>
          {props.toolbar}
          <View style={styles.segment}>
            {VIEWS.map((v) => (
              <Pressable
                key={v.key}
                onPress={() => props.onViewChange(v.key)}
                style={[styles.segmentItem, props.view === v.key && styles.segmentActive]}
                accessibilityRole="button"
                aria-selected={props.view === v.key}
              >
                <Text style={[styles.segmentText, props.view === v.key && styles.segmentTextActive]}>
                  {v.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      <View style={[styles.row, styles.navRow]}>
        <View style={styles.nav}>
          {props.view !== 'all' && (
            <>
              <NavButton label="‹" onPress={props.onPrev} accessibilityLabel="Previous" />
              <NavButton label="Today" onPress={props.onToday} />
              <NavButton label="›" onPress={props.onNext} accessibilityLabel="Next" />
            </>
          )}
          {/* The phone's Day view has the date right below, to press for adding. */}
          {wide || props.view !== 'day' ? (
            <Text style={styles.title} numberOfLines={1}>
              {props.title}
            </Text>
          ) : null}
        </View>

        <View style={styles.members}>
          {props.members.map((m) => {
            const on = props.selected.size === 0 || props.selected.has(m.id);
            return (
              <Pressable
                key={m.id}
                onPress={() => props.onToggleMember(m.id)}
                style={[styles.chip, { borderColor: m.color }, on && { backgroundColor: m.color }]}
                accessibilityRole="button"
                aria-selected={props.selected.has(m.id)}
              >
                <Text style={[styles.chipText, { color: on ? '#FFFFFF' : m.color }]}>{m.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function NavButton(p: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable
      onPress={p.onPress}
      style={styles.navButton}
      accessibilityRole="button"
      accessibilityLabel={p.accessibilityLabel ?? p.label}
    >
      <Text style={styles.navText}>{p.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  rowNarrow: { alignItems: 'flex-start' },
  navRow: {},
  clock: { flexDirection: 'row', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' },
  time: { fontSize: 40, fontWeight: '300', color: colors.text },
  timeNarrow: { fontSize: 28 },
  date: { fontSize: 18, color: colors.textMuted },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flexShrink: 1 },
  controlsNarrow: { width: '100%' },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 3 },
  segmentItem: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: radius.sm },
  segmentActive: { backgroundColor: colors.surface },
  segmentText: { fontSize: 15, color: colors.textMuted, fontWeight: '600' },
  segmentTextActive: { color: colors.text },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  navButton: {
    minWidth: 44,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: { fontSize: 16, fontWeight: '600', color: colors.text },
  title: { fontSize: 20, fontWeight: '600', color: colors.text, marginLeft: 8, flexShrink: 1 },
  members: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: { borderWidth: 2, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 14 },
  chipText: { fontSize: 14, fontWeight: '700' },
});
