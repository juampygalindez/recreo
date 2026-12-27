import { expect, test } from 'vitest';
import { classroom, countryside, district, meadow, person, school, seats, type Anchor } from './index.ts';

const cross = (a: Anchor, b: Anchor, more = 0) =>
  a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h + more - 0.5 && b.y < a.y + a.h + more - 0.5;
const pairs = <X>(L: X[]) => L.flatMap((a, i) => L.slice(i + 1).map(b => [a, b] as const));

test('every student gets a seat, on any screen, and no face ends up under a card', () => {
  for (const [w, h, most] of [
    [320, 400, 24],
    [342, 756, 36],
    [900, 560, 45],
    [1600, 800, 60],
  ] as const)
    for (let n = 1; n <= most; n++)
      for (const card of [34, 50]) {
        const { at } = seats(n, w, h, card);
        expect(at).toHaveLength(n);
        for (const a of at) {
          expect(a.x).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w).toBeLessThanOrEqual(w + 0.5);
          expect(a.y + a.h + card).toBeLessThanOrEqual(h + 0.5);
        }
        expect(pairs(at).filter(([a, b]) => cross(a, b, card))).toEqual([]);
      }
});
test('schools stay inside the panel and never touch', () => {
  for (const [w, h, most] of [
    [370, 580, 4],
    [370, 890, 6],
    [614, 566, 4],
    [1100, 700, 6],
    [700, 800, 4],
  ] as const)
    for (let n = 1; n <= most; n++) {
      const { at } = meadow(n, w, h);
      for (const a of at) {
        expect(a.x).toBeGreaterThanOrEqual(-1);
        expect(a.x + a.w).toBeLessThanOrEqual(w + 1);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y + a.h + 60).toBeLessThanOrEqual(h);
      }
      expect(pairs(at).filter(([a, b]) => cross(a, b))).toEqual([]);
    }
});
test('every school of the map has its own free ground beside it', () => {
  for (const w of [320, 360, 412, 700])
    for (let n = 1; n <= 8; n++) {
      const { at, beside, h } = district(n, w, 190),
        all = [...at, ...beside];
      expect(at).toHaveLength(n);
      for (const a of all) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(w);
        expect(a.y + a.h).toBeLessThanOrEqual(h);
      }
      expect(pairs(all).filter(([a, b]) => cross(a, b))).toEqual([]);
    }
});
test('a person looks the same every day, and changes only with what happened', () => {
  const p = { id: 'abc', shirt: '#ff0000', state: '' } as const;
  expect(person(p)).toEqual(person(p));
  expect(person({ ...p, state: 'A' })).toEqual(person({ ...p, id: 'other', state: 'A' }));
  expect(person({ ...p, state: 'T' })).not.toEqual(person(p));
  expect(new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(person({ ...p, id: `x${i}` })))).size).toBe(40);
});
test('every stroke is valid and the panels stay light', () => {
  const ground = meadow(3, 1000, 620),
    room = seats(30, 1000, 560, 34),
    all = [
      countryside(ground, 1000, 620),
      countryside(meadow(0, 375, 270), 375, 270),
      district(4, 375, 190).back,
      district(0, 375, 190).back,
      classroom(room, 1000, 560, ['#c5e6a3', '#6fa83c']),
      ...[0, 1, 2, 3, 4].map(k => school({ colors: [], people: true }, k)),
      ...Array.from({ length: 200 }, (_, i) => person({ id: `p${i}`, shirt: '#ffffff', state: i % 5 ? '' : 'T' })),
    ];
  for (const s of all.flat()) expect(s.d).toMatch(/^M[-\d. MLHVCSQTAZmlhvcsqtaz]+$/);
  expect(JSON.stringify(all[0]).length).toBeLessThan(220_000);
  expect(JSON.stringify(person({ id: 'a', shirt: '#ffffff', state: '' })).length).toBeLessThan(6_000);
});
