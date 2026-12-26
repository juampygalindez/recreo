/** Where something goes, in CSS pixels. `h` is the height of the drawing, before the label below it. */
export interface Anchor {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Seating {
  cols: number;
  size: number;
  /** Height of the front wall. */
  wall: number;
  at: Anchor[];
}
/** The biggest people that fit in the box with their name cards. Nobody's face ends up under a card. */
export function seats(n: number, w: number, h: number, card: number): Seating {
  const wall = Math.min(84, Math.max(44, h * 0.13)),
    room = h - wall * 0.62 - 10;
  let cols = 1,
    size = 0;
  for (let c = 1; c <= Math.max(1, n); c++) {
    const s = Math.min((w - 12) / c - 4, room / Math.ceil(Math.max(1, n) / c) - card - 5, 118);
    if (s > size) {
      cols = c;
      size = s;
    }
  }
  if (size < 24) {
    cols = Math.max(1, Math.ceil(Math.sqrt(n)));
    size = 24;
  }
  const rows = Math.max(1, Math.ceil(n / cols)),
    cell = (w - 12) / cols,
    // Cards may be wider than the drawing, up to the cell
    wide = Math.min(cell - 3, size * 1.35),
    step = Math.min(room / rows, size + card + 26),
    top = h - 6 - step * rows + Math.max(0, (room - step * rows) * 0.35) * -1;
  return {
    cols,
    size,
    wall: Math.max(wall, top + size * 0.42),
    at: Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / cols),
        // A short last row stays under the others, like a real class
        x = 6 + cell * ((i % cols) + 0.5) - wide / 2;
      return { x, y: top + r * step + (step - size - card) * 0.5, w: wide, h: size };
    }),
  };
}

export interface Ground {
  horizon: number;
  at: Anchor[];
}
/** Schools on the meadow. `label` is the height kept free under each one for its name and courses. */
export function meadow(n: number, w: number, h: number, label = 118): Ground {
  const horizon = Math.min(190, Math.max(86, h * 0.27));
  if (!n) return { horizon, at: [] };
  const wide = w / h > 1.15,
    cols = Math.max(1, wide ? Math.min(n, w > 1300 ? 4 : 3) : Math.min(n, 2)),
    rows = Math.ceil(n / cols),
    cell = w / cols,
    under = Math.min(label, h * 0.32),
    // Alternate columns go down half a step, so the paths zigzag
    drop = cols > 1 ? 0.5 : 0,
    last = (n % cols || cols) > 1 ? drop : 0,
    first = Math.max(6, horizon - (wide ? 62 : 92)),
    steps = rows - 1 + last,
    // In the same column, a school starts where the label above it ends
    fit = rows > 1 ? (h - first - under * (steps + 1)) / (steps + 1) : (h - first - under) / (1 + steps),
    bw = Math.max(84, Math.min(cell * 0.92, 300, (fit * 240) / 190)),
    bh = (bw * 190) / 240,
    step = steps ? Math.min((h - under - bh - first) / steps, bh + under + 26) : 0,
    lift = steps ? 0 : Math.max(0, (h - first - under - bh) * 0.45);
  return {
    horizon,
    at: Array.from({ length: n }, (_, i) => {
      const r = Math.floor(i / cols),
        c = i % cols;
      return { x: cell * (c + 0.5) - bw / 2, y: first + lift + step * (r + (c % 2 ? drop : 0)), w: bw, h: bh };
    }),
  };
}
