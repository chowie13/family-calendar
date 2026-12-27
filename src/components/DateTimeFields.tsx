// Date and time pickers built from plain buttons, so they work the same on Android, iPhone and
// Windows. Tap the field to open a small calendar or a grid of times.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { addMonths, formatTime, isSameDay, monthGridDays, MONTH_NAMES, WEEKDAY_NAMES } from '../lib/dates';
import { colors, radius } from '../theme';

export function formatDateLong(d: Date): string {
  return `${WEEKDAY_NAMES[d.getDay()].slice(0, 3)}, ${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;
}

export function DateField(p: { value: Date; onChange: (d: Date) => void; weekStartsOn: number; label?: string }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(p.value);
  const days = monthGridDays(month, p.weekStartsOn);
  return (
    <View>
      <Pressable style={styles.field} onPress={() => (setMonth(p.value), setOpen(!open))} accessibilityRole="button" accessibilityLabel={p.label ?? 'Date'}>
        <Text style={styles.fieldText}>{formatDateLong(p.value)}</Text>
        <Text style={styles.chevron}>{open ? '▲' : '▼'}</Text>
      </Pressable>
      {open && (
        <View style={styles.panel}>
          <View style={styles.monthRow}>
            <Pressable style={styles.navBtn} onPress={() => setMonth(addMonths(month, -1))} accessibilityLabel="Previous month">
              <Text style={styles.navText}>‹</Text>
            </Pressable>
            <Text style={styles.monthTitle}>
              {MONTH_NAMES[month.getMonth()]} {month.getFullYear()}
            </Text>
            <Pressable style={styles.navBtn} onPress={() => setMonth(addMonths(month, 1))} accessibilityLabel="Next month">
              <Text style={styles.navText}>›</Text>
            </Pressable>
          </View>
          <View style={styles.grid}>
            {days.slice(0, 7).map((d) => (
              <Text key={`h${d.getDay()}`} style={styles.weekday}>
                {WEEKDAY_NAMES[d.getDay()].slice(0, 2)}
              </Text>
            ))}
            {days.map((d) => {
              const on = isSameDay(d, p.value);
              const out = d.getMonth() !== month.getMonth();
              return (
                <Pressable
                  key={d.toISOString()}
                  style={[styles.day, on && styles.dayOn]}
                  onPress={() => {
                    const next = new Date(d);
                    next.setHours(p.value.getHours(), p.value.getMinutes(), 0, 0);
                    p.onChange(next);
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={formatDateLong(d)}
                >
                  <Text style={[styles.dayText, out && styles.dayOut, on && styles.dayTextOn]}>{d.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export function TimeField(p: { value: Date; onChange: (d: Date) => void; clock24: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  const h = p.value.getHours();
  const set = (hour: number, minute: number) => {
    const next = new Date(p.value);
    next.setHours(hour, minute, 0, 0);
    p.onChange(next);
  };
  const hours = p.clock24 ? Array.from({ length: 24 }, (_, i) => i) : Array.from({ length: 12 }, (_, i) => i + 1);
  const isPm = h >= 12;
  return (
    <View>
      <Pressable style={styles.field} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel={p.label ?? 'Time'}>
        <Text style={styles.fieldText}>{formatTime(p.value, p.clock24)}</Text>
        <Text style={styles.chevron}>{open ? '▲' : '▼'}</Text>
      </Pressable>
      {open && (
        <View style={styles.panel}>
          {!p.clock24 && (
            <View style={styles.ampm}>
              {(['AM', 'PM'] as const).map((x) => {
                const on = (x === 'PM') === isPm;
                return (
                  <Pressable key={x} style={[styles.chip, on && styles.chipOn]} onPress={() => set((h % 12) + (x === 'PM' ? 12 : 0), p.value.getMinutes())}>
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{x}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          <Text style={styles.small}>Hour</Text>
          <View style={styles.timeGrid}>
            {hours.map((hh) => {
              const hour24 = p.clock24 ? hh : (hh % 12) + (isPm ? 12 : 0);
              const on = hour24 === h;
              return (
                <Pressable key={hh} style={[styles.chip, on && styles.chipOn]} onPress={() => set(hour24, p.value.getMinutes())}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{p.clock24 ? String(hh).padStart(2, '0') : hh}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.small}>Minutes</Text>
          <View style={styles.timeGrid}>
            {MINUTES.map((m) => {
              const on = p.value.getMinutes() === m;
              return (
                <Pressable key={m} style={[styles.chip, on && styles.chipOn]} onPress={() => (set(h, m), setOpen(false))}>
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>:{String(m).padStart(2, '0')}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldText: { fontSize: 16, color: colors.text },
  chevron: { fontSize: 11, color: colors.textMuted },
  panel: { marginTop: 6, padding: 10, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 6 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  navText: { fontSize: 22, color: colors.text },
  monthTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.textMuted, paddingVertical: 4 },
  day: { width: `${100 / 7}%`, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  dayOn: { backgroundColor: colors.accent },
  dayText: { fontSize: 15, color: colors.text },
  dayOut: { color: colors.textMuted, opacity: 0.6 },
  dayTextOn: { color: '#FFFFFF', fontWeight: '700' },
  ampm: { flexDirection: 'row', gap: 6 },
  small: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minWidth: 48, height: 36, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontSize: 15, color: colors.text },
  chipTextOn: { color: '#FFFFFF', fontWeight: '700' },
});
