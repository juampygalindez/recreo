import type { IconName } from '@recreo/core';
import { interpret, plural, THEME } from '@recreo/core';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { KeyboardAvoidingView, Pressable, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/app.tsx';
import { Btn, Icon, IconBtn, Input, Scroller, Small, T, Title } from './kit.tsx';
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
    ? ['cloudOff', 'Es un ejemplo: no se guarda', 'Ejemplo', THEME.ink, account]
    : db.saveFailed || db.meta.storage === 'none'
      ? ['alert', 'Este teléfono no deja guardar', 'Sin guardar', THEME.red, account]
      : !user
        ? ['cloud', 'Guardado solo en este teléfono', 'En este teléfono', THEME.ink, account]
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
                  ? ['cloud', 'Guardando…', 'Guardando…', THEME.ink, retry]
                  : ['cloud', 'Todo guardado', 'Todo guardado', THEME.ink, retry];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={long}
      onPress={run}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, flexShrink: 1 }}
    >
      <Icon name={icon} size={20} color={color} />
      <T size={14.5} w="600" color={color} numberOfLines={1} style={{ flexShrink: 1 }}>
        {short}
      </T>
    </Pressable>
  );
}
export const Brand = () => (
  <T size={23} w="800" style={{ fontStyle: 'italic' }}>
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
  sea?: boolean;
  scroller?: Ref<ScrollViewInstance>;
  style?: StyleProp<ViewStyle>;
}
export function Screen({ children, back = false, foot, sea = false, scroller, style }: ScreenProps) {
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
          backgroundColor: sea ? THEME.sea : '#fff',
          borderTopLeftRadius: sea ? 0 : 16,
          borderTopRightRadius: sea ? 0 : 16,
        }}
        contentContainerStyle={[
          { padding: 16, paddingTop: sea ? 6 : 16, gap: 14, flexGrow: 1 },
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
/** "Benítez 8", "Sofía tarde": says what it understood before doing it. */
export function QuickSheet({ course }: { course: string | null }) {
  const { db, now, act, close, toast } = useApp(),
    [text, setText] = useState(''),
    r = interpret(db, text, course, now);
  const go = () => {
    if (!r?.ok) return;
    if (r.open) return act({ do: 'student', ...r.open });
    r.run?.();
    close();
    toast(`${r.done}: ${r.text.replace(/^(Poner|Marcar|Anotar en) /, '')}.`, true);
  };
  return (
    <>
      <Title>Anotar</Title>
      <Input
        autoFocus
        value={text}
        onChangeText={setText}
        onSubmitEditing={go}
        submitBehavior="submit"
        returnKeyType="done"
        accessibilityLabel="Anotar rápido"
        placeholder="Nombre y lo que pasó"
      />
      {r && (r.ok ? <Btn kind="pri" big text={r.text} onPress={go} /> : <T color={THEME.ink2}>{r.text}</T>)}
      <Small>
        Escribí el nombre y seguí: «8» pone nota, «tarde» o «faltó» va a la asistencia, cualquier otra cosa queda como observación.
      </Small>
    </>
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
    { show } = useApp();
  const tab = ([name, text, icon]: (typeof TABS)[number]) => {
    const on = name === at;
    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={text}
        onPress={() => onGo(name)}
        style={{
          flex: 1,
          minHeight: 54,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 8,
          backgroundColor: on ? THEME.sea : '#fff',
        }}
      >
        <Icon name={icon} color={on ? THEME.ink : THEME.ink2} />
        <T size={13} w="600" color={on ? THEME.ink : THEME.ink2} maxFontSizeMultiplier={1.2}>
          {text}
        </T>
      </Pressable>
    );
  };
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        paddingHorizontal: 6,
        paddingTop: 4,
        paddingBottom: insets.bottom + 4,
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderColor: THEME.line,
      }}
    >
      {TABS.slice(0, 2).map(tab)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Anotar rápido"
          onPress={() => show(<QuickSheet course={null} />)}
          style={({ pressed }) => ({
            width: 54,
            height: 50,
            borderRadius: 16,
            backgroundColor: THEME.ink,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Icon name="plus" size={26} color="#fff" />
        </Pressable>
      </View>
      {TABS.slice(2).map(tab)}
    </View>
  );
}
