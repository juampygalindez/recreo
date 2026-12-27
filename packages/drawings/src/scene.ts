import type { Anchor, Ground, Seating } from './layout.ts';
import { box, screen, flat, INK, inked, line, mix, oval, PAPER, picker, poly, puff, stroke, type Shape } from './pen.ts';
import { tree as shade } from './school.ts';

const GRASS = '#a5d468',
  GRASS2 = '#7dbb52',
  DARK = '#4f8f3a',
  DIRT = '#f8dda6';

/** A sun with a face, like the one on the flag. */
function sun(x: number, y: number, r: number): Shape[] {
  let rays = '';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2,
      o = 0.11,
      far = r * (i % 2 ? 1.5 : 1.78),
      p = (k: number, b: number) => [x + Math.cos(a + b) * k, y + Math.sin(a + b) * k] as const,
      [x1, y1] = p(r * 1.12, -o),
      [x2, y2] = p(far, 0),
      [x3, y3] = p(r * 1.12, o),
      [cx, cy] = p(r * 1.36, i % 2 ? 0.2 : 0);
    rays +=
      i % 2
        ? `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}L${x3.toFixed(1)} ${y3.toFixed(1)}z`
        : poly(x1, y1, x2, y2, x3, y3);
  }
  const k = r / 26;
  return [
    inked(rays, '#ffb93b', 2),
    inked(oval(x, y, r), '#ffd84f', 2.6),
    ...screen(
      x - r * 0.2,
      y - r * 0.8,
      x + r * 0.9,
      y + r * 0.9,
      4.4,
      (a, b) => (Math.hypot(a - x, b - y) < r - 3 ? (a - x + b - y) * 0.045 : 0),
      '#f08a24',
    ),
    inked(oval(x - 8 * k, y - 5 * k, 4 * k, 5 * k) + oval(x + 8 * k, y - 5 * k, 4 * k, 5 * k), PAPER, 1.7),
    flat(oval(x - 7 * k, y - 4 * k, 1.9 * k, 2.5 * k) + oval(x + 9 * k, y - 4 * k, 1.9 * k, 2.5 * k), INK),
    stroke(`M${x - 11 * k} ${y + 8 * k}q${11 * k} ${11 * k} ${22 * k} 0`, 2.2),
    inked(oval(x + k, y + 3 * k, 4.6 * k, 3.8 * k), '#ffb93b', 1.8),
  ];
}
function cloud(x: number, y: number, k: number): Shape[] {
  return [
    inked(
      `M${x} ${y}q${-12 * k} ${-1 * k} ${-9 * k} ${-11 * k}q${3 * k} ${-9 * k} ${13 * k} ${-6 * k}q${5 * k} ${-14 * k} ${20 * k} ${-10 * k}q${13 * k} ${2 * k} ${13 * k} ${13 * k}q${12 * k} ${-2 * k} ${12 * k} ${7 * k}q0 ${7 * k} ${-9 * k} ${7 * k}z`,
      PAPER,
    ),
    ...screen(x, y - 9 * k, x + 38 * k, y - 2, 5, (_, b) => (b - y + 10 * k) * (0.16 / k), '#8fcfe2'),
  ];
}
const TREES = [
  ['#7dbb52', DARK],
  ['#a98be0', '#6f4fb4'],
  ['#7dbb52', DARK],
  ['#5fa35a', '#2f6e3f'],
  ['#f28db0', '#c04673'],
] as const;
function tree(x: number, y: number, r: number, kind: number): Shape[] {
  const [leaf, dark] = TREES[kind % TREES.length]!,
    top = y - r * 1.75;
  if (kind % 5 === 3)
    return [
      inked(poly(x - 2, y, x - 2, y - r * 0.5, x + 2, y - r * 0.5, x + 2, y), '#a86a3d', 1.8),
      inked(
        `M${x} ${y - r * 3}Q${x + r * 0.75} ${y - r * 1.3} ${x + r * 0.42} ${y - r * 0.4}H${x - r * 0.42}Q${x - r * 0.75} ${y - r * 1.3} ${x} ${y - r * 3}z`,
        leaf,
        2.2,
      ),
      ...screen(x, y - r * 2, x + r * 0.5, y - r * 0.5, 3.6, a => (a - x) * 0.12, dark),
    ];
  return [
    flat(oval(x + r * 0.3, y, r * 0.95, r * 0.24), DARK),
    inked(`M${x - r * 0.18} ${y}L${x - r * 0.1} ${y - r}L${x + r * 0.12} ${y - r}L${x + r * 0.2} ${y}z`, '#a86a3d', 1.9),
    inked(puff(x, top + r * 0.35, r, r * 0.88, 9, kind), leaf, 2.3),
    ...screen(
      x - r * 0.6,
      top - r * 0.2,
      x + r * 0.95,
      top + r * 1.15,
      4.4,
      (a, b) => (Math.hypot(a - x, (b - top - r * 0.35) * 1.1) < r * 0.98 ? ((a - x) * 0.7 + (b - top - r * 0.2)) * (1.5 / r) : 0),
      dark,
    ),
    stroke(`M${x - r * 0.55} ${top + r * 0.1}q${r * 0.12} ${-r * 0.35} ${r * 0.42} ${-r * 0.4}`, 1.8, PAPER),
  ];
}
const dog = (x: number, y: number): Shape[] => [
  stroke(`M${x - 13} ${y - 13}q-7 -3 -6 -10`, 3),
  inked(`M${x - 13} ${y}v-13q1 -4 8 -4h10l6 -2v19h-4v-8h-12v8z`, PAPER, 2),
  flat(oval(x - 4, y - 13, 4.4, 3), '#a86a3d'),
  inked(`M${x + 6} ${y - 19}q0 -9 8 -9t9 6l6 2q1 5 -5 6h-9q-9 1 -9 -5z`, PAPER, 2),
  inked(`M${x + 7} ${y - 27}q-6 2 -4 12q5 0 6 -8z`, '#a86a3d', 1.8),
  flat(oval(x + 28.5, y - 19.5, 2.4, 2) + oval(x + 17, y - 22, 1.3, 1.7), INK),
];
const bird = (x: number, y: number) => `M${x - 8} ${y - 3}q5 -4 8 2q3 -6 8 -2`;

