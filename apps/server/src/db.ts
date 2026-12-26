import pg from 'pg';

const INT8 = 20;
/** Sequence numbers and timestamps stay far below 2^53, so they are plain numbers everywhere. */
const types: pg.CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: 'text') =>
    oid === INT8 ? Number : pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser,
};

export function openPool(connectionString: string, max = 10): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max,
    types,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    idle_in_transaction_session_timeout: 10_000,
  });
  // A connection dropped while idle must not take the process down
  pool.on('error', e => console.error(JSON.stringify({ level: 'error', at: 'pool', message: e.message })));
  return pool;
}

export async function transaction<R>(pool: pg.Pool, work: (db: pg.PoolClient) => Promise<R>): Promise<R> {
  const db = await pool.connect();
  let broken: Error | undefined;
  try {
    await db.query('begin');
    const out = await work(db);
    await db.query('commit');
    return out;
  } catch (e) {
    await db.query('rollback').catch((r: Error) => {
      broken = r;
    });
    throw e;
  } finally {
    db.release(broken);
  }
}
