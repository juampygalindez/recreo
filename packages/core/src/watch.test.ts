import { describe, expect, test } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-19', time: '08:05' }; // a Thursday
const NAMES = ['Acosta', 'Benítez', 'Castro', 'Díaz', 'Franco', 'Godoy', 'Herrera', 'Ibarra', 'Juárez', 'Ledesma'];

/** One course, ten students, current term 3 Aug to 1 Dec, pass 7. */
function room() {
  const db = new r.Store(),
    school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '3B Lengua');
  const c = () => r.courses(db)[0]!;
  r.addStudents(
    db,
    c().group,
    NAMES.map(last => ({ last, first: 'Sol' })),
  );
  const ids = () => r.students(db, c()).map(s => s.id);
  /** `marks[i]` goes to the i-th student; '' leaves it empty. */
  const ev = (name: string, date: string, marks: string[] = []) => {
    const id = r.saveAssessment(db, null, { course: c().id, term: 1, name, date })!;
    marks.forEach((v, i) => v && r.setMark(db, c().id, id, ids()[i]!, v));
    return id;
  };
  const state = (i: number) => r.studentState(db, c(), r.students(db, c())[i]!, now);
  const list = () => r.watchList(db, now);
  const kind = (k: r.Watch['kind']) => list().filter(w => w.kind === k);
  return { db, c, ids, ev, state, list, kind };
}
const all = (v: string, ...except: number[]) => NAMES.map((_, i) => (except.includes(i) ? '' : v));
const at = (i: number, v: string, rest = '8') => NAMES.map((_, k) => (k === i ? v : rest));

test('a TP is told by its kind, or by its name', () => {
  for (const name of ['TP 2', 'T.P. Poesía', 'tp2', 'Trabajo práctico', 'TRABAJO PRACTICO 1', 'Entrega final', 'Carpeta completa'])
    expect(r.kindOf({ name })).toBe('tp');
  for (const name of ['Prueba 1', 'Tpico', 'Integradora']) expect(r.kindOf({ name })).toBe('eval');
  expect(r.kindOf({ name: 'TP 1', kind: 'eval' })).toBe('eval');
});

describe('optional attendance', () => {
  test('a course takes it when it says so, or when it already has rolls', () => {
    const { db, c } = room();
    expect(r.usesRoll(db, c())).toBe(false);
    r.saveRoll(db, c().id, '2026-11-12');
    expect(r.usesRoll(db, c())).toBe(true);
    r.setRoll(db, c().id, false);
    expect(r.usesRoll(db, c())).toBe(false);
    r.setRoll(db, c().id, true);
    expect(r.usesRoll(db, c())).toBe(true);
  });
  test('a class without a roll is never a debt', () => {
    const { db, c } = room();
    r.toggleDay(db, c().id, 4);
    r.setRoll(db, c().id, true);
    expect(r.tasks(db, { today: now.today, time: '23:00' }).some(t => /lista/i.test(t.title))).toBe(false);
  });
  test('switched off, there is nothing about attendance', () => {
    const { db, c, ids, kind } = room();
    for (const d of ['2026-11-16', '2026-11-17', '2026-11-18']) {
      r.setAttendance(db, c().id, d, ids()[0]!, 'A');
      r.saveRoll(db, c().id, d);
    }
    expect(kind('absences').map(w => w.title)).toEqual(['Sol Acosta faltó tres clases seguidas']);
    r.setRoll(db, c().id, false);
    expect(r.streaks(db, c(), now)).toEqual([]);
    expect(kind('absences')).toEqual([]);
  });
});

describe('class memory', () => {
  test('last class, previous class date and recent topics', () => {
    const { db, c } = room();
    expect(r.lastClass(db, c(), now)).toBeNull();
    expect(r.previousClassDate(db, c(), now)).toBeNull();
    r.toggleDay(db, c().id, 4);
    r.toggleDay(db, c().id, 1);
    r.setTopic(db, c().id, '2026-11-09', 'Uno');
    r.setTopic(db, c().id, '2026-11-12', 'Dos');
    r.setTopic(db, c().id, '2026-11-19', 'Hoy');
    expect(r.previousClassDate(db, c(), now)).toBe('2026-11-16');
    expect(r.lastClass(db, c(), now)).toEqual({ date: '2026-11-12', topic: 'Dos' });
    expect(r.recentTopics(db, c(), now, 2)).toEqual([
      { date: '2026-11-19', text: 'Hoy' },
      { date: '2026-11-12', text: 'Dos' },
    ]);
  });
  test('next assessments, soonest first', () => {
    const { db, c, ev } = room();
    ev('Vieja', '2026-11-18');
    ev('TP 3', '2026-11-30');
    ev('Prueba', '2026-11-19');
    expect(r.nextAssessments(db, c(), now).map(x => [x.a.name, x.kind, x.days])).toEqual([
      ['Prueba', 'eval', 0],
      ['TP 3', 'tp', 11],
    ]);
  });
});

