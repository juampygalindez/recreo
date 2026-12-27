import { box, flat, mix, oval, poly, stroke, type Shape } from './pen.ts';

export const SCHOOL = { w: 240, h: 190 };
export interface SchoolSpec {
  /** Darker colour of each course; the first ones paint doors and awnings. */
  colors: string[];
  /** Whether it already has students. */
  people: boolean;
}
const GLASS = '#9fc3cf',
  GLARE = '#c4dde3',
  FRAME = '#f7f8f6',
  DUSK = '#1b2b2f',
  GROUND = 172;

/** A wall and the same wall turned away from the light. The side goes up and to the right by `d`. */
const block = (x: number, y: number, w: number, h: number, d: number, color: string): Shape[] => [
  flat(box(x, y, w, h), color),
  flat(poly(x + w, y, x + w + d, y - d * 0.45, x + w + d, y + h - d * 0.45, x + w, y + h), mix(color, DUSK, 0.24)),
];
const slab = (x: number, y: number, w: number, d: number, color: string): Shape =>
  flat(poly(x, y, x + d, y - d * 0.45, x + w + d, y - d * 0.45, x + w, y), color);
/** Windows with their frame, the shade of the lintel and one glare. */
const windows = (at: number[][], w: number, h: number): Shape[] => {
  const all = (f: (x: number, y: number) => string) => at.map(([x, y]) => f(x!, y!)).join('');
  return [
    flat(
      all((x, y) => box(x - 1.8, y - 1.8, w + 3.6, h + 3.6)),
      FRAME,
    ),
    flat(
      all((x, y) => box(x, y, w, h)),
      GLASS,
    ),
    flat(
      all((x, y) => poly(x, y + h, x, y + h * 0.45, x + w * 0.75, y, x + w, y, x + w, y + h * 0.12, x + w * 0.28, y + h)),
      GLARE,
    ),
    flat(
      all((x, y) => box(x, y, w, 2.4)),
      '#6f98a6',
    ),
    stroke(
      all((x, y) => `M${x + w / 2} ${y}v${h}M${x} ${y + h * 0.4}h${w}`),
      1.3,
      FRAME,
    ),
    flat(
      all((x, y) => box(x - 3, y + h + 1.8, w + 6, 2.6)),
      '#c9cfca',
    ),
  ];
};
const flag = (x: number, y: number, pole: number): Shape[] => [
  stroke(`M${x} ${y}V${y + pole}`, 1.8, '#8d9a99'),
  flat(`M${x + 1} ${y + 1}q8 -3 15 0t14 0v5q-7 3 -14 0t-15 0z`, '#86b9d6'),
  flat(`M${x + 1} ${y + 6}q8 -3 15 0t14 0v5q-7 3 -14 0t-15 0z`, '#ffffff'),
  flat(`M${x + 1} ${y + 11}q8 -3 15 0t14 0v5q-7 3 -14 0t-15 0z`, '#86b9d6'),
  flat(oval(x + 15.5, y + 8.5, 1.9), '#dba93f'),
];
export const tree = (x: number, y: number, r: number): Shape[] => [
  flat(oval(x + r * 0.35, y + 1, r * 0.95, r * 0.24), '#1b2b2f1c'),
  stroke(`M${x} ${y}V${y - r * 1.1}M${x} ${y - r * 0.6}l${r * 0.35} ${-r * 0.5}`, Math.max(1.6, r * 0.16), '#7d6650'),
  flat(oval(x, y - r * 1.75, r, r * 0.95) + oval(x + r * 0.55, y - r * 1.35, r * 0.68, r * 0.6), '#5d8f6c'),
  flat(oval(x - r * 0.18, y - r * 1.92, r * 0.78, r * 0.7), '#78a883'),
  flat(oval(x - r * 0.36, y - r * 2.12, r * 0.4, r * 0.32), '#93bd99'),
];
const door = (x: number, y: number, w: number, h: number, c: string): Shape[] => [
  flat(box(x - 2.5, y - 2.5, w + 5, h + 2.5), FRAME),
  flat(box(x, y, w, h), c),
  flat(box(x, y, w, 3), mix(c, DUSK, 0.35)),
  flat(box(x + 3.5, y + 8, w / 2 - 6, h * 0.36) + box(x + w / 2 + 2.5, y + 8, w / 2 - 6, h * 0.36), GLARE),
  stroke(`M${x + w / 2} ${y}v${h}`, 1.2, mix(c, DUSK, 0.4)),
  stroke(`M${x + w / 2 - 3} ${y + h * 0.58}v5M${x + w / 2 + 3} ${y + h * 0.58}v5`, 1.3, '#e8d9a8'),
];
const steps = (x: number, w: number): Shape[] => [
  flat(box(x, GROUND - 6, w, 3.2), '#e6e8e3'),
  flat(box(x - 4, GROUND - 2.8, w + 8, 3.6), '#d3d8d2'),
];
/** Pupils in white smocks on the pavement. */
const kids = (x: number): Shape[] =>
  (
    [
      [0, '#3b2a22', '#eec1a0', '#b0506e', 1],
      [13, '#2a2523', '#b97f58', '#4f7fa0', 0.92],
      [31, '#8d6239', '#f6d3bd', '#557c34', 1.04],
    ] as const
  ).flatMap(([dx, hair, skin, bag, k]) => {
    const a = x + dx,
      y = GROUND + 8;
    return [
      flat(oval(a + 2, y + 0.5, 6, 1.6), '#1b2b2f22'),
      stroke(`M${a - 1.7} ${y - 9 * k}V${y - 0.5}M${a + 1.7} ${y - 9 * k}V${y - 0.5}`, 2.2, '#40525a'),
      flat(oval(a - 3.6, y - 17 * k, 2.4, 4.2 * k), bag),
      flat(`M${a - 3} ${y - 22 * k}h6l1.800 ${14 * k}h-9.600z`, '#ffffff'),
      flat(`M${a + 1} ${y - 22 * k}h2l1.800 ${14 * k}h-3.600z`, '#dfe6e6'),
      flat(oval(a, y - 25.5 * k, 3.1, 3.7), skin),
      flat(`M${a - 3.4} ${y - 25 * k}q-0.500 -5 3.400 -5t3.400 4.500q-3 0.200 -4.200 -1.700q-0.600 1.800 -2.600 2.200z`, hair),
    ];
  });

