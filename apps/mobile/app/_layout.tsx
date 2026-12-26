import { THEME } from '@recreo/core';
import * as Notifications from 'expo-notifications';
import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { LogBox, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../src/lib/provider.tsx';
import { boot } from '../src/lib/session.ts';
import { Btn, H1, T } from '../src/ui/kit.tsx';
import { warmUp } from '../src/ui/Stage.tsx';

// Harmless in development: three.js asks GL for options that Expo's GL does not have
LogBox.ignoreLogs([/EXGL: gl\.pixelStorei/]);
void SplashScreen.preventAutoHideAsync();
const ready = boot();
/** A broken screen never takes the data with it. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error(error);
    void SplashScreen.hideAsync();
  }, [error]);
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14, backgroundColor: THEME.sea }}>
      <H1>Esta pantalla falló</H1>
      <T>Tus datos están a salvo. Probá volver a abrirla.</T>
      <Btn kind="pri" big text="Volver a cargar" onPress={() => void retry()} />
    </View>
  );
}
export default function Layout() {
  const [on, set] = useState(false);
  useEffect(() => {
    void ready.then(() => {
      set(true);
      warmUp();
    });
  }, []);
  useEffect(() => {
    if (on) void SplashScreen.hideAsync();
  }, [on]);
  useEffect(() => {
    const s = Notifications.addNotificationResponseReceivedListener(() => router.navigate('/calendario'));
    return () => s.remove();
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {on && (
        <AppProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: THEME.sea } }} />
        </AppProvider>
      )}
    </SafeAreaProvider>
  );
}
