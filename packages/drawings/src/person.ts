import { box, flat, mix, oval, picker, poly, stroke, type Shape } from './pen.ts';

export type State = '' | 'A' | 'T' | 'J';
/** The part of the 100 by 100 sheet that is shown. */
export const PERSON = { x: 8, y: 4, w: 84, h: 84 };
/** Light, shade and lips of each skin. */
const SKIN = [
    ['#f6d3bd', '#e5b299', '#c9786c'],
    ['#eec1a0', '#d99f7b', '#bd6d5d'],
    ['#dba67f', '#c0865f', '#a65a4b'],
    ['#b97f58', '#9a6340', '#8a4739'],
    ['#8a5a3d', '#6d432b', '#713a30'],
  ] as const,
  HAIR = ['#2a2523', '#2a2523', '#3b2a22', '#4f3527', '#6b452c'],
  FAIR = [...HAIR, '#8d6239', '#b98d57', '#7a3b27'],
  WOOD = '#d9b48a',
  EYE = '#2b2422';

function desk(): Shape[] {
  return [
    flat(box(8, 79, 84, 6), WOOD),
    flat(box(8, 85, 84, 3), '#b98f63'),
    flat(poly(37, 83.5, 40, 78, 60, 78, 63, 83.5), '#ffffff'),
    stroke('M50 78.200V83.300', 0.8, '#cfd8d6'),
    stroke('M42.500 80.300h5M41.800 82h5.300M53 80.300h4.500', 0.7, '#a9b9b8'),
  ];
}
/** Whoever is not here: the chair pushed in behind a clean desk. */
export function emptySeat(): Shape[] {
  return [
    stroke('M36 56V80M64 56V80', 3, '#a3b2b1'),
    flat('M33 49Q50 44 67 49V64Q50 61 33 64z', '#c5d2d0'),
    flat('M33 60Q50 57 67 60V64Q50 61 33 64z', '#aebfbd'),
    flat(box(8, 79, 84, 6), '#e3d3bf'),
    flat(box(8, 85, 84, 3), '#cbb79d'),
  ];
}

interface Head {
  /** Half the width of the face at the temples. */
  r: number;
  hair: string;
  dark: string;
  shine: string;
}
/** The hairline, from temple to temple: it opens over the forehead on the side of the parting. */
const crown = ({ r }: Head, high: number, dip: string) =>
  `M${50 - r - 0.8} 37C${50 - r - 3.5} 25 ${50 - r + 1} ${high} 50 ${high}S${50 + r + 3.5} 25 ${50 + r + 0.8} 37${dip}z`;
