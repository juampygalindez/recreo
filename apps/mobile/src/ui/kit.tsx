import type { Color, IconName } from '@recreo/core';
import { ICONS } from '@recreo/core';
import DateTimePicker from '@react-native-community/datetimepicker';
import { createContext, memo, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type ScrollViewInstance,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type TextInputInstance,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { hhmm, isoDay, shortDate } from '@recreo/core';
import { useApp } from '../lib/app.tsx';
import { Press, useGlide } from './motion.tsx';
import { INKS, THEME } from './theme.ts';

/** Written by hand, and still easy to read at 14. */
export const FONT = 'Playpen Sans';
const nowhere = () => {};
/** How to close the sheet something is in. */
export const SheetClose = createContext(nowhere);
/** How dark the page gets behind what opens over it. */
export const SHADE = 0.72;
/** Buttons, fields and boxes share one corner. */
export const RADIUS = 14,
  TOUCH = 48,
  /** Every page starts at one line, past the red margin, and ends at another. */
  GUTTER = 40,
  SIDE = 20,
  /** From the red margin to that line. */
  INSET = 15,
  /** How far a white sticker goes beyond the text in it. */
  CARD = 12;
/** What is stuck on the page: cut with a white edge, and with the little shadow of a sticker. */
export const STICKER = {
  borderWidth: 3,
  borderColor: THEME.paper,
  boxShadow: '0 1px 2px rgba(28, 36, 32, 0.22), 0 3px 9px rgba(28, 36, 32, 0.13)',
} as const;
export type Weight = '400' | '600' | '700';
/** What is said beside, what is read, what heads a part, what heads a page, and the one figure that matters. */
export type Size = 14 | 16 | 20 | 30 | 56;
interface TProps extends TextProps {
  size?: Size;
  w?: Weight;
  color?: string;
  center?: boolean;
  /** Course names, page titles and figures: the heaviest pen, never for sentences. */
  wide?: boolean;
  /** Names under a face or on a key, where room is short: the letters closer. */
  narrow?: boolean;
}
/** All text goes through here: one family, and the phone's own text size is respected. */
export const T = ({ size = 16, w = '400', color = THEME.ink, center, wide, narrow, style, ...p }: TProps) => (
  <Text
    maxFontSizeMultiplier={1.5}
    {...p}
    style={[
      {
        fontFamily: FONT,
        fontSize: size,
        // Room for its long tails. The big one is only for figures and names of courses
        lineHeight: Math.round(size * (size === 56 ? 1.2 : 1.5)),
        fontWeight: wide ? '800' : narrow ? '600' : w,
        color,
      },
      narrow && { letterSpacing: -0.3 },
      center && { textAlign: 'center' },
      style,
    ]}
  />
);
export const H1 = (p: TProps) => <T size={30} wide accessibilityRole="header" {...p} />;
export const H2 = (p: TProps) => <T size={20} w="700" accessibilityRole="header" {...p} />;
export const Small = (p: TProps) => <T size={14} color={THEME.ink2} {...p} />;

export const Icon = ({ name, size = 22, color = THEME.ink }: { name: IconName; size?: number; color?: string }) => (
  <SvgXml
    width={size}
    height={size}
    accessible={false}
    xml={`<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`}
  />
);
export const Swatch = ({ color, size = 22 }: { color?: Color | undefined; size?: number }) => (
  <View style={{ width: size * 0.55, height: size * 0.55, borderRadius: size, backgroundColor: color ? INKS[color] : THEME.green }} />
);
/** The label of a course, with its dot. The same everywhere a course is listed. */
export const CourseTile = ({ name, color, size = 44 }: { name: string; color?: Color | undefined; size?: number }) => {
  const dot = size > 60 ? 12 : 8;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.min(RADIUS, size * 0.25),
        backgroundColor: THEME.greenSoft,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 2,
        ...STICKER,
        ...(size > 60 ? {} : { borderWidth: 2 }),
      }}
    >
      <T
        narrow
        center
        size={size > 60 ? 30 : 16}
        color={THEME.green}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        maxFontSizeMultiplier={1.1}
      >
        {name.replace(/(\d°?)\s+/, '$1\u00a0')}
      </T>
      {color && (
        <View
          style={{
            position: 'absolute',
            right: -dot / 2,
            top: -dot / 2,
            width: dot + 4,
            height: dot + 4,
            borderRadius: dot,
            borderWidth: 2,
            borderColor: THEME.paper,
            backgroundColor: INKS[color],
          }}
        />
      )}
    </View>
  );
};

