import { hash } from '@recreo/core';
import * as T from 'three';
import { Bake, ball, blob, box, cone, dome, gable, mix, paint, pill, ring, slab, tube, wedge } from './bake.ts';

export interface SchoolSpec {
  id: string;
  colors: string[];
  people: boolean;
}
export const GRASS = ['#9ed672', '#b4e286', '#8ccb63'] as const,
  DIRT = '#f1dfb8';
const SKIN = ['#f6d3b8', '#eebf9b', '#dca47a', '#c68a5f', '#a26a45', '#7c4e33'],
  HAIR = ['#2b211f', '#43302a', '#6b4630', '#97683d', '#c99a55', '#8f3f2b'];
const WALLS = ['#fff1d8', '#fbe0cf', '#e9f1f4', '#fdf0b8'],
  ROOFS = ['#e0765a', '#5b8fc4', '#4fa392', '#c9698a'];
const sides = [-1, 1] as const;

export const seed = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

export interface Person {
  group: T.Group;
  arm: T.Mesh;
}
/** Faces +z, 1.5 units tall. Looks come from the id at random, never from the name. */
export function person(id: string, shirt: string): Person {
  const k = seed(id),
    pick = (n: number, j: number) => Math.floor(hash(k, j, 11) * n),
    skin = SKIN[pick(6, 1)]!,
    hair = HAIR[pick(6, 2)]!,
    cut = pick(6, 3),
    a = new Bake();
  a.add(pill(0.27, 0.32, 5, 14), shirt, [0, 0.52, 0], [0, 0, 0], [1, 1, 0.82])
    .add(tube(0.1, 0.11, 0.14, 10), skin, [0, 0.82, 0])
    .add(ball(0.37, 20, 14), skin, [0, 1.13, 0], [0, 0, 0], [1, 0.96, 0.94]);
  for (const s of sides)
    a.add(ball(0.065, 8, 6), skin, [s * 0.37, 1.1, 0])
      .add(ball(0.047, 8, 6), '#241d22', [s * 0.13, 1.13, 0.335], [0, 0, 0], [1, 1.25, 0.6])
      .add(ball(0.06, 8, 6), mix(skin, '#ef7f77', 0.5), [s * 0.225, 1.02, 0.275], [0, 0, 0], [1, 0.7, 0.4]);
  a.add(ring(0.075, 0.015, 5, 10, Math.PI), '#7a3b35', [0, 1.045, 0.335], [0.15, 0, Math.PI]).add(
    dome(0.405, 1.62),
    hair,
    [0, 1.15, -0.035],
    [-0.62, 0, 0],
  );
  if (cut === 0) a.add(ball(0.13, 10, 8), hair, [0.1, 1.47, 0.14], [0, 0, 0], [1.6, 0.7, 1]);
  if (cut === 1) {
    for (const s of sides) a.add(ball(0.15, 10, 8), hair, [s * 0.33, 1, -0.06], [0, 0, 0], [0.7, 1.5, 1.1]);
    a.add(ball(0.33, 12, 8), hair, [0, 1.02, -0.13]);
  }
  if (cut === 2) {
    a.add(pill(0.25, 0.42, 4, 12), hair, [0, 0.85, -0.2], [0, 0, 0], [1.25, 1, 0.7]);
    for (const s of sides) a.add(pill(0.08, 0.34), hair, [s * 0.33, 0.92, 0.02]);
  }
  if (cut === 3) a.add(ball(0.17, 12, 8), hair, [0, 1.58, -0.1]);
  if (cut === 4)
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * Math.PI * 2;
      a.add(ball(0.15, 8, 6), hair, [Math.cos(t) * 0.28, 1.38 + (i % 2) * 0.06, Math.sin(t) * 0.24 - 0.06]);
    }
  if (cut === 5) for (const s of sides) a.add(ball(0.14, 10, 8), hair, [s * 0.42, 1.2, -0.1], [0, 0, 0], [0.9, 1.5, 0.9]);
  if (pick(5, 4) === 0) for (const s of sides) a.add(ring(0.095, 0.014), '#2b3550', [s * 0.13, 1.13, 0.355]);
  a.add(pill(0.075, 0.24), shirt, [-0.27, 0.5, 0.13], [-0.9, 0, 0.15]).add(ball(0.075, 8, 6), skin, [-0.24, 0.42, 0.3]);
  const arm = new Bake()
      .add(pill(0.075, 0.24), shirt, [0, -0.14, 0])
      .add(ball(0.075, 8, 6), skin, [0, -0.34, 0])
      .mesh(),
    group = new T.Group();
  arm.position.set(0.27, 0.63, 0.04);
  arm.rotation.set(-0.9, 0, -0.12);
  group.add(a.mesh(), arm);
  return { group, arm };
}
export const lateClock = () => {
  const m = new Bake()
    .add(tube(0.2, 0.2, 0.06, 20), '#ffffff', [0, 0, 0], [Math.PI / 2, 0, 0])
    .add(tube(0.235, 0.235, 0.05, 20), '#e8892b', [0, 0, -0.012], [Math.PI / 2, 0, 0])
    .add(box(0.03, 0.13, 0.02, 0.005), '#15233b', [0, 0.05, 0.04])
    .add(box(0.1, 0.03, 0.02, 0.005), '#15233b', [0.04, 0, 0.04])
    .mesh();
  m.position.set(0.52, 1, 0.42);
  return m;
};

