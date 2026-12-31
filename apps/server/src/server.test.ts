import { serve, type ServerType } from '@hono/node-server';
import {
  demoStore,
  Store,
  students,
  courses,
  setMark,
  assessments,
  rawMark,
  Syncer,
  AuthLost,
  type Row,
  type SyncResponse,
} from '@recreo/core';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, inject, test, vi } from 'vitest';
import { createApp } from './app.ts';
import { createAuth, type Auth } from './auth.ts';
import { readConfig } from './config.ts';
import { openPool } from './db.ts';
import type { Mail } from './mail.ts';
import { migrate } from './migrate.ts';
import { PHOTOS_A_DAY } from './photo.ts';
import { open, seal } from './seal.ts';
import { MAX_ROWS, PAGE, sync } from './sync.ts';
import { checkRow } from './validate.ts';

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

const pool = openPool(inject('databaseUrl'), 20),
  mails: Mail[] = [];
let server: ServerType,
  base = '',
  auth: Auth,
  people = 0;
const ORIGIN = 'http://localhost:5173',
  PASSWORD = 'clave-de-prueba-1';

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const config = readConfig({ TRUST_PROXY: '1' });
  auth = createAuth(pool, config, async m => {
    mails.push(m);
  });
  await migrate(pool, auth);
  const app = createApp({ pool, auth, config, readPhoto: async () => [{ last: 'Sosa', first: 'Uma' }] });
  await new Promise<void>(ok => {
    server = serve({ fetch: app.fetch, port: 0 }, i => {
      base = `http://127.0.0.1:${(i as AddressInfo).port}`;
      ok();
    });
  });
});
afterAll(async () => {
  server.close();
  await pool.end();
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-forwarded-for': `10.0.${people >> 8}.${people & 255}`, ...headers },
    body: JSON.stringify(body),
  });
async function teacher(email = `docente${++people}@escuela.test`) {
  const res = await post('/api/auth/sign-up/email', { name: 'Docente', email, password: PASSWORD });
  expect(res.status).toBe(200);
  const token = res.headers.get('set-auth-token')!,
    id = ((await res.json()) as { user: { id: string } }).user.id;
  expect(token).toBeTruthy();
  const as = { authorization: `Bearer ${token}` };
  const push = async (cursor: number, rows: unknown[]) => {
    const r = await post('/v1/sync', { account: id, cursor, rows }, as);
    expect(r.status).toBe(200);
    return (await r.json()) as SyncResponse & { rejected: string[] };
  };
  return { email, id, as, push };
}
const T0 = Date.now() - 100_000;
const topic = (id: string, text: string | null, at: number): Row => ({
  c: 'topic',
  id,
  d: text === null ? null : { course: 'c1', date: '2026-05-05', text },
  at,
});

