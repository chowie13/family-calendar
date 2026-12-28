// Who is using this device, their settings, and the actions screens call.
// On a Mobile device it's always the device's owner. On a Stationary device nobody is
// identified until a parent enters their PIN; it locks again after 5 minutes (Claude's choice).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { checkPin } from '../core/crypto/keys';
import { pinRecordId } from '../core/hub';
import { C, type PinFields, type Role } from '../core/model';
import type { CalendarEvent, CalendarSettings, Person } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { personRole, type Session } from './session';

const UNLOCK_MS = 5 * 60 * 1000;

export interface AddTarget {
  day: Date;
  /** Minutes from midnight, when an empty time was pressed. */
  minutes?: number;
  memberIds?: string[];
  showDay?: boolean;
}

export interface AppState {
  session: Session;
  /** The person acting now, or null (someone at a Stationary device without a PIN). */
  actor: string | null;
  role: Role | null;
  settings: CalendarSettings;
  /** Stationary devices: the parent who entered their PIN. */
  unlockedParent: string | null;
  unlock(pin: string): boolean;
  lock(): void;
  /** Opens an item's details. */
  openItem(event: CalendarEvent): void;
  /** Adds on a day. `showDay` lists what's already there (from the month view, where it doesn't all fit). */
  openAdd(target: AddTarget): void;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside <AppProvider>');
  return v;
}

export function usePeople(session: Session): Person[] {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => session.store.subscribePeople(setPeople), [session]);
  return people;
}

/** The parent a PIN belongs to, if any. */
export function parentWithPin(session: Session, pin: string): string | null {
  for (const rec of session.db.queryRecords({ collection: C.pins })) {
    const f = rec.fields as unknown as PinFields;
    if (rec.id === pinRecordId(f.personId) && personRole(session.db, f.personId) === 'parent' && checkPin(f, pin)) return f.personId;
  }
  return null;
}

export function AppProvider(p: { session: Session; openItem: AppState['openItem']; openAdd: AppState['openAdd']; children: ReactNode }) {
  const { session } = p;
  const [unlockedParent, setUnlocked] = useState<string | null>(null);
  const [unlockedAt, setUnlockedAt] = useState(0);
  const actor = session.mode === 'mobile' ? session.ownerId : unlockedParent;
  const [settings, setSettings] = useState<CalendarSettings>(DEFAULT_SETTINGS);
  useEffect(() => session.store.subscribeSettings(session.ownerId, setSettings), [session]);
  const people = usePeople(session);
  const role = people.find((x) => x.id === actor && !x.archived)?.role ?? null;

  useEffect(() => {
    if (!unlockedParent) return;
    const t = setTimeout(() => setUnlocked(null), Math.max(0, unlockedAt + UNLOCK_MS - Date.now()));
    return () => clearTimeout(t);
  }, [unlockedParent, unlockedAt]);

  const unlock = useCallback(
    (pin: string) => {
      const parent = parentWithPin(session, pin);
      if (!parent) return false;
      setUnlocked(parent);
      setUnlockedAt(Date.now());
      return true;
    },
    [session],
  );

  const value = useMemo<AppState>(
    () => ({
      session,
      actor,
      role,
      settings,
      unlockedParent,
      unlock,
      lock: () => setUnlocked(null),
      openItem: p.openItem,
      openAdd: p.openAdd,
    }),
    [session, actor, role, settings, unlockedParent, unlock, p.openItem, p.openAdd],
  );
  return <Ctx.Provider value={value}>{p.children}</Ctx.Provider>;
}