/** Sky, sun, hills, paths and trees around the schools. `label` keeps the trees away from names and courses. */
export function countryside({ horizon, at }: Ground, w: number, h: number, label = 118): Shape[] {
  const p = picker(`campo${Math.round(w / 40)}`),
    out: Shape[] = [
      flat(box(0, 0, w, h), '#8fd0ea'),
      // The sky fades with paper-coloured screen, the way a cheap press would do it
      ...screen(0, horizon * 0.3, w, horizon + 8, 9, (_, y) => ((y - horizon * 0.3) / horizon) * 5, '#d9f1f7'),
      ...(w < 500 ? sun(38, 37, 19) : sun(58, Math.min(56, horizon * 0.42), Math.min(28, horizon * 0.2))),
      ...cloud(w * 0.42, horizon * 0.36, Math.min(1.25, w / 420)),
      ...cloud(w * 0.8, horizon * 0.6, 0.8),
      ...(w > 640 ? cloud(w * 0.63, horizon * 0.26, 0.95) : []),
      stroke(bird(w * 0.36, horizon * 0.62) + bird(w * 0.43, horizon * 0.72) + bird(w * 0.72, horizon * 0.22), 2),
    ];
  // Two lines of hills and a row of poplars far away
  let far = `M0 ${horizon - 4}`,
    near = `M0 ${horizon + 9}`;
  const bumps = Math.max(2, Math.round(w / 210)),
    b = w / bumps;
  for (let i = 0; i < bumps; i++) {
    far += `q${b / 2} ${-26 - p.next() * 16} ${b} 0`;
    near += `q${b / 2} ${(i % 2 ? 9 : -13).toFixed(0)} ${b} 0`;
  }
  out.push(inked(`${far}V${horizon + 40}H0z`, '#8cc7a0', 2.2));
  out.push(...screen(0, horizon - 26, w, horizon + 6, 6, (_, y) => (y - horizon + 14) * 0.09, '#4f9a7c'));
  let x = w * 0.5;
  for (let i = 0; i < 6; i++, x += 11) out.push(...tree(x, horizon + 9, 8 + (i % 3) * 1.5, 3));
  out.push(inked(`${near}V${h + 4}H-4V${horizon + 9}z`, GRASS, 2.4));
  out.push(...screen(0, h * 0.55, w, h, 13, (_, y) => ((y - h * 0.55) / h) * 5.5, GRASS2));

  // One dirt road that visits every door
  const doors = at.map(a => [a.x + a.w / 2, a.y + a.h * 0.95] as const);
  if (doors.length) {
    const [fx, fy] = doors[0]!,
      [lx, ly] = doors.at(-1)!;
    let road = `M${fx > w / 2 ? w + 20 : -20} ${fy + 34}Q${fx * 0.5} ${fy + 30} ${fx} ${fy}`;
    for (let i = 1; i < doors.length; i++) {
      const [ax, ay] = doors[i - 1]!,
        [bx, by] = doors[i]!;
      road += `C${ax + (bx - ax) * 0.2} ${ay + 46} ${bx - (bx - ax) * 0.35} ${by + 40} ${bx} ${by}`;
    }
    road += `Q${lx + 10} ${ly + 60} ${lx > w / 2 ? w + 20 : w * 0.7} ${h + 20}`;
    out.push(stroke(road, 27), stroke(road, 22, DIRT), { ...stroke(road, 2, '#d8ab62'), d: road });
    for (const a of at) out.push(inked(oval(a.x + a.w / 2, a.y + a.h * 0.93, a.w * 0.56, a.h * 0.13), '#bfe384', 2));
  }

  // Trees and tufts wherever nothing else is
  const busy = at.length
      ? at.map(a => [a.x - 16, a.y - 4, a.x + a.w + 16, a.y + a.h + label] as const)
      : // The sign that says where the first school goes
        [[w / 2 - 140, h * 0.42, w / 2 + 140, h * 0.7] as const],
    free = (px: number, py: number, r: number) =>
      busy.every(([x0, y0, x1, y1]) => px + r < x0 || px - r > x1 || py < y0 || py - r * 2.7 > y1),
    placed: [number, number, number, number][] = [];
  const want = Math.min(26, Math.round((w * (h - horizon)) / 15000));
  for (let i = 0; i < want * 12 && placed.length < want; i++) {
    const r = 13 + p.next() * 11,
      px = p.next() * (w + 20) - 10,
      py = horizon + 34 + p.next() * (h - horizon - 40);
    if (free(px, py, r) && placed.every(([qx, qy, qr]) => Math.hypot(px - qx, (py - qy) * 1.3) > (r + qr) * 1.15))
      placed.push([px, py, r, Math.floor(p.next() * 5)]);
  }
  let tufts = '',
    flowers = '';
  for (let i = 0; i < (w * h) / 5200; i++) {
    const px = p.next() * w,
      py = horizon + 26 + p.next() * (h - horizon - 30);
    if (i % 3) tufts += `M${px.toFixed(0)} ${py.toFixed(0)}l-3 -6m3 6l1 -8m0 8l4 -6`;
    else flowers += oval(px, py, 2.2);
  }
  out.push(stroke(tufts, 1.7, DARK), inked(flowers, PAPER, 1.3));
  placed.sort((a, c) => a[1] - c[1]);
  for (const t of placed) out.push(...tree(...t));
  const spot = Array.from({ length: 60 }, () => [30 + p.next() * (w - 80), horizon + 60 + p.next() * (h - horizon - 70)] as const).find(
    ([px, py]) => free(px, py, 32) && placed.every(([qx, qy, qr]) => Math.abs(px - qx) > qr + 26 || py - qy > 34 || qy - py > qr * 2.7 + 6),
  );
  if (spot) out.push(...dog(...spot));
  return out;
}

