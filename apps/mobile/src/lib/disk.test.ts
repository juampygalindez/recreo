import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, expect, test, vi } from 'vitest';
import { Locked, phoneDisk } from './disk.ts';

/**
 * A phone in memory: the same SQL against Node's SQLite, with the few calls of expo that the app uses. Node has
 * no SQLCipher, so the key is only remembered and checked: what is tested here is the order of the steps and what
 * each interruption leaves, not the encryption.
 */
const phone = vi.hoisted(() => ({
  files: new Map<string, { db?: unknown; key: string | null }>(),
  secrets: new Map<string, { value: string; options: unknown }>(),
  /** Every statement sent to each file, in order. */
  log: [] as [string, string][],
  steps: 0,
  killAt: 0,
  dead: false,
  cipher: true,
  /** Says no to one thing, without dying. */
  fail: null as null | ((what: string) => boolean),
}));
/** Anything that changes something goes through here: the process can die right before it. */
const step = (what: string) => {
  if (phone.dead || ++phone.steps === phone.killAt) {
    phone.dead = true;
    throw new Error('killed');
  }
  if (phone.fail?.(what)) throw new Error('no: ' + what);
};
const DIR = 'file:///data/SQLite/';

vi.mock('expo', () => {
  let n = 0;
  return {
    uuid: {
      v4: () => {
        const h = (++n).toString(16).padStart(2, '0').repeat(16);
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`;
      },
    },
  };
});
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'this-device',
  getItemAsync: async (k: string) => {
    if (phone.dead) throw new Error('killed');
    return phone.secrets.get(k)?.value ?? null;
  },
  setItemAsync: async (k: string, value: string, options: unknown) => {
    step('secret');
    phone.secrets.set(k, { value, options });
  },
}));
vi.mock('expo-file-system', () => ({
  File: class {
    name: string;
    constructor(uri: string) {
      this.name = uri.replace(DIR, '');
    }
    get exists() {
      return phone.files.has(this.name);
    }
    get size() {
      const db = phone.files.get(this.name)?.db as DatabaseSync | undefined;
      return db && !db.prepare('select 1 from sqlite_master').get() ? 0 : 1;
    }
    delete() {
      step('delete ' + this.name);
      phone.files.delete(this.name);
    }
    rename(to: string) {
      step('rename ' + this.name);
      if (phone.files.has(to)) throw new Error('exists');
      phone.files.set(to, phone.files.get(this.name)!);
      phone.files.delete(this.name);
    }
  },
}));
vi.mock('expo-sqlite', () => ({
  defaultDatabaseDirectory: '/data/SQLite',
  openDatabaseAsync: async (name: string) => {
    step('open ' + name);
    if (!phone.files.has(name)) phone.files.set(name, { db: new DatabaseSync(':memory:'), key: null });
    const file = phone.files.get(name)!,
      db = file.db as DatabaseSync;
    // A connection of a process that died took its transaction with it
    try {
      db.exec('rollback');
    } catch {
      /* there was none */
    }
    let key: string | null = null;
    const later = () => new Promise(done => setImmediate(done));
    const check = (sql: string) => {
      phone.log.push([name, sql]);
      if (phone.cipher && file.key !== null && file.key !== key) throw new Error('file is not a database');
    };
    const api = {
      execAsync: async (sql: string) => {
        await later();
        const given = sql.match(/^pragma key = "x'([0-9a-f]+)'"$/)?.[1];
        if (given) {
          phone.log.push([name, sql]);
          key = given;
          return;
        }
        check(sql);
        step(sql);
        db.exec(sql);
        if (phone.cipher && key) file.key = key;
        if (sql.includes('journal_mode')) for (const s of ['-wal', '-shm']) phone.files.set(name + s, { key: null });
      },
      runAsync: async (sql: string, ...v: SQLInputValue[]) => (await later(), check(sql), step(sql), db.prepare(sql).run(...v)),
      getAllAsync: async (sql: string) => {
        await later();
        if (phone.dead) throw new Error('killed');
        if (sql === 'pragma cipher_version') return phone.cipher ? [{ cipher_version: '4' }] : [];
        check(sql);
        return db.prepare(sql).all();
      },
      withTransactionAsync: async (job: () => Promise<void>) => {
        await api.execAsync('begin');
        try {
          await job();
          await api.execAsync('commit');
        } catch (e) {
          if (!phone.dead) db.exec('rollback');
          throw e;
        }
      },
      closeAsync: async () => {
        if (phone.dead) throw new Error('killed');
      },
    };
    return api;
  },
}));

beforeEach(() => {
  phone.files.clear();
  phone.secrets.clear();
  phone.log = [];
  phone.steps = phone.killAt = 0;
  phone.dead = false;
  phone.cipher = true;
  phone.fail = null;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
const row = (id: string, d: object | null, at = 1, dirty = true) => ({ c: 'school' as const, id, d, at, dirty });
const names = () => [...phone.files.keys()].sort();
const restart = () => {
  phone.dead = false;
  phone.killAt = 0;
};
const year = [row('a', { name: 'Técnica N° 3 «Ñandú»' }), row('b', null, 2, false)],
  meta = { account: 'u1', step: '2' };
/** A phone from before: everything in `recreo.db`, with its companions. */
async function before() {
  phone.cipher = false;
  const db = new DatabaseSync(':memory:');
  db.exec(`
    create table rows (c text not null, id text not null, d text, at integer not null, dirty integer not null, primary key (c, id)) without rowid;
    create table meta (k text primary key, v text not null) without rowid;`);
  for (const r of year) db.prepare('insert into rows values (?, ?, ?, ?, ?)').run(r.c, r.id, r.d && JSON.stringify(r.d), r.at, +r.dirty);
  for (const [k, v] of Object.entries(meta)) db.prepare('insert into meta values (?, ?)').run(k, v);
  phone.files.set('recreo.db', { db, key: null });
  phone.files.set('recreo.db-wal', { key: null });
  phone.files.set('recreo.db-shm', { key: null });
  phone.cipher = true;
}
const sealed = ['recreo.enc.db', 'recreo.enc.db-shm', 'recreo.enc.db-wal'];
const theKey = () => phone.secrets.get('recreo.db.key')!.value;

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
test('the key is 256 bits, stays on this phone and goes in before anything else', async () => {
  await phoneDisk().load();
  expect(theKey()).toMatch(/^[0-9a-f]{64}$/);
  expect(phone.secrets.get('recreo.db.key')!.options).toEqual({ keychainAccessible: 'this-device' });
  expect(phone.log.find(([f]) => f === 'recreo.enc.db')![1]).toBe(`pragma key = "x'${theKey()}'"`);
  expect(phone.files.get('recreo.enc.db')!.key).toBe(theKey());
  expect(names()).toEqual(sealed);
  const first = theKey();
  await phoneDisk().load();
  expect(theKey()).toBe(first);
});
test('a plain database moves into the encrypted one, and only then is removed', async () => {
  await before();
  expect(await phoneDisk().load()).toEqual({ rows: year, meta });
  expect(names()).toEqual(sealed);
  expect(phone.files.get('recreo.enc.db')!.key).toBe(theKey());
  expect(await phoneDisk().load()).toEqual({ rows: year, meta });
});
test('killed at any step of the move, the next start has the whole year and finishes', async () => {
  await before();
  await phoneDisk().load();
  const steps = phone.steps;
  expect(steps).toBeGreaterThan(10);
  for (let at = 1; at <= steps; at++) {
    phone.files.clear();
    phone.secrets.clear();
    phone.steps = 0;
    await before();
    phone.killAt = at;
    await phoneDisk()
      .load()
      .catch(() => {});
    restart();
    // Whatever was saved in this second start has to be there in the third
    const disk = phoneDisk();
    expect(await disk.load(), `killed at step ${at}`).toEqual({ rows: year, meta });
    await disk.save([row('z', { at })], {});
    expect((await phoneDisk().load()).rows, `killed at step ${at}`).toEqual([...year, row('z', { at })]);
    expect(names(), `killed at step ${at}`).toEqual(sealed);
  }
});
test('if the copy does not read back the same, the plain database goes on being the year', async () => {
  await before();
  // The insert into the new file is lost without an error
  const run = DatabaseSync.prototype.prepare;
  let inserts = 0;
  const spy = vi.spyOn(DatabaseSync.prototype, 'prepare').mockImplementation(function (this: DatabaseSync, sql: string) {
    return run.call(this, sql.startsWith('insert or replace into rows') && !inserts++ ? 'select ? as x' : sql);
  });
  const disk = phoneDisk();
  expect(await disk.load()).toEqual({ rows: year, meta });
  expect(names()).toContain('recreo.db');
  await disk.save([row('z', { v: 1 })], {});
  spy.mockRestore();
  expect((await phoneDisk().load()).rows).toEqual([...year, row('z', { v: 1 })]);
  expect(names()).toEqual(sealed);
});
test('a plain file that could not be removed never wins over the encrypted one', async () => {
  await before();
  phone.fail = what => what.startsWith('delete recreo.db');
  const disk = phoneDisk();
  await disk.save([row('z', { v: 1 })], {});
  expect(names()).toContain('recreo.db');
  expect((await phoneDisk().load()).rows).toEqual([...year, row('z', { v: 1 })]);
  phone.fail = null;
  expect((await phoneDisk().load()).rows).toEqual([...year, row('z', { v: 1 })]);
  expect(names()).toEqual(sealed);
});
test('a build without SQLCipher leaves the plain database as it is', async () => {
  await before();
  phone.cipher = false;
  expect(await phoneDisk().load()).toEqual({ rows: year, meta });
  expect(names()).toContain('recreo.db');
  expect(phone.files.get('recreo.enc.db')!.db).toBeDefined();
  expect((phone.files.get('recreo.enc.db')!.db as DatabaseSync).prepare('select * from sqlite_master').all()).toEqual([]);
});
test('without the key nothing is erased, and starting again keeps the old file aside', async () => {
  await phoneDisk().save(year, meta);
  const old = phone.files.get('recreo.enc.db');
  phone.secrets.clear();
  const disk = phoneDisk();
  await expect(disk.load()).rejects.toThrow(Locked);
  await expect(disk.save([row('z', {})], {})).rejects.toThrow(Locked);
  expect(names()).toEqual(sealed);
  expect(phone.secrets.size).toBe(0);
  await disk.setAside();
  expect(await disk.load()).toEqual({ rows: [], meta: {} });
  expect(phone.files.get('aside-1-recreo.enc.db')).toBe(old);
  expect(names()).toEqual(['aside-1-recreo.enc.db', 'aside-1-recreo.enc.db-shm', 'aside-1-recreo.enc.db-wal', ...sealed]);
  phone.secrets.clear();
  await phoneDisk().setAside();
  expect(phone.files.has('aside-2-recreo.enc.db')).toBe(true);
  expect(phone.files.get('aside-1-recreo.enc.db')).toBe(old);
});
test('a file that opens is never set aside', async () => {
  const disk = phoneDisk();
  await disk.save(year, meta);
  await disk.setAside();
  expect(names()).toEqual(sealed);
});
test('killed while setting aside, the old file is still there and it can be done again', async () => {
  for (let at = 1; at <= 6; at++) {
    phone.files.clear();
    phone.secrets.clear();
    restart();
    await phoneDisk().save(year, meta);
    const old = phone.files.get('recreo.enc.db');
    phone.secrets.clear();
    phone.steps = 0;
    phone.killAt = at;
    await phoneDisk()
      .setAside()
      .catch(() => {});
    restart();
    const disk = phoneDisk();
    await disk.setAside();
    expect(await disk.load(), `killed at step ${at}`).toEqual({ rows: [], meta: {} });
    expect(
      [...phone.files.values()].filter(f => f === old),
      `killed at step ${at}`,
    ).toHaveLength(1);
  }
});
test('with another key, or the key lost halfway through the move, the plain file is still there for a new start', async () => {
  await before();
  // The copy is written and the process dies before the mark
  phone.fail = what => what === 'pragma user_version = 1';
  await expect(phoneDisk().load()).rejects.toThrow();
  phone.fail = null;
  phone.secrets.set('recreo.db.key', { value: 'f'.repeat(64), options: {} });
  const disk = phoneDisk();
  await expect(disk.load()).rejects.toThrow(Locked);
  expect(names()).toContain('recreo.db');
  await disk.setAside();
  expect(await disk.load()).toEqual({ rows: year, meta });
  expect(phone.files.has('aside-1-recreo.enc.db')).toBe(true);
});
