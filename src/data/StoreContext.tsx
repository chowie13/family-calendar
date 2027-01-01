import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CalendarEvent, Member } from '../types';
import type { CalendarStore } from './store';

const StoreContext = createContext<CalendarStore | null>(null);

export function StoreProvider({ store, children }: { store: CalendarStore; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

function useStore(): CalendarStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside <StoreProvider>');
  return store;
}

export function useMembers(): Member[] {
  const store = useStore();
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(() => store.subscribeMembers(setMembers), [store]);
  return members;
}

/** Events overlapping [from, to), kept up to date as the store changes. */
export function useEvents(from: Date, to: Date): CalendarEvent[] {
  const store = useStore();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const fromMs = from.getTime();
  const toMs = to.getTime();
  useEffect(
    () => store.subscribeEvents(new Date(fromMs), new Date(toMs), setEvents),
    [store, fromMs, toMs],
  );
  return events;
}

/** Tasks missed before today, for the All view. Only read while `on`. */
export function useOverdue(today: Date, on: boolean): CalendarEvent[] {
  const store = useStore();
  const [tasks, setTasks] = useState<CalendarEvent[]>([]);
  const todayMs = today.getTime();
  useEffect(() => (on ? store.subscribeOverdue(new Date(todayMs), setTasks) : undefined), [store, todayMs, on]);
  return on ? tasks : [];
}