/** Front wall with its board, windows and a quiet floor. */
export function classroom({ wall }: Seating, w: number, h: number, [fill, edge]: [string, string]): Shape[] {
  const bw = Math.min(w * 0.5, 340),
    bx = (w - bw) / 2,
    bh = wall - 22,
    ww = Math.min(60, w * 0.14),
    wh = wall - 30,
    win = (x: number): Shape[] => [
      flat(box(x - ww / 2 - 3, 9, ww + 6, wh + 6), '#ffffff'),
      flat(box(x - ww / 2, 12, ww, wh), '#bcd8df'),
      flat(poly(x - ww / 2, 12 + wh, x - ww / 2, 12 + wh * 0.5, x + ww * 0.2, 12, x + ww / 2, 12, x - ww * 0.2, 12 + wh), '#d6e8ec'),
      stroke(`M${x} 12v${wh}`, 2, '#ffffff'),
    ];
  return [
    flat(box(0, 0, w, wall), mix(fill, '#ffffff', 0.45)),
    flat(box(0, wall, w, h - wall), '#f3eee6'),
    flat(box(0, wall - 5, w, 5), '#ffffff'),
    flat(box(0, wall, w, 5), '#1b2b2f12'),
    ...win(bx / 2),
    ...win(w - bx / 2),
    flat(box(bx - 3, 7, bw + 6, bh + 6), '#c9a57b'),
    flat(box(bx, 10, bw, bh), '#2f6a59'),
    flat(poly(bx, 10, bx + bw * 0.5, 10, bx + bw * 0.24, 10 + bh, bx, 10 + bh), '#39786a'),
    stroke(line(bx + 12, 20, bx + bw * 0.34, 20) + line(bx + 12, 28, bx + bw * 0.24, 28), 1.6, '#dcece6'),
    flat(box(bx + bw * 0.62, 10 + bh - 3, bw * 0.16, 3), '#ffffff'),
    flat(box(bx + bw * 0.82, 10 + bh - 3, bw * 0.05, 3), edge),
  ];
}

