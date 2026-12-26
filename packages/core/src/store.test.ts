import { describe, expect, test, vi } from 'vitest';
import * as r from './index.ts';
import type { Persistence, Row, Snapshot, StoredRow, SyncRequest, SyncResponse } from './index.ts';
const now = { today: '2026-11-19', time: '08:05' };

/** Same rules as the real server, in memory. */
class FakeServer {
  rows = new Map<string, Row & { seq: number }>();
  seq = 0;
  down = false;
  send = async ({ cursor, rows }: SyncRequest): Promise<SyncResponse> => {
    if (this.down) throw new Error('down');
    const reply: Row[] = [];
    for (const x of rows) {
      const k = x.c + x.id,
        old = this.rows.get(k);
      if (!old || x.at > old.at) this.rows.set(k, { ...x, seq: ++this.seq });
      else reply.push(old);
    }
    return { rows: [...reply, ...[...this.rows.values()].filter(x => x.seq > cursor)], cursor: this.seq, more: false, now: Date.now() };
  };
  device(db: r.Store) {
    return new r.Syncer(db, { send: this.send, online: () => true });
  }
}
const memoryDisk = (snap: Snapshot = { rows: [], meta: {} }) => {
  const m = new Map(snap.rows.map(x => [x.c + x.id, x])),
    meta = { ...snap.meta };
  const d = {
    fail: false,
    load: async () => ({ rows: [...m.values()], meta }),
    save: async (rows: StoredRow[], mm: Record<string, string>) => {
      if (d.fail) throw new Error('full');
      rows.forEach(x => m.set(x.c + x.id, x));
      Object.assign(meta, mm);
    },
    clear: async () => m.clear(),
  } satisfies Persistence & { fail: boolean };
  return d;
};
function small() {
  const db = new r.Store();
  const s = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, s, '3B Lengua, 3B Historia');
  const [a, b] = r.courses(db);
  r.addStudents(db, a!.group, [
    { last: 'Sosa', first: 'Uma' },
    { last: 'Paz', first: 'Ciro' },
  ]);
  return { db, s, a: a!, b: b! };
}

