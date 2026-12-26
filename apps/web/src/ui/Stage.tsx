import type { Anchor, World } from '@recreo/world';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';

interface Set3D {
  canvas: HTMLCanvasElement;
  world: World;
}
const load = () => import('@recreo/world'),
  still = matchMedia('(prefers-reduced-motion: reduce)');
/** Finished stages wait here: browsers allow few WebGL contexts, and a new one costs more than the drawing. */
const spare: Set3D[] = [];
let broken = false;
async function borrow(): Promise<Set3D> {
  const old = spare.pop();
  if (old) return old;
  const { World, WebGLRenderer } = await load(),
    canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const world = new World({
    renderer: new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }),
    still: () => still.matches,
  });
  canvas.addEventListener('webglcontextrestored', () => world.redraw());
  return { canvas, world };
}
/** Fetches the 3D code while nobody is waiting for it. */
export const warmUp = () => {
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 600));
  idle(() => {
    load().catch(() => {});
  });
};

export interface StageHandle {
  enter(id: string): Promise<void>;
  hopSchool(id: string): void;
  hop(id: string): void;
}
interface Props<T extends { id: string }> {
  kind: 'schools' | 'class';
  items: T[];
  /** Everything the drawing depends on, in one string. */
  signature: string;
  paint(world: World): Anchor[];
  /** The real, focusable thing for each item. `at` places it over the drawing, or is empty in the flat version. */
  children(item: T, at: CSSProperties, small: boolean): ReactNode;
  label: string;
  style?: CSSProperties;
  handle?: Ref<StageHandle>;
  empty?: ReactNode;
}
/**
 * A drawing with HTML labels on top. The labels are the interface; the drawing is a bonus. If WebGL is missing or slow,
 * the same labels show as a plain list.
 */
export function Stage<T extends { id: string }>({ kind, items, signature, paint, children, label, style, handle, empty }: Props<T>) {
  const host = useRef<HTMLDivElement>(null),
    set = useRef<Set3D | null>(null),
    draw = useRef(paint),
    [anchors, setAnchors] = useState<Map<string, Anchor> | null>(null),
    [flat, setFlat] = useState(broken),
    [entering, setEntering] = useState(false);
  draw.current = paint;
  const place = useRef(() => {
    const el = host.current,
      s = set.current;
    if (!el || !s || !el.clientWidth || !el.clientHeight) return;
    s.world.resize(el.clientWidth, el.clientHeight, Math.min(devicePixelRatio || 1, 2));
    setAnchors(new Map(draw.current(s.world).map(a => [a.id, a])));
  });
  useEffect(() => {
    if (broken) return;
    const el = host.current!,
      slow = setTimeout(() => setFlat(true), 1200);
    let gone = false;
    const size = new ResizeObserver(() => place.current()),
      view = new IntersectionObserver(([e]) => set.current?.world.setVisible(!!e?.isIntersecting));
    borrow()
      .then(s => {
        if (gone) {
          spare.push(s);
          return;
        }
        clearTimeout(slow);
        set.current = s;
        el.prepend(s.canvas);
        s.world.setVisible(true);
        size.observe(el);
        view.observe(el);
        place.current();
        setFlat(false);
      })
      .catch(e => {
        console.error(e);
        broken = true;
        clearTimeout(slow);
        if (!gone) setFlat(true);
      });
    return () => {
      gone = true;
      clearTimeout(slow);
      size.disconnect();
      view.disconnect();
      const s = set.current;
      if (s) {
        s.world.setVisible(false);
        s.canvas.remove();
        spare.push(s);
        set.current = null;
      }
    };
  }, []);
  useLayoutEffect(() => place.current(), [signature]);
  useImperativeHandle(
    handle,
    () => ({
      async enter(id) {
        if (!set.current || still.matches) return;
        setEntering(true);
        await set.current.world.enter(id);
      },
      hopSchool: id => set.current?.world.hopSchool(id),
      hop: id => set.current?.world.hop(id),
    }),
    [],
  );
  const mode = anchors && !flat ? 'is-3d' : flat ? 'flat' : 'waiting';
  return (
    <div
      ref={host}
      className={`stage ${mode} ${entering ? 'entering' : ''}`}
      data-kind={kind}
      style={style}
      role="group"
      aria-label={label}
      onPointerMove={() => set.current?.world.touch()}
      onPointerDown={() => set.current?.world.touch()}
    >
      {mode !== 'waiting' && (
        <div className="labels">
          {items.map(x => {
            const a = mode === 'is-3d' ? anchors!.get(x.id) : undefined;
            return mode === 'is-3d' && !a
              ? null
              : children(x, a ? ({ left: a.x, top: a.y, width: a.w, '--tall': `${a.h}px` } as CSSProperties) : {}, !!a && a.w < 84);
          })}
        </div>
      )}
      {mode === 'waiting' && (
        <p className="sr" role="status">
          Preparando el lugar…
        </p>
      )}
      {!items.length && empty}
    </div>
  );
}
