import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, type AppState } from './src/data/AppContext';
import { openApp, runFirstSetup, type Boot, type Session } from './src/data/session';
import { StoreProvider } from './src/data/StoreContext';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { EventEditor } from './src/screens/EventEditor';
import { PeopleScreen } from './src/screens/PeopleScreen';
import { PinUnlock, SettingsScreen } from './src/screens/SettingsScreen';
import { SetupScreen } from './src/screens/SetupScreen';
import { colors, TABLET_MIN_WIDTH } from './src/theme';

/** Keeps the wall tablet's screen on. Phones are left to sleep normally. */
function useKeepScreenOn(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    activateKeepAwakeAsync().catch(() => {
      // Not supported (e.g. an older browser): the screen just sleeps as usual.
    });
    return () => {
      deactivateKeepAwake().catch(() => {});
    };
  }, [enabled]);
}

type Panel = 'people' | 'settings' | 'pin' | null;
type EditorTarget = Parameters<AppState['openEditor']>[0] | null;

function Main({ session }: { session: Session }) {
  const [panel, setPanel] = useState<Panel>(null);
  const [editor, setEditor] = useState<EditorTarget>(null);
  const openEditor = useCallback((t: NonNullable<EditorTarget>) => setEditor(t), []);
  return (
    <AppProvider session={session} openEditor={openEditor}>
      <StoreProvider store={session.store}>
        <CalendarScreen onPeople={() => setPanel('people')} onSettings={() => setPanel('settings')} onPin={() => setPanel('pin')} />
        {panel === 'people' && <PeopleScreen onClose={() => setPanel(null)} />}
        {panel === 'settings' && <SettingsScreen onClose={() => setPanel(null)} />}
        {panel === 'pin' && <PinUnlock onClose={() => setPanel(null)} />}
        {editor && <EditorHost target={editor} onClose={() => setEditor(null)} />}
      </StoreProvider>
    </AppProvider>
  );
}

function EditorHost(p: { target: NonNullable<EditorTarget>; onClose: () => void }) {
  return <EventEditor event={p.target.event} day={p.target.day} onClose={p.onClose} />;
}

export default function App() {
  const { width } = useWindowDimensions();
  const [boot, setBoot] = useState<{ boot: Boot } | { error: string }>(() => {
    try {
      return { boot: openApp() };
    } catch (e) {
      return { error: String(e instanceof Error ? e.message : e) };
    }
  });
  const [session, setSession] = useState<Session | null>(() => ('boot' in boot ? boot.boot.session : null));
  useKeepScreenOn(width >= TABLET_MIN_WIDTH && session?.mode === 'stationary');

  let body;
  if ('error' in boot) {
    body = (
      <View style={styles.center}>
        <Text style={styles.error}>The app couldn't open its data: {boot.error}</Text>
      </View>
    );
  } else if (!session) {
    body = (
      <SetupScreen
        onDone={(input) => {
          try {
            setSession(runFirstSetup(boot.boot, input));
          } catch (e) {
            setBoot({ error: String(e instanceof Error ? e.message : e) });
          }
        }}
      />
    );
  } else {
    body = <Main session={session} />;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root}>{body}</SafeAreaView>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { fontSize: 16, color: '#B5443B' },
});