describe('accounts', () => {
  test('nothing under /v1 answers without a session', async () => {
    for (const [m, p] of [
      ['POST', '/v1/sync'],
      ['GET', '/v1/config'],
      ['POST', '/v1/roster/photo'],
      ['GET', '/v1/other'],
    ] as const)
      expect((await fetch(base + p, { method: m })).status).toBe(401);
    expect((await post('/v1/sync', { cursor: 0, rows: [] }, { authorization: 'Bearer invented.token' })).status).toBe(401);
  });
  test('cookie sign in, wrong password, sign out', async () => {
    const t = await teacher();
    expect((await post('/api/auth/sign-in/email', { email: t.email, password: 'no-es-esta' })).status).toBe(401);
    const ok = await post('/api/auth/sign-in/email', { email: t.email, password: PASSWORD }),
      set = ok.headers.get('set-cookie')!;
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/SameSite=Lax/i);
    const cookie = set.split(';')[0]!;
    expect((await fetch(base + '/v1/config', { headers: { cookie } })).status).toBe(200);
    // A form on another site can send the cookie in old browsers, but not JSON
    expect(
      (
        await fetch(base + '/v1/sync', {
          method: 'POST',
          headers: { cookie, 'content-type': 'text/plain' },
          body: '{"cursor":0,"rows":[]}',
        })
      ).status,
    ).toBe(415);
    expect((await post('/api/auth/sign-out', {}, { cookie, origin: 'https://otro.test' })).status).toBe(403);
    expect((await post('/api/auth/sign-out', {}, { cookie })).status).toBe(200);
    expect((await fetch(base + '/v1/config', { headers: { cookie } })).status).toBe(401);
  });
  test('password reset mails a link and closes every session', async () => {
    const t = await teacher();
    mails.length = 0;
    expect((await post('/api/auth/request-password-reset', { email: t.email })).status).toBe(200);
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    expect(mails[0]!.to).toBe(t.email);
    const token = new URL(mails[0]!.text.match(/http\S+/)![0]).searchParams.get('token');
    expect((await post('/api/auth/reset-password', { token, newPassword: 'otra-clave-larga' })).status).toBe(200);
    expect((await post('/v1/sync', { cursor: 0, rows: [] }, t.as)).status).toBe(401);
    expect((await post('/api/auth/reset-password', { token, newPassword: 'tercera-clave' })).status).toBe(400);
    expect((await post('/api/auth/sign-in/email', { email: t.email, password: 'otra-clave-larga' })).status).toBe(200);
  });
  test('asking for a reset does not reveal who has an account', async () => {
    const t = await teacher(),
      a = await post('/api/auth/request-password-reset', { email: t.email }),
      b = await post('/api/auth/request-password-reset', { email: 'nadie@escuela.test' });
    expect([b.status, await b.text()]).toEqual([a.status, await a.text()]);
  });
  test('guessing passwords is slowed down, and the client cannot fake its address', async () => {
    const t = await teacher(),
      last: number[] = [];
    for (let i = 0; i < 24; i++)
      last.push(
        (
          await post(
            '/api/auth/sign-in/email',
            { email: t.email, password: 'x'.repeat(9) },
            { 'x-forwarded-for': `1.2.3.${i}, 9.9.9.9`, 'x-recreo-ip': `5.5.5.${i}` },
          )
        ).status,
      );
    expect(last.slice(0, 20)).not.toContain(429);
    expect(last.slice(20)).toEqual([429, 429, 429, 429]);
  });
  test('using the app renews the browser session', async () => {
    const t = await teacher(),
      res = await post('/api/auth/sign-in/email', { email: t.email, password: PASSWORD }),
      cookie = res.headers.getSetCookie()[0]!.split(';')[0]!,
      get = () => fetch(`${base}/v1/config`, { headers: { cookie } });
    expect((await get()).headers.getSetCookie()).toEqual([]);
    await pool.query(`update session set "expiresAt" = now() + interval '5 days' where "userId" = $1`, [t.id]);
    const again = (await get()).headers.getSetCookie();
    expect(again.join()).toMatch(/session_token=[^;]+;.*Max-Age=7776000/);
  });
  test('deleting the account needs the password and leaves no data', async () => {
    const t = await teacher();
    await t.push(0, [topic('a', 'hola', T0)]);
    const count = async () =>
      (
        await pool.query(
          'select (select count(*) from sync_row where account = $1) + (select count(*) from sync_account where id = $1) + (select count(*) from "user" where id = $1) as n',
          [t.id],
        )
      ).rows[0].n;
    expect(await count()).toBe(3);
    expect((await post('/api/auth/delete-user', { password: 'no-es-esta' }, t.as)).status).toBe(400);
    expect(await count()).toBe(3);
    expect((await post('/api/auth/delete-user', { password: PASSWORD }, t.as)).status).toBe(200);
    expect(await count()).toBe(0);
  });
});

