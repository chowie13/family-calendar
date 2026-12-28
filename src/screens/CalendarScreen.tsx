import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { DayView } from '../components/DayView';
import { Header } from '../components/Header';
import { MonthView } from '../components/MonthView';
import { WeekView } from '../components/WeekView';
import { AllView } from '../components/AllView';
import { Button } from '../components/ui';
import { useApp } from '../data/AppContext';
import { useEvents, useMembers, useOverdue } from '../data/StoreContext';
import {
  addDays,
  addMonths,
  monthGridDays,
  MONTH_NAMES,
  startOfDay,
  WEEKDAY_NAMES,
  weekDays,
} from '../lib/dates';
import { isOverdue } from '../lib/calendarItems';
import { filterByMembers } from '../lib/events';
import { TABLET_MIN_WIDTH } from '../theme';
import type { CalendarView, MemberId } from '../types';

/** Months the All view loads at a time. */
const ALL_STEP = 3;

/** The current time, updated at the start of every minute. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

function rangeFor(view: Exclude<CalendarView, 'all'>, anchor: Date, weekStartsOn: number): [Date, Date] {
  if (view === 'day') return [startOfDay(anchor), addDays(startOfDay(anchor), 1)];
  const days = view === 'week' ? weekDays(anchor, weekStartsOn) : monthGridDays(anchor, weekStartsOn);
  return [days[0], addDays(days[days.length - 1], 1)];
}

function titleFor(view: CalendarView, anchor: Date, wide: boolean, weekStartsOn: number): string {
  if (view === 'all') return 'Everything';
  if (view === 'month') return `${MONTH_NAMES[anchor.getMonth()]} ${anchor.getFullYear()}`;
  if (view === 'day') {
    const weekday = WEEKDAY_NAMES[anchor.getDay()];
    const month = MONTH_NAMES[anchor.getMonth()];
    return `${weekday}, ${month} ${anchor.getDate()}`;
  }
  const [first, , , , , , last] = weekDays(anchor, weekStartsOn);
  const firstLabel = `${MONTH_NAMES[first.getMonth()].slice(0, 3)} ${first.getDate()}`;
  const lastLabel =
    first.getMonth() === last.getMonth()
      ? `${last.getDate()}`
      : `${MONTH_NAMES[last.getMonth()].slice(0, 3)} ${last.getDate()}`;
  return wide ? `${firstLabel} – ${lastLabel}, ${last.getFullYear()}` : `${firstLabel} – ${lastLabel}`;
}

export function CalendarScreen(p: { onPeople: () => void; onSettings: () => void; onPin: () => void }) {
  const app = useApp();
  const ws = app.settings.weekStartsOn;
  const { width } = useWindowDimensions();
  const wide = width >= TABLET_MIN_WIDTH;

  const now = useNow();
  const today = startOfDay(now);
  const [view, setView] = useState<CalendarView>(wide ? 'week' : 'day');
  const [anchor, setAnchor] = useState(today);
  const [selected, setSelected] = useState<ReadonlySet<MemberId>>(new Set());

  const members = useMembers();
  // The All view loads a few months at a time.
  const [allMonths, setAllMonths] = useState(ALL_STEP);
  const allUntil = addMonths(today, allMonths);
  const [from, to] = view === 'all' ? [today, addDays(allUntil, 1)] : rangeFor(view, anchor, ws);
  const allEvents = useEvents(from, to);
  // Checked against the clock every minute, so a screen left open shows a task turning overdue.
  const events = useMemo(
    () => filterByMembers(allEvents, selected).map((e) => (e.overdue === isOverdue(e, now) ? e : { ...e, overdue: !e.overdue })),
    [allEvents, selected, now],
  );

  const missed = useOverdue(today, view === 'all');
  const overdue = useMemo(() => filterByMembers(missed, selected), [missed, selected]);

  /** Pressing a date adds on it (Greg, 2026-12-27). It also becomes the day the Day view shows. */
  const addOn = (day: Date, more: { memberIds?: string[]; minutes?: number; showDay?: boolean } = {}) => {
    if (view !== 'month' || day.getMonth() === anchor.getMonth()) setAnchor(startOfDay(day));
    app.openAdd({ day, ...more });
  };

  // At midnight, a screen showing today moves to the new day (the wall is never touched overnight).
  const lastToday = useRef(today.getTime());
  useEffect(() => {
    const before = lastToday.current;
    if (before === today.getTime()) return;
    lastToday.current = today.getTime();
    setAnchor((a) => {
      const [first, end] = rangeFor(view === 'all' ? 'day' : view, a, ws);
      return first.getTime() <= before && before < end.getTime() ? today : a;
    });
  }, [today.getTime()]);

  const step = (dir: 1 | -1) =>
    setAnchor((a) => (view === 'month' ? addMonths(a, dir) : addDays(a, view === 'week' ? 7 * dir : dir)));

  const toggleMember = (id: MemberId) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <View style={styles.screen}>
      <Header
        now={now}
        title={titleFor(view, anchor, wide, ws)}
        clock24={app.settings.clock24}
        toolbar={
          <>
            <Button small label="People" onPress={p.onPeople} />
            <Button small label="Settings" onPress={p.onSettings} />
            {app.session.mode === 'stationary' &&
              (app.unlockedParent ? (
                <Button small label={`${peopleName(members, app.unlockedParent)} · Lock`} onPress={app.lock} />
              ) : (
                <Button small label="Parent PIN" onPress={p.onPin} />
              ))}
          </>
        }
        view={view}
        onViewChange={setView}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onToday={() => setAnchor(today)}
        members={members}
        selected={selected}
        onToggleMember={toggleMember}
        wide={wide}
      />
      {view === 'week' && <WeekView anchor={anchor} now={now} events={events} members={members} wide={wide} onAdd={addOn} />}
      {view === 'month' && (
        <MonthView
          anchor={anchor}
          today={today}
          events={events}
          members={members}
          wide={wide}
          onAdd={(d) => addOn(d, { showDay: true })}
        />
      )}
      {view === 'day' && <DayView day={startOfDay(anchor)} now={now} events={events} members={members} wide={wide} onAdd={addOn} />}
      {view === 'all' && (
        <AllView today={today} overdue={overdue} upcoming={events} members={members} until={allUntil} onMore={() => setAllMonths((m) => m + ALL_STEP)} />
      )}
    </View>
  );
}

function peopleName(members: { id: string; name: string }[], id: string): string {
  return members.find((m) => m.id === id)?.name ?? 'Parent';
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
