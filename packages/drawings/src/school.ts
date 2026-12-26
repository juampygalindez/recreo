import { box, screen, flat, INK, inked, line, oval, PAPER, poly, puff, stroke, type Shape } from './pen.ts';

export const SCHOOL = { w: 240, h: 190 };
export interface SchoolSpec {
  /** Darker colour of each course; the first ones paint doors and awnings. */
  colors: string[];
  /** Whether it already has students. */
  people: boolean;
}
const GLASS = '#a9dcef',
  ROOF = '#d9583c',
  GROUND = 172;

const flag = (x: number, y: number, pole = 40): Shape[] => [
  stroke(line(x, y - 40, x, y - 40 + pole), 3),
  inked(`M${x} ${y - 40}q8 -5 16 -1t16 -1v19q-8 4 -16 1t-16 1z`, '#7cc4e8', 2),
  flat(`M${x + 1} ${y - 33}q8 -5 15.500 -1t14.500 -1v6q-7 4 -14.500 1t-15.500 1z`, PAPER),
  inked(oval(x + 16, y - 30.5, 2.4), '#f7b52c', 1),
  inked(oval(x, y - 41, 2.4), '#f7b52c', 1.6),
];
/** A window with its reflection. */
const windows = (at: [number, number][], w: number, h: number, arched = false): Shape[] => {
  const pane = at
    .map(([x, y]) => (arched ? `M${x} ${y + h}v${-h + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w / 2}z` : box(x, y, w, h)))
    .join('');
  return [
    inked(pane, GLASS, 2.2),
    stroke(at.map(([x, y]) => `M${x + w / 2} ${y + 1}v${h - 1}M${x} ${y + h * 0.5}h${w}`).join(''), 1.5),
    stroke(at.map(([x, y]) => `M${x + 3} ${y + h * 0.42}l${w * 0.22} ${-h * 0.2}`).join(''), 1.6, PAPER),
    inked(at.map(([x, y]) => box(x - 2.5, y + h, w + 5, 4)).join(''), PAPER, 1.8),
  ];
};
/** The shaded side of a wall, printed with dots. */
const shade = (x: number, y: number, w: number, h: number, ink = '#15233b55') =>
  screen(x + 2, y + 3, x + w - 2, y + h - 3, 5, a => ((a - x) / w) * 2.1 - 0.5, ink);
const shadow = (x: number, w: number): Shape => flat(oval(x + w / 2 + 6, GROUND + 3, w / 2 + 12, 9), '#4f8f3a');

/** Pupils in white smocks, on their way in. */
function kids(x: number): Shape[] {
  const kid = (a: number, skin: string, hair: string, bag: string, step: number): Shape[] => [
    inked(oval(a - 6, GROUND - 8, 4.4, 6), bag, 1.7),
    stroke(`M${a - 2} ${GROUND + 3}l${-step} 8M${a + 3} ${GROUND + 3}l${step} 8`, 2.8),
    inked(`M${a - 4} ${GROUND - 14}h9l4 18h-16z`, PAPER, 1.9),
    inked(oval(a + 1, GROUND - 21, 7, 7.4), skin, 1.9),
    inked(`M${a - 6.5} ${GROUND - 20}q-1 -11 8 -10.500t6.500 7q-7 -1 -9 -2t-5.500 5.500z`, hair, 1.6),
    flat(oval(a + 4, GROUND - 21, 1.1, 1.4), INK),
    inked(oval(a + 7.6, GROUND - 19, 1.8, 1.6), skin, 1.3),
  ];
  return [
    ...kid(x, '#f8c79c', '#26283a', '#e2475a', 2),
    ...kid(x + 21, '#b97a4f', '#4a2f27', '#4aa3c9', 3),
    ...kid(x + 41, '#ffd9b8', '#e6b04a', '#8cc46c', 1),
  ];
}
const bush = (x: number, r: number): Shape[] => [
  inked(puff(x, GROUND - r * 0.45, r, r * 0.72, 8, 0.2), '#6fb04a', 2.2),
  ...screen(x - r * 0.4, GROUND - r * 0.5, x + r * 0.9, GROUND + r * 0.1, 4, (a, b) => (a - x) * 0.06 + (b - GROUND + r) * 0.06, '#3f7d34'),
];

