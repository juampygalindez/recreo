import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';

let calm = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => {
  calm = v;
  listeners.forEach(fn => fn());
};
void AccessibilityInfo.isReduceMotionEnabled().then(set);
AccessibilityInfo.addEventListener('reduceMotionChanged', set);
/** The phone asks for less movement: things fade or simply are there, nothing travels. */
export const isCalm = () => calm;
export const useCalm = () =>
  useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => calm,
  );

export const OUT = Easing.bezier(0.16, 1, 0.3, 1);
/** `ms` for a change a person sees: 120 a touch, 220 a change in place, 320 something that travels. */
export const go = (v: Animated.Value, toValue: number, ms = 220, o: { delay?: number; native?: boolean } = {}) =>
  Animated.timing(v, {
    toValue,
    duration: calm ? 0 : ms,
    delay: calm ? 0 : (o.delay ?? 0),
    easing: OUT,
    useNativeDriver: o.native ?? true,
  });

/** A value that follows `to`, moving. */
export function useGlide(to: number, ms = 260, native = true) {
  const v = useRef(new Animated.Value(to)).current;
  useEffect(() => {
    const a = go(v, to, ms, { native });
    a.start();
    return () => a.stop();
  }, [v, to, ms, native]);
  return v;
}
const Base = Animated.createAnimatedComponent(Pressable);
export interface PressProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Added while the finger is down. */
  down?: StyleProp<ViewStyle>;
  /** How far it gives under the finger. Wide things give less. */
  give?: number;
  ref?: Ref<ViewInstance>;
}
/** Everything that is touched gives a little under the finger. */
export function Press({ children, style, down, give = 0.97, onPressIn, onPressOut, ...p }: PressProps) {
  const v = useRef(new Animated.Value(1)).current,
    [on, setOn] = useState(false);
  return (
    <Base
      accessibilityRole="button"
      {...p}
      onPressIn={e => {
        setOn(true);
        go(v, give, 90).start();
        onPressIn?.(e);
      }}
      onPressOut={e => {
        setOn(false);
        go(v, 1, 220).start();
        onPressOut?.(e);
      }}
      style={[style, on && down, { transform: [{ scale: v }] }]}
    >
      {children}
    </Base>
  );
}
/** Slides and fades in when `on` changes: the next day comes from the right, the one before from the left. */
export function Slide({ on, from, children, style }: { on: string; from: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(1)).current,
    first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    v.setValue(0);
    const a = go(v, 1, 300);
    a.start();
    return () => a.stop();
  }, [on, v]);
  const x = isCalm() ? 0 : 44 * from;
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [x, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