test('two subjects of a course share students, and deleting one keeps them', () => {
  const { db, a, b } = small();
  expect(r.students(db, b).map(r.fullName)).toEqual(['Paz, Ciro', 'Sosa, Uma']);
  expect(r.addStudents(db, a.group, [{ last: 'SOSA', first: 'uma' }])).toBe(0);
  r.deleteCourse(db, a.id);
  expect(r.students(db, b)).toHaveLength(2);
  r.deleteCourse(db, b.id);
  expect(db.all('student')).toHaveLength(0);
  db.undo();
  expect(r.students(db, b)).toHaveLength(2);
});
test('undo restores a deleted school with everything in it', () => {
  const db = r.demoStore(now),
    count = () => r.TABLES.map(t => db.all(t).length).join();
  const before = count();
  r.deleteSchool(db, 'ist');
  expect(count()).not.toBe(before);
  expect(db.all('course').some(c => c.school === 'ist')).toBe(false);
  db.undo();
  expect(count()).toBe(before);
});
test('only the edited row notifies its cell', () => {
  const db = r.demoStore(now),
    one = vi.fn(),
    two = vi.fn();
  db.subscribeRow('mark', r.markId('3b-1-0', '3b-0'), one);
  db.subscribeRow('mark', r.markId('3b-1-0', '3b-1'), two);
  r.setMark(db, '3b', '3b-1-0', '3b-0', '4.5');
  expect(one).toHaveBeenCalledTimes(1);
  expect(two).not.toHaveBeenCalled();
  expect(r.rawMark(db, '3b-1-0', '3b-0')).toBe('4,5');
  r.setMark(db, '3b', '3b-1-0', '3b-0', '4,5');
  expect(one).toHaveBeenCalledTimes(1);
});
test('the demo tells its story on any day of the year', () => {
  for (const today of ['2026-11-19', '2026-12-27', '2027-02-28']) {
    const db = r.demoStore({ today, time: '08:05' }),
      n = { today, time: '08:05' };
    expect(r.focus(db, n)).toMatchObject({ when: 'now', course: { id: '3b' } });
    const T = r.tasks(db, n);
    expect(T.some(t => /tres clases seguidas/.test(t.title))).toBe(true);
    expect(T.find(t => t.course?.id === '3b')?.title).toMatch(/6 datos por completar/);
    expect(r.issues(db, db.get('course', '3b')!, 1, n)[0]).toMatchObject({ kind: 'scale', button: 'Poner 7,5' });
  }
});
test('closing a term', () => {
  const db = r.demoStore(now),
    c = db.get('course', '3b')!;
  expect(r.useAverages(db, c, 1)).toBe(28);
  expect(r.issues(db, c, 1, now).some(i => i.kind === 'close' && i.blocks)).toBe(false);
  r.confirmTerm(db, '3b', 1, now);
  expect(r.issues(db, c, 1, now)).toEqual([]);
  expect(r.interpret(db, 'nadie 8', '3b', now)?.ok).toBe(false);
});
test('school rules', () => {
  const { db, s } = small(),
    base = db.get('school', s)!;
  expect(r.saveSchool(db, s, { ...base, pass: 12 })).toMatch(/aprobar/);
  expect(r.saveSchool(db, s, { ...base, terms: [...base.terms].reverse() })).toMatch(/fechas/);
  expect(r.saveSchool(db, s, { ...base, name: 'Nueva' })).toBeNull();
  expect(db.get('school', s)!.name).toBe('Nueva');
});
test('full import creates what is missing, once', () => {
  const db = new r.Store(),
    f = r.readRoster([
      ['Escuela', 'Curso', 'Materia', 'Apellido', 'Nombre'],
      ['EES 1', '3B', 'Lengua', 'Sosa', 'Uma'],
      ['ees 1', '3° b', 'lengua', 'Paz', 'Ciro'],
    ]);
  if (!f.all) throw new Error();
  const plan = r.planImport(f.rows);
  expect(r.runImport(db, plan, now)).toBe(2);
  expect(r.runImport(db, plan, now)).toBe(0);
  expect(r.courses(db)).toHaveLength(1);
});
test('reports never print undefined', () => {
  const db = r.demoStore(now);
  for (const c of r.courses(db)) {
    for (const d of r.DOCS) expect(JSON.stringify(r.document(db, d.kind, c, 1))).not.toMatch(/undefined|NaN|null/);
    for (const t of [r.draftCourse(db, c, now), r.draftNotes(db, c), r.draftStudent(db, c, r.students(db, c)[0]!, now)])
      expect(t).not.toMatch(/undefined|NaN|null/);
  }
});

