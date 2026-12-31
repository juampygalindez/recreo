import { isRestricted, type Persistence, type Ppi, type StoredRow } from '@recreo/core';

type Message = { rows: StoredRow[] } | { reload: true };
const wait = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
const finished = (t: IDBTransaction) =>
  new Promise<void>((ok, no) => {
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error);
  });

/**
 * A browser has neither encryption nor a lock, so the words of a PPI are never kept in it. Only that there is one stays:
 * without it, that student would be compared with the course again.
 */
const plain = (rows: StoredRow[]) =>
  rows.flatMap(r => {
    if (!r.d || !isRestricted(r.c, r.d)) return [r];
    return r.c === 'plan' ? [{ ...r, d: { ...(r.d as Ppi), goals: [], focus: [], adaptations: '' } }] : [];
  });

export interface Tabs {
  onRows(fn: (rows: StoredRow[]) => void): void;
  onReload(fn: () => void): void;
  reloadOthers(): void;
}

/** The year on this device. Other tabs hear about each save, so two open tabs never disagree. */
export function browserDisk(name = 'recreo'): Persistence & Tabs {
  const channel = new BroadcastChannel(name);
  let opening: Promise<IDBDatabase> | null = null,
    gotRows: (rows: StoredRow[]) => void = () => {},
    gotReload = () => {};
  const open = () =>
    (opening ??= (() => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('rows');
        r.result.createObjectStore('meta');
      };
      return wait(r).then(
        db => {
          db.onversionchange = db.onclose = () => {
            db.close();
            opening = null;
          };
          return db;
        },
        e => {
          opening = null;
          throw e;
        },
      );
    })());
  // A database write can be cut when the page closes; this copy cannot. The next start picks it up.
  const last = `${name}:last:`,
    slip = last + Math.random().toString(36).slice(2),
    slips = () => Object.keys(localStorage).filter(k => k.startsWith(last));
  const jot = (rows: StoredRow[]) => {
    if (rows.length && rows.length <= 60)
      try {
        localStorage.setItem(slip, JSON.stringify(rows));
      } catch {
        /* full or forbidden: the database is still there */
      }
  };
  channel.onmessage = (e: MessageEvent<Message>) => ('rows' in e.data ? gotRows(e.data.rows) : gotReload());
  return {
    async load() {
      const t = (await open()).transaction(['rows', 'meta']),
        meta = t.objectStore('meta');
      const [rows, keys, values] = await Promise.all([
        wait(t.objectStore('rows').getAll() as IDBRequest<StoredRow[]>),
        wait(meta.getAllKeys()),
        wait(meta.getAll() as IDBRequest<string[]>),
      ]);
      const byKey = new Map(rows.map(r => [`${r.c}/${r.id}`, r])),
        found = slips(),
        late = found
          .flatMap(k => {
            try {
              return JSON.parse(localStorage.getItem(k) ?? '[]') as StoredRow[];
            } catch {
              return [];
            }
          })
          .filter(r => r.at > (byKey.get(`${r.c}/${r.id}`)?.at ?? 0));
      if (late.length) {
        for (const r of late) byKey.set(`${r.c}/${r.id}`, r);
        await this.save(late, {});
      }
      for (const k of found) localStorage.removeItem(k);
      return { rows: late.length ? [...byKey.values()] : rows, meta: Object.fromEntries(keys.map((k, i) => [String(k), values[i]!])) };
    },
    async save(all, meta) {
      const rows = plain(all);
      jot(rows);
      const t = (await open()).transaction(['rows', 'meta'], 'readwrite'),
        done = finished(t),
        R = t.objectStore('rows'),
        M = t.objectStore('meta');
      for (const r of rows) R.put(r, `${r.c}/${r.id}`);
      for (const [k, v] of Object.entries(meta)) M.put(v, k);
      await done;
      localStorage.removeItem(slip);
      if (rows.length) channel.postMessage({ rows } satisfies Message);
    },
    async clear() {
      for (const k of slips()) localStorage.removeItem(k);
      const t = (await open()).transaction(['rows', 'meta'], 'readwrite'),
        done = finished(t);
      t.objectStore('rows').clear();
      t.objectStore('meta').clear();
      await done;
    },
    onRows(fn) {
      gotRows = fn;
    },
    onReload(fn) {
      gotReload = fn;
    },
    reloadOthers() {
      channel.postMessage({ reload: true } satisfies Message);
    },
  };
}
