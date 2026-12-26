/** A private Postgres in `.data/`, on its own port. It never touches a Postgres already installed on the machine. */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  data = join(root, '.data', 'pg'),
  PORT = 5439,
  exe = process.platform === 'win32' ? '.exe' : '';
export const url = db => `postgres://recreo@127.0.0.1:${PORT}/${db}`;

function binaries() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const base = 'C:/Program Files/PostgreSQL';
  if (exe && existsSync(base)) {
    const v = readdirSync(base)
      .filter(d => existsSync(join(base, d, 'bin', 'initdb.exe')))
      .sort((a, b) => b - a)[0];
    if (v) return join(base, v, 'bin');
  }
  return '';
}
const bin = binaries(),
  run = (name, args, opts = {}) => execFileSync(bin ? join(bin, name + exe) : name, args, { stdio: 'pipe', ...opts });

export function startPostgres() {
  if (!existsSync(join(data, 'PG_VERSION'))) {
    mkdirSync(data, { recursive: true });
    run('initdb', ['-D', data, '-U', 'recreo', '--auth=trust', '--encoding=UTF8', '--no-locale']);
  }
  const up = spawnSync(bin ? join(bin, 'pg_ctl' + exe) : 'pg_ctl', ['status', '-D', data]).status === 0;
  if (!up)
    run('pg_ctl', ['start', '-w', '-D', data, '-l', join(root, '.data', 'pg.log'), '-o', `-p ${PORT} -c listen_addresses=127.0.0.1`], {
      stdio: 'ignore',
    });
}
export const sql = (text, db = 'postgres') =>
  run('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-At', '-h', '127.0.0.1', '-p', String(PORT), '-U', 'recreo', '-d', db, '-c', text])
    .toString()
    .trim();
export const createDatabase = name => {
  if (!sql(`select 1 from pg_database where datname = '${name}'`)) sql(`create database ${name}`);
  return url(name);
};
export const stopPostgres = () => run('pg_ctl', ['stop', '-D', data, '-m', 'fast']);