/** The corner that came a little unstuck. Goes last inside something with `STICKER`. */
export const Peel = memo(function Peel() {
  return (
    <View style={{ position: 'absolute', right: -7, bottom: -7 }} pointerEvents="none">
      <Svg width={30} height={30}>
        <Path d="M26 6 30 3V30H3L6 26Z" fill={THEME.paper} />
        <Path
          d="M26 6 6 26C8 20 8.500 14 9.500 9.500 14 8.500 20 8 26 6Z"
          fill={THEME.paper}
          stroke={THEME.greenSoftDown}
          strokeWidth={1}
        />
        <Path d="M26 6 6 26" stroke={THEME.ink} strokeOpacity={0.16} strokeWidth={2} />
      </Svg>
    </View>
  );
});
/** The lines of the page, from the margin to the edge. */
export const Ruled = memo(function Ruled({ h, left = 0 }: { h: number; left?: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, { left, overflow: 'hidden' }]} pointerEvents="none">
      {Array.from({ length: Math.floor(h / RULE) }, (_, i) => (
        <View key={i} style={{ height: RULE, borderBottomWidth: 1, borderColor: THEME.greenSoft }} />
      ))}
    </View>
  );
});
const RULE = 32;

type Kind = 'plain' | 'pri' | 'danger' | 'danger-line' | 'soft';
const FACE: Record<Kind, [bg: string, fg: string, down: string]> = {
  plain: [THEME.greenSoft, THEME.green, THEME.greenSoftDown],
  pri: [THEME.green, THEME.paper, THEME.greenDown],
  danger: [THEME.red, THEME.paper, THEME.redDown],
  'danger-line': [THEME.redSoft, THEME.red, THEME.redSoftDown],
  soft: [THEME.ground2, THEME.ink, THEME.greenSoftDown],
};
interface BtnProps extends Omit<PressableProps, 'children' | 'style'> {
  text: string;
  kind?: Kind;
  icon?: IconName;
  busy?: boolean;
  big?: boolean;
  style?: StyleProp<ViewStyle>;
}
export function Btn({ text, kind = 'plain', icon, busy, big, disabled, style, ...p }: BtnProps) {
  const [bg, fg, down] = FACE[kind],
    off = !!(disabled || busy);
  return (
    <Press
      accessibilityLabel={text}
      accessibilityState={{ disabled: off, busy: !!busy }}
      disabled={off}
      {...p}
      down={{ backgroundColor: down }}
      style={[s.btn, { backgroundColor: bg, opacity: off ? 0.45 : 1 }, big && { minHeight: 58 }, style]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon && <Icon name={icon} size={20} color={fg} />}
      <T w="600" color={fg} style={{ flexShrink: 1 }} center>
        {text}
      </T>
    </Press>
  );
}
export const IconBtn = ({
  icon,
  label,
  color,
  ...p
}: Omit<PressableProps, 'children' | 'style'> & { icon: IconName; label: string; color?: string }) => (
  <Press accessibilityLabel={label} hitSlop={2} give={0.86} {...p} style={s.icon} down={{ backgroundColor: `${THEME.greenMid}40` }}>
    <Icon name={icon} {...(color ? { color } : {})} />
  </Press>
);
export const Link = ({ text, icon, ...p }: Omit<PressableProps, 'children' | 'style'> & { text: string; icon?: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={text} {...p} style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
    {icon && <Icon name={icon} size={18} color={THEME.green} />}
    <T w="600" color={THEME.green} style={{ flexShrink: 1 }}>
      {text}
    </T>
  </Pressable>
);
const MOOD = {
  plain: [THEME.ground2, THEME.ink2],
  good: [THEME.ground2, THEME.ink],
  warn: [THEME.greenSoft, THEME.green],
  bad: [THEME.redSoft, THEME.red],
} as const;
/** A short state in words: "Falta TP 2", "En riesgo". Not a control. */
export const Tag = ({ text, mood = 'plain', icon }: { text: string; mood?: keyof typeof MOOD; icon?: IconName }) => (
  <View style={[s.tag, { backgroundColor: MOOD[mood][0] }]}>
    {icon && <Icon name={icon} size={14} color={MOOD[mood][1]} />}
    <T size={14} w="600" color={MOOD[mood][1]} numberOfLines={1} style={{ flexShrink: 1 }}>
      {text}
    </T>
  </View>
);
/** A title and its lines, written on the ruled sheet. */
export const Block = ({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) => (
  <View style={{ gap: 8 }}>
    <Row style={{ justifyContent: 'space-between', minHeight: 32 }}>
      <H2 style={{ flexShrink: 1 }}>{title}</H2>
      {side}
    </Row>
    <View style={s.list}>{children}</View>
  </View>
);
/** One line of a `Block`, touchable as a whole. `top` draws the hairline that parts it from the one above. */
export const Line = ({ children, label, top, onPress }: { children: ReactNode; label: string; top?: boolean; onPress(): void }) => (
  <Press accessibilityLabel={label} onPress={onPress} give={0.985} style={s.line} down={{ backgroundColor: THEME.ground }}>
    {top && <View style={s.hair} />}
    {children}
    <Icon name="right" size={16} color={THEME.ink2} />
  </Press>
);
/** The last line of a list that shows only its first ones. */
export const More = ({ n, onPress }: { n: number; onPress(): void }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [s.line, { minHeight: 50, justifyContent: 'center' }, pressed && { backgroundColor: THEME.ground }]}
  >
    <View style={s.hair} />
    <T w="600" color={THEME.green}>
      Ver {n} más
    </T>
  </Pressable>
);
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.row, style]}>{children}</View>
);
/** Buttons side by side while they fit, then below each other. */
export const Tools = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.tools, style]}>{children}</View>
);
export const Warn = ({ children }: { children: ReactNode }) => (
  <View style={s.warn} accessibilityLiveRegion="polite">
    <Icon name="alert" color={THEME.green} />
    <T style={{ flex: 1 }}>{children}</T>
  </View>
);
export const Bad = ({ children }: { children: ReactNode }) => (
  <T color={THEME.red} w="600" accessibilityLiveRegion="assertive">
    {children}
  </T>
);
export const Section = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ gap: 10 }, style]}>{children}</View>
);