describe('student state', () => {
  test('an uncorrected assessment does not make anyone missing', () => {
    const { ev, state, kind } = room();
    ev('Prueba 1', '2026-11-13');
    expect(state(0)).toMatchObject({ missing: [], flag: 'new', average: null, why: 'Todavía sin notas' });
    expect(kind('missing')).toEqual([]);
    expect(kind('ungraded')).toMatchObject([{ title: 'Prueba 1 sin corregir', detail: '3° año B, se tomó hace 6 días' }]);
  });
  test('missing and pending to retake', () => {
    const { ev, state } = room();
    ev('TP 2', '2026-11-13', at(1, ''));
    ev('Prueba 1', '2026-11-18', at(1, ''));
    ev('Prueba 2', '2026-11-16', at(2, 'Aus.'));
    ev('Sin fecha', '', at(3, ''));
    ev('Futura', '2026-11-27', at(4, ''));
    expect(state(1)).toMatchObject({ flag: 'watch', why: 'Le faltan TP 2 y Prueba 1' });
    expect(state(2).absentAt.map(a => a.name)).toEqual(['Prueba 2']);
    expect(state(2)).toMatchObject({ flag: 'watch', missing: [] });
    expect(state(3).missing.map(a => a.name)).toEqual(['Sin fecha']);
    expect(state(4).missing).toEqual([]);
  });
  test('trend and flags', () => {
    const { ev, state } = room();
    ev('A', '2026-09-01', ['8', '4', '4', '8', '5', '6']);
    ev('B', '2026-10-01', ['8', '5', '', '8', '', '6']);
    ev('C', '2026-11-01', ['5', '4', '', '8', '', '9']);
    ev('D', '2026-11-10', ['5', '5', '', '8', '', '9']);
    expect(state(0)).toMatchObject({ trend: 'down', flag: 'risk', average: 6.5 });
    expect(state(1)).toMatchObject({ trend: 'flat', flag: 'risk', why: 'Promedio 4,5 en 4 notas' });
    expect(state(3)).toMatchObject({ trend: 'flat', flag: 'ok' });
    expect(state(5)).toMatchObject({ trend: 'up', flag: 'ok' });
    expect(state(4).flag).toBe('watch');
    expect(state(4).trend).toBeNull();
  });
  test('a drop while still passing says from what to what', () => {
    const { ev, state, kind } = room();
    for (const [n, d, v] of [
      ['A', '09', '9'],
      ['B', '10', '9'],
      ['C', '11', '7'],
      ['D', '11', '8'],
    ])
      ev(n!, `2026-${d}-02`, at(0, v!));
    expect(state(0)).toMatchObject({ trend: 'down', flag: 'watch', why: 'Bajó: venía de 9 y sacó 8' });
    expect(kind('drop')).toMatchObject([{ title: 'Sol Acosta bajó de 9 a 7,5', button: 'Ver' }]);
  });
});

