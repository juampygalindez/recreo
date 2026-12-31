import { needsSetup } from '@recreo/core';
import { router, Tabs } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { ActivityIndicator, Animated, View } from 'react-native';
import { useApp, useDb } from '../../src/lib/app.tsx';
import { Setup } from '../../src/pages/Setup.tsx';
import { TURN, useCalm } from '../../src/ui/motion.tsx';
import { Brand, TabBar } from '../../src/ui/Frame.tsx';
import { T } from '../../src/ui/kit.tsx';
import { THEME } from '../../src/ui/theme.ts';

const STAY = ({ current }: { current: { progress: Animated.Value } }) => ({
  sceneStyle: { opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [1, 1, 1] }) },
});
export default function TabsLayout() {
  const db = useDb(),
    { user, syncer } = useApp();
  const calm = useCalm();
  const synced = useSyncExternalStore(
    fn => syncer?.subscribe(fn) ?? (() => {}),
    () => !syncer || syncer.lastSync !== null || ['error', 'offline', 'auth'].includes(syncer.status),
  );
  if (needsSetup(db))
    return user && !synced ? (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: THEME.paper }}>
        <Brand />
        <T>Trayendo tus cursos…</T>
        <ActivityIndicator color={THEME.ink} />
      </View>
    ) : (
      <Setup />
    );
  return (
    <Tabs
      // The native container stacks the sections in order: the sheet of an earlier one would fall behind the page that is left
      detachInactiveScreens={false}
      screenOptions={{
        headerShown: false,
        // The page that is left stays below until the sheet of the new one has covered it
        ...(calm ? {} : { transitionSpec: { animation: 'timing', config: TURN }, sceneStyleInterpolator: STAY }),
        sceneStyle: { backgroundColor: 'transparent' },
      }}
      tabBar={({ state }) => (
        <TabBar at={state.routes[state.index]!.name} onGo={name => router.navigate(name === 'index' ? '/' : `/${name}`)} />
      )}
    >
      {['index', 'cursos', 'estadisticas', 'informes'].map(name => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}
