/**
 * Load test of the sync path against the private dev Postgres: many teachers with a year of data each,
 * all taking attendance at the same time. Usage: node --import tsx scripts/load-sync.mjs [accounts] [clients] [seconds]
 */
import { createDatabase, sql, startPostgres } from './pg.mjs';
import { openPool } from '../apps/server/src/db.ts';
import { createAuth } from '../apps/server/src/auth.ts';
import { readConfig } from '../apps/server/src/config.ts';
import { migrate } from '../apps/server/src/migrate.ts';
import { sync } from '../apps/server/src/sync.ts';

const [accounts = 2000, clients = 100, seconds = 15] = process.argv.slice(2).map(Number),
  YEAR = 5000;
startPostgres();
const pool = openPool(createDatabase('recreo_load'), 20),
  config = readConfig({});
await migrate(
  pool,
  createAuth(pool, config, async () => {}),
);
const have = (await pool.query('select count(*) as n from sync_account')).rows[0].n;
if (have < accounts) {
  console.log(`Loading ${accounts} accounts of ${YEAR} rows...`);
  for (let a = have; a < accounts; a++) {
    await pool.query(
      `insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ($1::text, 'x', $1::text || '@load.test', false, now(), now())`,
      [`u${a}`],
    );
    await pool.query('insert into sync_account (id, seq, rows) values ($1, $2::int, $2::int)', [`u${a}`, YEAR]);
    await pool.query(
      `insert into sync_row select $1::text, 'mark', 'c1.' || n || ':s' || n, jsonb_build_object('course', 'c1', 'of', 'c1.' || n, 'student', 's' || n, 'v', '8'), 1000 + n, n from generate_series(1, $2::int) n`,
      [`u${a}`, YEAR],
    );
  }
  sql('vacuum analyze sync_row', 'recreo_load');
}
const day = new Date().toISOString().slice(0, 10),
  stats = { push: [], poll: [], first: [] },
  end = Date.now() + seconds * 1000;
const time = async (into, work) => {
  const t = performance.now();
  const r = await work();
  into.push(performance.now() - t);
  return r;
};
await Promise.all(
  Array.from({ length: clients }, async () => {
    while (Date.now() < end) {
      const u = `u${Math.floor(Math.random() * accounts)}`,
        dice = Math.random();
      const { seq } = (await pool.query('select seq from sync_account where id = $1', [u])).rows[0];
      if (dice < 0.02) {
        let cursor = 0,
          more = true;
        await time(stats.first, async () => {
          while (more) ({ cursor, more } = await sync(pool, u, cursor, []));
        });
      } else if (dice < 0.6) await time(stats.poll, () => sync(pool, u, seq, []));
      else
        await time(stats.push, () =>
          sync(
            pool,
            u,
            seq,
            Array.from({ length: 5 }, (_, n) => ({
              c: 'attendance',
              id: `c1:${day}:s${n}${Math.random()}`,
              d: { course: 'c1', date: day, student: `s${n}`, v: 'A' },
              at: Date.now(),
            })),
          ),
        );
    }
  }),
);
const q = (L, p) => {
  L.sort((a, b) => a - b);
  return L[Math.floor(L.length * p)]?.toFixed(1);
};
for (const [k, L] of Object.entries(stats))
  console.log(`${k.padEnd(6)} ${String(L.length).padStart(7)} requests  p50 ${q(L, 0.5)} ms  p95 ${q(L, 0.95)} ms  p99 ${q(L, 0.99)} ms`);
console.log(
  `total ${Math.round(Object.values(stats).flat().length / seconds)} syncs/s, table ${sql(`select pg_size_pretty(sum(pg_total_relation_size(relid))) from pg_partition_tree('sync_row')`, 'recreo_load')}`,
);
await pool.end();
