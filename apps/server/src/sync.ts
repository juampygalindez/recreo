import { isRestricted, type Row, type SyncResponse } from '@recreo/core';
import type pg from 'pg';
import { transaction } from './db.ts';
import { open, seal } from './seal.ts';
import { checkRow } from './validate.ts';

export const PAGE = 1000,
  MAX_ROWS = 300_000,
  CLOCK_SLACK = 5_000;
export interface SyncResult extends SyncResponse {
  /** Rows this version does not accept. The client keeps them and tries again later. */ rejected: string[];
}
export class QuotaExceeded extends Error {}

/** One statement stores the whole batch. A row is replaced only by a later edit, so retries and late devices are harmless. */
const PUSH = `
  with sent as (select x.*, row_number() over () as n from jsonb_to_recordset($2::jsonb) as x(c text, id text, d jsonb, at bigint)),
  stored as (
    insert into sync_row as r (account, c, id, d, at, seq)
    select $1, c, id, nullif(d, 'null'::jsonb), at, $3::bigint + n from sent
    on conflict (account, c, id) do update set d = excluded.d, at = excluded.at, seq = excluded.seq where r.at < excluded.at
    returning 1)
  select (select count(*) from stored) as stored,
    (select count(*) from sent s where not exists (select from sync_row r where r.account = $1 and r.c = s.c and r.id = s.id)) as fresh`;
/** The versions that won over something in the batch. */
const NEWER = `
  select r.c, r.id, r.d, r.at from sync_row r join jsonb_to_recordset($2::jsonb) as x(c text, id text, at bigint) on r.c = x.c and r.id = x.id
  where r.account = $1 and r.at > x.at`;
const PULL = 'select c, id, d, at, seq from sync_row where account = $1 and seq > $2 order by seq limit $3';

/** Without the key no restricted row is stored: it fails instead of going in the clear. */
export async function sync(
  pool: pg.Pool,
  account: string,
  cursor: number,
  raw: unknown[],
  now = Date.now(),
  key: Buffer | null = null,
): Promise<SyncResult> {
  const batch = new Map<string, Row>(),
    rejected: string[] = [];
  for (const x of raw) {
    const r = checkRow(x);
    if (!r) {
      const { c, id } = (x ?? {}) as { c?: unknown; id?: unknown };
      rejected.push(`${String(c).slice(0, 20)}/${String(id).slice(0, 120)}`);
      continue;
    }
    // A phone with a wrong clock cannot win every future conflict
    r.at = Math.min(r.at, now + CLOCK_SLACK);
    const k = `${r.c}/${r.id}`,
      other = batch.get(k);
    if (!other || other.at < r.at) batch.set(k, r);
  }

  const sealed = (r: Row) => {
    if (!r.d || !isRestricted(r.c, r.d)) return r;
    if (!key) throw new Error('no key to seal with');
    return { ...r, d: seal(key, account, r.c, r.id, r.d) };
  };
  /**
   * A row that does not open is left out, and the cursor still passes it: sent as a deletion it would erase the
   * device's copy, sent as it is it would replace it with noise, and stopping there would stop the sync for good.
   * It stays in the table; a device that signs in again with the right key gets it.
   */
  const readable = (rows: Row[]) =>
    rows.flatMap(r => {
      if (!r.d) return [r];
      const d = key ? open(key, account, r.c, r.id, r.d) : '_sealed' in r.d ? null : r.d;
      if (d) return [{ ...r, d }];
      console.error(JSON.stringify({ level: 'error', at: 'seal', table: r.c, message: 'a sealed row does not open' }));
      return [];
    });

  let newer: Row[] = [],
    from = cursor;
  if (batch.size) {
    const sent = JSON.stringify([...batch.values()].map(sealed));
    await transaction(pool, async db => {
      await db.query('insert into sync_account (id) values ($1) on conflict do nothing', [account]);
      // Holding this row until commit makes seq grow in commit order: a reader never skips a change
      const { seq, rows } = (
        await db.query<{ seq: number; rows: number }>('select seq, rows from sync_account where id = $1 for update', [account])
      ).rows[0]!;
      const { stored, fresh } = (await db.query<{ stored: number; fresh: number }>(PUSH, [account, sent, seq])).rows[0]!;
      if (fresh && rows + fresh > MAX_ROWS) throw new QuotaExceeded();
      const next = seq + batch.size;
      await db.query('update sync_account set seq = $2, rows = rows + $3 where id = $1', [account, next, fresh]);
      if (stored < batch.size) newer = (await db.query<Row>(NEWER, [account, sent])).rows;
      // The device was up to date: do not send its own rows back
      if (cursor === seq) from = next;
    });
  }
  const page = (await pool.query<Row & { seq: number }>(PULL, [account, from, PAGE + 1])).rows,
    more = page.length > PAGE;
  if (more) page.pop();
  return {
    rows: readable([...newer, ...page.map(({ c, id, d, at }) => ({ c, id, d, at }))]),
    cursor: page.at(-1)?.seq ?? from,
    more,
    now,
    rejected,
  };
}
