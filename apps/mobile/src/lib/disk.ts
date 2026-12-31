import type { Persistence, StoredRow } from '@recreo/core';
import { uuid } from 'expo';
import { File } from 'expo-file-system';
import * as Secure from 'expo-secure-store';
import { defaultDatabaseDirectory, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

interface Line {
  c: StoredRow['c'];
  id: string;
  d: string | null;
  at: number;
  dirty: number;
}
interface Contents {
  rows: Line[];
  meta: { k: string; v: string }[];
}
const SCHEMA = `
  pragma journal_mode = wal;
  create table if not exists rows (c text not null, id text not null, d text, at integer not null, dirty integer not null, primary key (c, id)) without rowid;
  create table if not exists meta (k text primary key, v text not null) without rowid;`;
/** Set in the encrypted file once it holds the year. From then on a plain file is only a leftover. */
const TAKEN = 'pragma user_version = 1';
const KEY = 'recreo.db.key',
  // Readable after the first unlock, and it never leaves this phone, not even in its own backups
  SECRET = { keychainAccessible: Secure.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
/** A database and its companions. The main file goes last: it must never stay beside somebody else's log. */
const PARTS = ['-wal', '-shm', '-journal', ''];
/** There is an encrypted file and it cannot be read: the key is gone or the file is damaged. Nothing was erased. */
export class Locked extends Error {}

const file = (name: string) => new File(`file://${defaultDatabaseDirectory}/${name}`);
const size = (name: string) => {
  const f = file(name);
  return f.exists ? (f.size ?? 0) : 0;
};
/**
 * 256 random bits from the UUIDs of expo, which come from the system's secure generator (`SecureRandom` on Android,
 * `UUID()` on iOS). The two hex digits that a UUID fixes are left out, so three of them give 90 random digits.
 */
const newKey = () =>
  Array.from({ length: 3 }, () => {
    const h = uuid.v4().replaceAll('-', '');
    return h.slice(0, 12) + h.slice(13, 16) + h.slice(17);
  })
    .join('')
    .slice(0, 64);
async function makeKey() {
  const key = newKey();
  await Secure.setItemAsync(KEY, key, SECRET);
  if ((await Secure.getItemAsync(KEY, SECRET)) !== key) throw new Error('the key was not kept');
  return key;
}
async function ready(name: string, prepare: (db: SQLiteDatabase) => Promise<void>) {
  const db = await openDatabaseAsync(name, { useNewConnection: true });
  try {
    await prepare(db);
    await db.execAsync(SCHEMA);
    return db;
  } catch (e) {
    await db.closeAsync().catch(() => {});
    throw e;
  }
}
const openPlain = (name: string) => ready(name, async () => {});
const openSealed = (name: string, key: string) =>
  ready(name, async db => {
    await db.execAsync(`pragma key = "x'${key}'"`);
    // Without SQLCipher the key is ignored in silence, and what follows would be written in the clear
    const [cipher] = await db.getAllAsync<{ cipher_version?: string }>('pragma cipher_version');
    if (!cipher?.cipher_version) throw new Error('this build has no SQLCipher');
    // Fails when the key is another one or the file is damaged
    await db.getAllAsync('select count(*) from sqlite_master');
  });

const contents = async (db: SQLiteDatabase): Promise<Contents> => ({
  rows: await db.getAllAsync<Line>('select c, id, d, at, dirty from rows order by c, id'),
  meta: await db.getAllAsync<{ k: string; v: string }>('select k, v from meta order by k'),
});
/** A batch goes in as one JSON parameter, so loading a whole course is a single statement. Inside a transaction. */
async function write(db: SQLiteDatabase, rows: Line[], meta: Contents['meta']) {
  if (rows.length)
    await db.runAsync(
      'insert or replace into rows select value->>0, value->>1, value->>2, value->>3, value->>4 from json_each(?)',
      JSON.stringify(rows.map(r => [r.c, r.id, r.d, r.at, r.dirty])),
    );
  for (const { k, v } of meta) await db.runAsync('insert or replace into meta values (?, ?)', k, v);
}
/** Removes what is left of the plain database. What cannot be removed now is tried again on the next start. */
const drop = (name: string) => {
  for (const part of PARTS)
    try {
      const f = file(name + part);
      if (f.exists) f.delete();
    } catch (e) {
      console.warn(e);
    }
};

/**
 * Opens the encrypted database, moving the plain one of earlier versions into it the first time. The plain one is
 * removed only after the copy was read back with the key and marked, so the process can die at any line:
 * - before the mark, the plain file is the year, and the copy is done again over whatever was left;
 * - after the mark, the encrypted file is the year, and what remains of the plain one is only removed.
 */
async function openYear(name: string, sealed: string): Promise<SQLiteDatabase> {
  const held = size(sealed) + size(sealed + '-wal') > 0;
  let key = await Secure.getItemAsync(KEY, SECRET);
  if (held && !key) throw new Locked('the key is missing');
  key ??= await makeKey();
  let db: SQLiteDatabase;
  try {
    db = await openSealed(sealed, key);
  } catch (e) {
    if (held) throw new Locked('the file does not open', { cause: e });
    if (!file(name).exists) throw e;
    console.warn(e);
    return openPlain(name);
  }
  const [mark] = await db.getAllAsync<{ user_version: number }>('pragma user_version');
  if (mark?.user_version === 1) {
    drop(name);
    return db;
  }
  if (!file(name).exists) {
    await db.execAsync(TAKEN);
    return db;
  }
  const old = await openPlain(name);
  let marking = false;
  try {
    const year = await contents(old);
    await db.withTransactionAsync(async () => {
      await db.execAsync('delete from rows; delete from meta;');
      await write(db, year.rows, year.meta);
    });
    await db.closeAsync();
    db = await openSealed(sealed, key);
    if (JSON.stringify(await contents(db)) !== JSON.stringify(year)) throw new Error('the encrypted copy is not the same');
    marking = true;
    await db.execAsync(TAKEN);
  } catch (e) {
    // Once the mark was asked for, only the next start can tell which file is the year
    if (marking) throw e;
    console.warn(e);
    await db.closeAsync().catch(() => {});
    return old;
  }
  await old.closeAsync().catch(() => {});
  drop(name);
  return db;
}

/** The year on this phone, encrypted. `setAside` is for when it cannot be read: it is renamed, never deleted. */
export function phoneDisk(name = 'recreo.db'): Persistence & { setAside(): Promise<void> } {
  const sealed = name.replace(/\.db$/, '') + '.enc.db';
  let opening: Promise<SQLiteDatabase> | null = null;
  const open = () =>
    (opening ??= openYear(name, sealed).catch(e => {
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
        const { rows, meta } = await contents(await open());
        return {
          rows: rows.map(r => ({ c: r.c, id: r.id, d: r.d === null ? null : (JSON.parse(r.d) as object), at: r.at, dirty: r.dirty === 1 })),
          meta: Object.fromEntries(meta.map(m => [m.k, m.v])),
        };
      }),
    save: (rows, meta) =>
      queue(async () => {
        const db = await open();
        await db.withTransactionAsync(() =>
          write(
            db,
            rows.map(r => ({ c: r.c, id: r.id, d: r.d && JSON.stringify(r.d), at: r.at, dirty: r.dirty ? 1 : 0 })),
            Object.entries(meta).map(([k, v]) => ({ k, v })),
          ),
        );
      }),
    clear: () =>
      queue(async () => {
        const db = await open();
        await db.execAsync('delete from rows; delete from meta; vacuum;');
      }),
    setAside: () =>
      queue(async () => {
        try {
          await open();
          return;
        } catch (e) {
          if (!(e instanceof Locked)) throw e;
        }
        let n = 1;
        while (PARTS.some(part => file(`aside-${n}-${sealed}${part}`).exists)) n++;
        for (const part of PARTS) if (file(sealed + part).exists) file(sealed + part).rename(`aside-${n}-${sealed}${part}`);
      }),
  };
}
