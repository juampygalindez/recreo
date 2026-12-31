import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { createAuth } from './auth.ts';
import { readConfig } from './config.ts';
import { openPool } from './db.ts';
import { createMailer } from './mail.ts';
import { migrate } from './migrate.ts';
import { createPhotoReader } from './photo.ts';
import { DEV_KEY } from './seal.ts';

const config = readConfig(),
  pool = openPool(config.databaseUrl, Number(process.env.PG_POOL ?? 10)),
  auth = createAuth(pool, config, createMailer(config));
if (config.dataKey === DEV_KEY) console.log('DATA_KEY is not set: sealing with the fixed development key, which protects nothing');
const applied = await migrate(pool, auth);
if (applied.length) console.log(`Migrations applied: ${applied.join(', ')}`);
const app = createApp({ pool, auth, config, readPhoto: config.anthropicKey ? createPhotoReader(config.anthropicKey) : null });
const server = serve({ fetch: app.fetch, port: config.port }, i => console.log(`Recreo server on port ${i.port}`));
// Longer than the balancers in front keep theirs (usually 60 s); otherwise they reuse a socket Node is closing and answer 502
(server as import('node:http').Server).keepAliveTimeout = 75_000;

const stop = () => {
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