describe('sync', () => {
  test('one account never sees or changes another', async () => {
    const a = await teacher(),
      b = await teacher();
    await a.push(0, [topic('same-id', 'de A', T0)]);
    expect((await b.push(0, [])).rows).toEqual([]);
    await b.push(0, [topic('same-id', 'de B', T0 + 9)]);
    expect((await a.push(0, [])).rows).toEqual([topic('same-id', 'de A', T0)]);
  });
  test("rows of one account never travel with another person's session", async () => {
    const a = await teacher(),
      b = await teacher(),
      res = await post('/v1/sync', { account: a.id, cursor: 0, rows: [topic('de-a', 'de A', T0)] }, b.as);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'other_account' });
    expect((await b.push(0, [])).rows).toEqual([]);
  });
  test('the later edit wins, retries change nothing, and deletions travel', async () => {
    const t = await teacher(),
      one = await t.push(0, [topic('x', 'primero', T0)]);
    expect(one).toMatchObject({ rows: [], more: false });
    expect(await t.push(0, [topic('x', 'viejo', T0 - 5)])).toMatchObject({ rows: expect.arrayContaining([topic('x', 'primero', T0)]) });
    const again = await t.push(0, [topic('x', 'primero', T0)]);
    expect(again.rows).toEqual([topic('x', 'primero', T0)]);
    await t.push(again.cursor, [topic('x', null, T0 + 5)]);
    expect((await t.push(0, [])).rows).toEqual([topic('x', null, T0 + 5)]);
  });
  test('duplicates in a batch, wrong clocks and invalid rows', async () => {
    const t = await teacher(),
      far = Date.now() + 9e9;
    const r = await t.push(0, [
      topic('d', 'uno', T0),
      topic('d', 'dos', T0 + 1),
      topic('f', 'futuro', far),
      { c: 'topic', id: 'bad', d: { course: 'c', date: 'ayer', text: '' }, at: 1 },
      { c: 'user', id: 'x', d: {}, at: 1 },
      topic('nul', 'a\u0000b', T0),
      topic('half', 'a\ud83d', T0),
      topic('emoji', '🍎', T0),
      null,
    ]);
    expect(r.rejected).toEqual(['topic/bad', 'user/x', 'topic/nul', 'topic/half', 'undefined/undefined']);
    const all = (await t.push(0, [])).rows;
    expect(all.map(x => x.id).sort()).toEqual(['d', 'emoji', 'f']);
    expect(all.find(x => x.id === 'd')).toEqual(topic('d', 'dos', T0 + 1));
    expect(all.find(x => x.id === 'f')!.at).toBeLessThan(Date.now() + 10_000);
    await t.push(0, [{ ...topic('extra', 'ok', T0), d: { course: 'c1', date: '2026-05-05', text: 'ok', junk: 'x'.repeat(5000) } }]);
    expect((await t.push(0, [])).rows.find(x => x.id === 'extra')!.d).not.toHaveProperty('junk');
  });
  test('what kind of event a note is reaches the other devices, and only the known ones', () => {
    const note = (kind?: string) => checkRow({ c: 'note', id: 'n', d: { student: 's', date: '2026-05-05', text: 'ok', kind }, at: 1 });
    expect(note('conduct')?.d).toHaveProperty('kind', 'conduct');
    expect(note()?.d).toEqual({ student: 's', date: '2026-05-05', text: 'ok' });
    expect(note('other')).toBeNull();
  });
  test('a malformed request is refused', async () => {
    const t = await teacher();
    for (const body of [
      null,
      {},
      { cursor: 0, rows: [] },
      { account: t.id, cursor: -1, rows: [] },
      { account: t.id, cursor: 0, rows: Array(301).fill(topic('x', 'y', 1)) },
    ])
      expect((await post('/v1/sync', body, t.as)).status).toBe(400);
    expect((await post('/v1/sync', { cursor: 0, rows: ['x'.repeat(2.1e6)] }, { ...t.as, connection: 'close' })).status).toBe(413);
  });
  test('a reader paging while many devices write misses nothing', async () => {
    const t = await teacher(),
      seen = new Set<string>();
    let cursor = 0,
      writing = true;
    const read = async () => {
      for (;;) {
        const was = writing,
          r = await sync(pool, t.id, cursor, []);
        r.rows.forEach(x => seen.add(x.id));
        cursor = r.cursor;
        if (!was && !r.more) return;
      }
    };
    const writers = Array.from({ length: 12 }, (_, d) =>
      (async () => {
        for (let i = 0; i < 25; i++)
          await sync(
            pool,
            t.id,
            0,
            Array.from({ length: 10 }, (_, n) => topic(`${d}-${i}-${n}`, 'v', T0 + i)),
          );
      })(),
    );
    const reader = read();
    await Promise.all(writers);
    writing = false;
    await reader;
    expect(seen.size).toBe(3000);
  });
  test('pages of a long history', async () => {
    const t = await teacher(),
      total = PAGE + 200;
    for (let i = 0; i < total; i += 300)
      await sync(
        pool,
        t.id,
        0,
        Array.from({ length: Math.min(300, total - i) }, (_, n) => topic(`p${i + n}`, 'v', T0)),
      );
    const a = await t.push(0, []),
      b = await t.push(a.cursor, []);
    expect([a.rows.length, a.more, b.rows.length, b.more]).toEqual([PAGE, true, 200, false]);
  });
  test('an account has a size limit, and hitting it stores nothing', async () => {
    const t = await teacher();
    await t.push(0, [topic('a', 'v', T0)]);
    await pool.query('update sync_account set rows = $2 where id = $1', [t.id, MAX_ROWS]);
    expect((await post('/v1/sync', { account: t.id, cursor: 0, rows: [topic('b', 'v', T0)] }, t.as)).status).toBe(413);
    expect((await t.push(0, [topic('a', 'editar sí', T0 + 1)])).rows).toHaveLength(1);
  });
  test('pull uses the index', async () => {
    const plan = (
      await pool.query("explain select c, id, d, at, seq from sync_row where account = 'x' and seq > 5 order by seq limit 10")
    ).rows
      .map(r => r['QUERY PLAN'])
      .join('\n');
    expect(plan).not.toMatch(/Seq Scan/);
    expect(plan.match(/sync_row_\d+/g)?.length).toBeLessThanOrEqual(2);
  });
});