const strands = (d: string, h: Head): Shape => stroke(d, 0.9, h.shine);
/** Hair behind the head and in front of it. Chosen at random by id: a name never decides how someone looks. */
const CUTS: ((h: Head) => [Shape[], Shape[]])[] = [
  // Short, parted to one side
  h => [
    [],
    [
      flat(
        crown(h, 12, `Q${50 + h.r - 1} 29 ${50 + h.r - 4} 26Q55 27 45 22Q40 26 ${50 - h.r + 1.5} 29Q${50 - h.r} 32 ${50 - h.r - 0.8} 37`),
        h.hair,
      ),
      strands('M45 20Q50 15 59 17M46 22Q54 19 61 22', h),
    ],
  ],
  // Faded sides, textured top
  h => [
    [flat(crown(h, 16, 'L50 40'), h.dark)],
    [
      flat(
        `M${50 - h.r + 0.5} 28Q${50 - h.r - 1} 19 41 15Q46 10 51 13Q57 10 60 15Q${50 + h.r + 1} 18 ${50 + h.r - 0.5} 28Q60 24 56 25Q50 22 45 25Q40 24 ${50 - h.r + 0.5} 28z`,
        h.hair,
      ),
      strands('M43 18Q46 14 49 17M51 17Q55 13 58 18', h),
    ],
  ],
  // Long and straight
  h => [
    [
      flat(
        `M50 12C33 11 ${50 - h.r - 5} 26 ${50 - h.r - 4} 40L${50 - h.r - 6} 69Q41 73 50 70Q59 73 ${50 + h.r + 6} 69L${50 + h.r + 4} 40C${50 + h.r + 5} 26 67 11 50 12z`,
        h.dark,
      ),
    ],
    [
      flat(crown(h, 12, `Q${50 + h.r - 1} 27 50 20Q${50 - h.r + 1} 27 ${50 - h.r - 0.8} 37`), h.hair),
      flat(
        `M${50 - h.r - 3} 34Q${50 - h.r - 1.5} 52 ${50 - h.r + 1} 70L${50 - h.r - 6} 69zM${50 + h.r + 3} 34Q${50 + h.r + 1.5} 52 ${50 + h.r - 1} 70L${50 + h.r + 6} 69z`,
        h.hair,
      ),
      strands('M44 18Q38 23 36.500 31M56 18Q62 23 63.500 31', h),
    ],
  ],
  // Shoulder length, wavy
  h => [
    [
      flat(
        `M50 11C34 10 ${50 - h.r - 6} 24 ${50 - h.r - 4} 34Q${50 - h.r - 9} 43 ${50 - h.r - 5} 50Q${50 - h.r - 8} 58 ${50 - h.r - 2} 63Q42 66 50 62Q58 66 ${50 + h.r + 2} 63Q${50 + h.r + 8} 58 ${50 + h.r + 5} 50Q${50 + h.r + 9} 43 ${50 + h.r + 4} 34C${50 + h.r + 6} 24 66 10 50 11z`,
        h.dark,
      ),
    ],
    [
      flat(
        crown(h, 11, `Q${50 + h.r} 29 ${50 + h.r - 4} 25Q53 26 44 19Q41 27 ${50 - h.r + 1} 30Q${50 - h.r} 33 ${50 - h.r - 0.8} 37`),
        h.hair,
      ),
      strands(`M46 18Q55 21 62 22M${50 - h.r - 3} 41q-3 5 0 9M${50 + h.r + 3} 41q3 5 0 9`, h),
    ],
  ],
  // Gathered in a ponytail that falls over one shoulder
  h => [
    [flat(`M60 17Q72 20 70 38Q73 52 66 66Q60 60 62 44Q62 30 57 22z`, h.dark)],
    [
      flat(crown(h, 12.5, `Q${50 + h.r - 1} 26 50 20.500Q${50 - h.r + 1} 26 ${50 - h.r - 0.8} 37`), h.hair),
      strands('M41 25Q46 16 57 15M44 23Q50 17 60 18', h),
    ],
  ],
  // High bun
  h => [
    [flat(oval(51, 10.5, 7, 6), h.dark), stroke('M47 9q4 -3 8 0', 0.9, h.shine)],
    [
      flat(crown(h, 13, `Q${50 + h.r - 2} 25 50 21Q${50 - h.r + 2} 25 ${50 - h.r - 0.8} 37`), h.hair),
      strands('M42 23Q46 17 50 15.500M58 23Q54 17 51 15.500', h),
    ],
  ],
  // Tight curls
  h => [
    [
      flat(
        [
          [36, 24, 7],
          [43, 16, 7.5],
          [52, 14, 8],
          [60, 18, 7.5],
          [65, 26, 7],
          [66, 35, 5.5],
          [34, 34, 5.5],
        ]
          .map(([x, y, r]) => oval(x!, y!, r!))
          .join(''),
        h.dark,
      ),
    ],
    [
      flat(
        [
          [38, 26, 4.5],
          [43, 21.5, 5],
          [50, 19.5, 5.5],
          [57, 21.5, 5],
          [62, 26, 4.5],
        ]
          .map(([x, y, r]) => oval(x!, y!, r!))
          .join(''),
        h.hair,
      ),
      strands('M40 20q2 -3 5 -2M50 15q3 -2 6 0M59 20q3 0 4 3', h),
    ],
  ],
  // Bob with a fringe
  h => [
    [
      flat(
        `M50 12C33 11 ${50 - h.r - 6} 26 ${50 - h.r - 5} 52Q${50 - h.r} 55 ${50 - h.r + 4} 52H${50 + h.r - 4}Q${50 + h.r} 55 ${50 + h.r + 5} 52C${50 + h.r + 6} 26 67 11 50 12z`,
        h.dark,
      ),
    ],
    [
      flat(
        crown(h, 12, `Q${50 + h.r - 1} 33 ${50 + h.r - 3} 30Q50 27.500 ${50 - h.r + 3} 30Q${50 - h.r + 1} 33 ${50 - h.r - 0.8} 37`),
        h.hair,
      ),
      strands('M43 27Q44 20 48 16M50 27V17M57 27Q56 20 52 16', h),
    ],
  ],
  // One plait to the front
  h => [
    [flat(crown(h, 12, 'L50 44'), h.dark)],
    [
      flat(crown(h, 12, `Q${50 + h.r - 1} 27 55 21Q${50 - h.r + 3} 25 ${50 - h.r - 0.8} 37`), h.hair),
      flat(oval(35.5, 45, 3.6, 5) + oval(34.8, 53, 3.5, 4.8) + oval(34.8, 60.5, 3.2, 4.5), h.hair),
      strands('M33.500 44l3 2.500M33 52l3 2.500M33 59.500l3 2.500M56 19Q46 19 40 28', h),
    ],
  ],
  // Medium, loose, over the ears
  h => [
    [
      flat(
        `M50 12C35 11 ${50 - h.r - 4} 24 ${50 - h.r - 3} 40Q${50 - h.r - 3} 46 ${50 - h.r + 1} 48H${50 + h.r - 1}Q${50 + h.r + 3} 46 ${50 + h.r + 3} 40C${50 + h.r + 4} 24 65 11 50 12z`,
        h.dark,
      ),
    ],
    [
      flat(
        crown(h, 11.5, `Q${50 + h.r + 1} 30 ${50 + h.r - 3} 27Q57 31 52 23Q47 30 41 28Q${50 - h.r + 1} 30 ${50 - h.r - 0.8} 37`),
        h.hair,
      ),
      strands('M52 21Q57 17 62 22M50 21Q45 17 39 24', h),
    ],
  ],
];
const sides = (f: (s: 1 | -1) => string) => f(-1) + f(1);

