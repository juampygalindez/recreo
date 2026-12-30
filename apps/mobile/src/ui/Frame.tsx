import type { IconName } from '@recreo/core';
import { plural } from '@recreo/core';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { memo, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useApp } from '../lib/app.tsx';
import { Icon, IconBtn, Scroller, T } from './kit.tsx';
import { go, Press, useGlide } from './motion.tsx';
import { footer } from './overlays.tsx';
import { TABLE, THEME, type Tone } from './theme.ts';

/** Where the red margin is. */
const EDGE = 25;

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
  const [icon, long, short, run]: [IconName, string, string, () => void] = demo
    ? ['cloudOff', 'Es un ejemplo: no se guarda', 'Ejemplo', account]
    : db.saveFailed || db.meta.storage === 'none'
      ? ['alert', 'Este teléfono no deja guardar', 'Sin guardar', account]
      : !user
        ? ['cloud', 'Guardado solo en este teléfono', 'En este teléfono', account]
        : st === 'auth'
          ? ['alert', 'Entrá de nuevo para sincronizar', 'Entrar', account]
          : st === 'offline'
            ? [
                'cloudOff',
                db.pending ? `Sin internet. ${n} a salvo acá` : 'Sin internet. Podés seguir',
                db.pending ? `${n} sin subir` : 'Sin internet',
                retry,
              ]
            : st === 'error'
              ? ['alert', db.pending ? `No se pudo subir. ${n} a salvo acá` : 'El servidor no responde', 'Reintentar', retry]
              : syncer?.rejected.size
                ? ['alert', plural(syncer.rejected.size, 'dato no se pudo subir', 'datos no se pudieron subir'), 'Revisar', account]
                : db.pending || !db.saved
                  ? ['cloud', 'Guardando…', 'Guardando…', retry]
                  : ['cloud', 'Todo guardado', 'Todo guardado', retry];
  // When all is well there is nothing to say: the account page tells where the data is
  if (icon === 'cloud' && !demo) return null;
  return (
    <Press accessibilityLabel={long} onPress={run} hitSlop={6} style={s.sync} down={{ backgroundColor: '#f8e3a6' }}>
      <Icon name={icon} size={17} color={THEME.amber} />
      <T size={14} w="600" color={THEME.amber} numberOfLines={1} style={{ flexShrink: 1 }}>
        {short}
      </T>
    </Press>
  );
}
export const Brand = ({ color = THEME.blue }: { color?: string }) => (
  <T size={20} wide color={color}>
    Recreo
  </T>
);
type ScrollEvent = { nativeEvent: { contentOffset: { y: number } } };
interface ScreenProps {
  children: ReactNode;
  back?: boolean;
  /** The ink of the cover: the diary's blue, or the course's own. */
  ink?: Tone;
  /** What the top bar says, small. */
  title?: string;
  /** The field already says the title large: the bar says it only once that is out of sight. */
  late?: boolean;
  /** Goes on the top bar, before the account. */
  tools?: ReactNode;
  /** The rest of the cover, under the bar. It scrolls with the page. */
  field?: ReactNode;
  /** `Dividers`, joined to the sheet below. */
  tabs?: ReactNode;
  /** Stays at the bottom while the page scrolls. */ foot?: ReactNode;
  scroller?: Ref<ScrollViewInstance>;
  style?: StyleProp<ViewStyle>;
}
/** Every page is one of the diary: the cover says where you are, and its sheet holds what can be done. */
export function Screen({ children, back = false, ink = TABLE, title, late, tools, field, tabs, foot, scroller, style }: ScreenProps) {
  const insets = useSafeAreaInsets(),
    focused = useIsFocused(),
    [tall, setTall] = useState(0),
    [past, setPast] = useState(false),
    said = useGlide(!late || past ? 1 : 0, 180),
    scrolled = (e: ScrollEvent) => setPast(e.nativeEvent.contentOffset.y > 56),
    height = foot && focused ? tall : 0;
  useEffect(() => {
    footer.height = height;
    return () => {
      footer.height = 0;
    };
  }, [height]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: THEME.paper }}>
      {focused && <StatusBar style={ink.on === '#ffffff' ? 'light' : 'dark'} />}
      <View style={[s.top, { paddingTop: insets.top + 4, backgroundColor: ink.field }, back && { paddingLeft: 6 }]}>
        {back && (
          <IconBtn icon="left" label="Volver" color={ink.on} onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))} />
        )}
        <Animated.View style={{ flex: 1, opacity: said }} {...(late ? { importantForAccessibility: 'no-hide-descendants' as const } : {})}>
          <T w="600" color={ink.on} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {title}
          </T>
        </Animated.View>
        <SyncButton />
        {tools}
        {!back && <IconBtn icon="user" label="Tu cuenta" color={ink.on} onPress={() => router.navigate('/cuenta')} />}
      </View>
      <Scroller
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardDismissMode="on-drag"
        {...(late ? { onScroll: scrolled, onMomentumScrollEnd: scrolled, scrollEventThrottle: 16 } : {})}
      >
        {(field || tabs) && (
          <View style={{ backgroundColor: ink.field }}>
            {field && <View style={s.field}>{field}</View>}
            {tabs}
          </View>
        )}
        <Paper over={ink.field} square={!!tabs} style={[!foot && { paddingBottom: back ? insets.bottom + 28 : 40 }, style]}>
          {children}
        </Paper>
      </Scroller>
      {foot && <View onLayout={e => setTall(e.nativeEvent.layout.height)}>{foot}</View>}
    </KeyboardAvoidingView>
  );
}
/** The title of a page, over its field. */
export const Big = ({ children, ink = TABLE, sub, size = 30 }: { children: string; ink?: Tone; sub?: string; size?: number }) => (
  <View style={{ gap: 3 }}>
    <T wide size={size} color={ink.on} accessibilityRole="header" maxFontSizeMultiplier={1.25}>
      {children}
    </T>
    {!!sub && <T color={ink.on2}>{sub}</T>}
  </View>
);
const HOLES = 30;
/** The bound side of the sheet: its holes, the wire that goes through them and the red margin. */
const Binding = memo(function Binding({ h }: { h: number }) {
  let holes = '',
    wire = '';
  for (let y = 20; y < h - 6; y += HOLES) {
    holes += `M${12} ${y}a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0Z`;
    wire += `M-4 ${y - 5}C2 ${y - 10} 13 ${y - 8} 15.6 ${y}`;
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={EDGE} height={h}>
        <Path d={holes} fill="#c3cbe0" />
        <Path d={wire} fill="none" stroke="#7d86a3" strokeWidth={2.6} strokeLinecap="round" />
        <Path d={`M${EDGE - 1} 0V${h}`} stroke={THEME.margin} strokeWidth={1.5} />
      </Svg>
    </View>
  );
});
/** Everything is written on a sheet like this one, over its cover. */
export function Paper({
  children,
  over,
  style,
  square,
}: {
  children: ReactNode;
  over: string;
  style?: StyleProp<ViewStyle>;
  square?: boolean;
}) {
  const [h, set] = useState(0);
  return (
    <View style={{ flexGrow: 1, backgroundColor: over }}>
      <View style={[s.paper, square && { borderTopRightRadius: 0 }, style]} onLayout={e => set(Math.round(e.nativeEvent.layout.height))}>
        {h > 0 && <Binding h={h} />}
        {children}
      </View>
    </View>
  );
}
export interface Divider {
  id: string;
  label: string;
  /** Its share of the row. */
  room?: number;
}
/** The dividers of the diary. The chosen one is of the same paper as the sheet below; the white travels to it. */
export function Dividers({
  items,
  value,
  ink,
  label,
  onPick,
  children,
}: {
  items: Divider[];
  value: string;
  ink: Tone;
  label: string;
  onPick(id: string): void;
  children(x: Divider, on: boolean): ReactNode;
}) {
  const [width, setWidth] = useState(0),
    total = items.reduce((n, x) => n + (x.room ?? 1), 0),
    i = Math.max(
      0,
      items.findIndex(x => x.id === value),
    ),
    x = useGlide((items.slice(0, i).reduce((n, y) => n + (y.room ?? 1), 0) / total) * width, 260),
    each = ((items[i]?.room ?? 1) / total) * width;
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={s.dividers} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Animated.View style={[s.divider, { width: each, transform: [{ translateX: x }] }]}>
          <View style={[s.leaf, { backgroundColor: THEME.paper }]} />
        </Animated.View>
      )}
      {items.map(y => {
        const on = y.id === value;
        return (
          <Pressable
            key={y.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={y.label}
            onPress={() => onPick(y.id)}
            style={({ pressed }) => [
              { flex: y.room ?? 1, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
              pressed && { opacity: 0.7 },
            ]}
          >
            {(!on || !width) && (
              <View style={[StyleSheet.absoluteFill, { paddingHorizontal: 1.5, paddingTop: on ? 0 : 5 }]}>
                <View style={[s.leaf, { backgroundColor: on ? THEME.paper : ink.on === '#ffffff' ? '#ffffff24' : '#171a2c17' }]} />
              </View>
            )}
            {children(y, on)}
          </Pressable>
        );
      })}
    </View>
  );
}
const TABS: [name: string, text: string, icon: IconName][] = [
  ['index', 'Agenda', 'today'],
  ['cursos', 'Cursos', 'book'],
  ['estadisticas', 'Estadísticas', 'chart'],
  ['informes', 'Informes', 'report'],
];
export function TabBar({ at, onGo }: { at: string; onGo(name: string): void }) {
  const insets = useSafeAreaInsets(),
    { act } = useApp(),
    [width, setWidth] = useState(0),
    i = Math.max(
      0,
      TABS.findIndex(t => t[0] === at),
    ),
    each = (width - 12) / 5,
    // The microphone sits in the third place
    x = useGlide(6 + (i > 1 ? i + 1 : i) * each + each / 2 - 28, 300);
  const tab = ([name, text, icon]: (typeof TABS)[number]) => (
    <Tab key={name} text={text} icon={icon} on={name === at} onPress={() => onGo(name)} />
  );
  return (
    <View
      accessibilityRole="tablist"
      style={[s.bar, { paddingBottom: insets.bottom + 6 }]}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 && <Animated.View style={[s.pill, { transform: [{ translateX: x }] }]} />}
      {TABS.slice(0, 2).map(tab)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <View style={s.ring}>
          <Press
            accessibilityLabel="Dictar o escribir una nota"
            onPress={() => act({ do: 'voice' })}
            give={0.9}
            style={s.mic}
            down={{ backgroundColor: THEME.redDown }}
          >
            <Icon name="mic" size={28} color="#fff" />
          </Press>
        </View>
      </View>
      {TABS.slice(2).map(tab)}
    </View>
  );
}
function Tab({ text, icon, on, onPress }: { text: string; icon: IconName; on: boolean; onPress(): void }) {
  const hop = useRef(new Animated.Value(1)).current,
    was = useRef(on),
    color = on ? THEME.blue : THEME.ink2;
  useEffect(() => {
    if (on && !was.current) {
      hop.setValue(0.7);
      go(hop, 1, 320).start();
    }
    was.current = on;
  }, [on, hop]);
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={text} onPress={onPress} style={s.tab}>
      <Animated.View style={{ height: 32, justifyContent: 'center', transform: [{ scale: hop }] }}>
        <Icon name={icon} color={color} />
      </Animated.View>
      <T
        size={12.5}
        w={on ? '700' : '500'}
        color={color}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        maxFontSizeMultiplier={1.15}
      >
        {text}
      </T>
    </Pressable>
  );
}
const s = StyleSheet.create({
  top: { minHeight: 52, paddingLeft: 20, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 4 },
  sync: {
    minHeight: 32,
    maxWidth: 170,
    paddingHorizontal: 10,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.warn,
  },
  field: { paddingHorizontal: 20, paddingBottom: 16, gap: 14 },
  paper: {
    flexGrow: 1,
    backgroundColor: THEME.paper,
    borderTopRightRadius: 18,
    paddingLeft: EDGE + 11,
    paddingRight: 16,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 22,
  },
  dividers: { flexDirection: 'row', paddingHorizontal: 0 },
  divider: { position: 'absolute', left: 0, top: 0, bottom: -1, paddingHorizontal: 1.5 },
  leaf: { flex: 1, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingTop: 8,
    backgroundColor: THEME.paper,
    borderTopWidth: 1,
    borderColor: THEME.rule,
  },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pill: { position: 'absolute', left: 0, top: 9, width: 56, height: 32, borderRadius: 12, backgroundColor: THEME.blueSoft },
  ring: { marginTop: -34, padding: 5, borderRadius: 29, backgroundColor: THEME.paper },
  mic: { width: 62, height: 62, borderRadius: 24, backgroundColor: THEME.red, alignItems: 'center', justifyContent: 'center' },
});
