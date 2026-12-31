import type { IconName } from '@recreo/core';
import { plural } from '@recreo/core';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type ViewInstance,
  type ViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useApp } from '../lib/app.tsx';
import { Curl } from './curl.ts';
import { GUTTER, Icon, IconBtn, Ruled, Scroller, SIDE, STICKER, T } from './kit.tsx';
import { isCalm, leaf, Press, TURN, useGlide } from './motion.tsx';
import { footer } from './overlays.tsx';
import { THEME } from './theme.ts';

/** Where the red margin is, and the line everything starts from, on the cover and on the sheet. */
const EDGE = 25;
/** Room the floating bar takes at the bottom of a page. */
const BAR = 68,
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
    : db.meta.storage === 'locked'
      ? ['alert', 'No pudimos abrir tus datos. Ver cómo seguir', 'Ver tus datos', account]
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
    <Press accessibilityLabel={long} onPress={run} hitSlop={6} style={s.sync} down={{ backgroundColor: THEME.greenSoftDown }}>
      <Icon name={icon} size={17} color={THEME.green} />
      <T size={14} w="600" color={THEME.green} numberOfLines={1} style={{ flexShrink: 1 }}>
        {short}
      </T>
    </Press>
  );
}
export const Brand = ({ color = THEME.green }: { color?: string }) => (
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
/** The app opens still. From then on, going to a main page drops its sheet over the one that was there. */
let opened = false;
/** Every page is one of the diary: the cover says where you are, and its sheet holds what can be done. */
export function Screen({ children, back = false, title, late, tools, field, tabs, foot, scroller, leaf: on }: ScreenProps) {
  const insets = useSafeAreaInsets(),
    focused = useIsFocused(),
    [tall, setTall] = useState(0),
    [past, setPast] = useState(false),
    said = useGlide(!late || past ? 1 : 0, 180),
    eye = useRef<Eye>({ y: 0, h: 0 }),
    [seen, setSeen] = useState(focused),
    [falls, setFalls] = useState(() => opened && !back && !isCalm()),
    scrolled = (e: ScrollEvent) => {
      eye.current.y = e.nativeEvent.contentOffset.y;
      setPast(eye.current.y > 56);
    },
    // The main pages have the bar floating over their end
    under = back ? insets.bottom + 28 : insets.bottom + BAR + UNDER + 28,
    height = foot && focused ? tall : 0;
  if (seen !== focused) {
    setSeen(focused);
    setFalls(focused && !back && !isCalm());
  }
  useEffect(() => {
    if (!back) opened = true;
  }, [back]);
  useEffect(() => {
    footer.height = height;
    return () => {
      footer.height = 0;
    };
  }, [height]);
  return (
    <KeyboardAvoidingView behavior="padding" style={[{ flex: 1 }, !falls && { backgroundColor: THEME.paper }]}>
      {focused && <StatusBar style="light" />}
      <View style={[s.top, { paddingTop: insets.top + 4 }, back && { paddingLeft: 0 }]}>
        {back && (
          <IconBtn
            icon="left"
            label="Volver"
            color={THEME.paper}
            onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
          />
        )}
        <Animated.View
          style={[{ flex: 1, opacity: said }, back && { marginLeft: -8 }]}
          {...(late ? { importantForAccessibility: 'no-hide-descendants' as const } : {})}
        >
          <T w="600" color={THEME.paper} numberOfLines={1} maxFontSizeMultiplier={1.15}>
            {title}
          </T>
        </Animated.View>
        <SyncButton />
        {tools || (back && <View style={{ width: 8 }} />)}
        {!back && <IconBtn icon="user" label="Tu cuenta" color={THEME.paper} onPress={() => router.navigate('/cuenta')} />}
      </View>
      <Scroller
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardDismissMode="on-drag"
        onLayout={e => {
          eye.current.h = e.nativeEvent.layout.height;
        }}
        onScroll={scrolled}
        onMomentumScrollEnd={scrolled}
        scrollEventThrottle={16}
      >
        {(field || tabs) && (
          <View style={{ backgroundColor: THEME.green }}>
            {field && <View style={s.field}>{field}</View>}
            {tabs}
          </View>
        )}
        <Paper
          square={!!tabs}
          eye={eye}
          falls={falls}
          onRest={() => setFalls(false)}
          {...(on ? { leaf: on } : {})}
          {...(foot ? {} : { under })}
        >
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
    <T wide size={30} color={THEME.paper} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
      {children}
    </T>
    {!!sub && <T color={THEME.greenSoftDown}>{sub}</T>}
  </View>
);
const HOLES = 30,
  /** Room for the shadow of a leaf in the air. */
  AIR = 24;
/** The bound side of the sheet: its holes, the wire that goes through them and the red margin. */
const Binding = memo(function Binding({ h }: { h: number }) {
  let holes = '',
    wire = '';
  for (let y = 20; y < h - 6; y += HOLES) {
    holes += `M${12} ${y}a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0Z`;
    wire += `M-4 ${y - 5}C2 ${y - 10} 13 ${y - 8} 15.6 ${y}`;
  }
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 3 }]} pointerEvents="none">
      <Svg width={EDGE} height={h}>
        <Path d={holes} fill={THEME.ground2} />
        <Path d={wire} fill="none" stroke={THEME.ink2} strokeWidth={2.6} strokeLinecap="round" />
        <Path d={`M${EDGE - 1} 0V${h}`} stroke={THEME.redMid} strokeWidth={1.5} />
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
/** What the reader has in view: how far down the page, and how much of it. */
interface Eye {
  y: number;
  h: number;
}
interface Turn {
  /** The leaf that was there. None when the page comes from somewhere else. */
  old: { on: string; node: ReactNode } | null;
  way: number;
  v: Animated.Value;
  /** How far down the leaf that was there is being read, and how tall it is. */
  from: number;
  h: number;
}
/** The same of the leaf that comes, known once it is laid out. */
interface Place {
  turn: Turn;
  top: number;
  h: number;
  /** How much of it is in view. */
  seen: number;
}
/** A leaf that bends where the phone can do it. `drawn` keeps its picture while it turns stiff. */
const Side = ({
  way,
  onTurned,
  drawn = true,
  ...p
}: ComponentProps<typeof Animated.View> & { way: number; onTurned(): void; drawn?: boolean }) =>
  Curl ? (
    <Curl {...(p as ViewProps)} way={way} onTurned={onTurned} duration={TURN.duration} paper={THEME.paper} />
  ) : (
    <Animated.View collapsable={false} renderToHardwareTextureAndroid={drawn} {...p} />
  );
/** The sheet that was written last. */
let last: Turn['old'] = null;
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
  falls = false,
  onRest,
}: {
  children: ReactNode;
  square?: boolean;
  /** Free room at the end. */
  under?: number;
  leaf?: Leaf;
  eye?: RefObject<Eye>;
  /** The sheet drops over another page, seen through what it has not covered yet. */
  falls?: boolean;
  onRest?: () => void;
}) {
  const { width, height } = useWindowDimensions(),
    /** Where the sheet starts in what scrolls. */
    y0 = useRef(0),
    sheet = useRef<ViewInstance>(null),
    [h, set] = useState(0),
    [place, setPlace] = useState<Place | null>(null),
    [here, setHere] = useState({ on, node: children }),
    begin = (old: Turn['old'], to: number): Turn | null =>
      to && !isCalm() ? { old, way: to, v: new Animated.Value(0), from: Math.max(0, (eye?.current.y ?? 0) - y0.current), h } : null,
    [turn, setTurn] = useState(() => {
      if (falls) return begin(null, -1);
      // Some parts of a course are drawn by another component: what it had written is still at hand
      return last && last.on !== on && last.on.split('/')[0] === on.split('/')[0] ? begin(last, way) : null;
    }),
    [fell, setFell] = useState(falls);
  if (fell !== falls) {
    setFell(falls);
    setTurn(falls ? begin(null, -1) : null);
  }
  if (here.on !== on) {
    setHere({ on, node: children });
    setTurn(begin(here, way));
  } else if (here.node !== children) setHere({ on, node: children });
  useEffect(() => {
    last = here;
  }, [here]);
  const rest = useRef(onRest);
  rest.current = onRest;
  // Before it is painted: a shorter leaf leaves the reader higher up
  useLayoutEffect(() => {
    if (!turn) return;
    const tall = sheet.current!.getBoundingClientRect().height,
      seen = eye?.current.h || height;
    setPlace({
      turn,
      top: Math.max(0, Math.min(turn.from, tall - seen)),
      h: tall,
      // The rest of the cover may be over it
      seen: seen - Math.max(0, y0.current - (eye?.current.y ?? 0)),
    });
  }, [turn]);
  const at = place && place.turn === turn ? place : null;
  const done = () => {
    setTurn(null);
    rest.current?.();
  };
  useEffect(() => {
    if (!at || Curl) return;
    const a = Animated.timing(at.turn.v, { toValue: 1, ...TURN, useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) done();
    });
    return () => a.stop();
  }, [at]);
  const side = Curl ? 0 : width + AIR,
    /**
     * While it turns, a leaf is only the part in view. One that cannot bend is held in a box twice as wide, with the wire
     * down its middle: Android looks at what turns from its centre: this puts the eye over the wire, and keeps the picture of the leaf small.
     */
    box = (moves: boolean) =>
      at && [
        s.box,
        { top: at.top, height: at.seen, left: -side, width: Curl ? width : side * 2, zIndex: moves ? 2 : 0 },
        moves && !Curl && { transform: leaf(at.turn.v, at.turn.way > 0) },
      ],
    inBox = (from: number, tall: number) => at && { position: 'absolute' as const, left: side, width, top: -from, minHeight: tall },
    lifts = !!turn && turn.way > 0,
    lifted = !Curl && { boxShadow: '0 0 20px rgba(28, 36, 32, 0.3)' },
    page = [s.page, { paddingBottom: under }, square && { borderTopRightRadius: 0 }];
  return (
    <View
      style={[{ flexGrow: 1 }, !falls && { backgroundColor: THEME.green }]}
      onLayout={e => {
        y0.current = e.nativeEvent.layout.y;
      }}
    >
      <View
        ref={sheet}
        style={[s.paper, !falls && { backgroundColor: THEME.paper }, square && { borderTopRightRadius: 0 }, at && { height: at.h }]}
        onLayout={e => set(Math.round(e.nativeEvent.layout.height))}
      >
        {turn?.old && (
          <Side
            key={turn.old.on}
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            way={at && lifts ? 1 : 0}
            onTurned={done}
            style={at ? box(lifts) : s.old}
          >
            <View style={[page, inBox(turn.from, turn.h || at?.h || 0), lifts && lifted]}>
              <Ruled h={turn.h || at?.h || 0} left={EDGE} />
              {turn.old.node}
            </View>
          </Side>
        )}
        {/* The leaf that turns darkens the one below. Apart from both, so that neither is drawn again */}
        {turn && !Curl && (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                zIndex: 1,
                backgroundColor: THEME.ink,
                opacity: turn.v.interpolate({ inputRange: [0, 1], outputRange: lifts ? [0.22, 0] : [0, 0.22] }),
              },
            ]}
          />
        )}
        <Side key={on} way={at && !lifts ? -1 : 0} onTurned={done} drawn={!!turn} style={at ? box(!lifts) : { flexGrow: 1 }}>
          <View collapsable={false} style={[page, at && inBox(at.top, at.h), turn && !lifts && lifted]}>
            <Ruled h={h} left={EDGE} />
            {children}
          </View>
        </Side>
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
  ['cursos', 'Cursos', 'notebook'],
  ['estadisticas', 'Estadísticas', 'chart'],
  ['informes', 'Informes', 'report'],
];
/** The space around what is inside the bar. */
const PAD = 5;
/**
 * Floats over the page: one green piece, the colour of the cover, with the page in use on a white divider
 * and the microphone inside, at the end. The page fades into the paper under it.
 */
