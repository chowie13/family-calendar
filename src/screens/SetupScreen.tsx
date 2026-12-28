// First setup (docs/decisions/family-devices.md): on the sync device, create the family and the
// first parent (name, color, PIN). The device is set up as Mobile (yours) or Stationary (shared).
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, ColorSwatches, ErrorText, Field, Input, Segmented } from '../components/ui';
import { colors, memberPalette, radius } from '../theme';
import type { SetupInput } from '../data/session';
import { isValidBirthday, isValidPin } from '../lib/validate';

export function SetupScreen(p: { onDone: (input: SetupInput) => void }) {
  const [familyName, setFamilyName] = useState('');
  const [name, setName] = useState('');
  const [color, setColor] = useState(memberPalette[1]);
  const [birthday, setBirthday] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [mode, setMode] = useState<'mobile' | 'stationary'>(Platform.OS === 'web' ? 'stationary' : 'mobile');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!familyName.trim()) return setError('Enter a name for the family.');
    if (!name.trim()) return setError('Enter your name.');
    if (birthday.trim() && !isValidBirthday(birthday.trim())) return setError('Birthday must look like 1985-04-23, or leave it empty.');
    if (!isValidPin(pin)) return setError('The PIN must be 4 to 8 digits.');
    if (pin !== pin2) return setError("The two PINs don't match.");
    setError(null);
    p.onDone({
      familyName,
      name,
      color,
      birthday: birthday.trim() || null,
      pin,
      mode,
      deviceName: Platform.OS === 'web' ? 'Windows computer' : Platform.OS === 'ios' ? 'iPhone' : 'Android device',
      platform: Platform.OS === 'web' ? 'windows' : Platform.OS,
    });
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
    <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.title}>Set up your family</Text>
        <Text style={styles.lead}>
          This device becomes the family's sync device. You're the first parent; you can add everyone else afterwards.
        </Text>

        <Field label="Family name">
          <Input value={familyName} onChangeText={setFamilyName} placeholder="e.g. The Smiths" accessibilityLabel="Family name" />
        </Field>
        <Field label="Your name">
          <Input value={name} onChangeText={setName} placeholder="Your first name" accessibilityLabel="Your name" />
        </Field>
        <Field label="Your color" hint="Everyone has their own color. Only parents can change colors.">
          <ColorSwatches palette={memberPalette} value={color} taken={[]} onChange={setColor} />
        </Field>
        <Field label="Your birthday (optional)" hint="As year-month-day, e.g. 1985-04-23.">
          <Input value={birthday} onChangeText={setBirthday} placeholder="YYYY-MM-DD" accessibilityLabel="Birthday" />
        </Field>
        <Field label="Your parent PIN" hint="4 to 8 digits. Used for parent settings and approvals on shared devices.">
          <Input value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, ''))} secureTextEntry keyboardType="number-pad" maxLength={8} accessibilityLabel="PIN" />
          <Input value={pin2} onChangeText={(t) => setPin2(t.replace(/\D/g, ''))} secureTextEntry keyboardType="number-pad" maxLength={8} placeholder="Enter it again" accessibilityLabel="PIN again" />
        </Field>
        <Field
          label="This device is"
          hint={
            mode === 'mobile'
              ? 'Your own device: it shows family items and your private items.'
              : 'A shared family device, like a wall tablet: family items only. Parent actions need a PIN.'
          }
        >
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'mobile', label: 'Mine (Mobile)' },
              { value: 'stationary', label: 'Shared (Stationary)' },
            ]}
          />
        </Field>

        <ErrorText text={error} />
        <Button label="Create family" kind="primary" onPress={submit} />
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wrap: { padding: 16, alignItems: 'center' },
  card: { width: '100%', maxWidth: 560, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 20, gap: 16, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  lead: { fontSize: 15, color: colors.textMuted },
});