export interface District {
  h: number;
  /** The building of each school. */
  at: Anchor[];
  /** The free ground beside it, for its name and courses. */
  beside: Anchor[];
  back: Shape[];
}
/**
 * The neighbourhood seen from above: a street under every front door, side streets that join them, blocks and trees.
 * One school per row, left and right in turn, so names never sit on a drawing.
 */
export function district(n: number, w: number, row: number): District {
  const top = 14,
    h = top + Math.max(1, n) * row + 10,
    bw = Math.min(190, w * 0.43),
    // Between a school and its name there is room for the side street
    lane = 34,
    bh = (bw * 190) / 240,
    p = picker(`barrio${n}`),
    left = (i: number) => i % 2 === 0,
    at = Array.from({ length: n }, (_, i) => ({ x: left(i) ? 10 : w - bw - 10, y: top + (i + 1) * row - bh - 26, w: bw, h: bh })),
    beside = at.map((a, i) => ({ x: left(i) ? a.x + bw + lane : 12, y: top + i * row, w: w - bw - lane - 22, h: row - 40 })),
    streetX = at.map((a, i) => (left(i) ? a.x + bw + lane / 2 : a.x - lane / 2)),
    ASPHALT = '#ffffff',
    KERB = '#cfdcd6';
  const road = at.map(a => `M-30 ${a.y + a.h * 0.965 + 9}H${w + 30}`).join('');
  const cross = at
    .slice(1)
    .map((a, i) => `M${streetX[i + 1]} ${at[i]!.y + at[i]!.h * 0.965 + 9}V${a.y + a.h * 0.965 + 9}`)
    .join('');
  const homes: Shape[] = [];
  for (let i = 0; i < n; i++) {
    const b = beside[i]!,
      y = at[i]!.y + at[i]!.h * 0.965 - 1;
    // Trees along the pavement on the side of the name
    for (let k = 0; k < 3; k++) {
      const x = b.x + b.w * (0.16 + k * 0.36) + (p.next() - 0.5) * 12;
      if (Math.abs(x - (streetX[i + 1] ?? -99)) > 22) homes.push(...shade(x, y + 40 + p.next() * 4, 6.5 + p.next() * 2));
    }
  }
  return {
    h,
    at,
    beside,
    back: [
      flat(box(0, 0, w, h), '#e3ede6'),
      ...at.map((a, i) =>
        flat(
          slope(left(i) ? -40 : streetX[i]! + 13, a.y - 6, streetX[i]! * (left(i) ? 1 : -1) + (left(i) ? 27 : w + 27), a.h * 0.965 + 5),
          '#d5e5d8',
        ),
      ),
      stroke(cross, 20, KERB),
      stroke(road, 20, KERB),
      stroke(cross, 16, ASPHALT),
      stroke(road, 16, ASPHALT),
      stroke(dashes(cross), 1.3, '#b9c8c2'),
      ...at.map(a => stroke(dashed(-4, a.y + a.h * 0.965 + 9, w + 4), 1.3, '#b9c8c2')),
      ...homes,
    ].filter(x => x.d),
  };
}
/** A rounded lawn. */
const slope = (x: number, y: number, w: number, h: number) => {
  const r = 26;
  return `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}H${x}V${y + r}Q${x} ${y} ${x + r} ${y}z`;
};
const dashed = (x0: number, y: number, x1: number) => {
  let d = '';
  for (let x = x0; x < x1; x += 15) d += `M${x} ${y}h7`;
  return d;
};
const dashes = (road: string) =>
  [...road.matchAll(/M([\d.-]+) ([\d.-]+)V([\d.-]+)/g)]
    .map(m => {
      let d = '';
      for (let y = +m[2]! + 14; y < +m[3]! - 14; y += 15) d += `M${m[1]} ${y}v7`;
      return d;
    })
    .join('');

/** The burst behind a shout. */
export function burst(w: number, h: number, points = 16): string {
  const p: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2,
      k = i % 2 ? 0.74 : i % 4 ? 1 : 0.92;
    p.push(w / 2 + Math.cos(a) * (w / 2 - 2) * k, h / 2 + Math.sin(a) * (h / 2 - 2) * k);
  }
  return poly(...p);
}
