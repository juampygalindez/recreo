import { THEME } from '@recreo/core';
import { burst, type Anchor, type Shape } from '@recreo/drawings';
import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

let still = false;
void AccessibilityInfo.isReduceMotionEnabled().then(v => {
  still = v;
});
AccessibilityInfo.addEventListener('reduceMotionChanged', v => {
  still = v;
});

/** Strokes on a sheet of w by h units, drawn `width` points wide. */
export const Drawing = memo(function Drawing({ of, w, h, width }: { of: Shape[]; w: number; h: number; width: number }) {
  return (
    <Svg viewBox={`0 0 ${w} ${h}`} width={width} height={(width * h) / w} pointerEvents="none">
      {of.map((s, i) => (
        <Path
          key={i}
          d={s.d}
          fill={s.fill}
          {...(s.line ? { stroke: s.ink, strokeWidth: s.line, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const } : {})}
        />
      ))}
    </Svg>
  );
});

export interface StageHandle {
  enter(id: string): Promise<void>;
}
interface Props<X extends { id: string }> {
  items: X[];
  height: number;
  /** Places every item in the box and draws what is behind them. */
  plan(w: number, h: number): { back: Shape[]; at: Anchor[] };
  /** Everything the plan depends on besides the size, in one string. */
  signature: string;
  children(item: X, at: Anchor): ReactNode;
  label: string;
  handle?: Ref<StageHandle> | undefined;
  empty?: ReactNode;
}
/** A comic panel: one drawing behind, and over it the real, touchable things. */
export function Stage<X extends { id: string }>({ items, height, plan, signature, children, label, handle, empty }: Props<X>) {
  const [width, setWidth] = useState(0),
    [ringing, setRinging] = useState(''),
    set = useMemo(() => (width ? plan(width, height) : null), [width, height, signature]);
  useImperativeHandle(
    handle,
    () => ({
      async enter(id) {
        if (still) return;
        setRinging(id);
        await new Promise(ok => setTimeout(ok, 420));
        setRinging('');
      },
    }),
    [],
  );
  const bell = set?.at[items.findIndex(x => x.id === ringing)];
  return (
    <View style={[s.stage, { height }]} accessibilityLabel={label} onLayout={e => setWidth(e.nativeEvent.layout.width - 2 * EDGE)}>
      {set && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Drawing of={set.back} w={width} h={height} width={width} />
        </View>
      )}
      {set && items.map((x, i) => children(x, set.at[i]!))}
      {bell && <Ring x={bell.x + bell.w / 2} y={bell.y + bell.h * 0.42} />}
      {!items.length && empty}
    </View>
  );
}
const BELL = burst(200, 104);
function Ring({ x, y }: { x: number; y: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 380, easing: Easing.linear, useNativeDriver: true }).start();
  }, [t]);
  const mix = (at: number[], to: (number | string)[]) => t.interpolate({ inputRange: at, outputRange: to as number[] });
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        s.ring,
        {
          left: x - 105,
          top: y - 55,
          opacity: mix([0, 0.25, 1], [0, 1, 1]),
          transform: [
            { scale: mix([0, 0.4, 0.6, 1], [0.4, 1.12, 1, 1.03]) },
            { rotate: mix([0, 0.4, 0.6, 0.8, 1], ['-14deg', '-5deg', '-9deg', '-4deg', '-7deg']) },
          ],
        },
      ]}
    >
      <Svg viewBox="0 0 200 104" width={210} height={109} style={StyleSheet.absoluteFill}>
        <Path d={BELL} fill="#ffd84f" stroke={THEME.ink} strokeWidth={4} strokeLinejoin="round" />
      </Svg>
      <Text allowFontScaling={false} style={s.shout}>
        ¡RIIING!
      </Text>
    </Animated.View>
  );
}
const EDGE = 2.5;
const s = StyleSheet.create({
  stage: { overflow: 'hidden', borderRadius: 6, borderWidth: EDGE, borderColor: THEME.ink, backgroundColor: THEME.sea2 },
  ring: { position: 'absolute', width: 210, height: 109, zIndex: 5, alignItems: 'center', justifyContent: 'center' },
  shout: { fontFamily: 'Asap', fontWeight: '800', fontStyle: 'italic', fontSize: 32, color: THEME.red },
});