export function tree(a: Bake, x: number, z: number, k: number, s = 1) {
  const jacaranda = k % 3 === 0,
    c = jacaranda ? '#b69ae2' : k % 3 === 1 ? '#6dbb63' : '#8bcb5e',
    d = jacaranda ? '#a385d6' : '#5dab57',
    z3 = [s, s, s] as const;
  a.add(tube(0.07, 0.1, 0.7, 8), '#8a6246', [x, 0.3 * s, z], [0, 0, 0], z3)
    .add(ball(0.42, 12, 9), c, [x, 0.95 * s, z], [0, 0, 0], z3)
    .add(ball(0.3, 10, 8), d, [x + 0.26 * s, 0.78 * s, z + 0.1], [0, 0, 0], z3)
    .add(ball(0.28, 10, 8), c, [x - 0.25 * s, 0.8 * s, z + 0.08], [0, 0, 0], z3);
  if (jacaranda) a.add(tube(0.55, 0.55, 0.02, 16), '#d3c2f0', [x, 0.02, z], [0, 0, 0], [s, 1, s]);
}

function building(a: Bake, k: number, kind: number, colors: string[]) {
  const wall = WALLS[k % 4]!,
    roof = ROOFS[k % 4]!,
    dark = mix(wall, '#a98a72', 0.22),
    glass = '#9fdcf2',
    white = '#ffffff';
  const windowAt = (x: number, y: number, z: number, w = 0.46, h = 0.5) => {
    a.add(box(w + 0.12, h + 0.12, 0.06, 0.02), white, [x, y, z])
      .add(box(w, h, 0.06, 0.02), glass, [x, y, z + 0.025])
      .add(box(0.035, h, 0.03, 0.01), white, [x, y, z + 0.06]);
  };
  // One awning per course colour, so a school shows how many courses the teacher has there
  let ci = 0;
  const awning = (x: number, y: number, z: number, w = 0.72) => {
    if (ci < colors.length) a.add(box(w, 0.07, 0.36, 0.03), colors[ci++]!, [x, y, z + 0.16], [0.42, 0, 0]);
  };
  const door = (x: number, z: number, w = 0.7) => {
    a.add(box(w + 0.16, 1.02, 0.08, 0.03), white, [x, 0.5, z])
      .add(box(w, 0.94, 0.08, 0.03), '#2d5f86', [x, 0.47, z + 0.03])
      .add(ball(0.04, 6, 5), '#ffd45e', [x + w * 0.3, 0.46, z + 0.09])
      .add(box(w + 0.5, 0.1, 0.5, 0.03), '#e6dccb', [x, 0.05, z + 0.25]);
  };
  if (kind === 0) {
    // classic: two floors, tiled roof, clock
    a.add(box(4.6, 1.9, 1.7), wall, [0, 0.95, 0])
      .add(box(4.7, 0.12, 1.8, 0.03), dark, [0, 0.98, 0])
      .add(gable(4.9, 0.85, 2.1), roof, [0, 1.88, 0]);
    a.add(box(1.5, 2.5, 2), wall, [0, 1.25, 0.08]).add(gable(2.2, 0.75, 1.8), roof, [0, 2.46, 0.08], [0, Math.PI / 2, 0]);
    a.add(tube(0.3, 0.3, 0.08, 22), white, [0, 2.12, 1.1], [Math.PI / 2, 0, 0])
      .add(box(0.03, 0.19, 0.02, 0.005), '#15233b', [0, 2.19, 1.15])
      .add(box(0.14, 0.03, 0.02, 0.005), '#15233b', [0.06, 2.12, 1.15]);
    door(0, 1.09);
    windowAt(0, 1.45, 1.09, 0.7, 0.4);
    for (const x of [-1.8, -1.12, 1.12, 1.8]) {
      windowAt(x, 1.42, 0.86);
      windowAt(x, 0.5, 0.86);
      awning(x, 0.87, 0.86, 0.62);
    }
  } else if (kind === 1) {
    // modern: stacked volumes, glass stair
    a.add(box(4.5, 1.05, 1.9), wall, [0, 0.52, 0])
      .add(box(3.3, 1, 1.75), mix(roof, white, 0.15), [-0.55, 1.55, 0.06])
      .add(box(3.45, 0.12, 1.9, 0.03), white, [-0.55, 2.09, 0.06])
      .add(box(1.2, 0.12, 2, 0.03), white, [1.72, 1.08, 0])
      .add(box(0.85, 2.7, 1.1), white, [1.35, 1.35, 0.3]);
    for (const y of [0.75, 1.35, 1.95]) a.add(box(0.55, 0.46, 0.05, 0.02), glass, [1.35, y, 0.86]);
    a.add(box(1, 0.12, 1.25, 0.03), roof, [1.35, 2.74, 0.3]);
    door(0.35, 0.97);
    for (const x of [-1.75, -0.95]) {
      windowAt(x, 0.56, 0.96, 0.58, 0.5);
      awning(x, 0.94, 0.96);
    }
    windowAt(2.05, 0.56, 0.96, 0.3, 0.5);
    for (const x of [-1.7, -0.9, -0.1, 0.55]) windowAt(x, 1.58, 0.94, 0.5, 0.5);
    awning(2.05, 0.94, 0.96, 0.44);
    awning(-1.7, 1.96, 0.94, 0.6);
    awning(-0.9, 1.96, 0.94, 0.6);
  } else {
    // workshop: sawtooth roof, water tank
    a.add(box(4.6, 1.25, 1.9), wall, [0, 0.62, 0]).add(box(4.7, 0.14, 2, 0.03), white, [0, 1.26, 0]);
    for (let i = 0; i < 4; i++) a.add(wedge(1.1, 0.75, 1.8), i % 2 ? mix(roof, white, 0.18) : roof, [-2.22 + i * 1.12, 1.32, -0.9]);
    a.add(box(1.25, 0.95, 0.08, 0.03), white, [-1.35, 0.48, 0.96]);
    for (let i = 0; i < 4; i++) a.add(box(1.12, 0.19, 0.06, 0.02), i % 2 ? '#c9d5dc' : '#b5c5ce', [-1.35, 0.14 + i * 0.21, 1]);
    awning(-1.35, 1.06, 0.96, 1.2);
    door(0.05, 0.97);
    for (const x of [1.05, 1.8]) {
      windowAt(x, 0.6, 0.96);
      awning(x, 0.97, 0.96, 0.62);
    }
    awning(0.05, 1.16, 0.98, 0.8);
    for (const [x, z] of [
      [1.5, -0.9],
      [2.1, -0.9],
      [1.5, -1.4],
      [2.1, -1.4],
    ] as const)
      a.add(tube(0.04, 0.04, 2.3, 6), '#8596a2', [x, 1.15, z]);
    a.add(tube(0.48, 0.48, 0.62, 18), '#7fc4e0', [1.8, 2.55, -1.15]).add(cone(0.54, 0.26), '#5ba7c9', [1.8, 2.98, -1.15]);
  }
}

