import type { Table, Tables, With } from './model.ts';
import { newId, TABLES } from './model.ts';

export interface Row {
  c: Table;
  id: string;
  d: object | null;
  at: number;
}
export interface StoredRow extends Row {
  dirty: boolean;
}
export interface Snapshot {
  rows: StoredRow[];
  meta: Record<string, string>;
}
/** One implementation per platform: IndexedDB on web, SQLite on the phone. `save` must be atomic. */
export interface Persistence {
  load(): Promise<Snapshot>;
  save(rows: StoredRow[], meta: Record<string, string>): Promise<void>;
  clear(): Promise<void>;
}
export interface Writer {
  put<T extends Table>(table: T, id: string, data: Tables[T]): void;
  patch<T extends Table>(table: T, id: string, data: Partial<Tables[T]>): void;
  del(table: Table, id: string): void;
}

const INDEXES: { [T in Table]: readonly string[] } = {
  school: [],
  course: ['school', 'group'],
  student: ['group'],
  assessment: ['course'],
  mark: ['course', 'student'],
  closure: ['course'],
  attendance: ['course', 'student'],
  roll: ['course'],
  topic: ['course'],
  note: ['student'],
  reminder: ['school', 'course'],
  category: [],
  work: ['course', 'student'],
  content: ['course'],
  progress: ['content', 'course', 'student'],
  plan: [],
  planNote: ['student'],
  change: ['student', 'course'],
};
/** Tables whose corrections are kept, and how their earlier value reads. */
const AUDITED: { [T in Table]?: (d: Tables[T]) => string } = {
  mark: d => d.v,
  attendance: d => d.v,
  work: d => d.v,
  note: d => d.text,
  progress: d => d.state,
  closure: d => d.on,
  plan: () => '',
  planNote: () => '',
};
/** What is changed sooner than this was still being written. */
export const SETTLED = 600_000;
const UNDO_STEPS = 40;
const key = (c: Table, id: string) => `${c}/${id}`;

/**
 * The teacher's whole year in memory, indexed. Reads are synchronous and never wait for disk or network.
 * Writes go to memory first, then to disk, then to the server.
 */
export class Store {
  rev = 0;
  /** False while the last change is not on disk yet. */
  saved = true;
  saveFailed = false;
  meta: Record<string, string> = {};
  /** Rows the server refused, as "table/id". They stay dirty on disk, so a restart sends them again. */
  readonly refused = new Set<string>();
  readonly ephemeral: boolean;
  private live = Object.fromEntries(TABLES.map(t => [t, new Map()])) as unknown as { [T in Table]: Map<string, With<Tables[T]>> };
  private rows = new Map<string, StoredRow>();
  private dirtyKeys = new Set<string>();
  private index = new Map<string, Set<string>>();
  private cache = new Map<string, unknown>();
  private listeners = new Set<() => void>();
  private rowListeners = new Map<string, Set<() => void>>();
  private writeListeners = new Set<() => void>();
  private undoStack: Row[][] = [];
  private offset = 0;
  private lastAt = 0;
  private queue = new Map<string, StoredRow>();
  private queueMeta: Record<string, string> = {};
  private flushing: Promise<void> | null = null;
  private disk: Persistence | null;

  constructor(disk: Persistence | null = null) {
    this.disk = disk;
    this.ephemeral = !disk;
  }

  static async open(disk: Persistence): Promise<Store> {
    const s = new Store(disk),
      snap = await disk.load();
    s.meta = snap.meta;
    for (const r of snap.rows) s.set(r);
    s.rev++;
    return s;
  }

