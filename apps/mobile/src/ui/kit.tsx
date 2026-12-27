import type { Color, IconName } from '@recreo/core';
import { ICONS, PALETTE, THEME } from '@recreo/core';
import DateTimePicker from '@react-native-community/datetimepicker';
import { createContext, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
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
import { SvgXml } from 'react-native-svg';
import { hhmm, isoDay, shortDate } from '@recreo/core';
import { useApp } from '../lib/app.tsx';

const FONT = 'Asap';
/** Blocks and buttons share one corner; fields are a step tighter and chips are round. */
export const RADIUS = 14,
  TOUCH = 48;
export type Weight = '400' | '500' | '600' | '700' | '800';
interface TProps extends TextProps {
  size?: number;
  w?: Weight;
  color?: string;
  center?: boolean;
}
/** All text goes through here: one family, and the phone's own text size is respected. */
export const T = ({ size = 16, w = '400', color = THEME.ink, center, style, ...p }: TProps) => (
  <Text
    maxFontSizeMultiplier={1.5}
    {...p}
    style={[
      { fontFamily: FONT, fontSize: size, lineHeight: Math.round(size * 1.35), fontWeight: w, color },
      center && { textAlign: 'center' },
      style,
    ]}
  />
);
export const H1 = (p: TProps) => <T size={26} w="700" accessibilityRole="header" {...p} />;
export const H2 = (p: TProps) => <T size={19} w="700" accessibilityRole="header" {...p} />;
export const Small = (p: TProps) => <T size={14} color={THEME.ink2} {...p} />;

export const Icon = ({ name, size = 22, color = THEME.ink }: { name: IconName; size?: number; color?: string }) => (
  <SvgXml
    width={size}
    height={size}
    accessible={false}
    xml={`<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`}
  />
);
export const tone = (c?: Color) => (c ? PALETTE[c] : { fill: THEME.sea2, edge: THEME.ink2 });
export const Swatch = ({ color, size = 22 }: { color?: Color | undefined; size?: number }) => {
  const { edge } = tone(color);
  return <View style={{ width: size * 0.55, height: size * 0.55, borderRadius: size, backgroundColor: edge }} />;
};

type Kind = 'plain' | 'pri' | 'warn' | 'danger' | 'danger-line' | 'soft';
const FACE: Record<Kind, [bg: string, fg: string, down: string]> = {
  plain: [THEME.waterSoft, THEME.water, '#c8e0d7'],
  pri: [THEME.water, '#ffffff', '#104a3c'],
  warn: [THEME.warn, THEME.amber, '#f5dfa3'],
  danger: [THEME.red, '#ffffff', '#8f2a24'],
  'danger-line': [THEME.redSoft, THEME.red, '#f5d2cb'],
  soft: [THEME.sea2, THEME.ink, '#d3dedb'],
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ disabled: off, busy: !!busy }}
      disabled={off}
      {...p}
      style={({ pressed }) => [s.btn, { backgroundColor: pressed ? down : bg, opacity: off ? 0.45 : 1 }, big && { minHeight: 54 }, style]}
    >
      {busy ? <ActivityIndicator color={fg} size="small" /> : icon && <Icon name={icon} size={20} color={fg} />}
      <T w="600" size={big ? 17 : 15.5} color={fg} style={{ flexShrink: 1 }} center>
        {text}
      </T>
    </Pressable>
  );
}
export const IconBtn = ({
  icon,
  label,
  color,
  ...p
}: Omit<PressableProps, 'children' | 'style'> & { icon: IconName; label: string; color?: string }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    hitSlop={4}
    {...p}
    style={({ pressed }) => [s.icon, pressed && { backgroundColor: THEME.sea2 }]}
  >
    <Icon name={icon} {...(color ? { color } : {})} />
  </Pressable>
);
export const Link = ({ text, icon, ...p }: Omit<PressableProps, 'children' | 'style'> & { text: string; icon?: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={text} {...p} style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
    {icon && <Icon name={icon} size={18} color={THEME.water} />}
    <T w="600" size={15.5} color={THEME.water}>
      {text}
    </T>
  </Pressable>
);
/** A white block on the quiet ground. With `onPress`, the whole block is the button. */
export const Card = ({
  children,
  style,
  onPress,
  label,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  label?: string;
}) =>
  onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && { backgroundColor: '#f7faf9' }, style]}
    >
      {children}
    </Pressable>
  ) : (
    <View style={[s.card, style]}>{children}</View>
  );