export interface SchoolModel {
  group: T.Group;
  body: T.Group;
  wave: (t: number) => void;
}
export function school(d: SchoolSpec, i: number): SchoolModel {
  const k = seed(d.id),
    group = new T.Group(),
    body = new T.Group(),
    a = new Bake(),
    mast = [2.35, 1.35] as const;
  group.add(
    new Bake()
      .add(blob(3.3, 0.06, k % 7), GRASS[1], [0, -0.05, 0])
      .add(slab(1, 2.1, 0.03, 0.2), DIRT, [0, 0.1, 1.85])
      .mesh(),
  );
  building(a, i, i % 3, d.colors);
  (
    [
      [-2.5, 0.9],
      [-2.45, -0.8],
      [2.6, -0.35],
      [-1.6, 1.75],
      [0.9, -1.75],
    ] as const
  ).forEach(([x, z], j) => tree(a, x, z, k + j, 0.78 + hash(k, j, 5) * 0.4));
  a.add(tube(0.03, 0.035, 2.6, 8), '#f4f4f4', [mast[0], 1.3, mast[1]]).add(ball(0.06, 8, 6), '#ffd45e', [mast[0], 2.63, mast[1]]);
  a.add(box(0.7, 0.08, 0.22, 0.03), '#b98458', [-0.95, 0.24, 1.75]);
  for (const x of [-1.2, -0.7]) a.add(box(0.06, 0.22, 0.18, 0.02), '#7a5a44', [x, 0.12, 1.75]);
  body.add(a.mesh());

  const cloth = new T.PlaneGeometry(0.95, 0.57, 10, 3),
    flat = cloth.toNonIndexed(),
    p = flat.getAttribute('position') as T.BufferAttribute,
    c = new Float32Array(p.count * 3),
    blue = new T.Color('#74c3ea');
  cloth.dispose();
  for (let v = 0; v < p.count; v += 3) {
    const mid = Math.abs((p.getY(v) + p.getY(v + 1) + p.getY(v + 2)) / 3) < 0.095;
    for (let q = 0; q < 3; q++) c.set(mid ? [1, 1, 1] : [blue.r, blue.g, blue.b], (v + q) * 3);
  }
  flat.setAttribute('color', new T.BufferAttribute(c, 3));
  const flag = new T.Mesh(flat, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })),
    rest = Float32Array.from(p.array);
  flag.position.set(mast[0] + 0.5, 2.28, mast[1]);
  flag.castShadow = true;
  body.add(flag);
  if (d.people)
    for (let j = 0; j < 3; j++) {
      const q = person(`${d.id}p${j}`, ['#f2a03d', '#5b8fc4', '#e36d86'][j]!).group;
      q.scale.setScalar(0.42);
      q.position.set([-0.35, 0.5, 1.45][j]!, 0.04, [2.3, 1.95, 2.05][j]!);
      q.rotation.y = [0.5, -0.6, -0.3][j]!;
      body.add(q);
    }
  body.position.y = 0.13;
  body.rotation.y = -0.3 + (i % 2) * 0.5;
  group.add(body);
  return {
    group,
    body,
    wave: t => {
      for (let v = 0; v < p.count; v++) p.setZ(v, Math.sin(rest[v * 3]! * 6 - t * 4 + i) * 0.07 * (rest[v * 3]! + 0.5));
      p.needsUpdate = true;
    },
  };
}

export function disposeTree(root: T.Object3D) {
  root.traverse(o => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose();
      if (o.material !== paint) (o.material as T.Material).dispose();
    }
    if (o instanceof T.DirectionalLight) o.shadow.dispose();
  });
}
