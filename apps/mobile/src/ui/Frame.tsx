import type { IconName } from '@recreo/core';
import { plural, THEME } from '@recreo/core';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/app.tsx';
import { Icon, IconBtn, Scroller, T } from './kit.tsx';
import { footer } from './overlays.tsx';

/** Says where the data is right now, in the teacher's words. */
export function SyncButton() {
  const { db, syncer, demo, user } = useApp();
  useSyncExternalStore(
    fn => {
      const a = db.subscribe(fn),
        b = syncer?.subscribe(fn);
      return () => {
        a();
        b?.();
      };
    },
    () => `${db.pending}${db.saved}${db.saveFailed}${syncer?.status}${syncer?.rejected.size}`,
  );
  const n = plural(db.pending, 'cambio', 'cambios'),
    st = syncer?.status,
    account = () => router.navigate('/cuenta'),
    retry = () => syncer?.kick();
  const [icon, long, short, color, run]: [IconName, string, string, string, () => void] = demo
    ? ['cloudOff', 'Es un ejemplo: no se guarda', 'Ejemplo', THEME.ink2, account]
    : db.saveFailed || db.meta.storage === 'none'
      ? ['alert', 'Este teléfono no deja guardar', 'Sin guardar', THEME.red, account]
      : !user
        ? ['cloud', 'Guardado solo en este teléfono', 'En este teléfono', THEME.ink2, account]
        : st === 'auth'
          ? ['alert', 'Entrá de nuevo para sincronizar', 'Entrar', THEME.red, account]
          : st === 'offline'
            ? [
                'cloudOff',
                db.pending ? `Sin internet. ${n} a salvo acá` : 'Sin internet. Podés seguir',
                db.pending ? `${n} sin subir` : 'Sin internet',
                THEME.ink,
                retry,
              ]
            : st === 'error'
              ? ['alert', db.pending ? `No se pudo subir. ${n} a salvo acá` : 'El servidor no responde', 'Reintentar', THEME.red, retry]
              : syncer?.rejected.size
                ? [
                    'alert',
                    plural(syncer.rejected.size, 'dato no se pudo subir', 'datos no se pudieron subir'),
                    'Revisar',
                    THEME.red,
                    account,
                  ]
                : db.pending || !db.saved
                  ? ['cloud', 'Guardando…', 'Guardando…', THEME.ink2, retry]
                  : ['cloud', 'Todo guardado', 'Todo guardado', THEME.ink2, retry];
  // When all is well an icon is enough: words are for what needs attention
  const quiet = icon === 'cloud' && !demo && (short === 'Todo guardado' || !user);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={long}
      onPress={run}
      style={{
        minHeight: 44,
        minWidth: 44,
        justifyContent: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 6,
        flexShrink: 1,
      }}
    >
      <Icon name={icon} size={20} color={color} />
      {!quiet && (
        <T size={14} w="600" color={color} numberOfLines={1} style={{ flexShrink: 1 }}>
          {short}
        </T>
      )}
    </Pressable>
  );
}
export const Brand = () => (
  <T size={20} w="700" color={THEME.water}>
    Recreo
  </T>
);
/** The band on top of every screen: where you are, where the data is, undo. */
export function Bar({ back }: { back?: boolean }) {
  const insets = useSafeAreaInsets(),
    { undo } = useApp();
  return (
    <View
      style={{
        paddingTop: insets.top + 4,
        paddingBottom: 2,
        paddingLeft: back ? 6 : 16,
        paddingRight: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        backgroundColor: THEME.sea,
      }}
    >
      {back ? (
        <IconBtn icon="left" label="Volver" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))} />
      ) : (
        <Brand />
      )}
      <View style={{ flex: 1, alignItems: 'flex-end' }}>
        <SyncButton />
      </View>
      <IconBtn icon="undo" label="Deshacer" onPress={undo} />
      <IconBtn icon="user" label="Tu cuenta" onPress={() => router.navigate('/cuenta')} />
    </View>
  );
}
interface ScreenProps {
  children: ReactNode;
  back?: boolean;
  /** Stays at the bottom while the page scrolls. */ foot?: ReactNode;
  scroller?: Ref<ScrollViewInstance>;
  style?: StyleProp<ViewStyle>;
}
export function Screen({ children, back = false, foot, scroller, style }: ScreenProps) {
  const insets = useSafeAreaInsets(),
    focused = useIsFocused(),
    [tall, setTall] = useState(0),
    height = foot && focused ? tall : 0;
  useEffect(() => {
    footer.height = height;
    return () => {
      footer.height = 0;
    };
  }, [height]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: THEME.sea }}>
      <Bar back={back} />
      <Scroller
        ref={scroller}
        style={{
          flex: 1,
        }}
        contentContainerStyle={[
          { padding: 16, paddingTop: 6, gap: 16, flexGrow: 1 },
          !foot && { paddingBottom: back ? insets.bottom + 24 : 24 },
          style,
        ]}
        keyboardDismissMode="on-drag"
      >
        {children}
      </Scroller>
      {foot && <View onLayout={e => setTall(e.nativeEvent.layout.height)}>{foot}</View>}
    </KeyboardAvoidingView>
  );
}
const TABS: [name: string, text: string, icon: IconName][] = [
  ['index', 'Hoy', 'today'],
  ['cursos', 'Cursos', 'book'],
  ['calendario', 'Agenda', 'calendar'],
  ['informes', 'Informes', 'report'],
];
export function TabBar({ at, onGo }: { at: string; onGo(name: string): void }) {
  const insets = useSafeAreaInsets(),
    { act } = useApp();
  const tab = ([name, text, icon]: (typeof TABS)[number]) => {
    const on = name === at,
      color = on ? THEME.water : THEME.ink2;
    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={text}
        onPress={() => onGo(name)}
        style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3 }}
      >
        {/* Android keeps square corners on a background that arrives later, so the pill is made again */}
        <View key={String(on)} style={[s.pill, on && { backgroundColor: THEME.waterSoft }]}>
          <Icon name={icon} color={color} />
        </View>
        <T size={13} w={on ? '700' : '500'} color={color} maxFontSizeMultiplier={1.2} style={{ lineHeight: 16 }}>
          {text}
        </T>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={[s.bar, { paddingBottom: insets.bottom + 6 }]}>
      {TABS.slice(0, 2).map(tab)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dictar o escribir una nota"
          onPress={() => act({ do: 'voice' })}
          style={({ pressed }) => [s.mic, pressed && { backgroundColor: '#104a3c' }]}
        >
          <Icon name="mic" size={26} color="#fff" />
        </Pressable>
      </View>
      {TABS.slice(2).map(tab)}
    </View>
  );
}
const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 8, backgroundColor: '#fff' },
  pill: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  mic: { width: 58, height: 58, borderRadius: 29, backgroundColor: THEME.water, alignItems: 'center', justifyContent: 'center' },
});