const MOOD = {
  plain: [THEME.sea2, THEME.ink2],
  good: [THEME.waterSoft, THEME.water],
  warn: [THEME.warn, THEME.amber],
  bad: [THEME.redSoft, THEME.red],
} as const;
/** A short state in words: "Falta TP 2", "En riesgo". Not a control. */
export const Tag = ({ text, mood = 'plain', icon }: { text: string; mood?: keyof typeof MOOD; icon?: IconName }) => (
  <View style={[s.tag, { backgroundColor: MOOD[mood][0] }]}>
    {icon && <Icon name={icon} size={14} color={MOOD[mood][1]} />}
    <T size={13} w="600" color={MOOD[mood][1]} numberOfLines={1} style={{ flexShrink: 1 }}>
      {text}
    </T>
  </View>
);
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.row, style]}>{children}</View>
);
/** Buttons side by side while they fit, then below each other. */
export const Tools = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[s.tools, style]}>{children}</View>
);
export const Head = ({ title, sub, swatch, children }: { title: string; sub?: string; swatch?: Color; children?: ReactNode }) => (
  <View style={{ gap: 10 }}>
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {swatch && <Swatch color={swatch} />}
        <H1 style={{ flexShrink: 1 }}>{title}</H1>
      </View>
      {!!sub && <T color={THEME.ink2}>{sub}</T>}
    </View>
    {children}
  </View>
);
export const Warn = ({ children }: { children: ReactNode }) => (
  <View style={s.warn} accessibilityLiveRegion="polite">
    <Icon name="alert" color={THEME.amber} />
    <T style={{ flex: 1 }}>{children}</T>
  </View>
);
export const Bad = ({ children }: { children: ReactNode }) => (
  <T size={15.5} color={THEME.red} w="600" accessibilityLiveRegion="assertive">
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
  return (
    <View style={s.seg} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map(([v, text]) => {
        const on = v === value;
        return (
          <Pressable
            key={v}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onPick(v)}
            style={[s.segBtn, on && s.segOn]}
          >
            <T size={15} w="600" center numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} color={on ? THEME.water : THEME.ink2}>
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
  const row = useRef<ScrollViewInstance>(null),
    places = useRef<Record<string, number>>({}),
    shown = useRef('');
  /** The chosen one is never out of sight, also when it was chosen by voice. One that was touched is in view already. */
  const reveal = (id: string) => {
    const x = places.current[id];
    if (x == null || shown.current === id) return;
    shown.current = id;
    row.current?.scrollTo({ x: Math.max(0, x - 16), animated: false });
  };
  useEffect(() => reveal(value), [value]);
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -16, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
    >
      {items.map(x => {
        const on = x.id === value,
          k = x.color && tone(x.color);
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
            style={[s.chip, on && { backgroundColor: k ? k.fill : THEME.waterSoft }]}
          >
            {k && <View style={{ width: 9, height: 9, borderRadius: 9, backgroundColor: k.edge }} />}
            <T size={15} w={on ? '700' : '500'} color={on ? (k ? THEME.ink : THEME.water) : THEME.ink2}>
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
      placeholderTextColor="#5f7278"
      selectionColor={THEME.water}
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
      style={[s.input, on && { borderColor: THEME.water, backgroundColor: '#fff' }, style]}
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
    <T w="600" size={14.5} color={THEME.ink2}>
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
      pressed && { backgroundColor: THEME.paper },
      small && { minHeight: 44, paddingHorizontal: 10 },
    ]}
  >
    <T numberOfLines={1} size={small ? 15 : 16} style={{ flexShrink: 1 }}>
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
            <T w="700" size={18} style={{ padding: 14, paddingBottom: 6 }}>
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
                  style={({ pressed }) => [s.option, (pressed || v === value) && { backgroundColor: THEME.waterSoft }]}
                >
                  <T style={{ flex: 1 }} w={v === value ? '700' : '400'}>
                    {text}
                  </T>
                  {v === value && <Icon name="check" color={THEME.water} />}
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
  <View style={{ width: 84 }}>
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
      <H1 size={22} style={{ flex: 1, marginTop: 6 }}>
        {children}
      </H1>
      <IconBtn icon="close" label="Cerrar" onPress={close} />
    </View>
  );
}
export const SheetClose = createContext(() => {});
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
    <T style={{ marginBottom: 6 }}>{text}</T>
    {children}
  </View>
);

export const s = StyleSheet.create({
  btn: {
    minHeight: TOUCH,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: RADIUS,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, gap: 12 },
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
  warn: { flexDirection: 'row', gap: 10, backgroundColor: THEME.warn, padding: 14, borderRadius: RADIUS },
  seg: { flexDirection: 'row', borderRadius: RADIUS, padding: 4, gap: 2, backgroundColor: THEME.sea2, flexGrow: 1, flexShrink: 1 },
  segBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8, flexGrow: 1, flexShrink: 1, borderRadius: 11 },
  segOn: { backgroundColor: '#fff' },
  chip: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 15,
    borderRadius: 22,
    backgroundColor: THEME.sea2,
  },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: '#b9c8c4',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#fff',
    fontFamily: FONT,
    fontSize: 16,
    color: THEME.ink,
  },
  box: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  shade: { flex: 1, backgroundColor: '#1b2b2f80', justifyContent: 'flex-end', paddingHorizontal: 12, paddingTop: 80 },
  menu: { backgroundColor: '#fff', borderRadius: 20, padding: 8, flexShrink: 1 },
  option: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 10,
  },
  first: { backgroundColor: '#fff', borderRadius: 18, padding: 18, gap: 6, alignItems: 'stretch' },
});
