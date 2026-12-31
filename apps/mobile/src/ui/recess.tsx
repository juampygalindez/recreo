import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, useAnimatedValue, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { isCalm, OUT } from './motion.tsx';
import { THEME } from './theme.ts';

const Stroke = Animated.createAnimatedComponent(Path);
/** A line of the pen or the chalk. A new one is drawn; the ones that were there are still. */
function Drawn({
  d,
  length,
  color,
  width,
  fresh,
  delay = 0,
}: {
  d: string;
  length: number;
  color: string;
  width: number;
  fresh: boolean;
  delay?: number;
}) {
  const v = useAnimatedValue(fresh && !isCalm() ? length : 0);
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 0, duration: 260, delay, easing: OUT, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [v, delay]);
  return (
    <Stroke
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={[length, length]}
      strokeDashoffset={v}
    />
  );
}
/** Four sticks and the fifth across them, none quite like the next: the hand is a teacher's. */
const STICKS = ['M4.5 3.5 4 20.5', 'M9.8 3 10 21', 'M15.8 3.8 15 20', 'M20.8 3 21.3 21', 'M1 17.5 24.5 6'];
/** Counts as it is done on paper, by fives. The sticks added while it is on screen are drawn. */
export function Tally({
  n,
  from = n,
  size = 22,
  color = THEME.green,
  most = 20,
}: {
  n: number;
  /** How many were there before this appeared: the rest are drawn. */
  from?: number;
  size?: number;
  color?: string;
  most?: number;
}) {
  const before = useRef(from),
    old = Math.min(before.current, n),
    shown = Math.min(n, most);
  useEffect(() => {
    before.current = n;
  }, [n]);
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: size * 0.28 }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: Math.ceil(shown / 5) }, (_, g) => {
        const here = Math.min(5, shown - g * 5),
          wide = here > 3 ? 26 : here * 5.8 + 3;
        return (
          <Svg key={g} width={(size * wide) / 24} height={size} viewBox={`0 0 ${wide} 24`}>
            {STICKS.slice(0, here).map((d, i) => (
              <Drawn
                key={i}
                d={d}
                length={28}
                color={color}
                width={2.6}
                fresh={g * 5 + i >= old}
                delay={Math.max(0, g * 5 + i - old) * 90}
              />
            ))}
          </Svg>
        );
      })}
    </View>
  );
}
/** The stone that is thrown on the hopscotch: it says where the day is. */
export const Stone = memo(function Stone({ size = 26 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 0.86} viewBox="0 0 30 26" accessible={false}>
      <Path
        d="M3 15 7 5.5 16 2.5 25 6.5 27.5 15.5 21 23 9.5 23.5Z"
        fill={THEME.ink2}
        stroke={THEME.paper}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <Path d="M7 5.5 16 2.5 25 6.5 18 11.5 9 11Z" fill={THEME.greenSoftDown} />
      <Path d="M9 11 3 15 7 5.5Z" fill={THEME.greenMid} />
    </Svg>
  );
});
/** Comes hopping from the square before, `from` points above, and rests. */
export function Hop({ from, children, on }: { from: number; children: React.ReactNode; on: string }) {
  const v = useAnimatedValue(1),
    y = useRef(from);
  y.current = from;
  useEffect(() => {
    if (isCalm()) return;
    v.setValue(0);
    const a = Animated.timing(v, { toValue: 1, duration: 520, delay: 260, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, on]);
  const at = [0, 0.3, 0.62, 0.8, 1];
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        transform: [
          { translateY: v.interpolate({ inputRange: at, outputRange: [-y.current, -y.current * 0.75 - 16, 0, -7, 0] }) },
          { rotate: v.interpolate({ inputRange: at, outputRange: ['-120deg', '-70deg', '8deg', '-5deg', '0deg'] }) },
          { scale: v.interpolate({ inputRange: at, outputRange: [1, 1.25, 0.94, 1.02, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}
/** The whole hopscotch, from the ground to the sky, drawn once when the app is first seen. */
export function Hopscotch({ size = 96, fresh, color = THEME.paper }: { size?: number; fresh: boolean; color?: string }) {
  const lines: [string, number][] = [
    ['M24 118 23 91 49 90 48 119Z', 112],
    ['M8 91 9 63 64 62 63 90Z', 168],
    ['M36 62 35 91', 30],
    ['M23 62 24 35 49 35 48 62', 80],
    ['M7 35C8 12 22 3 36 3s28 10 29 32Z', 150],
  ];
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size * 0.6, height: size }}>
      <Svg width={size * 0.6} height={size} viewBox="0 0 72 122">
        {lines.map(([d, length], i) => (
          <Drawn key={i} d={d} length={length} color={color} width={3} fresh={fresh} delay={i * 130} />
        ))}
      </Svg>
      <View style={{ position: 'absolute', left: size * 0.36, top: size * 0.55 }}>
        <Stone size={size * 0.2} />
      </View>
    </View>
  );
}
