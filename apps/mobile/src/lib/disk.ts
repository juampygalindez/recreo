import type { Persistence, StoredRow } from '@recreo/core';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

interface Line {
  c: StoredRow['c'];
  id: string;
  d: string | null;
  at: number;
  dirty: number;
}
const SCHEMA = `
  pragma journal_mode = wal;
  create table if not exists rows (c text not null, id text not null, d text, at integer not null, dirty integer not null, primary key (c, id)) without rowid;
  create table if not exists meta (k text primary key, v text not null) without rowid;`;

/** The year on this phone. A batch goes in as one JSON parameter, so loading a whole course is a single statement. */
export function phoneDisk(name = 'recreo.db'): Persistence {
  let opening: Promise<SQLiteDatabase> | null = null;
  const open = () =>
    (opening ??= openDatabaseAsync(name)
      .then(async db => {
        await db.execAsync(SCHEMA);
        return db;
      })
      .catch(e => {
        opening = null;
        throw e;
      }));
  // One connection, one transaction at a time: a save that starts during another waits for it
  let last: Promise<unknown> = Promise.resolve();
  const queue = <T>(job: () => Promise<T>): Promise<T> => {
    const p = last.then(job, job);
    last = p.catch(() => {});
    return p;
  };
  return {
    load: () =>
      queue(async () => {
        const db = await open(),
          rows = await db.getAllAsync<Line>('select c, id, d, at, dirty from rows'),
          meta = await db.getAllAsync<{ k: string; v: string }>('select k, v from meta');
        return {
          rows: rows.map(r => ({ c: r.c, id: r.id, d: r.d === null ? null : (JSON.parse(r.d) as object), at: r.at, dirty: r.dirty === 1 })),
          meta: Object.fromEntries(meta.map(m => [m.k, m.v])),
        };
      }),
    save: (rows, meta) =>
      queue(async () => {
        const db = await open();
        await db.withTransactionAsync(async () => {
          if (rows.length)
            await db.runAsync(
              'insert or replace into rows select value->>0, value->>1, value->>2, value->>3, value->>4 from json_each(?)',
              JSON.stringify(rows.map(r => [r.c, r.id, r.d && JSON.stringify(r.d), r.at, r.dirty ? 1 : 0])),
            );
          for (const [k, v] of Object.entries(meta)) await db.runAsync('insert or replace into meta values (?, ?)', k, v);
        });
      }),
    clear: () =>
      queue(async () => {
        const db = await open();
        await db.execAsync('delete from rows; delete from meta; vacuum;');
      }),
  };
}
