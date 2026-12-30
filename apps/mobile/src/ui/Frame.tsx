import type { IconName } from '@recreo/core';
import { plural } from '@recreo/core';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { memo, useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref, type RefObject } from 'react';
import { Animated, KeyboardAvoidingView, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useApp } from '../lib/app.tsx';
import { GUTTER, Icon, IconBtn, Scroller, SIDE, T } from './kit.tsx';
import { isCalm, leaf, Press, TURN, useGlide } from './motion.tsx';
import { footer } from './overlays.tsx';
import { THEME } from './theme.ts';

/** Where the red margin is, and the line everything starts from, on the cover and on the sheet. */
const EDGE = 25;
/** Room the floating bar takes at the bottom of a page. */
const BAR = 64,
  UNDER = 10;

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
    <Press accessibilityLabel={long} onPress={run} hitSlop={6} style={s.sync} down={{ backgroundColor: THEME.blueSoftDown }}>
      <Icon name={icon} size={17} color={THEME.blue} />
      <T size={14} w="600" color={THEME.blue} numberOfLines={1} style={{ flexShrink: 1 }}>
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
  /** What is on the sheet. When it changes, the page turns. */
  leaf?: Leaf;
}
/** Every page is one of the diary: the cover says where you are, and its sheet holds what can be done. */
export function Screen({ children, back = false, title, late, tools, field, tabs, foot, scroller, leaf: on }: ScreenProps) {
  const insets = useSafeAreaInsets(),
    focused = useIsFocused(),
    [tall, setTall] = useState(0),
    [past, setPast] = useState(false),
    said = useGlide(!late || past ? 1 : 0, 180),
    eye = useRef(0),
    scrolled = (e: ScrollEvent) => {
      eye.current = e.nativeEvent.contentOffset.y;
      setPast(eye.current > 56);
    },
    // The main pages have the bar floating over their end
    under = back ? insets.bottom + 28 : insets.bottom + BAR + UNDER + 28,
    height = foot && focused ? tall : 0;
  useEffect(() => {
    footer.height = height;
    return () => {
      footer.height = 0;
    };
  }, [height]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: THEME.paper }}>
      {focused && <StatusBar style="light" />}
      <View style={[s.top, { paddingTop: insets.top + 4 }, back && { paddingLeft: 0 }]}>
        {back && (
          <IconBtn icon="left" label="Volver" color="#fff" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))} />
        )}
        <Animated.View
          style={[{ flex: 1, opacity: said }, back && { marginLeft: -8 }]}
          {...(late ? { importantForAccessibility: 'no-hide-descendants' as const } : {})}
        >
          <T w="600" color="#fff" numberOfLines={1} maxFontSizeMultiplier={1.15}>
            {title}
          </T>
        </Animated.View>
        <SyncButton />
        {tools || (back && <View style={{ width: 8 }} />)}
        {!back && <IconBtn icon="user" label="Tu cuenta" color="#fff" onPress={() => router.navigate('/cuenta')} />}
      </View>
      <Scroller
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardDismissMode="on-drag"
        onScroll={scrolled}
        onMomentumScrollEnd={scrolled}
        scrollEventThrottle={16}
      >
        {(field || tabs) && (
          <View style={{ backgroundColor: THEME.blue }}>
            {field && <View style={s.field}>{field}</View>}
            {tabs}
          </View>
        )}
        <Paper square={!!tabs} eye={eye} shown={back || focused} {...(on ? { leaf: on } : {})} {...(foot ? {} : { under })}>
          {children}
        </Paper>
      </Scroller>
      {foot && (
        <View
          onLayout={e => setTall(e.nativeEvent.layout.height)}
          style={!back && { paddingBottom: under - 16, backgroundColor: THEME.paper }}
        >
          {foot}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
/** The title of a page, over its field. */
export const Big = ({ children, sub }: { children: string; sub?: string }) => (
  <View style={{ gap: 4 }}>
    <T wide size={30} color="#fff" accessibilityRole="header" maxFontSizeMultiplier={1.2}>
      {children}
    </T>
    {!!sub && <T color={THEME.onBlue}>{sub}</T>}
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
    <View style={[StyleSheet.absoluteFill, { zIndex: 2 }]} pointerEvents="none">
      <Svg width={EDGE} height={h}>
        <Path d={holes} fill="#c3cbe0" />
        <Path d={wire} fill="none" stroke="#7d86a3" strokeWidth={2.6} strokeLinecap="round" />
        <Path d={`M${EDGE - 1} 0V${h}`} stroke={THEME.margin} strokeWidth={1.5} />
      </Svg>
    </View>
  );
});
export interface Leaf {
  /** What is written on it. */
  on: string;
  /** From `useWay`. */
  way: number;
}
interface Turn {
  /** The leaf that was there. None when the page comes from somewhere else. */
  old: { on: string; node: ReactNode } | null;
  way: number;
  v: Animated.Value;
  /** The height the reader is looking at: a long leaf turns around it. */
  at: number;
}
/**
 * Everything is written on a sheet like this one, over its cover. When `leaf` changes, the sheet turns over the wire:
 * going on, the one that was there lifts and shows the next; going back, the earlier one falls over it.
 */