/** The public school of every postcard: pediment, clock, columns and two long wings. */
function classic(c: string, c2: string): Shape[] {
  return [
    shadow(12, 214),
    ...flag(120, 44),
    inked(box(14, 92, 212, 80), '#ffe1a6'),
    ...shade(160, 92, 66, 80),
    inked(poly(8, 92, 20, 74, 220, 74, 232, 92), ROOF),
    stroke('M30 91l7 -16M50 91l5 -16M70 91l3 -16M170 91l-3 -16M190 91l-5 -16M210 91l-7 -16', 1.4),
    inked(box(10, 160, 220, 12), '#e9b872', 2),
    ...windows(
      [
        [24, 106],
        [48, 106],
        [174, 106],
        [198, 106],
      ],
      17,
      38,
      true,
    ),
    inked(box(80, 74, 80, 98), PAPER),
    ...shade(138, 78, 22, 90),
    inked(poly(72, 76, 120, 40, 168, 76), '#ffd07a'),
    inked(oval(120, 62, 9), PAPER),
    stroke('M120 62v-5.500M120 62l4 2', 2),
    inked(box(76, 76, 88, 9), '#ffe1a6', 2),
    inked('M104 172v-42a16 16 0 0 1 32 0v42z', c),
    stroke('M120 115v57M104 131h32', 2),
    flat(oval(116, 148, 1.8) + oval(124, 148, 1.8), '#f7b52c'),
    inked(box(86, 85, 9, 82) + box(145, 85, 9, 82), PAPER, 2),
    stroke('M89 92v70M92 92v70M148 92v70M151 92v70', 1, '#b9c4cf'),
    inked(box(96, 168, 48, 5) + box(90, 173, 60, 6), '#dfe5ea', 2),
    inked(box(98, 94, 44, 11), c2, 1.8),
    stroke('M104 99.500h32', 2, PAPER),
    ...bush(24, 14),
    ...bush(216, 17),
  ];
}
/** Two floors, balconies and a slate roof: the institute downtown. */
function town(c: string, c2: string): Shape[] {
  const awning = (x: number): Shape[] => [
    inked(`M${x} 124h34l5 13q-5 5 -11 0q-5.500 5 -11 0q-5.500 5 -11 0q-6 5 -11 0z`, c2, 2),
    stroke(`M${x + 11} 125l-1.500 12M${x + 23} 125l1.500 12`, 4, PAPER),
  ];
  return [
    shadow(30, 184),
    ...flag(180, 42),
    inked(poly(40, 62, 54, 34, 190, 34, 204, 62), '#5b7fa3'),
    ...screen(110, 37, 198, 60, 5, (a, b) => (a < 202 - (62 - b) * 0.5 ? (a - 105) * 0.02 : 0), INK),
    stroke('M44 55h156M48 48h148M51 41h142', 1.2),
    inked('M72 62v-17a9 9 0 0 1 18 0v17zM113 62v-17a9 9 0 0 1 18 0v17zM154 62v-17a9 9 0 0 1 18 0v17z', PAPER),
    inked('M77 60v-14a4 4 0 0 1 8 0v14zM118 60v-14a4 4 0 0 1 8 0v14zM159 60v-14a4 4 0 0 1 8 0v14z', GLASS, 1.6),
    inked(box(38, 62, 168, 110), '#ffd3c4'),
    ...shade(150, 66, 56, 104),
    inked(box(34, 60, 176, 8), PAPER, 2),
    ...windows(
      [
        [54, 76],
        [90, 76],
        [138, 76],
        [174, 76],
      ],
      18,
      28,
    ),
    stroke('M49 112v-10h28v10M54 102v10M59 102v10M64 102v10M69 102v10M133 112v-10h28v10M138 102v10M143 102v10M148 102v10M153 102v10', 1.8),
    inked(box(34, 112, 176, 6), PAPER, 2),
    ...windows(
      [
        [54, 138],
        [172, 138],
      ],
      18,
      22,
    ),
    ...awning(46),
    ...awning(164),
    inked(box(102, 122, 38, 50), PAPER),
    inked(box(107, 128, 28, 44), c),
    stroke('M121 128v44M111 134h6v12h-6zM125 134h6v12h-6z', 1.8),
    inked(box(96, 168, 50, 5), '#dfe5ea', 2),
    inked(poly(212, 172, 216, 122, 221, 122, 222, 172), '#a86a3d', 2),
    inked(puff(219, 104, 18, 21, 10), '#a98be0'),
    ...screen(216, 98, 236, 124, 4.5, (a, b) => (a - 212) * 0.05 + (b - 104) * 0.04, '#6f4fb4'),
    ...bush(36, 13),
  ];
}
/** Sawtooth roof, brick and a water tank: the technical school. */
function works(c: string, c2: string): Shape[] {
  const tooth = (x: number) => poly(x, 86, x, 48, x + 46, 86);
  return [
    shadow(14, 216),
    stroke('M196 90V62M220 90V62M196 86L220 66M220 86L196 66', 2.6),
    inked('M192 40h32v24q-16 6 -32 0z', c2),
    inked('M190 40Q208 26 226 40z', '#dfe8ee'),
    ...screen(207, 43, 222, 64, 4, a => (a - 204) * 0.09, INK),
    inked(box(30, 30, 15, 60), '#c9553b'),
    stroke('M30 38h15M30 44h15', 2, PAPER),
    inked(puff(46, 16, 10, 6, 7) + puff(62, 8, 6, 4, 6), PAPER, 2),
    inked(tooth(20) + tooth(66) + tooth(112) + tooth(158), '#5f9c8b'),
    inked(
      poly(24, 82, 24, 58, 32, 65, 32, 82) +
        poly(70, 82, 70, 58, 78, 65, 78, 82) +
        poly(116, 82, 116, 58, 124, 65, 124, 82) +
        poly(162, 82, 162, 58, 170, 65, 170, 82),
      GLASS,
      1.8,
    ),
    inked(box(16, 86, 212, 86), '#e98a66'),
    stroke('M22 96h10M27 101h10M56 164h11M62 159h10M88 95h9M93 100h10M190 96h11M196 101h10M160 164h11M206 162h10M24 160h9', 1.7, '#a84a30'),
    ...shade(166, 90, 62, 80),
    ...windows(
      [
        [28, 108],
        [58, 108],
        [164, 108],
        [194, 108],
      ],
      24,
      34,
    ),
    inked(box(12, 84, 220, 7), PAPER, 2),
    inked(box(92, 98, 62, 74), PAPER),
    inked(box(99, 124, 48, 48), c),
    stroke('M99 134h48M99 144h48M99 154h48M99 163h48', 1.7),
    inked(gear(123, 110, 10), '#f7b52c', 2),
    inked(oval(123, 110, 3.6), PAPER, 1.8),
    ...flag(154, 84),
    ...bush(20, 12),
    ...bush(222, 14),
  ];
}
function gear(x: number, y: number, r: number) {
  const p: number[] = [];
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) / 32) * Math.PI * 2,
      k = i % 4 < 2 ? r : r * 0.74;
    p.push(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  return poly(...p);
}
/** One gable, a gallery and a bell: the school down the dirt road. */
function country(c: string, c2: string): Shape[] {
  return [
    shadow(26, 190),
    inked(poly(24, 172, 28, 104, 36, 104, 36, 172), '#a86a3d', 2),
    inked(puff(32, 84, 26, 25, 11, 0.3), '#7dbb52'),
    ...screen(24, 76, 58, 108, 5, (a, b) => (a - 24) * 0.04 + (b - 84) * 0.045, '#3f7d34'),
    ...flag(208, 118, 94),
    inked(box(50, 100, 142, 72), PAPER),
    ...shade(140, 104, 52, 66),
    inked(poly(42, 102, 66, 62, 176, 62, 200, 102), '#e0604a'),
    stroke('M56 101l19 -38M74 101l13 -38M92 101l8 -38M150 101l-8 -38M168 101l-13 -38M186 101l-19 -38', 1.8, '#a8372a'),
    inked(poly(84, 102, 121, 48, 158, 102), PAPER),
    inked('M112 92v-14a9 9 0 0 1 18 0v14z', '#5b7fa3', 2),
    inked('M115 88q0 -11 6 -11t6 11h2v2h-16v-2z', '#f7b52c', 1.8),
    ...windows(
      [
        [62, 114],
        [162, 114],
      ],
      20,
      28,
    ),
    inked('M106 172v-38a15 15 0 0 1 30 0v38z', c),
    stroke('M121 120v52', 1.8),
    flat(oval(117, 150, 1.7) + oval(125, 150, 1.7), '#f7b52c'),
    inked(box(50, 162, 56, 10) + box(136, 162, 56, 10), c2, 2),
    inked(box(98, 169, 46, 5), '#dfe5ea', 2),
    ...bush(196, 13),
  ];
}
const KINDS = [classic, town, works, country];
/** `kind` follows the order of the schools, so neighbours never look the same. */
export function school({ colors, people }: SchoolSpec, kind: number): Shape[] {
  const a = colors[0] ?? '#3b8fb5',
    b = colors[1] ?? '#f7b52c';
  return [...KINDS[kind % KINDS.length]!(a, b), ...(people ? kids(kind % 2 ? 58 : 158) : [])];
}