export function TabBar({ at, onGo }: { at: string; onGo(name: string): void }) {
  const insets = useSafeAreaInsets(),
    { act } = useApp(),
    [width, setWidth] = useState(0),
    i = Math.max(
      0,
      TABS.findIndex(t => t[0] === at),
    ),
    // Each one takes the room its word needs
    room = TABS.map(t => t[1].length + 5),
    unit = width / room.reduce((a, b) => a + b),
    x = useGlide(room.slice(0, i).reduce((a, b) => a + b, 0) * unit, 380),
    tall = insets.bottom + UNDER + BAR + 20;
  return (
    <View pointerEvents="box-none" style={[s.dock, { height: tall }]}>
      <View style={[StyleSheet.absoluteFill, { left: EDGE }]} pointerEvents="none">
        <Svg width="100%" height={tall}>
          <Defs>
            <LinearGradient id="under" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={THEME.paper} stopOpacity={0} />
              <Stop offset="0.5" stopColor={THEME.paper} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={tall} fill="url(#under)" />
        </Svg>
      </View>
      <View style={[s.bar, { marginBottom: insets.bottom + UNDER }]}>
        <View accessibilityRole="tablist" style={s.tabs} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && <Animated.View style={[s.pill, { width: room[i]! * unit, transform: [{ translateX: x }] }]} />}
          {TABS.map(([name, text, icon], k) => {
            const on = name === at,
              color = on ? THEME.green : THEME.paper;
            return (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={text}
                onPress={() => onGo(name)}
                style={({ pressed }) => [s.tab, { flex: room[k]! }, pressed && !on && { opacity: 0.6 }]}
              >
                <Icon name={icon} color={color} />
                <T narrow size={14} w={on ? '700' : '600'} color={color} numberOfLines={1} maxFontSizeMultiplier={1}>
                  {text}
                </T>
              </Pressable>
            );
          })}
        </View>
        <Press
          accessibilityLabel="Dictar o escribir una nota"
          onPress={() => act({ do: 'voice' })}
          give={0.9}
          style={s.mic}
          down={{ backgroundColor: THEME.green }}
        >
          <Icon name="mic" size={26} color={THEME.paper} />
        </Press>
      </View>
    </View>
  );
}
const FLOAT = '0 10px 28px rgba(28, 36, 32, 0.32), 0 2px 6px rgba(28, 36, 32, 0.10)';
const s = StyleSheet.create({
  top: {
    minHeight: 52,
    paddingLeft: GUTTER,
    paddingRight: SIDE - 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.green,
  },
  sync: {
    minHeight: 32,
    maxWidth: 170,
    paddingHorizontal: 12,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.greenSoft,
  },
  field: { paddingLeft: GUTTER, paddingRight: SIDE, paddingTop: 4, paddingBottom: 20, gap: 16 },
  paper: { flexGrow: 1, borderTopRightRadius: 20 },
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
  box: { position: 'absolute', overflow: 'hidden' },
  dividers: { flexDirection: 'row', marginLeft: GUTTER - 2, marginRight: SIDE - 2 },
  divider: { position: 'absolute', left: 0, top: 0, bottom: -1, paddingHorizontal: 1.5 },
  leaf: { flex: 1, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, justifyContent: 'flex-end', alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: 440,
    height: BAR,
    padding: PAD,
    ...STICKER,
    flexDirection: 'row',
    gap: PAD,
    borderRadius: 22,
    backgroundColor: THEME.green,
    boxShadow: FLOAT,
  },
  tabs: { flex: 1, flexDirection: 'row' },
  tab: { alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 16, backgroundColor: THEME.paper },
  mic: {
    width: BAR - 16,
    borderRadius: 16,
    backgroundColor: THEME.greenDown,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
