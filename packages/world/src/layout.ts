export const CX = 1.72,
  ANGLE = 0.74,
  FIGURE = 1.62;
export interface Seats {
  cols: number;
  rows: number;
  px: number;
  depth: number;
}
/**
 * Seats for n people in a box. Name cards have a fixed pixel height, so the space between rows is solved from the box:
 * nobody's face ends up under a card.
 */
export function seats(n: number, w: number, h: number, card: number): Seats {
  let best: { cols: number; rows: number; px: number } | null = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols),
      px = Math.min((w - 14) / (cols * CX + 0.7), (h - 16 - rows * card) / (rows * FIGURE + 0.95), 92);
    if (px > 0 && (!best || px > best.px)) best = { cols, rows, px };
  }
  const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
  best ??= { cols, rows: Math.max(1, Math.ceil(n / cols)), px: 20 };
  return { ...best, depth: (FIGURE + card / best.px) / Math.sin(ANGLE) };
}

export interface Ground {
  at: (i: number) => [x: number, z: number];
  wide: boolean;
}
export function meadow(n: number, w: number, h: number): Ground {
  const wide = w / h > (n > 3 && w > 520 ? 0.8 : 1.15),
    cols = Math.max(1, wide ? (n <= 3 ? n : Math.ceil(n / 2)) : Math.min(n, 2)),
    dx = wide ? 8.6 : 7.4,
    dz = wide ? 13 : n > 3 ? 20 : 18;
  return {
    wide,
    at: i => {
      const r = Math.floor(i / cols),
        c = i % cols,
        m = wide ? Math.min(cols, n - r * cols) : cols;
      return [(c - (m - 1) / 2) * dx, r * dz + (c % 2 ? (wide ? 1.6 : dz * 0.5) : 0)];
    },
  };
}
