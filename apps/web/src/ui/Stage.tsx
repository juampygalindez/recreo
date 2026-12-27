import { burst, type Anchor, type Shape } from '@recreo/drawings';
import { memo, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)'),
  RING = 480;
/** Strokes on a sheet of w by h units, as wide as its box. */
export const Drawing = memo(function Drawing({
  of,
  x = 0,
  y = 0,
  w,
  h,
  className,
}: {
  of: Shape[];
  x?: number;
  y?: number;
  w: number;
  h: number;
  className?: string;
}) {
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} className={className} aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      {of.map((s, i) => (
        <path key={i} d={s.d} fill={s.fill} {...(s.line ? { stroke: s.ink, strokeWidth: s.line } : {})} />
      ))}
    </svg>
  );
});

export interface StageHandle {
  enter(id: string): Promise<void>;
}
interface Props<T extends { id: string }> {
  kind: 'schools' | 'class';
  items: T[];
  /** Places every item in the box and draws what is behind them. */
  plan(w: number, h: number): { back: Shape[]; at: Anchor[] };
  /** Everything the plan depends on besides the size, in one string. */
  signature: string;
  children(item: T, at: Anchor): ReactNode;
  label: string;
  style?: CSSProperties;
  handle?: Ref<StageHandle> | undefined;
  empty?: ReactNode;
}
/** A comic panel: one drawing behind, and over it the real, focusable things. */
export function Stage<T extends { id: string }>({ kind, items, plan, signature, children, label, style, handle, empty }: Props<T>) {
  const host = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ w: 0, h: 0 }),
    [ringing, setRinging] = useState('');
  useLayoutEffect(() => {
    const el = host.current!,
      measure = () => {
        const w = el.clientWidth,
          h = el.clientHeight;
        setSize(old => (old.w === w && old.h === h ? old : { w, h }));
      };
    measure();
    const o = new ResizeObserver(measure);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const { w, h } = size,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the signature stands for the plan
    set = useMemo(() => (w && h ? plan(w, h) : null), [w, h, signature]);
  useImperativeHandle(
    handle,
    () => ({
      async enter(id) {
        if (still.matches) return;
        setRinging(id);
        await new Promise(ok => setTimeout(ok, RING));
        setRinging('');
      },
    }),
    [],
  );
  const bell = set?.at[items.findIndex(x => x.id === ringing)];
  return (
    <div ref={host} className="stage" data-kind={kind} style={style} role="group" aria-label={label}>
      {set && <Drawing of={set.back} w={w} h={h} className="back-drop" />}
      {set && items.map((x, i) => children(x, set.at[i]!))}
      {bell && (
        <span className="ring" aria-hidden="true" style={{ left: bell.x + bell.w / 2, top: bell.y + bell.h * 0.42 }}>
          <svg viewBox="0 0 200 104">
            <path d={burst(200, 104)} />
          </svg>
          <b>¡RIIING!</b>
        </span>
      )}
      {!items.length && empty}
    </div>
  );
}
