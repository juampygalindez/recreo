import { hash } from '@recreo/core';
import * as T from 'three';
import { Bake, ball, blob, box, mix, once, slab, tube } from './bake.ts';
import { ANGLE, CX, meadow, seats } from './layout.ts';
import {
  DIRT,
  disposeTree,
  GRASS,
  lateClock,
  person,
  school,
  seed,
  tree,
  type Person,
  type SchoolModel,
  type SchoolSpec,
} from './things.ts';

export type State = '' | 'A' | 'T';
export interface PersonSpec {
  id: string;
  shirt: string;
  state: State;
}
/** Where a label goes, in CSS pixels. `h` is the height of the thing it names, before the label. */
export interface Anchor {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface WorldOptions {
  renderer: T.WebGLRenderer;
  /** Called after each frame; expo-gl needs it to show the frame. */
  present?: () => void;
  still?: () => boolean;
  shadowSize?: number;
  /** The phone took the surface away in the middle of a frame. Without this, the error is thrown. */
  onLost?(error: unknown): void;
}
interface Tween {
  start: number;
  ms: number;
  step: (k: number) => void;
  done: () => void;
  curve: (t: number) => number;
  shadow: boolean;
}
interface Seated extends Person {
  state: State;
  clock: T.Mesh | null;
}

const FRAME = 40,
  AWAKE = 20_000;
const ease = (t: number) => 1 - (1 - t) ** 3,
  bounce = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
  linear = (t: number) => t,
  inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

/**
 * Draws the schools or a classroom from plain data. It knows nothing about the app: it returns anchors and the app
 * puts real, focusable labels there. It draws only while something moves, and rests after a while without touches.
 */
export class World {
  private readonly r: T.WebGLRenderer;
  private readonly o: WorldOptions;
  private cam = new T.PerspectiveCamera(26, 1, 0.1, 300);
  private look = V(0, 0, 0);
  private scene = new T.Scene();
  private sky = createSky();
  private tweens = new Set<Tween>();
  private raf = 0;
  private lastFrame = 0;
  private awakeUntil = 0;
  private visible = true;
  private dirty = true;
  private ambient: ((t: number) => void) | null = null;
  private w = 1;
  private h = 1;
  private signature = '';
  private corners: T.Vector3[] = [];
  private schools = new Map<string, SchoolModel>();
  private clouds: { m: T.Mesh; size: number; x: number; drift: number }[] = [];
  private seated = new Map<string, Seated>();
  private room = '';
  frames = 0;

  constructor(o: WorldOptions) {
    this.o = o;
    this.r = o.renderer;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = T.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.setClearColor(0, 0);
  }

