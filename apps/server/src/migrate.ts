import { getMigrations } from 'better-auth/db/migration';
import type pg from 'pg';
import type { Auth } from './auth.ts';
import { transaction } from './db.ts';
import { MIGRATIONS } from './schema.sql.ts';

const LOCK = 7_203_311;
/** Runs on every start. Safe to run from several instances at once: they take turns. */
export async function migrate(pool: pg.Pool, auth: Auth): Promise<string[]> {
  const gate = await pool.connect(),
    done: string[] = [];
  try {
    await gate.query('select pg_advisory_lock($1)', [LOCK]);
    await (await getMigrations(auth.options)).runMigrations();
    await gate.query('create table if not exists migration (name text primary key, ran_at timestamptz not null default now())');
    const ran = new Set((await gate.query<{ name: string }>('select name from migration')).rows.map(r => r.name));
    for (const m of MIGRATIONS) {
      if (ran.has(m.name)) continue;
      await transaction(pool, async db => {
        await db.query(m.sql);
        await db.query('insert into migration (name) values ($1)', [m.name]);
      });
      done.push(m.name);
    }
    return done;
  } finally {
    await gate.query('select pg_advisory_unlock($1)', [LOCK]).catch(() => {});
    gate.release();
  }
}
