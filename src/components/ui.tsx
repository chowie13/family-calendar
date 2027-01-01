// Small building blocks shared by the screens. Plain React Native, so they work the same on
// Android, iPhone and Windows (which runs the web build). No heavy libraries (2 GB wall tablet).
import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius } from '../theme';

export function Button(p: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'plain' | 'danger';
  disabled?: boolean;
  small?: boolean;
}) {
  const kind = p.kind ?? 'plain';
  return (
    <Pressable
      onPress={p.disabled ? undefined : p.onPress}
      accessibilityRole="button"
      aria-disabled={!!p.disabled}
      style={({ pressed }) => [
        styles.button,
        p.small && styles.buttonSmall,
        kind === 'primary' && styles.primary,
        kind === 'danger' && styles.danger,
        p.disabled && styles.disabled,
        pressed && !p.disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonText, kind !== 'plain' && styles.buttonTextOnColor, p.small && styles.buttonTextSmall]}>{p.label}</Text>
    </Pressable>
  );
}

export function Field(p: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{p.label}</Text>
      {p.children}
      {p.hint ? <Text style={styles.hint}>{p.hint}</Text> : null}
    </View>
  );
}

export function Input(p: TextInputProps) {
  return <TextInput placeholderTextColor={colors.textMuted} {...p} style={[styles.input, p.multiline && styles.inputMulti, p.style]} />;
}

export function Segmented<T extends string | number>(p: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={styles.segment}>
      {p.options.map((o) => {
        const on = o.value === p.value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => p.onChange(o.value)}
            style={[styles.segmentItem, on && styles.segmentOn]}
            accessibilityRole="button"
            aria-selected={on}
          >
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Color choice. Colors other people already have are shown crossed out and can't be picked. */
export function ColorSwatches(p: { palette: string[]; value: string; taken: string[]; onChange: (c: string) => void }) {
  const taken = new Set(p.taken.map((c) => c.toLowerCase()));
  return (
    <View style={styles.swatches}>
      {p.palette.map((c) => {
        const isTaken = taken.has(c.toLowerCase()) && c.toLowerCase() !== p.value.toLowerCase();
        const on = c.toLowerCase() === p.value.toLowerCase();
        return (
          <Pressable
            key={c}
            onPress={isTaken ? undefined : () => p.onChange(c)}
            accessibilityRole="button"
            accessibilityLabel={isTaken ? `${c}, taken` : c}
            aria-selected={on} aria-disabled={isTaken}
            style={[styles.swatch, { backgroundColor: c }, on && styles.swatchOn, isTaken && styles.swatchTaken]}
          >
            {isTaken ? <Text style={styles.swatchMark}>×</Text> : on ? <Text style={styles.swatchMark}>✓</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A person's round icon: their initial on their color (photos come later). */
export function Avatar(p: { name: string; color: string; size?: number }) {
  const size = p.size ?? 36;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: p.color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: size * 0.45 }}>{p.name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

/** The dimmed area behind panels: keeps them clear of the status bar, the navigation bar and the keyboard. */
function Backdrop(p: { children: ReactNode }) {
  const i = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <View style={[styles.backdrop, { paddingTop: 12 + i.top, paddingBottom: 12 + i.bottom, paddingLeft: 12 + i.left, paddingRight: 12 + i.right }]}>
        {p.children}
      </View>
    </KeyboardAvoidingView>
  );
}

/** A full-height panel over the current screen, with a title bar. */
export function Sheet(p: { visible: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; /** Replaces the title bar. */ header?: ReactNode }) {
  return (
    <Modal visible={p.visible} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={p.onClose}>
      <Backdrop>
        <View style={[styles.sheet, p.wide && styles.sheetWide]}>
          {p.header ?? (
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {p.title}
            </Text>
            <Button label="Close" onPress={p.onClose} small />
          </View>
          )}
          <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
            {p.children}
          </ScrollView>
          {p.footer ? <View style={styles.sheetFooter}>{p.footer}</View> : null}
        </View>
      </Backdrop>
    </Modal>
  );
}

export interface Choice<T> {
  value: T;
  label: string;
  detail?: string;
  kind?: 'primary' | 'plain' | 'danger';
}

/** A question with a few answers (used instead of the system alert, which doesn't work on Windows). */
export function ChoiceDialog<T>(p: { visible: boolean; title: string; message?: string; choices: Choice<T>[]; onChoose: (v: T) => void; onCancel: () => void }) {
  return (
    <Modal visible={p.visible} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={p.onCancel}>
      <Backdrop>
        <View style={styles.dialog}>
          <Text style={styles.dialogTitle}>{p.title}</Text>
          {p.message ? <Text style={styles.dialogMessage}>{p.message}</Text> : null}
          <View style={styles.dialogChoices}>
            {p.choices.map((c) => (
              <View key={c.label}>
                <Button label={c.label} kind={c.kind} onPress={() => p.onChoose(c.value)} />
                {c.detail ? <Text style={styles.hint}>{c.detail}</Text> : null}
              </View>
            ))}
            <Button label="Cancel" onPress={p.onCancel} />
          </View>
        </View>
      </Backdrop>
    </Modal>
  );
}

export function ErrorText(p: { text: string | null }) {
  return p.text ? <Text style={styles.error}>{p.text}</Text> : null;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { minHeight: 36, paddingHorizontal: 12 },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  danger: { backgroundColor: '#B5443B', borderColor: '#B5443B' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  buttonText: { fontSize: 16, fontWeight: '600', color: colors.text },
  buttonTextSmall: { fontSize: 14 },
  buttonTextOnColor: { color: '#FFFFFF' },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  hint: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.text,
  },
  inputMulti: { minHeight: 80, paddingTop: 10, textAlignVertical: 'top' },
  segment: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 3, alignSelf: 'flex-start' },
  segmentItem: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.sm },
  segmentOn: { backgroundColor: colors.surface },
  segmentText: { fontSize: 15, color: colors.textMuted, fontWeight: '600' },
  segmentTextOn: { color: colors.text },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  swatchOn: { borderWidth: 3, borderColor: colors.text },
  swatchTaken: { opacity: 0.35 },
  swatchMark: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(30, 28, 25, 0.45)', alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '100%',
    flexShrink: 1,
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  sheetWide: { maxWidth: 720 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text, flexShrink: 1 },
  sheetBody: { padding: 16, gap: 16 },
  sheetFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
    padding: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: colors.background, borderRadius: radius.lg, padding: 20, gap: 10 },
  dialogTitle: { fontSize: 19, fontWeight: '700', color: colors.text },
  dialogMessage: { fontSize: 15, color: colors.text },
  dialogChoices: { gap: 10, marginTop: 6 },
  error: { color: '#B5443B', fontSize: 14, fontWeight: '600' },
});