export function Paper({
  children,
  square,
  under = 24,
  leaf: { on, way } = { on: '', way: 0 },
  eye,
  shown = true,
}: {
  children: ReactNode;
  square?: boolean;
  /** Free room at the end. */
  under?: number;
  leaf?: Leaf;
  eye?: RefObject<number>;
  /** The sheet of a main page falls on the diary each time it is gone to: the cover stays. */
  shown?: boolean;
}) {
  const [h, set] = useState(0),
    [here, setHere] = useState({ on, node: children }),
    begin = (old: Turn['old'], to: number): Turn | null =>
      to && !isCalm() ? { old, way: to, v: new Animated.Value(0), at: (eye?.current ?? 0) + 260 } : null,
    // A page of another tree arrives by itself, over a blank one
    [turn, setTurn] = useState(() => begin(null, way && -1)),
    [seen, setSeen] = useState(shown);
  if (seen !== shown) {
    setSeen(shown);
    if (shown) setTurn(begin(null, -1));
  }
  if (here.on !== on) {
    setHere({ on, node: children });
    setTurn(begin(here, way));
  } else if (here.node !== children) setHere({ on, node: children });
  useEffect(() => {
    if (!turn) return;
    const a = Animated.timing(turn.v, { toValue: 1, ...TURN, useNativeDriver: true });
    a.start(({ finished }) => finished && setTurn(null));
    return () => a.stop();
  }, [turn]);
  const moving = turn && {
      zIndex: 1,
      transformOrigin: [0, turn.at, 0],
      transform: leaf(turn.v, turn.way > 0),
      boxShadow: '0 0 24px rgba(23, 26, 44, 0.28)',
    },
    still = turn && { zIndex: 0 },
    // The leaf darkens the one below while it is over it
    shade = turn && (
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: THEME.ink,
            opacity: turn.v.interpolate({ inputRange: [0, 1], outputRange: turn.way > 0 ? [0.22, 0] : [0, 0.22] }),
          },
        ]}
      />
    ),
    page = [s.page, { paddingBottom: under }];
  return (
    <View style={{ flexGrow: 1, backgroundColor: THEME.blue }}>
      <View style={[s.paper, square && { borderTopRightRadius: 0 }]} onLayout={e => set(Math.round(e.nativeEvent.layout.height))}>
        {turn?.old && (
          <Animated.View
            key={turn.old.on}
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            style={[page, s.old, turn.way > 0 ? moving : still]}
          >
            {turn.old.node}
            {turn.way < 0 && shade}
          </Animated.View>
        )}
        <Animated.View key={on} style={[page, turn && (turn.way > 0 ? still : moving)]}>
          {children}
          {turn && turn.way > 0 && shade}
        </Animated.View>
        {h > 0 && <Binding h={h} />}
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
  label,
  onPick,
  children,
}: {
  items: Divider[];
  value: string;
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
                <View style={[s.leaf, { backgroundColor: on ? THEME.paper : LEAF }]} />
              </View>
            )}
            {children(y, on)}
          </Pressable>
        );
      })}
    </View>
  );
}
/** A divider that is not the chosen one, over the cover. */
export const LEAF = '#ffffff24';
const TABS: [name: string, text: string, icon: IconName][] = [
  ['index', 'Agenda', 'today'],
  ['cursos', 'Cursos', 'book'],
  ['estadisticas', 'Estadísticas', 'chart'],
  ['informes', 'Informes', 'report'],
];
/** The space around what is inside the bar, and between one thing and the next. */
const PAD = 6;
/**
 * Floats over the page: one blue piece, the colour of the cover, with the page in use open as a white divider
 * that says its name. The others are only their drawing, so the four of them and the microphone fit in one hand.
 */
