import { expect, test } from 'vitest';
import { meadow, seats } from './layout.ts';
import { Bake, box, ball, mix } from './bake.ts';
import { person, seed } from './things.ts';

test('every student gets a seat, on any screen', () => {
  for (const [w, h] of [
    [320, 330],
    [390, 700],
    [900, 560],
    [1600, 800],
  ] as const)
    for (const n of [1, 7, 23, 35, 60]) {
      const s = seats(n, w, h, 34);
      expect(s.cols * s.rows).toBeGreaterThanOrEqual(n);
      expect(s.px).toBeGreaterThan(0);
      expect(Number.isFinite(s.depth)).toBe(true);
    }
});
test('schools never share a place', () => {
  for (const [w, h] of [
    [390, 700],
    [1000, 560],
  ] as const)
    for (let n = 1; n < 9; n++) {
      const g = meadow(n, w, h);
      expect(new Set(Array.from({ length: n }, (_, i) => g.at(i).join())).size).toBe(n);
    }
});
test('pieces are baked into one mesh', () => {
  const g = new Bake()
      .add(ball(1), '#ff0000')
      .add(box(1, 1, 1), '#00ff00', [5, 0, 0])
      .geometry(),
    i = g.index!,
    n = g.getAttribute('position').count;
  expect(Math.max(...i.array)).toBe(n - 1);
  g.computeBoundingBox();
  expect(g.boundingBox!.max.x).toBeCloseTo(5.5, 1);
});
test('a person looks the same every day', () => {
  const n = () =>
    person('abc', '#ff0000').group.children.map(
      m => (m as never as { geometry: { getAttribute(s: string): { count: number } } }).geometry.getAttribute('position').count,
    );
  expect(n()).toEqual(n());
  expect(seed('abc')).toBe(seed('abc'));
  expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
});
