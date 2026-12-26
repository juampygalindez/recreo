import type { Ground, Seating } from './layout.ts';
import { box, screen, flat, INK, inked, line, oval, PAPER, picker, poly, puff, stroke, type Shape } from './pen.ts';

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

/** Front wall with its board, windows and a wooden floor. */
export function classroom({ wall }: Seating, w: number, h: number, [fill, edge]: [string, string]): Shape[] {
  const bw = Math.min(w * 0.46, 330),
    bx = (w - bw) / 2,
    bh = wall - 20,
    out: Shape[] = [
      flat(box(0, 0, w, wall), fill),
      ...screen(0, 2, w, wall - 4, 8, (_, y) => (y / wall) * 2.6, edge + '77'),
      flat(box(0, wall, w, h - wall), '#f8dfb0'),
    ];
  // Floorboards
  let boards = '';
  const step = Math.max(34, (h - wall) / 14);
  for (let y = wall + step, i = 0; y < h; y += step, i++) {
    boards += line(0, y, w, y);
    for (let x = (i % 2 ? 70 : 150) - 40; x < w; x += 190) boards += line(x, y - step, x, y);
  }
  out.push(stroke(boards, 1.3, '#dcae6b'));
  out.push(...screen(0, wall + (h - wall) * 0.45, w, h, 11, (_, y) => ((y - wall) / (h - wall) - 0.45) * 4.4, '#ecbf7c'));
  out.push(inked(box(-4, wall - 7, w + 8, 8), PAPER, 2.2));
  const win = (x: number): Shape[] => {
    const ww = Math.min(64, w * 0.15),
      wh = wall - 28;
    return [
      inked(box(x - ww / 2, 9, ww, wh), '#a9dcef', 2.4),
      flat(oval(x + ww * 0.12, 9 + wh * 0.72, ww * 0.2, wh * 0.14) + oval(x - ww * 0.08, 9 + wh * 0.78, ww * 0.17, wh * 0.11), PAPER),
      stroke(`M${x} 9v${wh}M${x - ww / 2} ${9 + wh / 2}h${ww}`, 2),
      stroke(`M${x - ww / 2 + 6} ${9 + wh * 0.36}l${wh * 0.18} ${-wh * 0.2}`, 2, PAPER),
      inked(box(x - ww / 2 - 4, 9 + wh, ww + 8, 4), PAPER, 1.8),
    ];
  };
  const side = bx / 2;
  out.push(...win(side), ...win(w - side));
  // The board: a sum, an apple and the date line
  out.push(
    inked(box(bx - 4, 5, bw + 8, bh + 6), '#cf8f45'),
    inked(box(bx + 2, 10, bw - 4, bh - 5), '#2f6e5b', 2),
    ...screen(bx + bw * 0.55, 13, bx + bw - 6, bh, 6, x => ((x - bx) / bw - 0.55) * 4, '#1f4f43'),
    stroke(line(bx + 12, 19, bx + bw * 0.36, 19) + line(bx + 12, 27, bx + bw * 0.26, 27), 2, '#e6f3e4'),
  );
  if (bh > 34) {
    const ax = bx + bw * 0.78,
      ay = 10 + (bh - 5) * 0.56;
    out.push(
      stroke(`M${ax} ${ay - 6}q-9 -5 -10 4t7 11q3 -1 5 0q8 -1 8 -10t-10 -5q0 -5 4 -8`, 2, '#ffd0c4'),
      stroke(line(bx + bw * 0.46, ay - 7, bx + bw * 0.46, ay + 7) + line(bx + bw * 0.46 - 7, ay, bx + bw * 0.46 + 7, ay), 2, '#ffe68a'),
    );
  }
  out.push(inked(box(bx + bw * 0.3, bh + 9, bw * 0.4, 4), PAPER, 1.8));
  return out;
}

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
