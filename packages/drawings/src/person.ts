import { box, screen, flat, INK, inked, line, oval, PAPER, picker, poly, puff, stroke, type Shape } from './pen.ts';

export type State = '' | 'A' | 'T';
export const PERSON = { w: 100, h: 100 };
const SKIN = [
    ['#ffd9b8', '#f0a583'],
    ['#f8c79c', '#dd8f63'],
    ['#e3a676', '#c07a4a'],
    ['#b97a4f', '#935632'],
    ['#8a5638', '#643a22'],
  ] as const,
  HAIR = ['#26283a', '#26283a', '#4a2f27', '#7b4a2b', '#a9632f', '#e6b04a', '#c8502d'],
  WOOD = '#f0bd74',
  WOOD2 = '#cf8f45';

function desk(paper: string): Shape[] {
  return [
    inked(poly(17, 86, 21, 86, 20, 99, 16, 99) + poly(79, 86, 83, 86, 84, 99, 80, 99), '#8d99ae', 1.8),
    inked('M7 77Q50 74 93 77L96 85Q50 88 4 85z', WOOD),
    flat('M4.6 84Q50 87 95.4 84L95 89Q50 92 5 89z', WOOD2),
    stroke('M4 85Q50 88 96 85L95.4 90Q50 93 4.6 90z', 2.4),
    stroke('M20 80.5h13M60 82h17', 1.1, WOOD2),
    inked(poly(39, 78, 59, 77.6, 62, 83.4, 38, 83.8), paper, 1.6),
  ];
}
/** Whoever is not here: the chair, the desk and a dotted outline. */
export function emptySeat(): Shape[] {
  return [inked('M31 50Q50 45 69 50L67 74H33z', '#dfe8ee', 2), stroke('M38 53v19M50 51v21M62 53v19', 1.4, '#8fa2b5'), ...desk('#ffffff')];
}

