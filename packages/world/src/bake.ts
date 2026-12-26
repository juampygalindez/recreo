import * as T from 'three';

/** Triangles of a primitive, kept once and stamped many times. */
export interface Prim {
  pos: ArrayLike<number>;
  nor: ArrayLike<number>;
  idx: ArrayLike<number> | null;
}
type V3 = readonly [number, number, number];

const prims = new Map<string, Prim>();
function prim(key: string, make: () => T.BufferGeometry): Prim {
  let p = prims.get(key);
  if (!p) {
    const g = make();
    p = { pos: g.getAttribute('position').array, nor: g.getAttribute('normal').array, idx: g.index?.array ?? null };
    prims.set(key, p);
  }
  return p;
}
const TAU = Math.PI * 2;
const extrude = (s: T.Shape, o: T.ExtrudeGeometryOptions) => new T.ExtrudeGeometry(s, o);

export const ball = (r: number, a = 14, b = 10) => prim(`b${r},${a},${b}`, () => new T.SphereGeometry(r, a, b));
export const dome = (r: number, cut: number) => prim(`d${r},${cut}`, () => new T.SphereGeometry(r, 20, 10, 0, TAU, 0, cut));
export const tube = (top: number, bottom: number, h: number, n = 14) =>
  prim(`t${top},${bottom},${h},${n}`, () => new T.CylinderGeometry(top, bottom, h, n));
export const cone = (r: number, h: number, n = 18) => prim(`c${r},${h},${n}`, () => new T.ConeGeometry(r, h, n));
export const pill = (r: number, h: number, a = 4, b = 8) => prim(`p${r},${h},${a},${b}`, () => new T.CapsuleGeometry(r, h, a, b));
export const ring = (r: number, t: number, a = 5, b = 14, arc = TAU) =>
  prim(`r${r},${t},${a},${b},${arc}`, () => new T.TorusGeometry(r, t, a, b, arc));
export const box = (w: number, h: number, d: number, round = 0.08) =>
  prim(`x${w},${h},${d},${round}`, () => {
    const r = Math.min(round, w / 2.1, h / 2.1, d / 2.1),
      x = w / 2 - r,
      y = h / 2 - r,
      s = new T.Shape();
    s.moveTo(-x, -y);
    s.lineTo(x, -y);
    s.lineTo(x, y);
    s.lineTo(-x, y);
    s.closePath();
    return extrude(s, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 2, steps: 1 }).translate(0, 0, -d / 2 + r);
  });
/** Rounded slab lying on the floor. */
export const slab = (w: number, d: number, h: number, r: number) =>
  prim(`s${w},${d},${h},${r}`, () => {
    const x = w / 2,
      y = d / 2,
      s = new T.Shape();
    s.moveTo(-x + r, -y);
    s.lineTo(x - r, -y);
    s.quadraticCurveTo(x, -y, x, -y + r);
    s.lineTo(x, y - r);
    s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y);
    s.quadraticCurveTo(-x, y, -x, y - r);
    s.lineTo(-x, -y + r);
    s.quadraticCurveTo(-x, -y, -x + r, -y);
    return extrude(s, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
  });
export const gable = (w: number, h: number, d: number) =>
  prim(`g${w},${h},${d}`, () => {
    const s = new T.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    return extrude(s, { depth: w, bevelEnabled: false })
      .translate(0, 0, -w / 2)
      .rotateY(Math.PI / 2);
  });
export const wedge = (w: number, h: number, d: number) =>
  prim(`w${w},${h},${d}`, () => {
    const s = new T.Shape();
    s.moveTo(0, 0);
    s.lineTo(w, 0);
    s.lineTo(0, h);
    s.closePath();
    return extrude(s, { depth: d, bevelEnabled: false });
  });
/** Organic patch of ground. */
export const blob = (R: number, h: number, seed: number) =>
  prim(`o${R},${h},${seed}`, () => {
    const s = new T.Shape(),
      n = 48;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU,
        r = R * (1 + 0.045 * Math.sin(a * 3 + seed) + 0.025 * Math.sin(a * 5 + seed * 2));
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.84);
    }
    return extrude(s, { depth: h, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 3 }).rotateX(-Math.PI / 2);
  });
/** For shapes used once: not cached. */
export const once = (g: T.BufferGeometry): Prim => ({
  pos: g.getAttribute('position').array,
  nor: g.getAttribute('normal').array,
  idx: g.index?.array ?? null,
});

const rgb = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255] as const;
};
/** Mixes two colours the way a designer would, in sRGB. */
export function mix(a: string, b: string, k: number): string {
  const p = rgb(a),
    q = rgb(b);
  return (
    '#' +
    p
      .map((v, i) =>
        Math.round(v + (q[i]! - v) * k)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

export const paint = new T.MeshLambertMaterial({ vertexColors: true });
const Q = new T.Quaternion(),
  E = new T.Euler(),
  P = new T.Vector3(),
  S = new T.Vector3(),
  C = new T.Color();

/** Collects coloured pieces and turns them into a single mesh, so an object costs one draw call. */
export class Bake {
  private parts: { p: Prim; c: [number, number, number]; m: T.Matrix4 }[] = [];
  add(p: Prim, colour: string, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 = [1, 1, 1]): this {
    C.set(colour);
    this.parts.push({ p, c: [C.r, C.g, C.b], m: new T.Matrix4().compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...size)) });
    return this;
  }
  geometry(): T.BufferGeometry {
    let nv = 0,
      ni = 0;
    for (const { p } of this.parts) {
      nv += p.pos.length / 3;
      ni += p.idx?.length ?? p.pos.length / 3;
    }
    const pos = new Float32Array(nv * 3),
      nor = new Float32Array(nv * 3),
      col = new Float32Array(nv * 3),
      idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni),
      N = new T.Matrix3();
    let v = 0,
      i = 0;
    for (const { p, c, m } of this.parts) {
      const e = m.elements,
        n = N.getNormalMatrix(m).elements,
        count = p.pos.length / 3;
      for (let k = 0; k < count; k++) {
        const o = (v + k) * 3,
          x = p.pos[k * 3]!,
          y = p.pos[k * 3 + 1]!,
          z = p.pos[k * 3 + 2]!,
          a = p.nor[k * 3]!,
          b = p.nor[k * 3 + 1]!,
          d = p.nor[k * 3 + 2]!;
        pos[o] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
        pos[o + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
        pos[o + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
        const nx = n[0]! * a + n[3]! * b + n[6]! * d,
          ny = n[1]! * a + n[4]! * b + n[7]! * d,
          nz = n[2]! * a + n[5]! * b + n[8]! * d,
          l = Math.hypot(nx, ny, nz) || 1;
        nor[o] = nx / l;
        nor[o + 1] = ny / l;
        nor[o + 2] = nz / l;
        col[o] = c[0];
        col[o + 1] = c[1];
        col[o + 2] = c[2];
      }
      if (p.idx) for (let k = 0; k < p.idx.length; k++) idx[i++] = v + p.idx[k]!;
      else for (let k = 0; k < count; k++) idx[i++] = v + k;
      v += count;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(new T.BufferAttribute(idx, 1));
    return g;
  }
  mesh(shadow = true): T.Mesh {
    const m = new T.Mesh(this.geometry(), paint);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  }
}