describe('watch list', () => {
  test('a mark out of scale comes first, with its fix', () => {
    const { ev, list } = room();
    ev('Prueba 1', '2026-11-18', at(0, '75'));
    expect(list()[0]).toMatchObject({ kind: 'scale', button: 'Poner 7,5', action: { do: 'setMark', v: '7,5' } });
  });
  test('a few missing go one by one, many go together', () => {
    const { ev, ids, kind } = room();
    const few = ev('TP 2', '2026-11-13', all('8', 1));
    ev('Prueba 1', '2026-11-18', all('8', 2, 3, 4, 5, 6, 7));
    expect(kind('missing')).toMatchObject([
      {
        title: 'A Sol Benítez le falta TP 2',
        detail: '3° año B Lengua',
        button: 'Poner nota',
        action: { do: 'mark', of: few, student: ids()[1] },
      },
    ]);
    expect(kind('ungraded').map(w => w.title)).toEqual(['Prueba 1: faltan 6 notas']);
  });
  test('risk, and no student twice', () => {
    const { db, c, ev, ids, list, kind } = room();
    ev('A', '2026-09-01', at(0, '4'));
    ev('B', '2026-10-01', at(0, '4'));
    ev('C', '2026-11-01', all('8'));
    expect(kind('risk')).toMatchObject([{ title: 'Sol Acosta está en 5,3', button: 'Ver', action: { do: 'student' } }]);
    ev('TP 2', '2026-11-13', at(0, ''));
    for (const d of ['2026-11-16', '2026-11-17', '2026-11-18']) {
      r.setAttendance(db, c().id, d, ids()[0]!, 'A');
      r.saveRoll(db, c().id, d);
    }
    const mine = list().filter(w => w.student?.id === ids()[0]);
    expect(mine).toMatchObject([{ kind: 'missing', title: 'A Sol Acosta le falta TP 2 y está en 5,3; además faltó tres clases seguidas' }]);
  });
  test('soon: up to three days ahead', () => {
    const { ev, kind } = room();
    ev('Prueba 2', '2026-11-20');
    ev('Oral', '2026-11-22');
    ev('Lejos', '2026-11-23');
    expect(kind('soon').map(w => [w.title, w.detail])).toEqual([
      ['Mañana: Prueba 2', '3° año B Lengua'],
      ['El domingo: Oral', '3° año B Lengua'],
    ]);
  });
  test('the last class without a topic is asked about, only to who writes topics', () => {
    const { db, c, kind } = room();
    r.toggleDay(db, c().id, 4);
    expect(kind('topic')).toEqual([]);
    r.setTopic(db, c().id, '2026-11-05', 'Uno');
    expect(kind('topic')).toMatchObject([
      { title: '¿Qué diste el jueves?', button: 'Anotar', action: { do: 'course', course: c().id, tab: 'lista' } },
    ]);
    r.setTopic(db, c().id, '2026-11-12', 'Dos');
    expect(kind('topic')).toEqual([]);
  });
  test('a closed term is silent about marks', () => {
    const { db, c, ev, list } = room();
    ev('A', '2026-09-01', at(0, '2'));
    ev('B', '2026-10-01', at(0, '2'));
    ev('C', '2026-11-01');
    r.confirmTerm(db, c().id, 1, now);
    expect(list()).toEqual([]);
  });
  test('nothing to say, and nothing throws, on an empty or future course', () => {
    const db = new r.Store(),
      school = r.addSchool(db, 'EES 1', now)!;
    r.addCourses(db, school, '3B Lengua');
    const past = { today: '2026-01-10', time: '08:00' };
    for (const n of [now, past]) {
      const c = r.courses(db)[0]!;
      expect(r.watchList(db, n)).toEqual([]);
      expect(r.watchOf(db, c, n)).toEqual([]);
      expect(r.courseMood(db, c, n)).toEqual({ total: 0, risk: 0, watch: 0, ok: 0, fresh: 0, average: null });
      expect(() => [r.tasks(db, n), r.notices(db, n), r.lastClass(db, c, n)]).not.toThrow();
    }
  });
  test('course mood', () => {
    const { db, c, ev } = room();
    ev('A', '2026-09-01', ['4', '8', '8']);
    ev('B', '2026-10-01', ['4', '8']);
    expect(r.courseMood(db, c(), now)).toEqual({ total: 10, risk: 1, watch: 8, ok: 1, fresh: 0, average: (4 + 8 + 8) / 3 });
  });
  test('a big year is computed once per change, and fast', () => {
    const db = new r.Store(),
      school = r.addSchool(db, 'EES 1', now)!;
    r.addCourses(db, school, Array.from({ length: 9 }, (_, i) => `${i + 1}A Lengua`).join(', '));
    for (const c of r.courses(db)) {
      r.addStudents(
        db,
        c.group,
        Array.from({ length: 35 }, (_, i) => ({ last: `Alumno ${i}`, first: 'Sol' })),
      );
      for (let e = 0; e < 8; e++) {
        const of = r.saveAssessment(db, null, { course: c.id, term: 1, name: `Prueba ${e}`, date: '2026-10-01' })!;
        r.students(db, c).forEach((s, i) => (i + e) % 9 && r.setMark(db, c.id, of, s.id, String(3 + ((i * e) % 8))));
      }
    }
    // Generous, since the whole suite runs at once: alone it takes under 100 ms
    const t = performance.now(),
      first = r.watchList(db, now);
    expect(performance.now() - t).toBeLessThan(1500);
    expect(r.watchList(db, now)).toBe(first);
    r.addNote(db, db.all('student')[0]!.id, 'x', now);
    expect(r.watchList(db, now)).not.toBe(first);
  });
});