test('everything the apps can create is accepted', () => {
  const rows = demoStore({ today: '2026-11-19', time: '08:05' });
  rows.markAllDirty();
  const out = rows.outbox(1e6);
  expect(out.length).toBeGreaterThan(500);
  expect(out.filter(r => !checkRow(r))).toEqual([]);
});

test('two real devices: a year of work goes up and comes down, then both edit', async () => {
  const t = await teacher();
  const device = (db: Store) =>
    new Syncer(db, {
      online: () => true,
      send: async (req, signal) => {
        const r = await fetch(base + '/v1/sync', {
          method: 'POST',
          signal,
          headers: { 'content-type': 'application/json', ...t.as },
          body: JSON.stringify(req),
        });
        if (r.status === 401) throw new AuthLost();
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as SyncResponse;
      },
    });
  const a = demoStore({ today: '2026-11-19', time: '08:05' }),
    b = new Store(),
    A = device(a),
    B = device(b);
  a.setMeta({ account: t.id });
  b.setMeta({ account: t.id });
  a.markAllDirty();
  A.start();
  await vi.waitFor(() => expect(a.pending).toBe(0), 20_000);
  B.start();
  await vi.waitFor(() => expect(b.all('mark').length).toBe(a.all('mark').length), 20_000);
  expect(new Set(b.all('student').map(s => s.id))).toEqual(new Set(a.all('student').map(s => s.id)));
  const c = courses(a)[0]!,
    [x, y] = students(a, c),
    ev = assessments(a, c.id, 1)[0]!.id;
  setMark(a, c.id, ev, x!.id, '9');
  setMark(b, c.id, ev, y!.id, '3');
  await A.run();
  await B.run();
  await A.run();
  for (const db of [a, b]) expect([rawMark(db, ev, x!.id), rawMark(db, ev, y!.id)]).toEqual(['9', '3']);
  A.stop();
  B.stop();
});

