import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { DayView } from '../components/DayView';
import { Header } from '../components/Header';
import { MonthView } from '../components/MonthView';
import { WeekView } from '../components/WeekView';
import { Button } from '../components/ui';
import { useApp } from '../data/AppContext';
import { useEvents, useMembers } from '../data/StoreContext';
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

function rangeFor(view: CalendarView, anchor: Date, weekStartsOn: number): [Date, Date] {
  if (view === 'day') return [startOfDay(anchor), addDays(startOfDay(anchor), 1)];
  const days = view === 'week' ? weekDays(anchor, weekStartsOn) : monthGridDays(anchor, weekStartsOn);
  return [days[0], addDays(days[days.length - 1], 1)];
}

function titleFor(view: CalendarView, anchor: Date, wide: boolean, weekStartsOn: number): string {
  if (view === 'month') return `${MONTH_NAMES[anchor.getMonth()]} ${anchor.getFullYear()}`;
  if (view === 'day') {
    const weekday = WEEKDAY_NAMES[anchor.getDay()];
    const month = MONTH_NAMES[anchor.getMonth()];
    return wide
      ? `${weekday}, ${month} ${anchor.getDate()}`
      : `${weekday.slice(0, 3)}, ${month.slice(0, 3)} ${anchor.getDate()}`;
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
  const [from, to] = rangeFor(view, anchor, ws);
  const allEvents = useEvents(from, to);
  // Checked against the clock every minute, so a screen left open shows a task turning overdue.
  const events = useMemo(
    () => filterByMembers(allEvents, selected).map((e) => (e.overdue === isOverdue(e, now) ? e : { ...e, overdue: !e.overdue })),
    [allEvents, selected, now],
  );

  // At midnight, a screen left on today moves to the new day (the wall is never touched overnight).
  const lastToday = useRef(today.getTime());
  useEffect(() => {
    const before = lastToday.current;
    if (before === today.getTime()) return;
    lastToday.current = today.getTime();
    setAnchor((a) => (startOfDay(a).getTime() === before ? today : a));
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
            <Button small kind="primary" label="+ Add" onPress={() => app.openEditor({ day: view === 'day' ? anchor : isSameWeekOrMonth(view, anchor, today, ws) ? today : anchor })} />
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
      {view === 'week' && <WeekView anchor={anchor} today={today} events={events} members={members} wide={wide} />}
      {view === 'month' && (
        <MonthView
          anchor={anchor}
          today={today}
          events={events}
          members={members}
          wide={wide}
          onSelectDay={(d) => {
            setAnchor(d);
            setView('day');
          }}
        />
      )}
      {view === 'day' && <DayView day={anchor} events={events} members={members} wide={wide} />}
    </View>
  );
}

/** "Add" from week or month view picks today if it's on screen, else the first day shown. */
function isSameWeekOrMonth(view: CalendarView, anchor: Date, today: Date, ws: number): boolean {
  const [from, to] = rangeFor(view, anchor, ws);
  return today >= from && today < to;
}

function peopleName(members: { id: string; name: string }[], id: string): string {
  return members.find((m) => m.id === id)?.name ?? 'Parent';
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
