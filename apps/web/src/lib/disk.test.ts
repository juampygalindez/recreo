import 'fake-indexeddb/auto';
import { addPlanNote, addSchool, followsPlan, newGoal, savePlan, schools, Store } from '@recreo/core';
import { expect, test, vi } from 'vitest';
import { browserDisk } from './disk.ts';

class Memory {
  [k: string]: unknown;
  setItem(k: string, v: string) {
    this[k] = v;
  }
  getItem(k: string) {
    return this[k] ?? null;
  }
  removeItem(k: string) {
    delete this[k];
  }
}
vi.stubGlobal('localStorage', new Memory());
const now = { today: '2026-04-10', time: '08:00' };
test('what was typed is there after reopening, and clear removes it', async () => {
  const db = await Store.open(browserDisk('a'));
  addSchool(db, 'E.E.S. N° 1', now);
  db.setMeta({ setup: 'open' });
  await db.settled();
  const again = await Store.open(browserDisk('a'));
  expect(schools(again).map(s => s.name)).toEqual(['E.E.S. N° 1']);
  expect(again.meta.setup).toBe('open');
  expect(again.pending).toBe(1);
  await again.wipe();
  expect(schools(await Store.open(browserDisk('a')))).toEqual([]);
});
test('a second tab follows the first one', async () => {
  const d1 = browserDisk('b'),
    d2 = browserDisk('b'),
    one = await Store.open(d1),
    two = await Store.open(d2);
  d2.onRows(rows => two.adopt(rows));
  addSchool(one, 'Instituto', now);
  await one.settled();
  await new Promise(r => setTimeout(r, 30));
  expect(schools(two).map(s => s.name)).toEqual(['Instituto']);
});
test('a mark typed right before closing comes back even if the database write was cut', async () => {
  const disk = browserDisk('c'),
    db = await Store.open(disk);
  addSchool(db, 'Uno', now);
  await db.settled();
  const row = { ...db.outbox(1)[0]!, dirty: true };
  localStorage.setItem('c:last:x', JSON.stringify([{ ...row, at: row.at + 5, d: { ...row.d, name: 'Dos' } }]));
  expect(schools(await Store.open(browserDisk('c')))[0]!.name).toBe('Dos');
  expect(Object.keys(localStorage)).toEqual([]);
  expect(schools(await Store.open(browserDisk('c')))[0]!.name).toBe('Dos');
});
test('the words of a PPI never stay in the browser, only that there is one', async () => {
  const db = await Store.open(browserDisk('ppi')),
    words = 'adecuacion-reservada',
    s = { id: 's1' };
  savePlan(db, s.id, { goals: [newGoal(words)], focus: ['c1'], adaptations: words }, now);
  addPlanNote(db, s.id, 'note', words, now);
  await db.settled();
  const { rows } = await browserDisk('ppi').load(),
    kept = JSON.stringify(rows) + JSON.stringify(localStorage);
  expect(kept).not.toContain(words);
  expect(followsPlan(await Store.open(browserDisk('ppi')), s.id)).toBe(true);
});
