import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { secureHeaders } from 'hono/secure-headers';
import { HTTPException } from 'hono/http-exception';
import { PUSH_LIMIT } from '@recreo/core';
import type pg from 'pg';
import { z } from 'zod';
import { IP_HEADER, type Auth } from './auth.ts';
import type { Config } from './config.ts';
import { createLimiter } from './limit.ts';
import { PHOTO_BYTES, PHOTO_TYPES, takePhotoTurn, type PhotoType, type ReadPhoto } from './photo.ts';
import { QuotaExceeded, sync } from './sync.ts';

const SyncBody = z.object({
  account: z.string(),
  cursor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  rows: z.array(z.unknown()).max(PUSH_LIMIT),
});
type Env = { Variables: { account: string } };

export function createApp({ pool, auth, config, readPhoto }: { pool: pg.Pool; auth: Auth; config: Config; readPhoto: ReadPhoto | null }) {
  const app = new Hono<Env>(),
    allow = createLimiter(120, 60_000);

  app.use(async (c, next) => {
    const start = performance.now();
    await next();
    // No query strings, addresses or bodies: links carry tokens and rows carry students
    if (c.req.path.startsWith('/v1') || c.req.path.startsWith('/api'))
      console.log(
        JSON.stringify({
          level: c.res.status >= 500 ? 'error' : 'info',
          method: c.req.method,
          path: c.req.path,
          status: c.res.status,
          ms: Math.round(performance.now() - start),
        }),
      );
  });
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        workerSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
      strictTransportSecurity: config.production ? 'max-age=31536000; includeSubDomains' : false,
      referrerPolicy: 'no-referrer',
    }),
  );
  app.use(compress());

  app.get('/healthz', async c => {
    await pool.query('select 1');
    return c.json({ ok: true });
  });

  app.all('/api/auth/*', bodyLimit({ maxSize: 16 * 1024 }), c => {
    const headers = new Headers(c.req.raw.headers),
      hops = config.trustProxy ? c.req.header('x-forwarded-for')?.split(',') : undefined;
    headers.set(IP_HEADER, hops?.at(-1)?.trim() || getConnInfo(c).remote.address || '0.0.0.0');
    return auth.handler(new Request(c.req.raw, { headers }));
  });

  app.use('/v1/*', async (c, next) => {
    c.header('cache-control', 'no-store');
    const { headers, response: session } = await auth.api.getSession({ headers: c.req.raw.headers, returnHeaders: true });
    if (!session) return c.json({ error: 'signed_out' }, 401);
    if (!allow(session.user.id)) return c.json({ error: 'slow_down' }, 429);
    c.set('account', session.user.id);
    // The renewed cookie has to reach the browser, or the session ends 90 days after signing in whatever the use
    if (!c.req.header('authorization')) for (const x of headers.getSetCookie()) c.header('set-cookie', x, { append: true });
    return next();
  });
  app.get('/v1/config', c => c.json({ photo: !!readPhoto }));

  app.post('/v1/sync', bodyLimit({ maxSize: 2 * 1024 * 1024 }), async c => {
    // Demanding JSON makes any cross-site request need a preflight, which is never granted
    if (!c.req.header('content-type')?.startsWith('application/json')) return c.json({ error: 'json_only' }, 415);
    const body = SyncBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'bad_request' }, 400);
    // On a shared computer the session can change while someone else's rows are still on it
    if (body.data.account !== c.get('account')) return c.json({ error: 'other_account' }, 409);
    return c.json(await sync(pool, c.get('account'), body.data.cursor, body.data.rows, Date.now(), config.dataKey));
  });

  app.post('/v1/roster/photo', bodyLimit({ maxSize: PHOTO_BYTES }), async c => {
    if (!readPhoto) return c.json({ error: 'unavailable' }, 404);
    const type = c.req.header('content-type') as PhotoType;
    if (!PHOTO_TYPES.includes(type)) return c.json({ error: 'type' }, 415);
    const image = Buffer.from(await c.req.arrayBuffer());
    if (!image.length) return c.json({ error: 'empty' }, 400);
    if (!(await takePhotoTurn(pool, c.get('account')))) return c.json({ error: 'daily_limit' }, 429);
    try {
      return c.json({ names: await readPhoto(image, type) });
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', at: 'photo', message: (e as Error).message }));
      return c.json({ error: 'unreadable' }, 502);
    }
  });
  app.all('/v1/*', c => c.json({ error: 'not_found' }, 404));

  if (config.webDir) {
    const root = config.webDir;
    // Hashed names never change content; everything else is checked on each visit
    app.use('/assets/*', async (c, next) => {
      await next();
      if (c.res.ok) c.header('cache-control', 'public, max-age=31536000, immutable');
    });
    app.use(serveStatic({ root }));
    app.get('/assets/*', c => c.notFound());
    app.get(
      '*',
      async (c, next) => {
        await next();
        c.header('cache-control', 'no-cache');
      },
      serveStatic({ root, path: 'index.html' }),
    );
  }

  app.onError((e, c) => {
    if (e instanceof HTTPException) return e.getResponse();
    if (e instanceof QuotaExceeded) return c.json({ error: 'quota' }, 413);
    console.error(JSON.stringify({ level: 'error', path: c.req.path, message: e.message }));
    return c.json({ error: 'server' }, 500);
  });
  return app;
}