  resize(w: number, h: number, ratio: number) {
    if (w === this.w && h === this.h && ratio === this.r.getPixelRatio()) return;
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.r.setPixelRatio(ratio);
    this.r.setSize(this.w, this.h, false);
    this.dirty = true;
    this.wake();
  }
  setVisible(on: boolean) {
    this.visible = on;
    if (on) this.touch();
    else {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }
  /** Someone is looking: keep the flags and clouds moving a little longer. */
  touch() {
    this.awakeUntil = performance.now() + AWAKE;
    this.wake();
  }
  /** The graphics context was lost and came back empty. */
  redraw() {
    this.dirty = true;
    this.wake();
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.visible = false;
    this.clear();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.r.dispose();
  }
  /** For measurements and tests. */
  get info() {
    return {
      frames: this.frames,
      calls: this.r.info.render.calls,
      triangles: this.r.info.render.triangles,
      geometries: this.r.info.memory.geometries,
    };
  }

  // ---- the meadow ----
  showSchools(list: SchoolSpec[]): Anchor[] {
    const { w, h } = this,
      n = list.length,
      ground = meadow(n, w, h),
      before = this.signature.startsWith('S') ? new Set(this.schools.keys()) : new Set<string>(),
      sig = `S${ground.wide}${JSON.stringify(list)}`;
    if (sig !== this.signature) {
      this.clear();
      this.signature = sig;
      const spots = n ? list.map((_, i) => ground.at(i)) : [[0, 0] as [number, number]];
      spots.forEach(([x, z], i) => {
        const d = list[i];
        let g: T.Group;
        if (d) {
          const m = school(d, i);
          g = m.group;
          this.schools.set(d.id, m);
          if (!before.has(d.id)) {
            m.body.scale.setScalar(0.001);
            void this.play(
              620,
              t => {
                const s = Math.max(0.001, 0.6 + 0.4 * t) * Math.min(1, t * 3 + 0.001);
                m.body.scale.set(s, Math.max(0.001, t), s);
              },
              120 + i * 110,
              bounce,
            );
          }
        } else {
          const a = new Bake().add(blob(3.3, 0.06, 1), GRASS[1], [0, -0.05, 0]);
          tree(a, -2, -0.6, 0, 1.2);
          tree(a, 2.1, 0.3, 1, 1);
          a.add(slab(3, 1.8, 0.04, 0.2), DIRT, [0, 0.12, 0]);
          g = new T.Group().add(a.mesh());
        }
        g.position.set(x, 0, z);
        this.scene.add(g);
        this.corners.push(V(x - 3.7, 0, z), V(x + 3.7, 0, z), V(x, 0, z + 3.1), V(x, d ? 3.1 : 1.6, z - 0.8));
      });
      this.scene.add(this.sky);
      this.countryside(spots);
      this.light(Math.max(...spots.map(p => Math.abs(p[0])), Math.max(...spots.map(p => p[1])) - 4) + 11);
      this.ambient = t => {
        this.clouds.forEach((c, i) => {
          c.m.position.x = c.x + Math.sin(t * 0.16 + i * 2) * c.drift;
        });
        this.schools.forEach(s => s.wave(t));
      };
    }
    this.frame(26, 0.62, n ? [ground.wide ? 132 : 130, 14, ground.wide ? 104 : 92, 14] : [230, 40, 70, 40]);
    (this.sky.material as T.ShaderMaterial).uniforms.size!.value.set(w, h);
    // Clouds are placed by screen position, behind everything, so they never get cut or cover a label
    this.clouds.forEach((c, i) => {
      const D = this.cam.position.distanceTo(this.look) * 1.35,
        dir = V([0.47, 0.86][i]! * 2 - 1, 1 - (2 * [34, 48][i]!) / h, 0.5)
          .unproject(this.cam)
          .sub(this.cam.position)
          .normalize(),
        k = ((D * Math.tan((this.cam.fov * Math.PI) / 360) * 2) / h) * 24 * c.size;
      c.m.position.copy(this.cam.position).addScaledVector(dir, D);
      c.m.scale.set(k, k * 0.75, k);
      c.x = c.m.position.x;
      c.drift = k * 0.6;
    });
    this.touch();
    return list.map((d, i) => {
      const [x, z] = ground.at(i),
        [px, bottom] = this.project(x, 0, z + 3.2),
        top = this.project(x, 3, z - 0.8)[1],
        left = this.project(x - 3.3, 0, z)[0],
        width = Math.min((px - left) * 2, w);
      return { id: d.id, x: px - width / 2, y: top, w: width, h: bottom - top };
    });
  }
  hopSchool(id: string) {
    const b = this.schools.get(id)?.body;
    if (b)
      void this.play(380, t => {
        b.scale.y = 1 + Math.sin(t * Math.PI) * 0.07;
      });
  }
  /** Flies to the door of a school. */
  async enter(id: string): Promise<void> {
    const g = this.schools.get(id)?.group;
    if (!g || this.still()) return;
    const p0 = this.cam.position.clone(),
      l0 = this.look.clone(),
      l1 = V(g.position.x, 0.9, g.position.z + 0.8),
      p1 = V(g.position.x, 2, g.position.z + 6.5),
      l = V(0, 0, 0);
    await this.play(
      620,
      t => {
        this.cam.position.lerpVectors(p0, p1, t);
        this.cam.lookAt(l.lerpVectors(l0, l1, t));
      },
      0,
      inOut,
      false,
    );
  }

  private countryside(spots: [number, number][]) {
    const a = new Bake(),
      zs = spots.map(p => p[1]),
      back = Math.min(...zs) - 4.7,
      front = Math.max(...zs) + 8,
      side = Math.max(...spots.map(p => Math.abs(p[0]))) + 12,
      field = new T.Shape();
    // One continuous meadow: it runs past the frame on three sides and ends in a soft horizon behind the schools
    field.moveTo(-70, -60);
    field.lineTo(70, -60);
    for (let x = 70; x >= -70; x -= 1.4) field.lineTo(x, -back + Math.sin(x * 0.33 + 1) * 0.45 + Math.sin(x * 0.13) * 0.5);
    field.closePath();
    a.add(once(new T.ShapeGeometry(field).rotateX(-Math.PI / 2)), GRASS[0]);
    // Rolling hills, paler with distance, so the grass never ends in a straight cut
    const hills = new Bake();
    (
      [
        [-0.4, 0.6, 5.2, GRASS[0]],
        [-0.9, 0.95, 6.4, '#aedd98'],
        [-1.4, 1.35, 8, '#c3e6c4'],
      ] as const
    ).forEach(([dz, tall, wide, c], f) => {
      for (let x = -66 + f * 3.1; x < 66; x += wide * 1.25) {
        const k = hash(Math.round(x * 10) + 900, f, 17);
        hills.add(ball(1, 28, 14), c, [x + k * 2, -0.35, back + dz], [0, 0, 0], [wide * (0.85 + k * 0.4), tall * (0.75 + k * 0.4), 0.9]);
      }
    });
    this.scene.add(hills.mesh(false));
    for (let i = 1; i < spots.length; i++) {
      const [x0, z] = spots[i - 1]!,
        z0 = z + 2.7,
        dx = spots[i]![0] - x0,
        dz = spots[i]![1] + 2.7 - z0;
      a.add(slab(Math.hypot(dx, dz) + 0.8, 0.85, 0.025, 0.4), DIRT, [x0 + dx / 2, 0.02, z0 + dz / 2], [0, -Math.atan2(dz, dx), 0]);
    }
    // Trees, bushes and flowers, always clear of the schools and of the labels under them
    const free = (x: number, z: number, m: number) => spots.every(([p, q]) => Math.abs(x - p) > 3.5 + m || z < q - 3.2 - m || z > q + 7.5);
    for (let i = 0; i < 130; i++) {
      const x = (hash(i, 3, 91) * 2 - 1) * side,
        z = back + 1 + hash(i, 7, 92) * (front - back);
      if (i < 34) {
        if (free(x, z, 0.6)) tree(a, x, z, i, 0.8 + hash(i, 2, 93) * 0.5);
      } else if (free(x, z, 0))
        a.add(
          i < 52 ? ball(0.34, 10, 8) : ball(0.09, 7, 5),
          i < 52 ? GRASS[2] : ['#ffffff', '#ffd45e', '#f59ab5'][i % 3]!,
          [x, i < 52 ? 0.14 : 0.1, z],
          [0, 0, 0],
          i < 52 ? [1.3, 0.8, 1] : [1, 1, 1],
        );
    }
    this.scene.add(a.mesh());
    for (const size of [1, 0.8]) {
      const c = new Bake();
      for (const [x, y, r] of [
        [0, 0, 0.7],
        [0.75, -0.1, 0.52],
        [-0.75, -0.12, 0.5],
        [0.25, 0.28, 0.5],
      ] as const)
        c.add(ball(r, 14, 10), '#ffffff', [x, y, 0]);
      const m = c.mesh(false);
      this.scene.add(m);
      this.clouds.push({ m, size, x: 0, drift: 0 });
    }
  }

  // ---- the classroom, seen from the teacher's place ----
  /** `tone` is the fill and edge of the course colour; `card` the height reserved under each person. */
  showClass(room: string, list: PersonSpec[], tone: readonly [string, string], card = 34): Anchor[] {
    const { w, h } = this,
      n = list.length,
      { cols, rows, px, depth } = seats(n, w, h, card),
      same = this.signature.startsWith('C') && this.room === room,
      sig = `C${room}~${cols}~${depth.toFixed(3)}~${JSON.stringify(list.map(p => [p.id, p.shirt]))}~${tone}`;
    const W = cols * CX + 0.5,
      front = 0.95 + (card + 6) / px / Math.sin(ANGLE),
      D = (rows - 1) * depth + 0.95 + front,
      z0 = -D / 2 + 0.95;
    const at = (i: number) => {
      const r = Math.floor(i / cols),
        m = Math.min(cols, n - r * cols);
      return [((i % cols) - (m - 1) / 2) * CX, z0 + r * depth] as const;
    };
    if (sig !== this.signature) {
      this.clear();
      this.signature = sig;
      this.room = room;
      const a = new Bake(),
        zf = -D / 2,
        white = '#ffffff';
      a.add(slab(W + 0.5, D + 0.5, 0.3, 0.5), mix(tone[1], white, 0.1), [0, -0.42, 0]).add(
        slab(W, D, 0.14, 0.35),
        '#f6e4c6',
        [0, -0.13, 0],
      );
      for (let x = -W / 2 + 0.7; x < W / 2 - 0.3; x += 0.7) a.add(box(0.025, 0.012, D - 0.5, 0.005), '#e8cfa8', [x, 0.012, 0]);
      a.add(box(W, 1.75, 0.16, 0.05), '#fffaf0', [0, 0.87, zf + 0.06])
        .add(box(W + 0.1, 0.12, 0.24, 0.04), tone[1], [0, 1.78, zf + 0.06])
        .add(box(W - 0.02, 0.42, 0.18, 0.04), tone[0], [0, 0.22, zf + 0.07]);
      const windows = Math.max(1, Math.round((W - 1.6) / 2.1));
      for (let i = 0; i < windows; i++) {
        const x = (i - (windows - 1) / 2) * 2.1;
        a.add(box(1.35, 0.92, 0.06, 0.03), white, [x, 1.08, zf + 0.16])
          .add(box(1.2, 0.78, 0.06, 0.02), '#a9e0f4', [x, 1.08, zf + 0.185])
          .add(box(0.05, 0.78, 0.04, 0.01), white, [x, 1.08, zf + 0.22])
          .add(box(0.46, 0.06, 0.04, 0.02), white, [x - 0.28, 1.2, zf + 0.215], [0, 0, 0.7]);
      }
      for (const s of [-1, 1]) {
        const x = s * (W / 2 - 0.34);
        a.add(tube(0.17, 0.13, 0.3, 12), '#d98357', [x, 0.15, zf + 0.5]);
        for (const [p, y, q] of [
          [0, 0.55, 0],
          [0.13, 0.44, 0.06],
          [-0.13, 0.46, 0.05],
        ] as const)
          a.add(ball(0.17, 10, 8), '#68b562', [x + p, y, zf + 0.5 + q]);
      }
      list.forEach((p, i) => {
        const [x, z] = at(i),
          k = seed(p.id);
        a.add(box(1.12, 0.09, 0.52, 0.04), '#e9b878', [x, 0.52, z + 0.52])
          .add(box(1, 0.3, 0.05, 0.02), '#d9a463', [x, 0.34, z + 0.72])
          .add(box(0.62, 0.5, 0.07, 0.03), tone[1], [x, 0.62, z - 0.34]);
        for (const q of [-0.46, 0.46]) a.add(box(0.06, 0.5, 0.4, 0.02), '#8c9aa6', [x + q, 0.25, z + 0.52]);
        a.add(
          box(0.3, 0.05, 0.22, 0.015),
          ['#5b8fc4', '#e36d86', '#f2b13d', '#5fb58d'][k % 4]!,
          [x + (k % 2 ? 0.28 : -0.28), 0.59, z + 0.5],
          [0, ((k % 9) - 4) * 0.06, 0],
        );
      });
      this.scene.add(a.mesh());
      this.light(Math.max(W, D) * 0.75 + 2);
      list.forEach((p, i) => {
        const [x, z] = at(i),
          who: Seated = { ...person(p.id, p.shirt), state: p.state, clock: null },
          g = who.group;
        g.position.set(x, 0, z);
        g.rotation.y = (hash(i, n, 3) - 0.5) * 0.3;
        this.scene.add(g);
        this.seated.set(p.id, who);
        this.setClock(who);
        if (p.state === 'A') g.visible = false;
        else if (!same)
          void this.play(
            420,
            t => {
              g.scale.setScalar(Math.max(0.001, t));
            },
            60 + i * 16,
            bounce,
          );
      });
      this.corners = [V(-W / 2, 0, D / 2), V(W / 2, 0, D / 2), V(-W / 2, 1.8, -D / 2), V(W / 2, 1.8, -D / 2)];
      let next = 0;
      this.ambient = t => {
        if (t < next) return;
        next = t + 2.2 + Math.random() * 2;
        const here = [...this.seated.values()].filter(p => p.group.visible),
          who = here[Math.floor(Math.random() * here.length)];
        if (who) this.greet(who);
      };
    } else for (const p of list) this.setState(p.id, p.state);
    this.frame(9, ANGLE, [6, 7, 10, 7]);
    this.touch();
    return list.map((p, i) => {
      const [x, z] = at(i),
        [cx, y1] = this.project(x, 0.5, z + 0.8),
        y0 = this.project(x, 1.55, z - 0.1)[1],
        left = this.project(x - CX / 2, 0.5, z + 0.8)[0],
        width = (cx - left) * 2 - 3;
      return { id: p.id, x: cx - width / 2, y: y0, w: width, h: y1 - y0 };
    });
  }
  setState(id: string, state: State) {
    const p = this.seated.get(id);
    if (!p || p.state === state) return;
    const was = p.state,
      g = p.group;
    p.state = state;
    this.setClock(p);
    this.awakeUntil = performance.now() + AWAKE;
    if (state === 'A')
      void this.play(300, t => {
        if (p.state !== 'A') return;
        g.scale.setScalar(Math.max(0.001, 1 - t));
        if (t === 1) g.visible = false;
      });
    else if (was === 'A') {
      g.visible = true;
      void this.play(
        420,
        t => {
          if (p.state !== 'A') g.scale.setScalar(Math.max(0.001, t));
        },
        0,
        bounce,
      );
    } else this.hop(id);
  }
  hop(id: string) {
    const g = this.seated.get(id)?.group;
    if (g?.visible)
      void this.play(340, t => {
        g.position.y = Math.sin(t * Math.PI) * 0.16;
      });
  }
  private greet(p: Person) {
    void this.play(
      1100,
      t => {
        const k = Math.sin(t * Math.PI);
        p.arm.rotation.set(-0.9 * (1 - k), 0, -0.12 + k * (2.6 + Math.sin(t * 22) * 0.28));
      },
      0,
      linear,
      false,
    );
  }
  private setClock(p: Seated) {
    if (p.state === 'T' && !p.clock) p.group.add((p.clock = lateClock()));
    if (p.clock) p.clock.visible = p.state === 'T';
  }

  // ---- drawing ----
  private still() {
    return this.o.still?.() ?? false;
  }
  private play(ms: number, step: (k: number) => void, delay = 0, curve = ease, shadow = true): Promise<void> {
    if (this.still()) {
      step(1);
      this.dirty = true;
      this.wake();
      return Promise.resolve();
    }
    if (delay) step(0);
    return new Promise(done => {
      this.tweens.add({ start: performance.now() + delay, ms, step, done, curve, shadow });
      this.wake();
    });
  }
  private wake() {
    if (!this.raf && this.visible) this.raf = requestAnimationFrame(this.tick);
  }
  private tick = () => {
    this.raf = 0;
    if (!this.visible) return;
    const now = performance.now(),
      moving = this.tweens.size > 0,
      idle = this.ambient && !this.still() && now < this.awakeUntil;
    let shadow = this.dirty;
    for (const w of this.tweens) {
      const x = Math.min(1, (now - w.start) / w.ms);
      if (x < 0) continue;
      w.step(w.curve(x));
      shadow ||= w.shadow;
      if (x >= 1) {
        this.tweens.delete(w);
        w.done();
      }
    }
    if (moving || this.dirty || (idle && now - this.lastFrame >= FRAME)) {
      if (idle) this.ambient!(now / 1000);
      if (shadow) this.r.shadowMap.needsUpdate = true;
      this.dirty = false;
      this.lastFrame = now;
      this.frames++;
      try {
        this.r.render(this.scene, this.cam);
        this.o.present?.();
      } catch (e) {
        if (!this.o.onLost) throw e;
        this.setVisible(false);
        return this.o.onLost(e);
      }
    }
    if (this.tweens.size || idle) this.wake();
  };
  private clear() {
    this.tweens.forEach(w => {
      w.step(1);
      w.done();
    });
    this.tweens.clear();
    this.scene.remove(this.sky);
    disposeTree(this.scene);
    this.scene = new T.Scene();
    this.schools.clear();
    this.seated.clear();
    this.clouds = [];
    this.corners = [];
    this.ambient = null;
    this.signature = '';
    this.dirty = true;
  }
  private light(R: number) {
    // Intensities carry the factor of pi that three.js moved out of the shaders
    const l = new T.DirectionalLight(0xffffff, 0.56 * Math.PI),
      sky = new T.HemisphereLight(0xffffff, 0xffffff, 0.66 * Math.PI),
      c = l.shadow.camera;
    l.color.setRGB(1, 0.953, 0.875, T.LinearSRGBColorSpace);
    sky.groundColor.setRGB(0.91, 0.812, 0.682, T.LinearSRGBColorSpace);
    l.position.set(-R * 0.6, R * 1.3, R * 0.8);
    l.castShadow = true;
    l.shadow.mapSize.setScalar(this.o.shadowSize ?? 2048);
    l.shadow.radius = 3;
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.03;
    c.left = c.bottom = -R;
    c.right = c.top = R;
    c.near = 0.1;
    c.far = R * 5;
    this.scene.add(sky, l);
  }
  /** Moves the camera back and sideways until every corner fits, minus the margins kept for labels (top, right, bottom, left). */
  private frame(fov: number, angle: number, [mt, mr, mb, ml]: [number, number, number, number]) {
    const c = this.cam,
      { w, h } = this,
      dir = V(0, Math.sin(angle), Math.cos(angle)),
      up = V(0, Math.cos(angle), -Math.sin(angle)),
      t = V(0, 0, 0),
      q = V(0, 0, 0);
    let D = 40;
    c.fov = fov;
    c.aspect = w / h;
    c.updateProjectionMatrix();
    const place = () => {
      c.position.copy(t).addScaledVector(dir, D);
      c.lookAt(t);
      c.updateMatrixWorld();
    };
    for (let i = 0; i < 24; i++) {
      place();
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity;
      for (const p of this.corners) {
        q.copy(p).project(c);
        const x = ((q.x + 1) / 2) * w,
          y = ((1 - q.y) / 2) * h;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      const px = h / (2 * D * Math.tan((fov * Math.PI) / 360));
      t.x += ((x0 + x1) / 2 - (ml + w - mr) / 2) / px;
      t.addScaledVector(up, -((y0 + y1) / 2 - (mt + h - mb) / 2) / px);
      D *= 1 + (Math.max((x1 - x0) / Math.max(40, w - ml - mr), (y1 - y0) / Math.max(40, h - mt - mb)) - 1) * 0.8;
    }
    place();
    this.look = t;
    this.dirty = true;
    this.wake();
  }
  private project(x: number, y: number, z: number): [number, number] {
    const q = V(x, y, z).project(this.cam);
    return [((q.x + 1) / 2) * this.w, ((1 - q.y) / 2) * this.h];
  }
}

/** Sky and sun behind everything, in the same canvas so phone and web look the same. Distances are CSS pixels. */
function createSky() {
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { size: { value: new T.Vector2(1, 1) } },
    vertexShader:
      'varying vec2 p; uniform vec2 size; void main() { p = vec2(uv.x, 1. - uv.y) * size; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `varying vec2 p;
      void main() {
        vec3 c = mix(vec3(.561, .824, .925), vec3(.914, .973, .965), clamp(p.y / 190., 0., 1.));
        float d = distance(p, vec2(60., 52.));
        c = mix(c, vec3(1., .93, .69), .33 * (1. - smoothstep(26., 84., d)));
        c = mix(c, vec3(1., .898, .541), .6 * (1. - smoothstep(26., 44., d)));
        vec3 sun = mix(vec3(1., .941, .659), vec3(1., .82, .28), smoothstep(9., 24., d));
        gl_FragColor = vec4(mix(sun, c, smoothstep(24.5, 26., d)), 1.);
      }`,
  });
  const m = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}
