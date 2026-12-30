import type { Anchor, Shape } from '@recreo/drawings';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { THEME } from './theme.ts';

/** Strokes on a sheet of w by h units, drawn `width` points wide. */
export const Drawing = memo(function Drawing({
  of,
  x = 0,
  y = 0,
  w,
  h,
  width,
}: {
  of: Shape[];
  x?: number;
  y?: number;
  w: number;
  h: number;
  width: number;
}) {
  return (
    <Svg viewBox={`${x} ${y} ${w} ${h}`} width={width} height={(width * h) / w} pointerEvents="none">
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

interface Props<X extends { id: string }> {
  items: X[];
  height: number;
  /** Places every item in the box and draws what is behind them. */
  plan(w: number, h: number): { back: Shape[]; at: Anchor[] };
  /** Everything the plan depends on besides the size, in one string. */
  signature: string;
  children(item: X, at: Anchor, i: number): ReactNode;
  label: string;
  empty?: ReactNode;
}
/** One drawing behind, and over it the real, touchable things. */
export function Stage<X extends { id: string }>({ items, height, plan, signature, children, label, empty }: Props<X>) {
  const [width, setWidth] = useState(0),
    set = useMemo(() => (width ? plan(width, height) : null), [width, height, signature]);
  return (
    <View style={[s.stage, { height }]} accessibilityLabel={label} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {set && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Drawing of={set.back} w={width} h={height} width={width} />
        </View>
      )}
      {set && items.map((x, i) => children(x, set.at[i]!, i))}
      {!items.length && empty}
    </View>
  );
}
const s = StyleSheet.create({ stage: { overflow: 'hidden', borderRadius: 18, backgroundColor: THEME.ground2 } });
