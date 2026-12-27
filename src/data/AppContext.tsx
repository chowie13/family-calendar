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
  openEditor(target: { event?: CalendarEvent; day?: Date }): void;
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

export function AppProvider(p: { session: Session; openEditor: AppState['openEditor']; children: ReactNode }) {
  const { session } = p;
  const [unlockedParent, setUnlocked] = useState<string | null>(null);
  const [unlockedAt, setUnlockedAt] = useState(0);
  const actor = session.mode === 'mobile' ? session.ownerId : unlockedParent;
  const [settings, setSettings] = useState<CalendarSettings>(DEFAULT_SETTINGS);
  useEffect(() => session.store.subscribeSettings(session.ownerId, setSettings), [session]);

  useEffect(() => {
    if (!unlockedParent) return;
    const t = setTimeout(() => setUnlocked(null), Math.max(0, unlockedAt + UNLOCK_MS - Date.now()));
    return () => clearTimeout(t);
  }, [unlockedParent, unlockedAt]);

  const unlock = useCallback(
    (pin: string) => {
      for (const rec of session.db.queryRecords({ collection: C.pins })) {
        const f = rec.fields as unknown as PinFields;
        if (rec.id === pinRecordId(f.personId) && personRole(session.db, f.personId) === 'parent' && checkPin(f, pin)) {
          setUnlocked(f.personId);
          setUnlockedAt(Date.now());
          return true;
        }
      }
      return false;
    },
    [session],
  );

  const value = useMemo<AppState>(
    () => ({
      session,
      actor,
      role: personRole(session.db, actor),
      settings,
      unlockedParent,
      unlock,
      lock: () => setUnlocked(null),
      openEditor: p.openEditor,
    }),
    [session, actor, settings, unlockedParent, unlock, p.openEditor],
  );
  return <Ctx.Provider value={value}>{p.children}</Ctx.Provider>;
}