export function Segmented<K extends string | number>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: K;
  options: readonly (readonly [K, string])[];
  onPick(v: K): void;
}) {
  const [width, setWidth] = useState(0),
    each = (width - 8) / options.length,
    x = useGlide(
      Math.max(
        0,
        options.findIndex(o => o[0] === value),
      ) * each,
      240,
    );
  return (
    <View style={s.seg} accessibilityRole="tablist" accessibilityLabel={label} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && <Animated.View style={[s.segOn, { width: each, transform: [{ translateX: x }] }]} />}
      {options.map(([v, text]) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onPick(v)} style={s.segBtn}>
            <T
              w="600"
              center
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.25}
              color={on ? THEME.green : THEME.ink2}
            >
              {text}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
export interface ChipItem {
  id: string;
  text: string;
  color?: Color;
}
export function Chips({
  label,
  items,
  value,
  onPick,
  children,
}: {
  label: string;
  items: ChipItem[];
  value: string;
  onPick(id: string): void;
  children?: ReactNode;
}) {
  // It reaches the edge: the red margin on a page, the side in a sheet
  const inset = useContext(SheetClose) === nowhere ? INSET : SIDE,
    row = useRef<ScrollViewInstance>(null),
    places = useRef<Record<string, number>>({}),
    shown = useRef('');
  /** The chosen one is never out of sight, also when it was chosen by voice. One that was touched is in view already. */
  const reveal = (id: string) => {
    const x = places.current[id];
    if (x == null || shown.current === id) return;
    shown.current = id;
    row.current?.scrollTo({ x: Math.max(0, x - inset), animated: false });
  };
  useEffect(() => reveal(value), [value]);
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      keyboardShouldPersistTaps="handled"
      style={{ marginLeft: -inset, marginRight: -SIDE, marginVertical: -12, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingLeft: inset, paddingRight: SIDE, paddingVertical: 12 }}
    >
      {items.map(x => {
        const on = x.id === value;
        return (
          <Pressable
            key={x.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => {
              shown.current = x.id;
              onPick(x.id);
            }}
            onLayout={e => {
              places.current[x.id] = e.nativeEvent.layout.x;
              if (on) reveal(x.id);
            }}
            style={[s.chip, on && { backgroundColor: THEME.green }]}
          >
            {x.color && !on && <Swatch color={x.color} size={16} />}
            <T w={on ? '600' : '400'} color={on ? THEME.paper : THEME.ink}>
              {x.text}
            </T>
          </Pressable>
        );
      })}
      {children}
    </ScrollView>
  );
}
export const ChipBtn = ({ icon, label, onPress }: { icon: IconName; label: string; onPress(): void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.chip}>
    <Icon name={icon} size={20} />
  </Pressable>
);