/** The state school of every town: a high central body, pilasters and two long wings. */
function classic(c: string, c2: string): Shape[] {
  const wall = '#ecdcc0';
  return [
    ...block(16, 96, 72, 76, 0, wall),
    ...block(152, 96, 66, 76, 14, wall),
    slab(14, 96, 74, 12, '#c9a88a'),
    slab(152, 96, 68, 14, '#c9a88a'),
    flat(box(14, 94, 76, 5) + box(150, 94, 70, 5), '#f7eedd'),
    flat(box(16, 160, 72, 12) + box(152, 160, 66, 12), '#d4c0a0'),
    ...windows(
      [
        [26, 110],
        [47, 110],
        [68, 110],
        [160, 110],
        [180, 110],
        [200, 110],
      ],
      12,
      34,
    ),
    ...flag(120, 14, 40),
    ...block(86, 70, 66, 102, 13, '#f4e8d2'),
    slab(82, 70, 74, 14, '#bfa183'),
    flat(box(82, 66, 74, 6), '#fbf5e8'),
    flat(poly(84, 66, 119, 46, 154, 66), '#e3d0b0'),
    flat(poly(92, 63.5, 119, 48.5, 146, 63.5), '#f4e8d2'),
    flat(oval(119, 58.5, 4.6), '#ffffff'),
    stroke('M119 56V58.500l2 1.300', 1, '#51646a'),
    flat(box(90, 74, 6, 92) + box(142, 74, 6, 92) + box(103, 74, 4, 40) + box(131, 74, 4, 40), '#fffaf0'),
    flat(box(96, 74, 2, 92) + box(148, 74, 2, 92) + box(107, 74, 1.6, 40) + box(135, 74, 1.6, 40), '#d8c6a6'),
    ...windows([[112, 82]], 14, 26),
    flat(box(100, 116, 38, 5), c2),
    ...door(105, 126, 28, 40, c),
    ...steps(98, 42),
    ...tree(18, 178, 11),
    ...tree(222, 177, 12),
  ];
}
/** Two floors of plaster and long bands of windows: the institute downtown. */
function town(c: string, c2: string): Shape[] {
  const wall = '#dfe5e6';
  return [
    ...flag(176, 22, 34),
    ...block(40, 56, 150, 116, 20, wall),
    slab(37, 56, 156, 21, '#b4c0c2'),
    flat(box(37, 51, 156, 6), '#f3f6f6'),
    flat(poly(193, 51, 213, 42, 213, 48, 193, 57), '#c3cdcf'),
    ...block(96, 44, 34, 128, 0, mix(c2, '#ffffff', 0.55)),
    flat(box(94, 40, 38, 5), '#f3f6f6'),
    ...windows(
      [
        [48, 68],
        [68, 68],
        [138, 68],
        [158, 68],
        [48, 106],
        [68, 106],
        [138, 106],
        [158, 106],
      ],
      15,
      24,
    ),
    flat(poly(195, 66, 205, 61.5, 205, 84, 195, 88.5) + poly(195, 104, 205, 99.5, 205, 122, 195, 126.5), '#7fa3af'),
    ...windows(
      [
        [106, 54],
        [106, 84],
      ],
      14,
      20,
    ),
    flat(box(40, 97, 56, 3) + box(130, 97, 60, 3), '#c6d0d1'),
    flat(box(40, 142, 56, 30) + box(130, 142, 60, 30), '#c9d2d3'),
    ...windows(
      [
        [50, 147],
        [72, 147],
        [142, 147],
        [164, 147],
      ],
      15,
      13,
    ),
    flat(poly(88, 116, 138, 116, 144, 122, 82, 122), c2),
    flat(box(82, 122, 62, 3), mix(c2, DUSK, 0.3)),
    ...door(99, 129, 28, 37, c),
    ...steps(92, 42),
    ...tree(24, 178, 14),
    ...tree(222, 178, 10),
  ];
}
/** Brick, a sawtooth roof and a water tank: the technical school. */
function works(c: string, c2: string): Shape[] {
  const brick = '#c98d72',
    tooth = (x: number): Shape[] => [
      flat(poly(x, 88, x, 60, x + 44, 88), '#a9b6b6'),
      flat(poly(x + 3, 86, x + 3, 66, x + 9, 70, x + 9, 86), GLASS),
      flat(poly(x, 60, x + 16, 53, x + 60, 81, x + 44, 88), '#879797'),
    ];
  let rows = '';
  for (let y = 98; y < 168; y += 9) for (let x = 24 + ((y / 9) % 2 ? 7 : 0); x < 206; x += 34) rows += `M${x} ${y}h8`;
  return [
    stroke('M196 84V52M214 84V52M196 80L214 56M214 80L196 56', 1.9, '#7d8c8c'),
    flat(box(191, 30, 28, 24), mix(c2, '#ffffff', 0.35)),
    flat(box(207, 30, 12, 24), mix(c2, '#ffffff', 0.12)),
    flat(oval(205, 30, 14, 4), mix(c2, '#ffffff', 0.6)),
    ...[142, 101, 60, 19].flatMap(tooth),
    ...block(19, 87, 184, 85, 16, brick),
    stroke(rows, 1.3, '#b57a60'),
    flat(box(17, 84, 188, 5), '#eef0ed'),
    flat(poly(205, 84, 220, 77, 220, 82, 205, 89), '#c3cdcb'),
    ...windows(
      [
        [28, 104],
        [54, 104],
        [146, 104],
        [174, 104],
      ],
      20,
      30,
    ),
    flat(box(84, 92, 54, 80), '#eef0ed'),
    flat(box(130, 92, 8, 80), '#d6dcd9'),
    flat(gear(111, 106, 7.5), c2),
    flat(oval(111, 106, 2.9), '#eef0ed'),
    ...door(96, 122, 30, 44, c),
    flat(box(90, 116, 42, 4), mix(c, DUSK, 0.2)),
    ...steps(90, 42),
    ...flag(152, 52, 34),
    ...tree(14, 178, 10),
    ...tree(223, 178, 11),
  ];
}
function gear(x: number, y: number, r: number) {
  const p: number[] = [];
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) / 32) * Math.PI * 2,
      k = i % 4 < 2 ? r : r * 0.76;
    p.push(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  return poly(...p);
}
/** One pitched roof, a gallery and a bell: the school at the edge of town. */
function country(c: string, c2: string): Shape[] {
  const post = (x: number) => box(x, 122, 3.6, 46);
  return [
    ...tree(40, 164, 24),
    ...flag(212, 74, 100),
    ...block(54, 100, 126, 72, 20, '#f1ede3'),
    flat(poly(180, 100, 200, 91, 190, 74), '#cfcabd'),
    flat(poly(46, 104, 66, 66, 176, 66, 190, 104), '#b9654f'),
    flat(poly(176, 66, 190, 104, 208, 95, 196, 66), '#96503e'),
    stroke('M60 100l14 -31M80 100l10 -31M100 100l6 -31M121 100V69M142 100l-6 -31M162 100l-10 -31M178 100l-12 -31', 1, '#a65845'),
    flat(box(112, 48, 18, 20), '#f7f4ec'),
    flat(box(125, 48, 5, 20), '#d9d4c7'),
    flat(poly(108, 49, 121, 38, 134, 49), '#a65845'),
    flat('M116.500 64q0 -9 4.500 -9t4.500 9z', '#d6a94b'),
    ...windows(
      [
        [64, 124],
        [146, 124],
      ],
      22,
      22,
    ),
    ...door(107, 126, 28, 40, c),
    flat(poly(48, 116, 54, 108, 182, 108, 188, 116), c2),
    flat(box(48, 116, 140, 3), mix(c2, DUSK, 0.3)),
    flat(box(54, 119, 126, 5), '#1b2b2f1f'),
    flat(post(52) + post(96) + post(141) + post(181), '#8a7360'),
    ...steps(99, 44),
    ...tree(225, 178, 9),
  ];
}
const KINDS = [classic, town, works, country];
/** `kind` follows the order of the schools, so neighbours never look the same. */
export function school({ colors, people }: SchoolSpec, kind: number): Shape[] {
  const a = colors[0] ?? '#4f7fa0',
    b = colors[1] ?? '#8f6b12';
  return [
    flat(poly(10, GROUND, 236, GROUND, 226, GROUND + 6, 20, GROUND + 6), '#1b2b2f16'),
    ...KINDS[kind % KINDS.length]!(a, b),
    ...(people ? kids(kind % 2 ? 62 : 160) : []),
  ];
}
