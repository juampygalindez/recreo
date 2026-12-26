import { THEME } from '@recreo/core';
import type { Anchor, World } from '@recreo/world';
import { useIsFocused } from 'expo-router';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, PixelRatio, StyleSheet, View, type ViewStyle } from 'react-native';
import { Small } from './kit.tsx';

let still = false,
  broken = false;
void AccessibilityInfo.isReduceMotionEnabled().then(v => {
  still = v;
});
AccessibilityInfo.addEventListener('reduceMotionChanged', v => {
  still = v;
});

const load = () => import('@recreo/world');
/** Reads the 3D code while nobody is waiting for it. */
export const warmUp = () => {
  setTimeout(() => void load().catch(() => {}), 1500);
};
async function build(gl: ExpoWebGLRenderingContext, onLost: () => void): Promise<World> {
  const { World, WebGLRenderer } = await load();
  // three only needs a canvas to measure and to listen for lost contexts; the phone's surface plays that part
  const canvas = {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    style: {},
    addEventListener() {},
    removeEventListener() {},
  };
  const renderer = new WebGLRenderer({
    canvas: canvas as unknown as HTMLCanvasElement,
    context: gl as unknown as WebGL2RenderingContext,
    alpha: true,
    antialias: true,
  });
  return new World({ renderer, present: () => gl.endFrameEXP(), still: () => still, shadowSize: 1024, onLost });
}
export interface StageHandle {
  enter(id: string): Promise<void>;
  hop(id: string): void;
}
export interface At {
  style: ViewStyle;
  tall: number;
  small: boolean;
  flat: boolean;
}
interface Props<X extends { id: string }> {
  items: X[];
  height: number;
  /** Everything the drawing depends on, in one string. */
  signature: string;
  paint(world: World): Anchor[];
  /** The real, touchable thing for each item. */
  children(item: X, at: At): ReactNode;
  label: string;
  handle?: Ref<StageHandle> | undefined;
  empty?: ReactNode;
}
/** A drawing with native labels on top. The labels are the interface; if the drawing fails they show as a plain list. */
export function Stage<X extends { id: string }>({ items, height, signature, paint, children, label, handle, empty }: Props<X>) {
  const world = useRef<World | null>(null),
    size = useRef({ w: 0, h: 0 }),
    draw = useRef(paint),
    turn = useRef(0),
    focused = useIsFocused();
  const [anchors, setAnchors] = useState<Map<string, Anchor> | null>(null),
    [flat, setFlat] = useState(broken),
    [entering, setEntering] = useState(false);
  draw.current = paint;
  const place = useCallback(() => {
    const w = world.current,
      { w: W, h: H } = size.current;
    if (!w || !W || !H) return;
    w.resize(W, H, PixelRatio.get());
    setAnchors(new Map(draw.current(w).map(a => [a.id, a])));
  }, []);
  const drop = useCallback(() => {
    turn.current++;
    const w = world.current;
    world.current = null;
    try {
      w?.dispose();
    } catch {
      /* its surface is already gone */
    }
  }, []);
  // Android destroys the surface of a covered screen and gives a new, empty one on the way back, so this can run many times
  const start = useCallback(
    (gl: ExpoWebGLRenderingContext) => {
      drop();
      const mine = turn.current;
      build(gl, () => {
        if (turn.current === mine) drop();
      })
        .then(w => {
          if (turn.current !== mine) return w.dispose();
          world.current = w;
          place();
          w.setVisible(true);
        })
        .catch(e => {
          if (turn.current !== mine) return;
          console.error(e);
          broken = true;
          setFlat(true);
        });
    },
    [place, drop],
  );
  useLayoutEffect(() => drop, [drop]);
  useEffect(() => {
    world.current?.setVisible(focused);
    if (focused) setEntering(false);
  }, [focused]);
  useLayoutEffect(place, [signature, place]);
  useImperativeHandle(
    handle,
    () => ({
      async enter(id) {
        if (!world.current || still) return;
        setEntering(true);
        await world.current.enter(id);
      },
      hop: id => world.current?.hop(id),
    }),
    [],
  );
  return (
    <View
      style={flat ? s.flat : [s.stage, { height }]}
      accessibilityLabel={label}
      onTouchStart={() => world.current?.touch()}
      onLayout={e => {
        const { width: w, height: h } = e.nativeEvent.layout;
        size.current = { w, h };
        place();
      }}
    >
      {!flat && <GLView style={StyleSheet.absoluteFill} msaaSamples={4} onContextCreate={start} />}
      {!entering &&
        (flat || anchors) &&
        items.map(x => {
          const a = anchors?.get(x.id);
          return flat
            ? children(x, { style: {}, tall: 0, small: false, flat })
            : a
              ? children(x, { style: { position: 'absolute', left: a.x, top: a.y, width: a.w }, tall: a.h, small: a.w < 84, flat })
              : null;
        })}
      {!flat && !anchors && (
        <Small style={{ position: 'absolute', bottom: 12, alignSelf: 'center' }} color={THEME.water}>
          Preparando el lugar…
        </Small>
      )}
      {!items.length && empty}
    </View>
  );
}
const s = StyleSheet.create({
  stage: { overflow: 'hidden', borderRadius: 12, backgroundColor: THEME.sea2 },
  flat: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
