/** Vitest global setup: one empty database per run, dropped at the end. */
import { createDatabase, sql, startPostgres } from './pg.mjs';
export default function setup({ provide }) {
  if (process.env.TEST_DATABASE_URL) {
    provide('databaseUrl', process.env.TEST_DATABASE_URL);
    return;
  }
  startPostgres();
  const name = `recreo_test_${process.pid}`;
  provide('databaseUrl', createDatabase(name));
  return () => {
    sql(`drop database if exists ${name} with (force)`);
  };
}