// ---- fields ----
const reachers = new Set<() => void>();
/** A page that brings the field being typed into view when the keyboard takes half of the screen. */
export function Scroller({ ref, ...p }: ScrollViewProps & { ref?: Ref<ScrollViewInstance> | undefined }) {
  const own = useRef<ScrollViewInstance>(null);
  useImperativeHandle(ref, () => own.current!, []);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const look = () => {
      const page = own.current,
        inner = page?.getInnerViewRef(),
        field = TextInput.State.currentlyFocusedInput();
      if (!page || !inner || !field) return;
      // The measure fails when the field lives in another page: nothing to do then
      field.measureLayout(
        inner,
        (_x, y, _w, h) =>
          page.measureInWindow((_a, top, _b, tall) =>
            field.measureInWindow((_c, at) => {
              if (at < top + 8 || at + h > top + tall - 16)
                page.scrollTo({ y: Math.max(0, y - Math.max(12, (tall - h) / 3)), animated: true });
            }),
          ),
        () => {},
      );
    };
    const reach = () => {
        clearTimeout(t);
        t = setTimeout(look, 90);
      },
      k = Keyboard.addListener('keyboardDidShow', reach);
    reachers.add(reach);
    return () => {
      clearTimeout(t);
      k.remove();
      reachers.delete(reach);
    };
  }, []);
  return <ScrollView keyboardShouldPersistTaps="handled" {...p} ref={own} />;
}
export function Input({ style, ref, autoFocus, ...p }: TextInputProps & { ref?: Ref<TextInputInstance> }) {
  const [on, set] = useState(false),
    own = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => own.current!, []);
  // Android ignores autoFocus while a sheet is still coming up, and the keyboard stays closed
  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => own.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [autoFocus]);
  return (
    <TextInput
      ref={own}
      autoCorrect={false}
      maxFontSizeMultiplier={1.5}
      placeholderTextColor={THEME.ink2}
      selectionColor={THEME.green}
      {...p}
      onFocus={e => {
        set(true);
        p.onFocus?.(e);
        if (Keyboard.isVisible()) reachers.forEach(fn => fn());
      }}
      onBlur={e => {
        set(false);
        p.onBlur?.(e);
      }}
      style={[s.input, on && { borderColor: THEME.green, backgroundColor: THEME.paper }, style]}
    />
  );
}
interface FieldProps extends TextInputProps {
  label: string;
  hint?: string;
  ref?: Ref<TextInputInstance>;
}
export const Field = ({ label, hint, ...p }: FieldProps) => (
  <Labeled label={label}>
    <Input accessibilityLabel={label} {...p} />
    {!!hint && <Small>{hint}</Small>}
  </Labeled>
);
export const Labeled = ({ label, children }: { label: string; children: ReactNode }) => (
  <View style={{ gap: 5, flexGrow: 1, flexShrink: 1 }}>
    <T w="600" size={14} color={THEME.ink2}>
      {label}
    </T>
    {children}
  </View>
);
const Box = ({ label, text, onPress, small }: { label: string; text: string; onPress(): void; small?: boolean }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`${label}: ${text}`}
    onPress={onPress}
    style={({ pressed }) => [
      s.input,
      s.box,
      pressed && { backgroundColor: THEME.ground },
      small && { minHeight: 44, minWidth: 92, flexShrink: 0, paddingLeft: 12, paddingRight: 8, gap: 4 },
    ]}
  >
    <T numberOfLines={1} style={{ flexShrink: 1 }}>
      {text}
    </T>
    <Icon name="down" size={16} color={THEME.ink2} />
  </Pressable>
);
/** Shown over whatever is open, with rows big enough for a thumb. */
export function Select<K extends string | number>({
  label,
  value,
  options,
  onPick,
  small,
}: {
  label: string;
  value: K;
  options: readonly (readonly [K, string])[];
  onPick(v: K): void;
  small?: boolean;
}) {
  const [open, set] = useState(false),
    insets = useSafeAreaInsets();
  return (
    <>
      <Box label={label} text={options.find(o => o[0] === value)?.[1] ?? ''} onPress={() => set(true)} {...(small ? { small } : {})} />
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => set(false)}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <Pressable style={s.shade} onPress={() => set(false)} accessibilityLabel="Cerrar">
          <View style={[s.menu, { marginBottom: insets.bottom + 12 }]}>
            <T wide size={20} style={s.head}>
              {label}
            </T>
            <ScrollView>
              {options.map(([v, text]) => (
                <Pressable
                  key={v}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: v === value }}
                  onPress={() => {
                    set(false);
                    if (v !== value) onPick(v);
                  }}
                  style={({ pressed }) => [s.option, (pressed || v === value) && { backgroundColor: THEME.greenSoft }]}
                >
                  <T style={{ flex: 1 }} w={v === value ? '700' : '400'}>
                    {text}
                  </T>
                  {v === value && <Icon name="check" color={THEME.green} />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
function Moment({
  label,
  value,
  mode,
  text,
  onChange,
}: {
  label: string;
  value: Date;
  mode: 'date' | 'time';
  text: string;
  onChange(d: Date): void;
}) {
  const [open, set] = useState(false);
  return (
    <>
      <Box label={label} text={text} onPress={() => set(true)} small={mode === 'time'} />
      {open && (
        // The system's own calendar: the Material one closes the app unless the whole theme is Material
        <DateTimePicker
          value={value}
          mode={mode}
          is24Hour
          onValueChange={(_, d) => {
            set(false);
            if (d) onChange(d);
          }}
          onDismiss={() => set(false)}
        />
      )}
    </>
  );
}
export const DateField = ({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) => (
  <Labeled label={label}>
    <Moment
      label={label}
      mode="date"
      value={value ? new Date(`${value}T12:00:00`) : new Date()}
      text={value ? `${shortDate(value)} de ${value.slice(0, 4)}` : 'Elegir fecha'}
      onChange={d => onChange(isoDay(d))}
    />
  </Labeled>
);
export const TimeField = ({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) => (
  <View style={{ width: 92 }}>
    <Moment label={label} mode="time" value={new Date(`2026-01-01T${value}:00`)} text={value} onChange={d => onChange(hhmm(d))} />
  </View>
);

/** Title of a sheet, with the button that closes it. */
export function Title({ children, swatch }: { children: ReactNode; swatch?: Color }) {
  const close = useContext(SheetClose);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      {swatch && (
        <View style={{ marginTop: 14 }}>
          <Swatch color={swatch} />
        </View>
      )}
      <T size={20} wide accessibilityRole="header" style={{ flex: 1, marginTop: 7 }}>
        {children}
      </T>
      <View style={s.close}>
        <IconBtn icon="close" label="Cerrar" onPress={close} />
      </View>
    </View>
  );
}

export function Confirm({ title, text, button, onYes }: { title: string; text: string; button: string; onYes(): void }) {
  const { close } = useApp();
  return (
    <>
      <Title>{title}</Title>
      <T>{text}</T>
      <Tools>
        <Btn
          kind="danger"
          text={button}
          onPress={() => {
            close();
            onYes();
          }}
        />
        <Btn text="Cancelar" onPress={close} />
      </Tools>
    </>
  );
}
export const FirstStep = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <View style={s.first}>
    <H2>{title}</H2>
    <T color={THEME.ink2} style={{ marginBottom: 8 }}>
      {text}
    </T>
    {children}
  </View>
);

export const s = StyleSheet.create({
  btn: {
    ...STICKER,
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: RADIUS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  close: { borderRadius: 22, backgroundColor: THEME.ground2 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    minHeight: 24,
    paddingHorizontal: 9,
    borderRadius: 8,
    maxWidth: '100%',
  },
  warn: { flexDirection: 'row', gap: 10, backgroundColor: THEME.greenSoft, padding: 14, borderRadius: RADIUS, ...STICKER },
  /** A white sticker: its text starts on the line of the page, and the ruled lines stay out of it. */
  list: { marginHorizontal: -CARD, borderRadius: 16, overflow: 'hidden', backgroundColor: THEME.paper, boxShadow: STICKER.boxShadow },
  line: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: CARD,
    paddingVertical: 12,
  },
  /** The same room as a `line`, for what is not one. */
  inside: { paddingHorizontal: CARD, paddingVertical: 16, gap: 16 },
  hair: { position: 'absolute', left: 0, right: 0, top: 0, height: 1, backgroundColor: THEME.ground2 },
  seg: { ...STICKER, flexDirection: 'row', borderRadius: RADIUS, padding: 2, backgroundColor: THEME.ground2, flexGrow: 1, flexShrink: 1 },
  segBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8, flex: 1, borderRadius: 11 },
  segOn: { position: 'absolute', left: 2, top: 2, bottom: 2, borderRadius: 11, backgroundColor: THEME.paper },
  chip: {
    ...STICKER,
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 15,
    borderRadius: RADIUS,
    backgroundColor: THEME.greenSoft,
  },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: THEME.ink2,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: THEME.paper,
    fontFamily: FONT,
    fontSize: 16,
    color: THEME.ink,
  },
  box: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  shade: { flex: 1, backgroundColor: `${THEME.ink}b8`, justifyContent: 'flex-end', paddingHorizontal: 12, paddingTop: 80 },
  menu: { backgroundColor: THEME.paper, borderRadius: 20, padding: 8, paddingTop: 0, flexShrink: 1, overflow: 'hidden' },
  head: { marginHorizontal: -8, marginBottom: 8, paddingHorizontal: 24, paddingVertical: 14, backgroundColor: THEME.ground2 },
  option: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 10,
  },
  first: { gap: 8, alignItems: 'stretch' },
});