describe('sealed rows', () => {
  const key = readConfig({}).dataKey,
    words = 'adecuacion-reservada';
  const plan = (at = T0): Row => ({
    c: 'plan',
    id: 's1',
    d: { student: 's1', from: '2026-03-01', goals: [{ id: 'g', text: words, contents: [] }], focus: [], adaptations: words },
    at,
  });
  const note: Row = { c: 'planNote', id: 'n1', d: { student: 's1', date: '2026-05-05', kind: 'note', text: words }, at: T0 };
  const stored = async (account: string) =>
    (await pool.query('select c, id, d::text as d from sync_row where account = $1 and d is not null order by c, id', [account])).rows as {
      c: string;
      id: string;
      d: string;
    }[];
  const put = (account: string, id: string, d: string) =>
    pool.query("update sync_row set d = $3::jsonb where account = $1 and c = 'plan' and id = $2", [account, id, d]);

  test('the words of a PPI are not in the table, and come back whole, also as the newer version', async () => {
    const t = await teacher();
    await t.push(0, [plan(), note, topic('a', 'a la vista', T0)]);
    const rows = await stored(t.id);
    expect(rows.map(r => r.c)).toEqual(['plan', 'planNote', 'topic']);
    for (const r of rows.slice(0, 2)) {
      expect(r.d).not.toContain(words);
      expect(Object.keys(JSON.parse(r.d))).toEqual(['_sealed']);
    }
    expect(rows[2]!.d).toContain('a la vista');
    expect((await t.push(0, [])).rows).toEqual(expect.arrayContaining([plan(), note]));
    // The answer to an older edit
    const late = await t.push(1e9, [plan(T0 - 5)]);
    expect(late.rows).toEqual([plan()]);
    // A deletion stays a deletion
    await t.push(0, [{ ...plan(T0 + 5), d: null }]);
    expect((await t.push(0, [])).rows.find(r => r.c === 'plan')).toEqual({ ...plan(T0 + 5), d: null });
  });
  test('that a PPI was changed is sealed too, and any other correction is not', async () => {
    const t = await teacher(),
      change = (id: string, c: string): Row => ({ c: 'change', id, d: { c, row: 's1', student: 'alumno-9', was: '', at: T0 }, at: T0 });
    await t.push(0, [change('c1', 'plan'), change('c2', 'mark')]);
    const [ppi, mark] = await stored(t.id);
    expect(ppi!.d).not.toContain('alumno-9');
    expect(mark!.d).toContain('alumno-9');
    expect((await t.push(0, [])).rows).toEqual(expect.arrayContaining([change('c1', 'plan'), change('c2', 'mark')]));
  });
  test('each value has its own nonce and opens only in its own account, table and row', () => {
    const d = { text: words },
      a = seal(key, 'u1', 'plan', 's1', d),
      b = seal(key, 'u1', 'plan', 's1', d);
    expect(a._sealed).not.toBe(b._sealed);
    expect(open(key, 'u1', 'plan', 's1', a)).toEqual(d);
    for (const [account, c, id] of [
      ['u2', 'plan', 's1'],
      ['u1', 'planNote', 's1'],
      ['u1', 'plan', 's2'],
    ] as const)
      expect(open(key, account, c, id, a)).toBeNull();
    expect(open(Buffer.alloc(32), 'u1', 'plan', 's1', a)).toBeNull();
    for (const bad of ['', 'v2.a.b', 'v1.', 'v1.AAAA.AAAA', a._sealed.slice(0, -8)])
      expect(open(key, 'u1', 'plan', 's1', { _sealed: bad })).toBeNull();
  });
  test('rows stored before sealing are still read', async () => {
    const t = await teacher();
    await t.push(0, [plan()]);
    await put(t.id, 's1', JSON.stringify(plan().d));
    expect((await t.push(0, [])).rows).toEqual([plan()]);
  });
  test('a row that does not open is left out and the rest still arrives, without a deletion', async () => {
    const a = await teacher(),
      b = await teacher();
    await a.push(0, [plan()]);
    await b.push(0, [plan(), note, topic('a', 'sigue', T0)]);
    // Moved from another account
    const moved = (await stored(a.id))[0]!.d;
    await put(b.id, 's1', moved);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {}),
      pulled = await b.push(0, []);
    expect(pulled.rows).toHaveLength(2);
    expect(pulled.rows).toEqual(expect.arrayContaining([note, topic('a', 'sigue', T0)]));
    expect(pulled).toMatchObject({ more: false, cursor: 3 });
    expect((await b.push(1e9, [plan(T0 - 5)])).rows).toEqual([]);
    expect(error).toHaveBeenCalledTimes(2);
    expect(error.mock.calls.join()).not.toContain(words);
    error.mockRestore();
    expect((await stored(b.id))[0]!.d).toBe(moved);
  });
  test('without a key nothing restricted is stored', async () => {
    const t = await teacher();
    await expect(sync(pool, t.id, 0, [plan()])).rejects.toThrow(/key/);
    expect(await stored(t.id)).toEqual([]);
  });
});