describe('tasks and notices', () => {
  test('a term closing within two weeks says what is left', () => {
    const { db, ev } = room();
    ev('A', '2026-11-13', at(0, ''));
    const L = r.tasks(db, now).filter(t => t.id !== 'demo');
    expect(L.map(t => t.title)).toEqual(['Poné tus horarios', 'Cierra en 12 días: 3° año B']);
    expect(L[1]!.detail).toBe('Lengua: 1 nota sin cargar, 10 notas de cierre por poner');
    expect(r.tasks(db, { today: '2026-10-01', time: '08:00' }).map(t => t.id)).toEqual(['demo', 'slots']);
  });
  test('one week before closing, counts only and never names', () => {
    const { db, c, ev } = room();
    const week = () => r.notices(db, now).filter(n => n.id.startsWith('week.'));
    ev('A', '2026-09-01', all('8'));
    expect(week()).toEqual([]);
    ev('B', '2026-10-01', at(0, '2'));
    ev('C', '2026-10-02', at(0, '2'));
    ev('D', '2026-11-13', all('8', 1, 2));
    expect(week()).toEqual([
      {
        id: `week.${c().id}.1`,
        on: '2026-11-24',
        title: 'Cierra en una semana: 3° año B',
        body: '1 estudiante en riesgo, 2 notas sin cargar',
      },
    ]);
    expect(JSON.stringify(r.notices(db, now))).not.toMatch(new RegExp([...NAMES, 'Sol '].join('|')));
    expect(r.notices(db, { today: '2026-11-25', time: '08:00' }).some(n => n.id.startsWith('week.'))).toBe(false);
    r.confirmTerm(db, c().id, 1, now);
    expect(week()).toEqual([]);
  });
});

test('the demo shows every kind of thing to watch', () => {
  for (const today of ['2026-11-19', '2026-12-27', '2027-02-28']) {
    const n = { today, time: '08:05' },
      db = r.demoStore(n),
      L = r.watchList(db, n);
    expect(new Set(L.map(w => w.kind))).toEqual(new Set(['scale', 'soon', 'missing', 'topic', 'ungraded', 'risk', 'drop', 'absences']));
    expect(L.filter(w => w.kind === 'topic').map(w => w.course.id)).toEqual(['5a']);
    const pairs = L.filter(w => w.student).map(w => w.course.id + w.student!.id);
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(r.usesRoll(db, db.get('course', '2a')!)).toBe(true);
    expect(r.usesRoll(db, db.get('course', '5a')!)).toBe(false);
    for (const c of r.courses(db)) expect(r.recentTopics(db, c, n, 9).length).toBeGreaterThanOrEqual(4);
  }
});

test('for a glance, three of the same in a course become one line, and two stay with their names', () => {
  const x = room();
  x.ev('Prueba 1', '2026-11-05', all('8', 1, 4, 6));
  const three = r.digest(x.db, now).filter(w => w.kind === 'missing');
  expect(three.map(w => w.title)).toEqual(['A 3 estudiantes les falta una nota']);
  expect(three[0]!.detail).toContain('y 1 más');
  expect(three[0]!.action).toMatchObject({ do: 'course', tab: 'gente' });
  r.setMark(x.db, x.c().id, r.assessments(x.db, x.c().id)[0]!.id, x.ids()[1]!, '9');
  expect(
    r
      .digest(x.db, now)
      .filter(w => w.kind === 'missing')
      .every(w => w.student),
  ).toBe(true);
});