  // ---- reads ----
  get<T extends Table>(table: T, id: string): With<Tables[T]> | undefined {
    return this.live[table].get(id);
  }
  all<T extends Table>(table: T): With<Tables[T]>[] {
    return [...this.live[table].values()];
  }
  by<T extends Table>(table: T, field: keyof Tables[T] & string, value: string): With<Tables[T]>[] {
    const ids = this.index.get(`${table}.${field}.${value}`);
    return ids ? [...ids].flatMap(id => this.live[table].get(id) ?? []) : [];
  }
  /** A row as it is stored, deleted ones included (`d` null): what a copy compares itself with. */
  row(table: Table, id: string): Row | undefined {
    return this.rows.get(key(table, id));
  }
  /** Every row that is alive, with when it was last written: what goes in a copy. */
  liveRows(): Row[] {
    return [...this.rows.values()].flatMap(({ c, id, d, at }) => (d ? [{ c, id, d, at }] : []));
  }
  /** Computes once per revision. */
  memo<R>(name: string, make: () => R): R {
    if (!this.cache.has(name)) this.cache.set(name, make());
    return this.cache.get(name) as R;
  }
  /** Rows waiting to be sent. The refused ones are not: they wait for `retryRefused` or an edit. */
  get pending() {
    return this.dirtyKeys.size - this.refused.size;
  }
  /** Rows that erasing this device would lose, the refused ones included. */
  get unsent() {
    return this.dirtyKeys.size;
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  forgetUndo() {
    this.undoStack = [];
  }

  // ---- writes ----
  tx<R>(fn: (w: Writer) => R): R {
    const before = new Map<string, Row>(),
      settled: StoredRow[] = [],
      at = this.tick();
    const write = (c: Table, id: string, d: object | null) => {
      const k = key(c, id),
        old = this.rows.get(k);
      if (!d && !old?.d) return;
      if (d && old?.d && JSON.stringify(old.d) === JSON.stringify(d)) return;
      if (!before.has(k)) {
        before.set(k, { c, id, d: old?.d ?? null, at: 0 });
        if (old?.d && AUDITED[c] && at - old.at > SETTLED) settled.push(old);
      }
      this.commit({ c, id, d, at, dirty: true });
    };
    const out = fn({
      put: (c, id, d) => write(c, id, d),
      patch: (c, id, d) => {
        const old = this.rows.get(key(c, id))?.d;
        if (old) write(c, id, { ...old, ...d });
      },
      del: (c, id) => write(c, id, null),
    });
    for (const r of settled) this.trace(r, at, write);
    if (before.size) {
      this.undoStack.push([...before.values()]);
      if (this.undoStack.length > UNDO_STEPS) this.undoStack.shift();
      this.changed(before.keys(), true);
    }
    return out;
  }
  /** Keeps what a row said. Nothing is kept about a student or a course that is deleted. Undoing takes it away too. */
  private trace(r: StoredRow, at: number, write: (c: Table, id: string, d: object) => void) {
    const d = r.d as { student?: string; course?: string; of?: string; content?: string; date?: string };
    if (JSON.stringify(this.rows.get(key(r.c, r.id))?.d) === JSON.stringify(r.d)) return;
    if ((d.student && !this.live.student.has(d.student)) || (d.course && !this.live.course.has(d.course))) return;
    const of = d.of ?? d.content ?? d.date;
    write('change', newId(), {
      c: r.c,
      row: r.id,
      was: (AUDITED[r.c] as (d: object) => string)(d),
      at,
      ...(d.student ? { student: d.student } : {}),
      ...(d.course ? { course: d.course } : {}),
      ...(of ? { of } : {}),
    } satisfies Tables['change']);
  }
  /** Reverts the last step by writing the old values again, so other devices follow. */
  undo(): boolean {
    const step = this.undoStack.pop();
    if (!step) return false;
    const at = this.tick();
    for (const r of step) this.commit({ ...r, at, dirty: true });
    this.changed(
      step.map(r => key(r.c, r.id)),
      true,
    );
    return true;
  }

  // ---- sync ----
  outbox(limit: number): Row[] {
    const out: Row[] = [];
    for (const k of this.dirtyKeys) {
      if (out.length >= limit) break;
      if (this.refused.has(k)) continue;
      const { c, id, d, at } = this.rows.get(k)!;
      out.push({ c, id, d, at });
    }
    return out;
  }
  /** The server has these versions, except the refused ones. A row edited again meanwhile stays dirty. */
  acknowledge(sent: Row[], refused: string[] = []) {
    const no = new Set(refused);
    for (const r of sent) {
      const k = key(r.c, r.id),
        now = this.rows.get(k);
      if (!now?.dirty || now.at !== r.at) continue;
      // The server cuts the ids it names to 120 characters
      if (no.has(key(r.c, r.id.slice(0, 120)))) this.refused.add(k);
      else this.commit({ ...now, dirty: false });
    }
  }
  /** The server may have been updated since it refused them. */
  retryRefused() {
    this.refused.clear();
  }
  applyRemote(incoming: Row[], meta: Record<string, string> = {}) {
    const touched: string[] = [];
    for (const r of incoming) {
      const k = key(r.c, r.id),
        mine = this.rows.get(k);
      this.lastAt = Math.max(this.lastAt, r.at);
      if (!TABLES.includes(r.c) || (mine?.dirty && mine.at > r.at)) continue;
      this.commit({ c: r.c, id: r.id, d: r.d, at: r.at, dirty: false });
      touched.push(k);
    }
    this.keepMeta(meta);
    this.changed(touched, false);
  }
  /** Rows another tab already wrote to disk. */
  adopt(rows: StoredRow[]) {
    for (const r of rows) {
      const mine = this.rows.get(key(r.c, r.id));
      if (!mine || r.at > mine.at || (r.at === mine.at && !r.dirty)) this.set(r);
    }
    this.changed(
      rows.map(r => key(r.c, r.id)),
      false,
    );
  }
  /** Local work becomes part of the account that just signed in. */
  markAllDirty() {
    for (const [k, r] of this.rows)
      if (!r.dirty) {
        this.commit({ ...r, dirty: true });
        void k;
      }
    this.changed([], true);
  }
  setClock(serverNow: number) {
    const d = serverNow - Date.now();
    this.offset = Math.abs(d) > 2000 ? d : 0;
  }
  setMeta(m: Record<string, string>) {
    this.keepMeta(m);
    this.rev++;
    this.schedule();
    this.listeners.forEach(f => f());
  }

  // ---- subscriptions ----
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  subscribeRow(table: Table, id: string, fn: () => void) {
    const k = key(table, id);
    let set = this.rowListeners.get(k);
    if (!set) this.rowListeners.set(k, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
      if (!set.size) this.rowListeners.delete(k);
    };
  }
  /** Fires only for changes made here, never for the ones that come from the server. */
  onLocalWrite(fn: () => void) {
    this.writeListeners.add(fn);
    return () => {
      this.writeListeners.delete(fn);
    };
  }

  async settled() {
    while (this.flushing) await this.flushing;
  }
  async wipe() {
    await this.settled();
    await this.disk?.clear();
  }

  // ---- internals ----
  private tick() {
    return (this.lastAt = Math.max(this.lastAt + 1, Date.now() + this.offset));
  }
  private set(r: StoredRow) {
    const k = key(r.c, r.id),
      table = this.live[r.c] as unknown as Map<string, Record<string, unknown>>;
    if (!table) return;
    const old = table.get(r.id);
    for (const f of INDEXES[r.c]) {
      const was = old?.[f],
        is = (r.d as Record<string, unknown> | null)?.[f];
      if (was === is) continue;
      if (was != null) this.index.get(`${r.c}.${f}.${was}`)?.delete(r.id);
      if (is != null) {
        const n = `${r.c}.${f}.${is}`;
        let s = this.index.get(n);
        if (!s) this.index.set(n, (s = new Set()));
        s.add(r.id);
      }
    }
    if (r.d) table.set(r.id, { ...r.d, id: r.id });
    else table.delete(r.id);
    this.rows.set(k, r);
    // Another version of the row, that may be accepted
    this.refused.delete(k);
    if (r.dirty) this.dirtyKeys.add(k);
    else this.dirtyKeys.delete(k);
    this.lastAt = Math.max(this.lastAt, r.at);
  }
  private keepMeta(m: Record<string, string>) {
    Object.assign(this.meta, m);
    Object.assign(this.queueMeta, m);
  }
  private commit(r: StoredRow) {
    this.set(r);
    if (this.disk) this.queue.set(key(r.c, r.id), r);
  }
  private changed(keys: Iterable<string>, local: boolean) {
    this.rev++;
    this.cache.clear();
    this.schedule();
    for (const k of keys) this.rowListeners.get(k)?.forEach(f => f());
    this.listeners.forEach(f => f());
    if (local) this.writeListeners.forEach(f => f());
  }
  private schedule() {
    if (!this.disk || this.flushing || (!this.queue.size && !Object.keys(this.queueMeta).length)) return;
    this.saved = false;
    this.flushing = this.flush().finally(() => {
      this.flushing = null;
      this.listeners.forEach(f => f());
      if (!this.saveFailed) this.schedule();
    });
  }
  private async flush() {
    await Promise.resolve();
    const rows = this.queue,
      meta = this.queueMeta;
    this.queue = new Map();
    this.queueMeta = {};
    try {
      await this.disk!.save([...rows.values()], meta);
      this.saveFailed = false;
      this.saved = !this.queue.size;
    } catch {
      // Keep the newest version of each row queued; the next change retries.
      for (const [k, r] of rows) if (!this.queue.has(k)) this.queue.set(k, r);
      this.queueMeta = { ...meta, ...this.queueMeta };
      this.saveFailed = true;
    }
  }
}
