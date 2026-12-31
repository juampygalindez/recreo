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
test('courses written with a colon keep their division and their own students', () => {
  const db = new r.Store(),
    s = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, s, '1A: Matemática, 1B: Matemática');
  const [a, b] = r.courses(db);
  r.addStudents(db, a!.group, [{ last: 'Sosa', first: 'Uma' }]);
  expect(r.students(db, b!)).toHaveLength(0);
  expect(r.courses(db).map(r.courseName)).toEqual(['1° año A Matemática', '1° año B Matemática']);
});
test('a course is stored in one form, however it is written when edited', () => {
  const { db, a } = small();
  for (const name of ['4c', '4° año C']) {
    r.saveCourse(db, a.id, { name, subject: 'Lengua', color: 'rosa' });
    expect(db.get('course', a.id)!.name).toBe('4° C');
  }
  r.saveCourse(db, a.id, { name: 'Taller', subject: 'Lengua', color: 'rosa' });
  expect(r.groupName(db.get('course', a.id)!)).toBe('Taller');
});
test('a day can have several classes, counted in modules', () => {
  const { db, s, a, b } = small(),
    slots = () => db.get('course', a.id)!.slots.map(x => `${x.day} ${x.from}-${x.to}`);
  r.toggleDay(db, a.id, 1);
  expect(slots()).toEqual(['1 07:40-09:00']);
  r.addSlot(db, a.id, 1);
  expect(slots()).toEqual(['1 07:40-09:00', '1 09:00-09:40']);
  r.changeSlot(db, a.id, 1, { from: '14:00' });
  r.changeSlot(db, a.id, 1, { modules: 3 });
  r.changeSlot(db, a.id, 1, { room: 'Lab' });
  expect(slots()).toEqual(['1 07:40-09:00', '1 14:00-16:00']);
  const [one, two] = db.get('course', a.id)!.slots;
  expect(r.modulesOf(db, a, two!)).toBe(3);
  expect(r.overlap(db, a.id, two!)).toBeUndefined();
  r.setSlots(db, b.id, [{ ...two!, from: '15:00' }]);
  expect(r.overlap(db, a.id, two!)?.id).toBe(b.id);
  r.setSlots(db, b.id, []);

  r.setModule(db, s, 45);
  expect(slots()).toEqual(['1 07:40-09:10', '1 14:00-16:15']);
  r.saveSchool(db, s, { name: 'EES 2', place: '', min: 1, max: 10, pass: 7, terms: db.get('school', s)!.terms });
  expect(r.moduleOf(db.get('school', s)!)).toBe(45);

  r.changeSlot(db, a.id, 0, { from: '14:30' });
  const same = db.get('course', a.id)!.slots;
  expect(r.overlap(db, a.id, same[0]!)?.id).toBe(a.id);
  r.removeSlot(db, a.id, 1);
  expect(slots()).toEqual(['1 14:00-16:15']);
  expect(one!.room).toBe('');
});
test('each class of the same day has its own roll', () => {
  const { db, a } = small(),
    day = '2026-11-16', // a Monday
    at = (time: string) => ({ today: day, time }),
    [paz, sosa] = r.students(db, a);
  r.toggleDay(db, a.id, 1);
  r.addSlot(db, a.id, 1);
  r.changeSlot(db, a.id, 1, { from: '14:00' }); // 07:40 to 09:00, and 14:00 to 14:40
  expect(r.classesOn(db, day).map(k => k.turn)).toEqual([0, 1]);
  expect(['07:00', '08:00', '09:00', '14:10', '20:00'].map(t => r.turnAt(db, a.id, at(t)))).toEqual([0, 0, 1, 1, 1]);
  expect(r.turnAt(db, a.id, { today: '2026-11-17', time: '08:00' })).toBe(0);

  r.cycleAttendance(db, a.id, day, paz!.id, 0);
  r.saveRoll(db, a.id, day, 0);
  expect([0, 1].map(t => r.rollTaken(db, a.id, day, t))).toEqual([true, false]);
  expect([0, 1].map(t => r.rollCount(db, a, day, t).absent)).toEqual([1, 0]);
  // A class without a roll is not a debt
  expect(r.tasks(db, at('20:00')).filter(x => x.id.startsWith('roll'))).toEqual([]);

  // Written in the afternoon, it belongs to the afternoon class
  const quick = r.interpret(db, 'sosa ausente', a.id, at('14:10'));
  if (quick?.ok) quick.run?.();
  expect([0, 1].map(t => r.attendance(db, a.id, day, sosa!.id, t))).toEqual([undefined, 'A']);
  // Missing both classes of a day is one absence
  r.cycleAttendance(db, a.id, day, paz!.id, 1);
  expect(r.absences(db, paz!)).toBe(1);
  r.saveRoll(db, a.id, day, 1);
  r.reopenRoll(db, a.id, day, 0);
  expect([0, 1].map(t => r.rollTaken(db, a.id, day, t))).toEqual([false, true]);
  // What was saved before there were turns is the first class of its day
  expect(db.get('attendance', `${a.id}:${day}:${paz!.id}`)).not.toHaveProperty('turn');
});
test('three classes missed in a row count each class', () => {
  const { db, a } = small(),
    [paz, sosa] = r.students(db, a),
    miss = (date: string, turn: number, ...who: string[]) => {
      for (const id of who) r.setAttendance(db, a.id, date, id, 'A', turn);
      r.saveRoll(db, a.id, date, turn);
    };
  miss('2026-11-16', 0, paz!.id, sosa!.id);
  miss('2026-11-16', 1, paz!.id);
  miss('2026-11-18', 0, paz!.id, sosa!.id);
  expect(r.streaks(db, a, now).map(s => s.id)).toEqual([paz!.id]);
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
    expect(r.watchList(db, n).some(w => /tres clases seguidas/.test(w.title))).toBe(true);
    expect(r.tasks(db, n).find(t => t.course?.id === '3b')?.title).toBe('Cierra en 8 días: 3° año B');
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
        const res = await srv.send(refuse ? { ...q, rows: [] } : q);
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
  /** A server that refuses some rows, naming them as the real one does. */
  const picky = (db: r.Store) => {
    const srv = new FakeServer(),
      it = {
        srv,
        refuses: (x: Row) => x.c === 'mark',
        sent: [] as string[],
        s: new r.Syncer(db, {
          online: () => true,
          send: async q => {
            it.sent.push(...q.rows.map(x => x.id));
            const res = await srv.send({ ...q, rows: q.rows.filter(x => !it.refuses(x)) });
            return { ...res, rejected: q.rows.filter(it.refuses).map(x => `${x.c}/${x.id.slice(0, 120)}`) };
          },
        }),
      };
    return it;
  };
  test('a refused row is remembered after a restart, and goes up when it is accepted', async () => {
    const disk = memoryDisk(),
      db = await r.Store.open(disk),
      old = picky(db);
    r.addSchool(db, 'EES 1', now);
    r.setMark(db, 'c', 'e', 's', '7');
    old.s.start();
    expect(await old.s.drain()).toBe(false);
    expect([...old.s.rejected]).toEqual(['mark/e:s']);
    expect([db.pending, old.srv.rows.size]).toEqual([0, 1]);
    old.s.stop();
    await db.settled();

    const again = await r.Store.open(disk),
      updated = picky(again);
    expect(again.pending).toBe(1);
    updated.refuses = () => false;
    updated.s.start();
    expect(await updated.s.drain()).toBe(true);
    expect(updated.sent).toEqual(['e:s']);
    expect(updated.srv.rows.get('marke:s')?.d).toMatchObject({ v: '7' });
    updated.s.stop();
    await again.settled();
    expect((await r.Store.open(disk)).unsent).toBe(0);
  });
  test('a row refused forever is not sent every round: only when asked, or when it is edited', async () => {
    const db = new r.Store(),
      { s, sent, srv } = picky(db);
    r.setMark(db, 'c', 'e', 's', '7');
    s.start();
    await s.run();
    await s.run();
    await s.run();
    expect(sent).toEqual(['e:s']);
    s.kick();
    await s.run();
    await s.run();
    expect(sent).toHaveLength(2);
    r.setMark(db, 'c', 'e', 's', '8');
    expect([db.pending, s.rejected.size]).toEqual([1, 0]);
    await s.run();
    await s.run();
    expect(sent).toHaveLength(3);
    expect([db.pending, s.rejected.size, s.status]).toEqual([0, 1, 'idle']);
    // Another device wrote a newer version the server does accept
    srv.rows.set('marke:s', {
      c: 'mark',
      id: 'e:s',
      d: { course: 'c', of: 'e', student: 's', v: '9' },
      at: Date.now() + 1e6,
      seq: ++srv.seq,
    });
    await s.run();
    await s.run();
    expect([db.unsent, r.rawMark(db, 'e', 's')]).toEqual([0, '9']);
    s.stop();
  });
  test('more refused rows than fit in a request do not hold back the others', async () => {
    const db = new r.Store(),
      { s, sent, srv } = picky(db),
      n = r.PUSH_LIMIT + 1;
    db.tx(w => {
      for (let i = 0; i < n; i++) w.put('mark', `${'x'.repeat(120)}${i}`, { course: 'c', of: 'e', student: 's', v: '7' });
    });
    r.addSchool(db, 'EES 1', now);
    s.start();
    await s.run();
    await s.run();
    expect(srv.rows.size).toBe(1);
    expect(sent).toHaveLength(n + 1);
    expect([db.pending, db.unsent]).toEqual([0, n]);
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