describe('photo', () => {
  const send = (as: Record<string, string>, type = 'image/jpeg', body = Buffer.from('fake')) =>
    fetch(base + '/v1/roster/photo', { method: 'POST', headers: { 'content-type': type, ...as }, body });
  test('reads names, checks the type and stops at the daily limit', async () => {
    const t = await teacher();
    expect(await (await send(t.as)).json()).toEqual({ names: [{ last: 'Sosa', first: 'Uma' }] });
    expect((await send(t.as, 'application/pdf')).status).toBe(415);
    expect((await send(t.as, 'image/png', Buffer.alloc(0))).status).toBe(400);
    await pool.query('update sync_account set photos = $2 where id = $1', [t.id, PHOTOS_A_DAY]);
    expect((await send(t.as)).status).toBe(429);
    await pool.query('update sync_account set photo_day = current_date - 1 where id = $1', [t.id]);
    expect((await send(t.as)).status).toBe(200);
  });
});

test('production refuses to start half configured', () => {
  expect(() => readConfig({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL, BASE_URL, AUTH_SECRET, DATA_KEY/);
  const ok = {
    NODE_ENV: 'production',
    DATABASE_URL: 'x',
    BASE_URL: 'https://a.test',
    AUTH_SECRET: 's'.repeat(32),
    RESEND_API_KEY: 'k',
    MAIL_FROM: 'a@a.test',
    DATA_KEY: Buffer.alloc(32, 7).toString('base64'),
  };
  expect(readConfig(ok).production).toBe(true);
  expect(() => readConfig({ ...ok, BASE_URL: 'http://a.test' })).toThrow(/https/);
  expect(() => readConfig({ ...ok, AUTH_SECRET: 'short' })).toThrow(/32/);
  expect(() => readConfig({ ...ok, DATA_KEY: '' })).toThrow(/DATA_KEY/);
  for (const bad of ['short', Buffer.alloc(16).toString('base64'), 'x'.repeat(64)])
    expect(() => readConfig({ ...ok, DATA_KEY: bad })).toThrow(/32 bytes/);
  expect(readConfig(ok).dataKey).toEqual(Buffer.alloc(32, 7));
  expect(readConfig({}).dataKey).toHaveLength(32);
  expect(readConfig({}).dataKey).toEqual(readConfig({}).dataKey);
});
test('which class of the day a roll is, and how long a module lasts, reach the other devices', () => {
  const kept = (c: string, d: object) => checkRow({ c, id: 'x', d, at: 1 })?.d;
  const absent = { course: 'c', date: '2026-11-16', turn: 1, student: 's', v: 'A' },
    school = { name: 'EES 1', place: '', min: 1, max: 10, pass: 7, terms: [], module: 45, n: 1 };
  expect(kept('attendance', absent)).toEqual(absent);
  expect(kept('roll', { course: 'c', date: '2026-11-16', turn: 1 })).toEqual({ course: 'c', date: '2026-11-16', turn: 1 });
  expect(kept('school', school)).toEqual(school);
});