describe('disk', () => {
  test('survives a restart, including what was not sent', async () => {
    const d = memoryDisk(),
      db = await r.Store.open(d);
    r.addSchool(db, 'EES 1', now);
    await db.settled();
    const again = await r.Store.open(d);
    expect(r.schools(again)).toHaveLength(1);
    expect(again.pending).toBe(1);
  });
  test('a full disk is reported and retried', async () => {
    const d = memoryDisk(),
      db = await r.Store.open(d);
    d.fail = true;
    r.addSchool(db, 'EES 1', now);
    await db.settled();
    expect(db.saveFailed).toBe(true);
    d.fail = false;
    r.addSchool(db, 'EES 2', now);
    await db.settled();
    expect(db.saveFailed).toBe(false);
    expect(r.schools(await r.Store.open(d))).toHaveLength(2);
  });
});
describe('sync', () => {
  test('two devices offline, different marks, both survive', async () => {
    const srv = new FakeServer(),
      a = small().db,
      b = new r.Store(),
      A = srv.device(a),
      B = srv.device(b);
    A.start();
    await vi.waitFor(() => expect(a.pending).toBe(0));
    B.start();
    await vi.waitFor(() => expect(r.courses(b)).toHaveLength(2));
    const c = r.courses(a)[0]!,
      [x, y] = r.students(a, c),
      ev = r.saveAssessment(a, null, { course: c.id, term: 0, name: 'TP', date: '2026-05-05' })!;
    r.setMark(a, c.id, ev, x!.id, '8');
    r.setMark(b, c.id, ev, y!.id, '6');
    await A.run();
    await B.run();
    await A.run();
    for (const db of [a, b]) expect([x, y].map(s => r.rawMark(db, ev, s!.id))).toEqual(['8', '6']);
    A.stop();
    B.stop();
  });
  test('same mark on both: the later edit wins, whoever connects first', async () => {
    vi.useFakeTimers();
    const srv = new FakeServer(),
      a = new r.Store(),
      b = new r.Store(),
      A = srv.device(a),
      B = srv.device(b);
    (A as any).stopped = (B as any).stopped = false;
    vi.setSystemTime(1000);
    r.setMark(a, 'c', 'e', 's', '4');
    vi.setSystemTime(9000);
    r.setMark(b, 'c', 'e', 's', '9');
    await B.run();
    await A.run();
    expect(r.rawMark(a, 'e', 's')).toBe('9');
    expect(r.rawMark(b, 'e', 's')).toBe('9');
    expect(a.pending).toBe(0);
    vi.useRealTimers();
    A.stop();
    B.stop();
  });
  test('an edit made while a request is in flight is not lost', async () => {
    const srv = new FakeServer(),
      db = new r.Store();
    let hold!: () => void;
    const gate = new Promise<void>(k => {
      hold = k;
    });
    const s = new r.Syncer(db, {
      online: () => true,
      send: async q => {
        const res = await srv.send(q);
        await gate;
        return res;
      },
    });
    r.setMark(db, 'c', 'e', 's', '4');
    s.start();
    r.setMark(db, 'c', 'e', 's', '7');
    hold();
    await vi.waitFor(() => expect(srv.rows.get('marke:s')?.d).toMatchObject({ v: '7' }));
    await vi.waitFor(() => expect(db.pending).toBe(0));
    s.stop();
  });
  test('leaving a device waits for the last edit, and says when something would be lost', async () => {
    const { db } = small();
    db.setMeta({ account: 'ana' });
    const srv = new FakeServer(),
      asked: string[] = [];
    let refuse = false;
    const s = new r.Syncer(db, {
      online: () => true,
      send: async q => {
        asked.push(q.account);
        const res = await srv.send(q);
        await new Promise(ok => setTimeout(ok, 5));
        return refuse ? { ...res, rejected: ['mark/e:s'] } : res;
      },
    });
    s.start();
    r.setMark(db, 'c', 'e', 's', '7');
    expect(await s.drain()).toBe(true);
    expect(srv.rows.get('marke:s')?.d).toMatchObject({ v: '7' });
    expect(new Set(asked)).toEqual(new Set(['ana']));
    refuse = true;
    r.setMark(db, 'c', 'e', 's', '8');
    expect(await s.drain()).toBe(false);
    s.stop();
  });
  test('a server that is down keeps the work and retries', async () => {
    const srv = new FakeServer(),
      { db } = small(),
      s = srv.device(db);
    srv.down = true;
    s.start();
    await vi.waitFor(() => expect(s.status).toBe('error'));
    expect(db.pending).toBeGreaterThan(0);
    srv.down = false;
    s.kick();
    await vi.waitFor(() => expect(db.pending).toBe(0));
    expect(s.status).toBe('idle');
    s.stop();
  });
  test('a lost session stops asking and keeps everything', async () => {
    const { db } = small(),
      s = new r.Syncer(db, {
        online: () => true,
        send: async () => {
          throw new r.AuthLost();
        },
      }),
      n = db.pending;
    s.start();
    await vi.waitFor(() => expect(s.status).toBe('auth'));
    expect(db.pending).toBe(n);
    s.stop();
  });
});