/** Hair behind the head and hair in front of it. Chosen at random by id: a name never decides how someone looks. */
function hair(kind: number, c: string, rx: number, ry: number): [Shape[], Shape[]] {
  const x = 50,
    y = 38,
    l = x - rx,
    r = x + rx,
    t = y - ry,
    shine = c === '#26283a' ? '#66709a' : PAPER,
    gloss = stroke(`M${l + 6} ${t + 9}q4 -6 10 -7`, 2, shine),
    cap = (dip: number) =>
      inked(
        `M${l - 1.5} ${y - 1}C${l - 4} ${t - 6} ${x - 12} ${t - 7} ${x} ${t - 6}S${r + 4} ${t - 6} ${r + 1.5} ${y - 1}Q${r - 2} ${y - 11} ${r - 7} ${y - 13}Q${x} ${y - 13 + dip} ${l + 7} ${y - 13}Q${l + 2} ${y - 10} ${l - 1.5} ${y - 1}z`,
        c,
      );
  switch (kind) {
    case 0: // short, combed to the side
      return [
        [],
        [
          inked(
            `M${l - 1} ${y - 2}C${l - 5} ${t - 3} ${x - 14} ${t - 9} ${x + 2} ${t - 7}Q${r - 2} ${t - 9} ${r + 3} ${t + 2}Q${r + 4} ${y - 8} ${r + 1} ${y - 2}Q${r - 2} ${y - 9} ${r - 5} ${y - 12}Q${x + 2} ${y - 8} ${x - 9} ${y - 15}Q${l + 4} ${y - 10} ${l - 1} ${y - 2}z`,
            c,
          ),
          gloss,
        ],
      ];
    case 1: // standing on end
      return [
        [],
        [
          inked(
            `M${l - 1} ${y - 3}L${l - 6} ${t + 6}L${l + 3} ${t + 5}L${l + 1} ${t - 6}L${l + 11} ${t}L${x - 3} ${t - 12}L${x + 5} ${t - 1}L${r - 5} ${t - 9}L${r - 3} ${t + 3}L${r + 6} ${t + 3}L${r + 1} ${y - 3}Q${r - 3} ${y - 11} ${x + 6} ${y - 14}Q${x - 10} ${y - 12} ${l - 1} ${y - 3}z`,
            c,
          ),
        ],
      ];
    case 2: // two bunches
      return [
        [inked(oval(l - 6, y + 1, 8, 11) + oval(r + 6, y + 1, 8, 11), c), flat(oval(l - 1, y - 7, 3) + oval(r + 1, y - 7, 3), '#e2475a')],
        [cap(3), stroke(`M${x} ${t - 5}v9`, 1.4, shine), gloss],
      ];
    case 3: // long and straight
      return [
        [inked(`M${l - 2} ${y - 6}Q${l - 6} ${y + 20} ${l - 5} ${y + 31}H${r + 5}Q${r + 6} ${y + 20} ${r + 2} ${y - 6}z`, c)],
        [cap(-1), gloss],
      ];
    case 4: // curls
      return [
        [inked(puff(x, y - 6, rx + 5, ry + 2, 11, 0.3), c)],
        [inked(puff(x, t + 5, rx + 1, 7.5, 9, 0.2), c), stroke(`M${x - 11} ${t + 3}q3 -5 6 0M${x + 3} ${t + 1}q3 -5 6 0`, 1.5, shine)],
      ];
    case 5: // bun
      return [[], [inked(oval(x + 2, t - 9, 8.5, 7.5), c), cap(0), stroke(`M${x - 2} ${t - 11}q4 -3 8 1`, 1.5, shine), gloss]];
    case 6: // fringe
      return [
        [inked(`M${l - 3} ${y - 8}Q${l - 7} ${y + 12} ${l - 1} ${y + 15}H${r + 1}Q${r + 7} ${y + 12} ${r + 3} ${y - 8}z`, c)],
        [cap(9), gloss],
      ];
    case 7: // plaits
      return [
        [
          inked(oval(l - 4, y + 9, 5.5) + oval(l - 6, y + 18, 5) + oval(r + 4, y + 9, 5.5) + oval(r + 6, y + 18, 5), c),
          inked(oval(l - 7, y + 25, 3) + oval(r + 7, y + 25, 3), '#4aa3c9', 1.6),
        ],
        [cap(2), stroke(`M${x} ${t - 5}v9`, 1.4, shine)],
      ];
    default: // shaved close
      return [
        [],
        [
          inked(
            `M${l} ${y - 4}Q${l - 2} ${t - 3} ${x} ${t - 3}T${r} ${y - 4}Q${r - 4} ${y - 13} ${x + 8} ${y - 14}H${x - 8}Q${l + 4} ${y - 13} ${l} ${y - 4}z`,
            c,
          ),
          stroke(`M${x - 9} ${t + 2}h1M${x - 2} ${t}h1M${x + 6} ${t + 2}h1`, 1.6, shine),
        ],
      ];
  }
}

