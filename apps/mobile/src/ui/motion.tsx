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
  /** Degrees it was stuck askew. The finger sets it straight. */
  tilt?: number;
  /** Added while the finger is down. */
  down?: StyleProp<ViewStyle>;
  /** How far it gives under the finger. Wide things give less. */
  give?: number;
  ref?: Ref<ViewInstance>;
}
/** Everything that is touched gives a little under the finger. */
export function Press({ children, style, down, give = 0.97, tilt = 0, onPressIn, onPressOut, ...p }: PressProps) {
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
      style={[
        style,
        on && down,
        {
          transform: [
            { scale: v },
            ...(tilt ? [{ rotate: v.interpolate({ inputRange: [give, 1], outputRange: ['0deg', `${tilt}deg`] }) }] : []),
          ],
        },
      ]}
    >
      {children}
    </Base>
  );
}
/** Which way the page turns when `at` changes: 1 to a later one, -1 to an earlier one, 0 when it is the first. */
export function useWay(at: string | number) {
  const [seen, set] = useState({ at, way: 0 });
  if (seen.at === at) return seen.way;
  const way = at > seen.at ? 1 : -1;
  set({ at, way });
  return way;
}
/** A leaf over the wire: turned away as `v` goes from 0 to 1, or falling on the diary. */
export const leaf = (v: Animated.Value, away: boolean) => [
  { perspective: 1300 },
  { rotateY: v.interpolate({ inputRange: [0, 1], outputRange: away ? ['0deg', '-90deg'] : ['-90deg', '0deg'] }) },
];
/** A leaf has some weight: it is slow to leave and it settles. */
export const TURN = { duration: 620, easing: Easing.bezier(0.5, 0.05, 0.2, 1) };
