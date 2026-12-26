import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { expect, test, vi } from 'vitest';
import { phoneDisk } from './disk.ts';

/** The same SQL against Node's SQLite, with the few calls of expo-sqlite that the app uses. */
const files = vi.hoisted(() => new Map<string, unknown>());
vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (name: string) => {
    if (!files.has(name)) files.set(name, new DatabaseSync(':memory:'));
    const db = files.get(name) as DatabaseSync;
    const later = () => new Promise(done => setTimeout(done, 1));
    const api = {
      execAsync: async (sql: string) => (await later(), db.exec(sql)),
      runAsync: async (sql: string, ...v: SQLInputValue[]) => (await later(), db.prepare(sql).run(...v)),
      getAllAsync: async (sql: string) => (await later(), db.prepare(sql).all()),
      withTransactionAsync: async (job: () => Promise<void>) => {
        await api.execAsync('begin');
        try {
          await job();
          await api.execAsync('commit');
        } catch (e) {
          await api.execAsync('rollback');
          throw e;
        }
      },
    };
    return api;
  },
}));
const row = (id: string, d: object | null, at = 1, dirty = true) => ({ c: 'school' as const, id, d, at, dirty });

test('what is saved comes back the same, deletions included', async () => {
  const rows = [row('a', { name: 'Técnica N° 3 «Ñandú»', terms: [{ to: '2026-12-31' }] }), row('b', null, 1798319522123, false)];
  await phoneDisk('one').save(rows, { step: '2' });
  const back = await phoneDisk('one').load();
  expect(back.rows).toEqual(rows);
  expect(back.meta).toEqual({ step: '2' });
});
test('a later save replaces the row and keeps the others', async () => {
  const disk = phoneDisk('two');
  await disk.save([row('a', { v: 1 }), row('b', { v: 1 })], { x: '1', y: '1' });
  await disk.save([row('a', { v: 2 }, 2, false)], { x: '2' });
  expect(await disk.load()).toEqual({ rows: [row('a', { v: 2 }, 2, false), row('b', { v: 1 })], meta: { x: '2', y: '1' } });
});
test('saves that overlap wait for each other, and a failed one does not block the next', async () => {
  const disk = phoneDisk('three');
  await Promise.all(Array.from({ length: 10 }, (_, i) => disk.save([row(`r${i}`, { i })], { last: String(i) })));
  expect((await disk.load()).rows).toHaveLength(10);
  await expect(disk.save([{ ...row('bad', {}), c: null as never }], {})).rejects.toThrow();
  await disk.save([row('after', {})], {});
  const { rows, meta } = await disk.load();
  expect(rows).toHaveLength(11);
  expect(meta.last).toBe('9');
});
test('clearing leaves nothing behind', async () => {
  const disk = phoneDisk('four');
  await disk.save([row('a', { v: 1 })], { user: 'x' });
  await disk.clear();
  expect(await disk.load()).toEqual({ rows: [], meta: {} });
});
