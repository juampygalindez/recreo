import { TABLES } from './model.ts';
import type { Row, Store } from './store.ts';

export const PUSH_LIMIT = 300;
export interface SyncRequest {
  /** Whose rows these are. The server refuses them when the session belongs to someone else. */
  account: string;
  cursor: number;
  rows: Row[];
}
export interface SyncResponse {
  rows: Row[];
  cursor: number;
  more: boolean;
  now: number;
  /** Rows this version of the server does not accept, as "table/id". */ rejected?: string[];
}
export class AuthLost extends Error {}
export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error' | 'auth';
export interface Transport {
  send(req: SyncRequest, signal: AbortSignal): Promise<SyncResponse>;
  online(): boolean;
}

const DEBOUNCE = 700,
  POLL = 60_000,
  FIRST_RETRY = 2_000,
  MAX_RETRY = 300_000,
  TIMEOUT = 20_000;

/** Pushes the outbox and pulls what changed since the cursor. One request in flight at a time. */
export class Syncer {
  status: SyncStatus = 'idle';
  /** When everything was last up to date with the server. */
  lastSync: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private now: Promise<void> = Promise.resolve();
  private again = false;
  private stopped = true;
  private active = true;
  private fails = 0;
  private abort: AbortController | null = null;
  private listeners = new Set<() => void>();
  private off: (() => void) | null = null;
  private readonly store: Store;
  private readonly net: Transport;
  constructor(store: Store, net: Transport) {
    this.store = store;
    this.net = net;
  }

  /** Rows that stay only on this device because the server refused them. */
  get rejected(): ReadonlySet<string> {
    return this.store.refused;
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  start() {
    this.stopped = false;
    this.off ??= this.store.onLocalWrite(() => this.plan(DEBOUNCE));
    this.store.retryRefused();
    void this.run();
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.abort?.abort();
    this.off?.();
    this.off = null;
  }
  /** Foreground, reconnection, or the teacher asked for it. The only moments a refused row is tried again: never a timer. */
  kick() {
    this.fails = 0;
    this.store.retryRefused();
    if (!this.stopped) void this.run();
  }
  /** Stops polling while nobody is looking. */
  setActive(on: boolean) {
    this.active = on;
    if (on) this.kick();
    else if (!this.store.pending) clearTimeout(this.timer);
  }

  private plan(ms: number) {
    if (this.stopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), ms);
  }
  private set(s: SyncStatus) {
    if (this.status !== s) {
      this.status = s;
      this.listeners.forEach(f => f());
    }
  }

  /** Resolves when the round in progress ends. */
  run(): Promise<void> {
    if (this.running) this.again = true;
    else this.now = this.round();
    return this.now;
  }
  /** Sends everything there is. True when nothing would be lost by erasing this device. */
  async drain(): Promise<boolean> {
    this.store.retryRefused();
    // The round in progress may have started before the last edit
    await this.run();
    if (this.store.pending) await this.run();
    return !this.store.unsent;
  }
  private async round(): Promise<void> {
    if (!this.net.online()) {
      this.set('offline');
      this.plan(POLL);
      return;
    }
    this.running = true;
    clearTimeout(this.timer);
    if (this.store.pending) this.set('syncing');
    try {
      for (let more = true; more && !this.stopped;) {
        const rows = this.store.outbox(PUSH_LIMIT),
          // An older version skipped the tables it did not know: after an update everything is asked for again, once
          tables = String(TABLES.length),
          cursor = this.store.meta.tables === tables ? +(this.store.meta.cursor ?? 0) : 0;
        this.abort = new AbortController();
        const limit = setTimeout(() => this.abort?.abort(), TIMEOUT);
        let res: SyncResponse;
        try {
          res = await this.net.send({ account: this.store.meta.account ?? '', cursor, rows }, this.abort.signal);
        } finally {
          clearTimeout(limit);
        }
        if (this.stopped) return;
        this.store.setClock(res.now);
        this.store.acknowledge(rows, res.rejected);
        this.store.applyRemote(res.rows, { cursor: String(res.cursor), tables });
        more = res.more || (rows.length > 0 && this.store.pending > 0);
      }
      this.fails = 0;
      this.lastSync = Date.now();
      this.status = 'idle';
      this.listeners.forEach(f => f());
      if (this.active) this.plan(POLL);
    } catch (e) {
      if (this.stopped) return;
      if (e instanceof AuthLost) return this.set('auth');
      this.set(this.net.online() ? 'error' : 'offline');
      // Jitter, so a server that comes back is not hit by every phone at once
      this.plan(Math.min(MAX_RETRY, FIRST_RETRY * 2 ** this.fails++) * (0.5 + Math.random() / 2));
    } finally {
      this.running = false;
      if (this.again && !this.stopped && this.status === 'idle') {
        this.again = false;
        void this.run();
      } else this.again = false;
    }
  }
}
