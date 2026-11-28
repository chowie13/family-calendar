import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { createSampleStore } from './src/data/sampleStore';
import { StoreProvider } from './src/data/StoreContext';
import { CalendarScreen } from './src/screens/CalendarScreen';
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

export default function App() {
  const { width } = useWindowDimensions();
  useKeepScreenOn(width >= TABLET_MIN_WIDTH);
  // Sample data until Firebase is connected.
  const store = useMemo(() => createSampleStore(), []);

  return (
    <SafeAreaProvider>
      <StoreProvider store={store}>
        <SafeAreaView style={styles.root}>
          <CalendarScreen />
        </SafeAreaView>
      </StoreProvider>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
