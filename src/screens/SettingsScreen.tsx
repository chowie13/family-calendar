// Personal settings (week start, clock) follow the primary account (Greg, 2026-12-27). On a
// Stationary device they're the family account's, changed by a parent with their PIN.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FAMILY_RECORD_ID, type FamilyFields } from '../core/model';
import { Button, ErrorText, Field, Input, Segmented, Sheet } from '../components/ui';
import { useApp } from '../data/AppContext';
import { colors, radius } from '../theme';
import { friendlyError } from './EventEditor';

export function SettingsScreen(p: { onClose: () => void }) {
  const { session, actor, role, settings } = useApp();
  const [error, setError] = useState<string | null>(null);
  const family = session.db.getRecord(FAMILY_RECORD_ID)?.fields as unknown as FamilyFields | undefined;
  const isFamilyAccount = session.mode === 'stationary';
  const canChange = isFamilyAccount ? role === 'parent' : !!actor;

  const [hidden, setHidden] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => (session.ownerId ? session.store.subscribeHidden(session.ownerId, setHidden) : undefined), [session]);

  const change = (values: Record<string, number | boolean>) => {
    try {
      setError(null);
      if (isFamilyAccount) session.actions.update(actor, FAMILY_RECORD_ID, values);
      else session.actions.setPersonalSettings(actor as string, values);
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  return (
    <Sheet visible title="Settings" onClose={p.onClose} footer={<Button label="Done" kind="primary" onPress={p.onClose} />}>
      <Text style={styles.note}>
        {isFamilyAccount
          ? `These are the family account's settings on this shared device.${canChange ? '' : ' Enter a parent PIN to change them.'}`
          : 'These are your personal settings. They follow you to your other devices.'}
      </Text>
      <View pointerEvents={canChange ? 'auto' : 'none'} style={[styles.form, !canChange && styles.dim]}>
        <Field label="Weeks start on">
          <Segmented
            value={settings.weekStartsOn}
            onChange={(v) => change({ weekStartsOn: v })}
            options={[
              { value: 0, label: 'Sunday' },
              { value: 1, label: 'Monday' },
            ]}
          />
        </Field>
        <Field label="Clock">
          <Segmented
            value={settings.clock24 ? 1 : 0}
            onChange={(v) => change({ clock24: v === 1 })}
            options={[
              { value: 0, label: '12-hour (3:30 PM)' },
              { value: 1, label: '24-hour (15:30)' },
            ]}
          />
        </Field>
      </View>
      <ErrorText text={error} />
      {hidden.length > 0 && (
        <>
          <Text style={styles.section}>Deleted just for me</Text>
          {hidden.map((h) => (
            <View key={h.id} style={styles.hiddenRow}>
              <Text style={[styles.info, styles.grow]}>{h.title}</Text>
              <Button small label="Show again" onPress={() => session.actions.unhide(session.ownerId as string, h.id)} />
            </View>
          ))}
        </>
      )}
      <Text style={styles.section}>This device</Text>
      <Text style={styles.info}>Family: {family?.name}</Text>
      <Text style={styles.info}>{session.mode === 'mobile' ? 'Mobile (your own device)' : 'Stationary (shared family device)'}</Text>
      <Text style={styles.info}>It's the family's sync device. Syncing with other devices isn't in this test build yet.</Text>
    </Sheet>
  );
}

/** Stationary devices: a parent enters their PIN to act as themselves for a few minutes. */
export function PinUnlock(p: { onClose: () => void }) {
  const { unlock } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const tryPin = () => {
    if (unlock(pin)) p.onClose();
    else {
      setError("That PIN doesn't match any parent.");
      setPin('');
    }
  };
  return (
    <Sheet visible title="Parent PIN" onClose={p.onClose} footer={<Button label="Unlock" kind="primary" onPress={tryPin} />}>
      <Text style={styles.note}>Parents can add and change anything. It locks again after 5 minutes.</Text>
      <PinInput value={pin} onChange={setPin} onSubmit={tryPin} />
      <ErrorText text={error} />
    </Sheet>
  );
}

function PinInput(p: { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  return (
    <Input
      value={p.value}
      onChangeText={(t) => p.onChange(t.replace(/\D/g, ''))}
      onSubmitEditing={p.onSubmit}
      secureTextEntry
      keyboardType="number-pad"
      maxLength={8}
      autoFocus
      accessibilityLabel="PIN"
    />
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  dim: { opacity: 0.55 },
  note: { fontSize: 14, color: colors.textMuted, backgroundColor: colors.surfaceMuted, padding: 10, borderRadius: radius.md },
  section: { fontSize: 14, fontWeight: '700', color: colors.textMuted, marginTop: 8 },
  hiddenRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  info: { fontSize: 15, color: colors.text },
});