export interface PersonSpec {
  id: string;
  shirt: string;
  state: State;
}
/** Someone at their desk: a caricature with a big nose, two dots for eyes and one flat colour of clothes. */
export function person({ id, shirt, state }: PersonSpec): Shape[] {
  if (state === 'A') return emptySeat();
  const p = picker(id),
    [skin, blush] = p.of(SKIN),
    colour = p.of(HAIR),
    kind = Math.floor(p.next() * 9),
    rx = 17.5 + p.next() * 7.5,
    ry = 19 + p.next() * 5,
    jaw = 0.55 + p.next() * 0.55,
    look = (p.next() - 0.5) * 11,
    nose = p.of([0, 1, 2, 3, 4]),
    mouth = p.of([0, 1, 2, 3, 4]),
    eyes = p.of([0, 0, 1, 2, 3]),
    glasses = p.next() < 0.22,
    freckles = p.next() < 0.25,
    x = 50,
    y = 38,
    nx = x + look,
    eye = y - 5,
    late = state === 'T',
    big = 4.6 + p.next() * 1.8,
    gap = eyes === 1 ? 6 : big - 0.3,
    [back, front] = hair(kind, colour, rx, ry);
  const chin = rx * jaw,
    face: Shape[] = [
      inked(oval(x - rx - 0.5, y + 2, 4.6, 5.8) + oval(x + rx + 0.5, y + 2, 4.6, 5.8), skin, 2),
      stroke(`M${x - rx - 2.5} ${y}q3 1 1 5M${x + rx + 2.5} ${y}q-3 1 -1 5`, 1.3),
      inked(
        `M${x - rx} ${y - 4}C${x - rx} ${y - ry - 6} ${x + rx} ${y - ry - 6} ${x + rx} ${y - 4}C${x + rx + 1} ${y + ry * 0.75} ${x + chin} ${y + ry} ${x} ${y + ry}S${x - rx - 1} ${y + ry * 0.75} ${x - rx} ${y - 4}z`,
        skin,
      ),
    ];
  for (const side of [-1, 1]) {
    const cx = nx + side * 13;
    if (Math.abs(cx - x) < rx - 1)
      face.push(...screen(cx - 4, y + 5, cx + 4, y + 11, 3.4, (a, b) => 1.25 - Math.hypot(a - cx, b - y - 8) * 0.2, blush));
  }
  const l = nx - gap,
    r = nx + gap,
    sight = look * 0.16;
  if (eyes === 1) face.push(flat(oval(l, eye + 1, 2.1, 3) + oval(r, eye + 1, 2.1, 3), INK));
  else {
    face.push(
      inked(oval(l, eye, big, big * 1.2) + oval(r, eye, big, big * 1.2), PAPER, 1.8),
      flat(oval(l + sight + 1.1, eye + 1.2, 1.9, 2.4) + oval(r + sight - 1.1, eye + 1.2, 1.9, 2.4), INK),
    );
    // Heavy lids, as if it were Monday
    if (eyes === 3 && !late)
      face.push(inked([l, r].map(a => `M${a - big} ${eye - 1}A${big} ${big * 1.2} 0 0 1 ${a + big} ${eye - 1}z`).join(''), skin, 1.8));
  }
  const brow = eye - big * 1.2 - 2.6,
    dark = colour === '#e6b04a' ? '#8a5f18' : INK;
  if (kind !== 6)
    face.push(
      stroke(
        late
          ? `M${l - 4} ${brow + 1}l6 -3M${r + 4} ${brow + 1}l-6 -3`
          : eyes === 2
            ? `M${l - 4} ${brow - 2}q4 -3 7 1M${r - 3} ${brow + 1}h7`
            : `M${l - 4} ${brow}q3 -3 7 -1M${r - 3} ${brow - 1}q4 -2 7 1`,
        2.6,
        dark,
      ),
    );
  if (freckles)
    face.push(
      flat(
        [-1, 1].map(s => oval(nx + s * 11.5, y + 3, 0.95) + oval(nx + s * 8.5, y + 5, 0.95) + oval(nx + s * 13, y + 6, 0.95)).join(''),
        blush,
      ),
    );
  const ny = y + 3,
    my = y + 13,
    turn = look < 0 ? -1 : 1;
  face.push(
    ...(late
      ? [inked(oval(nx, my + 1, 3.8, 3.4), '#7d2434', 1.9)]
      : mouth === 0
        ? [stroke(`M${nx - 9} ${my - 2}q9 9 18 0M${nx - 10} ${my - 3}l2.500 1M${nx + 10} ${my - 3}l-2.500 1`, 2)]
        : mouth === 1
          ? [
              inked(`M${nx - 9} ${my - 2}q9 3 18 0q-1 8.500 -9 8.500t-9 -8.500z`, '#7d2434', 2),
              flat(`M${nx - 4.5} ${my + 5}q4.500 -4 9 0q-4.500 3 -9 0z`, '#ef8468'),
            ]
          : mouth === 2
            ? [stroke(`M${nx - turn * 4} ${my + 1}q${turn * 6} 3 ${turn * 11} -4`, 2.2)]
            : mouth === 3
              ? [
                  inked(`M${nx - 8.5} ${my - 1}q8.500 3 17 0q-1 6.500 -8.500 6.500t-8.500 -6.500z`, PAPER, 2),
                  stroke(`M${nx} ${my + 0.5}v4.500`, 1.2),
                ]
              : [
                  inked(`M${nx - 7} ${my}q7 2 14 0q-2 4.500 -7 4.500t-7 -4.500z`, '#7d2434', 1.9),
                  inked(box(nx - 2.6, my + 0.6, 5.2, 3), PAPER, 1),
                ]),
    // The nose carries the caricature
    inked(
      nose === 0
        ? oval(nx, ny, 7, 5.4)
        : nose === 1
          ? `M${nx - 2.5} ${ny - 7}Q${nx + turn * 6 - 1} ${ny - 3} ${nx + turn * 6} ${ny + 2}Q${nx + turn * 5} ${ny + 7} ${nx - turn * 1} ${ny + 6}Q${nx - turn * 6} ${ny + 6} ${nx - turn * 4} ${ny + 1}`
          : nose === 2
            ? oval(nx + turn, ny, 8.4, 6)
            : nose === 3
              ? oval(nx, ny + 1, 4.6, 7)
              : `M${nx} ${ny - 6}L${nx + turn * 11} ${ny + 2}Q${nx + turn * 7} ${ny + 6} ${nx - turn * 2} ${ny + 4}`,
      skin,
      2.2,
    ),
  );
  if (nose === 0 || nose === 2) face.push(stroke(`M${nx - 3.5} ${ny - 2}q1.500 -2 4 -1.500`, 1.5, PAPER));
  if (glasses)
    face.push(
      stroke(
        oval(nx - 8, eye + 0.5, 7.6, 7.6) +
          oval(nx + 8, eye + 0.5, 7.6, 7.6) +
          `M${x - rx} ${eye - 1}L${nx - 15.6} ${eye}M${x + rx} ${eye - 1}L${nx + 15.6} ${eye}`,
        2.3,
        '#a3243b',
      ),
    );
  const body: Shape[] = [
    inked(`M${x - 5} 54v10h10v-10z`, skin, 2),
    inked('M23 88Q22 65 37 62L50 66L63 62Q78 65 77 88z', shirt),
    ...screen(60, 66, 74, 80, 4, (a, b) => (b > 66 + (a - 60) * 0.3 ? (a - 58) * 0.075 : 0), INK + '55'),
    inked(p.of([0, 1]) ? 'M40 61L50 68L46 73L37 64zM60 61L50 68L54 73L63 64z' : 'M39 61Q50 72 61 61L63 64Q50 77 37 64z', PAPER, 1.8),
  ];
  const hands: Shape[] = [
    inked('M25 72Q22 82 33 82L41 80L40 75L32 75L33 70z', shirt, 2),
    inked('M75 72Q78 82 67 82L59 80L60 75L68 75L67 70z', shirt, 2),
    inked(oval(41, 78, 4, 3.4) + oval(60, 78, 4, 3.4), skin, 1.8),
    stroke(line(62, 78, 70, 67), 3.4),
    stroke(line(62.6, 77, 69.4, 67.8), 1.7, '#f7b52c'),
  ];
  const extra: Shape[] = late
    ? [
        // Drops of sweat, speed lines and a clock: the way comics say "running late"
        inked(`M${x - rx - 9} 24q-5 7 0 8t0 -8zM${x - rx - 4} 13q-4 6 0 7t0 -7z`, '#bfe6f5', 1.5),
        stroke('M3 50h12M1 58h11M4 66h9', 2),
        inked(oval(86, 19, 11), PAPER, 2.4),
        stroke('M86 12.5V19l5 3', 2.2, '#c02536'),
        stroke('M78 8.5l-3 -3M94 8.5l3 -3', 2.4),
      ]
    : [];
  return [
    ...back,
    ...body,
    ...face,
    ...front,
    ...desk(PAPER).map((s, i) => (i === 5 ? { ...s, d: box(43, 78, 15, 5) } : s)),
    ...hands,
    ...extra,
  ];
}
