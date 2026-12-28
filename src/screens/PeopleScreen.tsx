// The family's people (docs/decisions/family-devices.md): name, color, birthday, role.
// Parents add and change people, archive and restore them, and can delete an archived person
// for good after a clear warning. Photos come later.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { makePinVerifier } from '../core/crypto/keys';
import { pinRecordId } from '../core/hub';
import { Avatar, Button, ChoiceDialog, ColorSwatches, ErrorText, Field, Input, Segmented, Sheet } from '../components/ui';
import { parentWithPin, useApp, usePeople } from '../data/AppContext';
import { expoRandom } from '../platform/expo/random';
import { isValidBirthday, isValidPin } from '../lib/validate';
import { colors, memberPalette, radius } from '../theme';
import type { Person, Role } from '../types';
import { friendlyError } from './EventEditor';

export function PeopleScreen(p: { onClose: () => void }) {
  const { session, role } = useApp();
  const people = usePeople(session);
  const [editing, setEditing] = useState<Person | 'new' | null>(null);
  const [purging, setPurging] = useState<Person | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { actor } = useApp();
  const isParent = role === 'parent';
  const active = people.filter((x) => !x.archived);
  const archived = people.filter((x) => x.archived);

  const act = (fn: () => void) => {
    try {
      setError(null);
      fn();
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  return (
    <Sheet
      visible
      title="People"
      onClose={p.onClose}
      footer={isParent ? <Button label="Add person" kind="primary" onPress={() => setEditing('new')} /> : undefined}
    >
      {!isParent && <Text style={styles.note}>Only parents add or change people{session.mode === 'stationary' ? ': enter a parent PIN first' : ''}.</Text>}
      {active.map((person) => (
        <Pressable key={person.id} style={styles.row} onPress={() => setEditing(person)} accessibilityRole="button">
          <Avatar name={person.name} color={person.color} />
          <View style={styles.grow}>
            <Text style={styles.name}>
              {person.name}
              {person.id === session.ownerId ? ' (this device)' : ''}
            </Text>
            <Text style={styles.meta}>
              {person.role === 'parent' ? 'Parent' : 'Child'}
              {person.birthday ? ` · born ${person.birthday}` : ''}
            </Text>
          </View>
        </Pressable>
      ))}
      {isParent && archived.length > 0 && (
        <>
          <Text style={styles.section}>Archived</Text>
          {archived.map((person) => (
            <View key={person.id} style={styles.row}>
              <Avatar name={person.name} color={person.color} />
              <View style={styles.grow}>
                <Text style={styles.name}>{person.name}</Text>
                <Text style={styles.meta}>Hidden, with their history kept</Text>
              </View>
              <Button small label="Restore" onPress={() => act(() => session.actions.restorePerson(actor as string, person.id))} />
              <Button small kind="danger" label="Delete for good" onPress={() => setPurging(person)} />
            </View>
          ))}
        </>
      )}
      <ErrorText text={error} />

      {editing && <PersonEditor person={editing === 'new' ? null : editing} people={people} onClose={() => setEditing(null)} />}
      <ChoiceDialog
        visible={!!purging}
        title={`Delete ${purging?.name} for good?`}
        message="This can't be undone. Their profile, history and private items are erased. Shared events stay, without them."
        choices={[{ value: true, label: 'Delete for good', kind: 'danger' }]}
        onChoose={() => {
          const who = purging as Person;
          setPurging(null);
          act(() => session.actions.purgePerson(actor as string, who.id));
        }}
        onCancel={() => setPurging(null)}
      />
    </Sheet>
  );
}

function PersonEditor(p: { person: Person | null; people: Person[]; onClose: () => void }) {
  const { session, actor, role } = useApp();
  const isParent = role === 'parent';
  const editable = isParent;
  const others = p.people.filter((x) => x.id !== p.person?.id);
  const firstFree = memberPalette.find((c) => !others.some((o) => o.color.toLowerCase() === c.toLowerCase())) ?? memberPalette[0];
  const [name, setName] = useState(p.person?.name ?? '');
  const [color, setColor] = useState(p.person?.color ?? firstFree);
  const [birthday, setBirthday] = useState(p.person?.birthday ?? '');
  const [personRole, setRole] = useState<Role>(p.person?.role ?? 'child');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const hasPin = p.person ? !!session.db.getRecord(pinRecordId(p.person.id)) : false;
  const canSetPin = personRole === 'parent' && isParent && (!hasPin || p.person?.id === actor);

  const save = () => {
    if (!name.trim()) return setError('Enter a name.');
    if (birthday.trim() && !isValidBirthday(birthday.trim())) return setError('Birthday must look like 2016-04-02, or leave it empty.');
    if (pin && !isValidPin(pin)) return setError('The PIN must be 4 to 8 digits.');
    if (pin && canSetPin) {
      // Each parent's PIN has to be different, or the app couldn't tell who did what.
      const other = parentWithPin(session, pin);
      if (other && other !== p.person?.id) return setError('Pick a different PIN.');
    }
    try {
      const fields = { name: name.trim(), color, birthday: birthday.trim() || null, role: personRole };
      let id = p.person?.id;
      if (!p.person) id = session.actions.addPerson(actor as string, fields);
      else {
        const changes: Record<string, string | null> = {};
        for (const [k, v] of Object.entries(fields)) if ((p.person as unknown as Record<string, unknown>)[k] !== v) changes[k] = v;
        if (Object.keys(changes).length) session.actions.update(actor, p.person.id, changes);
      }
      if (pin && canSetPin && id) session.actions.setPin(actor as string, id, makePinVerifier(expoRandom, pin));
      p.onClose();
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  return (
    <Sheet
      visible
      title={p.person ? p.person.name : 'Add person'}
      onClose={p.onClose}
      footer={
        <>
          {p.person && editable ? <Button label="Archive" kind="danger" onPress={() => setConfirmArchive(true)} /> : null}
          <Button label={editable ? 'Cancel' : 'Close'} onPress={p.onClose} />
          {editable ? <Button label="Save" kind="primary" onPress={save} /> : null}
        </>
      }
    >
      <View pointerEvents={editable ? 'auto' : 'none'} style={styles.form}>
        <Field label="Name">
          <Input value={name} onChangeText={setName} accessibilityLabel="Name" autoFocus={!p.person} />
        </Field>
        <Field label="Color" hint="Crossed-out colors belong to someone else.">
          <ColorSwatches palette={memberPalette} value={color} taken={others.map((o) => o.color)} onChange={setColor} />
        </Field>
        <Field label="Birthday (optional)" hint="As year-month-day, e.g. 2016-04-02.">
          <Input value={birthday} onChangeText={setBirthday} placeholder="YYYY-MM-DD" accessibilityLabel="Birthday" />
        </Field>
        <Field label="Role" hint={personRole === 'parent' ? 'Parents can do everything.' : 'Children see the family’s things and their own, and change only what they added.'}>
          <Segmented
            value={personRole}
            onChange={setRole}
            options={[
              { value: 'child', label: 'Child' },
              { value: 'parent', label: 'Parent' },
            ]}
          />
        </Field>
        {canSetPin && (
          <Field label={hasPin ? 'Change PIN (optional)' : 'Parent PIN (optional)'} hint="4 to 8 digits, for shared devices. Let them type it in themselves.">
            <Input value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, ''))} secureTextEntry keyboardType="number-pad" maxLength={8} accessibilityLabel="PIN" />
          </Field>
        )}
      </View>
      <ErrorText text={error} />
      <ChoiceDialog
        visible={confirmArchive}
        title={`Archive ${p.person?.name}?`}
        message="They're hidden, with their history kept. Their private items stay hidden. You can restore them from People."
        choices={[{ value: true, label: 'Archive', kind: 'danger' }]}
        onChoose={() => {
          setConfirmArchive(false);
          try {
            session.actions.archivePerson(actor as string, (p.person as Person).id);
            p.onClose();
          } catch (e) {
            setError(friendlyError(e));
          }
        }}
        onCancel={() => setConfirmArchive(false)}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 120 },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted },
  section: { fontSize: 14, fontWeight: '700', color: colors.textMuted, marginTop: 8 },
  note: { fontSize: 14, color: colors.textMuted, backgroundColor: colors.surfaceMuted, padding: 10, borderRadius: radius.md },
});