export interface PersonSpec {
  id: string;
  shirt: string;
  state: State;
}
/** Someone at their desk, from the chest up: real proportions, light from the left, no outline. */
export function person({ id, shirt, state }: PersonSpec): Shape[] {
  if (state === 'A' || state === 'J') return emptySeat();
  const p = picker(id),
    tone = p.of([0, 0, 1, 1, 1, 2, 2, 3, 4]),
    [skin, shade, lip] = SKIN[tone]!,
    hair = p.of(tone < 2 ? FAIR : HAIR),
    r = 13 + p.next() * 1.8,
    jaw = 6.8 + p.next() * 3,
    chin = 53.5 + p.next() * 2,
    look = (p.next() - 0.5) * 2.4,
    [back, front] = p.of(CUTS)({ r, hair, dark: mix(hair, '#000000', 0.28), shine: mix(hair, '#ffffff', 0.24) }),
    wide = 24 + p.next() * 4,
    x = 50 + look,
    gap = 5.7 + p.next() * 0.7,
    open = 1.5 + p.next() * 0.5,
    smile = p.next(),
    dusk = mix(shirt, '#1b2b2f', 0.16),
    pale = mix(shirt, '#ffffff', 0.55);
  const face = `M${50 - r} 33C${50 - r} 17 ${50 + r} 17 ${50 + r} 33C${50 + r} 43 ${50 + jaw + 1.5} ${chin - 4} ${50 + jaw * 0.55} ${chin - 0.8}Q50 ${chin + 1} ${50 - jaw * 0.55} ${chin - 0.8}C${50 - jaw - 1.5} ${chin - 4} ${50 - r} 43 ${50 - r} 33z`;
  const torso = `M${50 - wide} 90Q${50 - wide - 1} 70 ${50 - wide + 8} 66.500L44 62.500H56L${50 + wide - 8} 66.500Q${50 + wide + 1} 70 ${50 + wide} 90z`;
  const wear = p.of([
    // Sweatshirt with a hood
    (): Shape[] => [
      flat('M38 66Q39 58 50 58T62 66Q57 73 50 73T38 66z', dusk),
      flat('M43.500 62.500Q50 72 56.500 62.500L55 60H45z', shade),
      flat(torso, shirt),
      flat('M38 65.500Q43 74.500 50 74.500T62 65.500L58 62.500Q55 69 50 69T42 62.500z', dusk),
      stroke('M46.500 73.500V80M53.500 73.500V79', 1, pale),
    ],
    // Polo or shirt with a collar
    (): Shape[] => [
      flat(torso, shirt),
      flat('M44 62L50 71L56 62z', shade),
      flat('M43.800 61.500L39.500 65.500L46 72L50 69zM56.200 61.500L60.500 65.500L54 72L50 69z', pale),
      stroke('M50 71V80', 0.9, dusk),
    ],
    // Round neck
    (): Shape[] => [
      flat(torso, shirt),
      flat('M43 62.300Q50 70.500 57 62.300z', shade),
      stroke('M42.500 62.800Q50 72 57.500 62.800', 1.8, dusk),
    ],
    // Open jacket over a white shirt
    (): Shape[] => [
      flat(torso, '#f4f6f5'),
      flat('M44 62.300Q50 69 56 62.300z', shade),
      flat(
        `M${50 - wide} 90Q${50 - wide - 1} 70 ${50 - wide + 8} 66.500L43.500 62.500L46.500 90zM${50 + wide} 90Q${50 + wide + 1} 70 ${50 + wide - 8} 66.500L56.500 62.500L53.500 90z`,
        shirt,
      ),
      stroke('M43.800 63L46.700 88M56.200 63L53.300 88', 1.4, dusk),
    ],
  ])();
  const lids = (y: number) => sides(s => `M${x + s * gap - 2.7} ${y}q2.700 ${-open * 1.55} 5.400 0`);
  return [
    ...back,
    flat(`M44.500 48V64Q50 69 55.500 64V48z`, shade),
    ...wear,
    // The arm away from the light
    flat(`M${50 + wide} 90Q${50 + wide + 1} 70 ${50 + wide - 8} 66.500Q${50 + wide - 6} 76 ${50 + wide - 7} 90z`, dusk),
    flat(oval(50 - r - 0.3, 37.5, 2, 3.2), skin),
    flat(oval(50 + r + 0.3, 37.5, 2, 3.2), shade),
    flat(face, skin),
    // The side of the face away from the light
    flat(
      `M${50 + r - 3} 25Q${50 + r} 28 ${50 + r} 33C${50 + r} 43 ${50 + jaw + 1.5} ${chin - 4} ${50 + jaw * 0.55} ${chin - 0.8}Q52 ${chin + 0.3} 50 ${chin + 0.1}C${50 + jaw * 0.8} ${chin - 4} ${50 + r - 3.5} 44 ${50 + r - 3} 25z`,
      shade + '99',
    ),
    flat(
      sides(s => oval(x + s * 7.8, 42.3, 2.6, 1.7)),
      lip + '2e',
    ),
    flat(
      sides(s => oval(x + s * gap, 36.5, 2.5, open)),
      '#fbf9f6',
    ),
    flat(
      sides(s => oval(x + s * gap + look * 0.25, 36.5, 1.45, Math.min(1.55, open))),
      EYE,
    ),
    flat(
      sides(s => oval(x + s * gap + look * 0.25 - 0.5, 35.9, 0.45)),
      '#ffffff',
    ),
    stroke(lids(36.2), 0.9, EYE),
    stroke(
      sides(s => `M${x + s * (gap - 3)} 32.300Q${x + s * gap} ${31 - p.next()} ${x + s * (gap + 3.3)} 32.500`),
      1.25,
      mix(hair, '#2a2523', 0.45),
    ),
    stroke(`M${x + 0.9} 36.500Q${x + 2.3} 41 ${x + 1.7} 42.700Q${x} 43.900 ${x - 1.7} 42.900`, 0.9, mix(shade, lip, 0.35)),
    ...(smile > 0.72
      ? [
          flat(`M${x - 4} 46.700Q${x} 47.700 ${x + 4} 46.700Q${x + 2.5} 50.200 ${x} 50.200T${x - 4} 46.700z`, '#ffffff'),
          stroke(`M${x - 4.2} 46.600Q${x} 47.700 ${x + 4.2} 46.600`, 0.8, lip),
          stroke(`M${x - 3} 49.200Q${x} 51.400 ${x + 3} 49.200`, 1, lip),
        ]
      : [
          stroke(`M${x - 3.5} ${47.8 - smile}Q${x} ${48.6 + smile} ${x + 3.5} ${47.8 - smile}`, 1.15, lip),
          stroke(`M${x - 1.5} 50.500q1.500 0.500 3 0`, 0.7, shade),
        ]),
    ...front,
    ...(p.next() < 0.2
      ? [
          stroke(sides(s => oval(x + s * (gap + 0.2), 36.7, 4.1, 3.5)) + `M${x - 1.9} 36q1.900 -1 3.800 0`, 0.9, '#3a4246'),
          stroke(`M${x - gap - 4.2} 36L${50 - r} 35.500M${x + gap + 4.2} 36L${50 + r} 35.500`, 0.8, '#3a4246'),
        ]
      : []),
    ...desk(),
    ...(state === 'T'
      ? [flat(oval(80, 17, 10), '#ffffff'), stroke(oval(80, 17, 8.8), 1.8, '#a8622a'), stroke('M80 12V17l3.500 2.200', 1.9, '#a8622a')]
      : []),
  ];
}