describe('notices of assessments', () => {
  const eves = (db: r.Store, n = now) => r.notices(db, n).filter(x => x.id.startsWith('eve.'));
  test('one the day before each date, with counts and courses and no other names', () => {
    const { db, ev } = room();
    r.addCourses(db, r.schools(db)[0]!.id, '5A Historia');
    const other = r.courses(db)[1]!;
    ev('Recuperatorio de Sol', '2026-11-23');
    r.saveAssessment(db, null, { course: other.id, term: 1, name: 'Integradora', date: '2026-11-23' });
    ev('Prueba 2', '2026-11-27');
    expect(eves(db)).toEqual([
      { id: 'eve.2026-11-23', on: '2026-11-22', title: 'Mañana hay 2 evaluaciones', body: '3° año B Lengua, 5° año A Historia: Lu 23 nov' },
      { id: 'eve.2026-11-27', on: '2026-11-26', title: 'Mañana hay una evaluación', body: '3° año B Lengua: Vi 27 nov' },
    ]);
  });
  test('none for what is today or gone, and the nearest notice goes first', () => {
    const { db, ev } = room();
    ev('Vieja', '2026-11-18');
    ev('Hoy', '2026-11-19');
    ev('Sin fecha', '');
    ev('Lejos', '2027-03-01');
    ev('Mañana', '2026-11-20');
    r.saveReminder(db, null, { date: '2026-12-01', title: 'Acto', remind: 1 });
    expect(eves(db).map(x => x.on)).toEqual(['2026-11-19', '2027-02-28']);
    const on = r.notices(db, now).map(x => x.on);
    expect(on).toEqual([...on].sort());
  });
});

describe('what comes', () => {
  const remind = (db: r.Store, title: string, date: string, more: Partial<r.Tables['reminder']> = {}) =>
    r.saveReminder(db, null, { title, date, remind: 0, ...more });
  const titles = (db: r.Store, n = now) => r.comingUp(db, n).map(x => x.title);
  test('the next three dates within two weeks, soonest first', () => {
    const { db, ev } = room();
    remind(db, 'Reunión', '2026-11-25', { kind: 'meeting' });
    ev('Prueba', '2026-11-20');
    remind(db, 'Acto', '2026-11-30');
    remind(db, 'Entrega', '2026-12-02');
    expect(titles(db)).toEqual(['Prueba, 3° año B', 'Reunión', 'Acto']);
    expect(r.comingUp(db, now)[1]).toMatchObject({ what: 'meeting' });
    // 14 days ahead still counts, 15 does not
    expect(titles(db, { today: '2026-11-13', time: '08:00' })).toEqual(['Prueba, 3° año B', 'Reunión']);
    expect(titles(db, { today: '2026-11-12', time: '08:00' })).toEqual(['Prueba, 3° año B', 'Reunión']);
  });
  test('nothing of today, done, or already pending', () => {
    const { db, ev } = room();
    ev('Hoy', '2026-11-19');
    remind(db, 'Hecho', '2026-11-20', { done: true });
    remind(db, 'Ya avisado', '2026-11-22', { remind: 3 });
    remind(db, 'Todavía no', '2026-11-23', { remind: 3 });
    expect(titles(db)).toEqual(['Todavía no']);
  });
  test('a closing already listed as pending is not said twice', () => {
    const { db, ev } = room();
    const before = { today: '2026-11-20', time: '08:00' };
    expect(titles(db, before)).toEqual(['Cierre de notas']);
    ev('A', '2026-11-13', at(0, ''));
    expect(r.tasks(db, before).some(t => t.title.startsWith('Cierra'))).toBe(true);
    expect(titles(db, before)).toEqual([]);
  });
  test('the dates of one course: its own and those of its school, nothing personal', () => {
    const { db, c, ev } = room();
    r.addCourses(db, r.schools(db)[0]!.id, '5A Historia');
    ev('Prueba', '2026-11-20');
    r.saveAssessment(db, null, { course: r.courses(db)[1]!.id, term: 1, name: 'Otra', date: '2026-11-20' });
    remind(db, 'De la escuela', '2026-11-21', { school: c().school });
    remind(db, 'Mío', '2026-11-22');
    const L = r.ofCourse(db, r.calendar(db), c().id).filter(i => i.date >= now.today && i.date < '2026-11-25');
    expect(L.map(i => i.title)).toEqual(['Prueba, 3° año B', 'De la escuela']);
    expect(r.ofCourse(db, r.calendar(db), '')).toBe(r.calendar(db));
  });
});

test('words for assessments: the most used first, once each, then the ones offered', () => {
  const { db, c } = room();
  expect(r.typeChoices(db)).toEqual(['Oral', 'Recuperatorio', 'Carpeta']);
  for (const [i, type] of ['Exposicion', 'Exposición', 'exposición ', 'oral', 'Oral', 'Lectura'].entries())
    r.saveAssessment(db, null, { course: c().id, term: 1, name: `E${i}`, date: '2026-11-02', type });
  expect(r.typeChoices(db)).toEqual(['Exposición', 'Oral', 'Lectura', 'Recuperatorio', 'Carpeta']);
});
