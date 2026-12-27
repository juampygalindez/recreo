import { hash, THEME } from '@recreo/core';

/** One stroke of the drawing. Everything is a path, so the browser and the phone draw the same thing with no extra code. */
export interface Shape {
  d: string;
  fill: string;
  /** Line width. Zero for a flat colour. */
  line: number;
  ink: string;
}
export const INK = THEME.ink,
  PAPER = '#fffdf4';
const n = (v: number) => String(Math.round(v * 10) / 10);

export const oval = (x: number, y: number, rx: number, ry = rx) =>
  `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`;
export const box = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
export const poly = (...p: number[]) => {
  let d = '';
  for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${n(p[i]!)} ${n(p[i + 1]!)}`;
  return d + 'z';
};
export const line = (...p: number[]) => poly(...p).slice(0, -1);
/** A lumpy outline, for trees, clouds and curls. */
export function puff(x: number, y: number, rx: number, ry: number, lumps: number, turn = 0) {
  const at = (i: number) => {
      const a = turn + (i / lumps) * Math.PI * 2;
      return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as const;
    },
    [x0, y0] = at(0);
  let d = `M${n(x0)} ${n(y0)}`;
  for (let i = 1; i <= lumps; i++) {
    const [px, py] = at(i - 1),
      [qx, qy] = at(i),
      r = Math.hypot(qx - px, qy - py) * 0.56;
    d += `A${n(r)} ${n(r)} 0 0 1 ${n(qx)} ${n(qy)}`;
  }
  return d + 'z';
}
/**
 * The dot screen of cheap colour printing. `size` gives the radius at each point; zero leaves the paper clean.
 * Each dot is a round line end, grouped by size: far lighter than thousands of circles.
 */
export function screen(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  step: number,
  size: (x: number, y: number) => number,
  ink: string,
): Shape[] {
  const by = new Map<number, string>();
  for (let j = 0, y = y0; y <= y1; y += step / 2, j++)
    for (let x = x0 + (j % 2 ? step / 2 : 0); x <= x1; x += step) {
      const w = Math.min(step * 1.1, Math.round(size(x, y) * 2.5) / 1.25);
      if (w > 0.4) by.set(w, `${by.get(w) ?? ''}M${n(x)} ${n(y)}h.1`);
    }
  return [...by].map(([w, d]) => stroke(d, w, ink));
}
/** A flat colour with an ink line around it. */
export const inked = (d: string, fill: string, width = 2.4): Shape => ({ d, fill, line: width, ink: INK });
export const flat = (d: string, fill: string): Shape => ({ d, fill, line: 0, ink: 'none' });
export const stroke = (d: string, width = 2.4, ink: string = INK): Shape => ({ d, fill: 'none', line: width, ink });

/** `b` over `a`, from 0 to 1. Both as #rrggbb. */
export const mix = (a: string, b: string, t: number) =>
  '#' +
  [1, 3, 5]
    .map(i => {
      const x = parseInt(a.slice(i, i + 2), 16),
        y = parseInt(b.slice(i, i + 2), 16);
      return Math.round(x + (y - x) * t)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');

export const seed = (id: string) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
/** The same choice every day for the same id. */
export const picker = (id: string) => {
  const s = seed(id);
  let k = 0;
  const next = () => hash(s, ++k);
  return { next, of: <X>(a: readonly X[]): X => a[Math.floor(next() * a.length)]! };
};