export function TabBar({ at, onGo }: { at: string; onGo(name: string): void }) {
  const insets = useSafeAreaInsets(),
    { act } = useApp(),
    [width, setWidth] = useState(0),
    i = Math.max(
      0,
      TABS.findIndex(t => t[0] === at),
    ),
    // What is left once the closed ones and the microphone have their square
    slot = BAR - PAD * 2,
    open = width - PAD * 2 - slot * TABS.length,
    x = useGlide(PAD + i * slot, 380);
  return (
    <View pointerEvents="box-none" style={[s.dock, { bottom: insets.bottom + UNDER }]}>
      <View style={s.bar} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <View accessibilityRole="tablist" style={StyleSheet.absoluteFill}>
            <Animated.View style={[s.pill, { width: open, transform: [{ translateX: x }] }]} />
            {TABS.map(([name, text, icon], k) => (
              <Tab
                key={name}
                text={text}
                icon={icon}
                on={k === i}
                x={PAD + k * slot + (k > i ? open - slot : 0)}
                width={k === i ? open : slot}
                onPress={() => onGo(name)}
              />
            ))}
          </View>
        )}
        <Press
          accessibilityLabel="Dictar o escribir una nota"
          onPress={() => act({ do: 'voice' })}
          give={0.9}
          style={[s.mic, { width: slot, height: slot }]}
          down={{ backgroundColor: THEME.blue }}
        >
          <Icon name="mic" size={26} color="#fff" />
        </Press>
      </View>
    </View>
  );
}
function Tab({
  text,
  icon,
  on,
  x,
  width,
  onPress,
}: {
  text: string;
  icon: IconName;
  on: boolean;
  x: number;
  width: number;
  onPress(): void;
}) {
  const at = useGlide(x, 380),
    name = useGlide(on ? 1 : 0, on ? 380 : 120);
  return (
    <Animated.View style={[s.tab, { width, transform: [{ translateX: at }] }]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={text}
        onPress={onPress}
        style={({ pressed }) => [s.touch, pressed && !on && { opacity: 0.6 }]}
      >
        <Icon name={icon} color={on ? THEME.blue : '#fff'} />
        {on && (
          <Animated.View style={{ flexShrink: 1, opacity: name }}>
            <T w="700" narrow color={THEME.blue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1}>
              {text}
            </T>
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}
const FLOAT = '0 10px 28px rgba(23, 33, 80, 0.32), 0 2px 6px rgba(23, 33, 80, 0.10)';
const s = StyleSheet.create({
  top: {
    minHeight: 52,
    paddingLeft: GUTTER,
    paddingRight: SIDE - 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.blue,
  },
  sync: {
    minHeight: 32,
    maxWidth: 170,
    paddingHorizontal: 12,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.blueSoft,
  },
  field: { paddingLeft: GUTTER, paddingRight: SIDE, paddingTop: 4, paddingBottom: 20, gap: 16 },
  paper: { flexGrow: 1, backgroundColor: THEME.paper, borderTopRightRadius: 20 },
  page: {
    flexGrow: 1,
    backgroundColor: THEME.paper,
    borderTopRightRadius: 20,
    paddingLeft: GUTTER,
    paddingRight: SIDE,
    paddingTop: 24,
    gap: 32,
  },
  old: { position: 'absolute', left: 0, right: 0, top: 0, minHeight: '100%' },
  dividers: { flexDirection: 'row', marginLeft: GUTTER - 2, marginRight: SIDE - 2 },
  divider: { position: 'absolute', left: 0, top: 0, bottom: -1, paddingHorizontal: 1.5 },
  leaf: { flex: 1, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  dock: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 420, height: BAR, borderRadius: 22, backgroundColor: THEME.blue, boxShadow: FLOAT },
  tab: { position: 'absolute', left: 0, top: PAD, bottom: PAD },
  touch: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
  pill: { position: 'absolute', left: 0, top: PAD, bottom: PAD, borderRadius: 16, backgroundColor: THEME.paper },
  mic: {
    position: 'absolute',
    right: PAD,
    top: PAD,
    borderRadius: 16,
    backgroundColor: THEME.blueDown,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
