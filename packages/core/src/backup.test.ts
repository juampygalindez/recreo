import { expect, test } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-19', time: '08:05' };
/** A school, a course and two students; one mark. */
function small() {
  const db = new r.Store(),
    s = r.addSchool(db, 'IPEM 1', now)!;
  r.addCourses(db, s, '3B Matemática');
  const c = r.courses(db)[0]!;
  r.addStudents(db, c.group, [
    { last: 'Paz', first: 'Ciro' },
    { last: 'Sosa', first: 'Uma' },
  ]);
  const [ciro, uma] = r.students(db, c) as [r.S, r.S];
  db.tx(w => w.put('mark', r.markId('a1', ciro.id), { course: c.id, of: 'a1', student: ciro.id, v: '7' }));
  return { db, c, ciro, uma, mark: r.markId('a1', ciro.id) };
}
const read = (text: string) => {
  const x = r.readCopy(text);
  if ('error' in x) throw new Error(x.error);
  return x;
};
const error = (text: string) => {
  const x = r.readCopy(text);
  return 'error' in x ? x.error : null;
};
const everything = (db: r.Store) =>
  db
    .liveRows()
    .filter(x => !r.RESTRICTED.includes(x.c))
    .map(x => `${x.c}/${x.id} ${JSON.stringify(x.d)}`)
    .sort();

test('a copy of the example goes and comes back whole, and says what it has', () => {
  const db = r.demoStore(now),
    text = r.makeCopy(db, Date.UTC(2026, 10, 19)),
    copy = read(text),
    other = new r.Store();
  expect(copy).toMatchObject({
    made: Date.UTC(2026, 10, 19),
    schools: db.all('school').length,
    courses: db.all('course').length,
    students: db.all('student').length,
    marks: db.all('mark').length,
  });
  expect(r.restoreCopy(other, copy)).toBe(copy.rows.length);
  expect(everything(other)).toEqual(everything(db));
  expect(other.undo()).toBe(true);
  expect(other.liveRows()).toEqual([]);
  expect(other.canUndo).toBe(false);
});
test('nothing of a PPI goes in a copy, not even that one was changed', () => {
  const { db, ciro } = small();
  db.tx(w => {
    w.put('plan', ciro.id, { student: ciro.id, from: now.today, goals: [], focus: [], adaptations: 'palabra-reservada' });
    w.put('planNote', 'n1', { student: ciro.id, date: now.today, kind: 'note', text: 'palabra-reservada' });
    w.put('change', 'x1', { c: 'plan', row: ciro.id, was: '', at: 1, student: ciro.id });
    w.put('change', 'x2', { c: 'mark', row: 'm', was: '6', at: 1, student: ciro.id });
  });
  const text = r.makeCopy(db);
  expect(text).not.toContain('palabra-reservada');
  expect(read(text).rows.filter(x => r.RESTRICTED.includes(x.c))).toEqual([]);
  expect(
    read(text)
      .rows.filter(x => x.c === 'change')
      .map(x => x.id),
  ).toEqual(['x2']);
});
test('what was deleted or is missing comes back, and nothing here is deleted', () => {
  const { db, c, uma, mark } = small(),
    copy = read(r.makeCopy(db));
  db.tx(w => {
    w.del('mark', mark);
    w.del('student', uma.id);
  });
  db.tx(w => w.put('topic', 't1', { course: c.id, date: now.today, text: 'después de la copia' }));
  expect(r.restoreCopy(db, copy)).toBe(2);
  expect(db.get('mark', mark)?.v).toBe('7');
  expect(db.get('student', uma.id)?.last).toBe('Sosa');
  expect(db.get('topic', 't1')).toBeDefined();
  expect(r.restoreCopy(db, copy)).toBe(0);
});
test('what is newer here stays, and what is older than the copy is replaced', () => {
  const { db, mark } = small(),
    old = read(r.makeCopy(db));
  db.tx(w => w.patch('mark', mark, { v: '9' }));
  expect(r.restoreCopy(db, old)).toBe(0);
  expect(db.get('mark', mark)?.v).toBe('9');
  const newer = read(r.makeCopy(db)),
    behind = new r.Store();
  behind.applyRemote(old.rows);
  expect(r.restoreCopy(behind, newer)).toBe(1);
  expect(behind.get('mark', mark)?.v).toBe('9');
});
test('a copy never turns a newer sign of the day into an older one of the other kind', () => {
  const { db, c, ciro } = small();
  r.setDaily(db, c.id, now.today, [ciro.id], 'J');
  const away = read(r.makeCopy(db));
  r.setDaily(db, c.id, now.today, [ciro.id], 'yes');
  expect(r.restoreCopy(db, away)).toBe(0);
  expect(r.dailyOf(db, c.id, now.today, ciro.id)).toBe('yes');
  // Late and worked are both true: one does not stop the other
  db.tx(w => w.put('attendance', r.attendanceId(c.id, now.today, ciro.id), { course: c.id, date: now.today, student: ciro.id, v: 'T' }));
  const late = read(r.makeCopy(db)),
    fresh = new r.Store();
  r.restoreCopy(fresh, late);
  expect(everything(fresh)).toEqual(everything(db));
});
test('each thing that is wrong with a file is said in words', () => {
  const { db } = small(),
    good = r.makeCopy(db),
    file = JSON.parse(good) as { app: string; version: number; made: number; rows: object[] },
    with_ = (x: object) => JSON.stringify({ ...file, ...x }),
    row = { c: 'school', id: 's1', d: { name: 'x' }, at: 1 };
  expect(error(good)).toBeNull();
  expect(error('')).toBe('El archivo está vacío.');
  expect(error(good.slice(0, good.length / 2))).toBe('El archivo está cortado o dañado.');
  expect(error('Apellido;Nombre\nPaz;Ciro')).toBe('Este archivo no es una copia de Recreo.');
  expect(error('[1,2]')).toBe('Este archivo no es una copia de Recreo.');
  expect(error('null')).toBe('Este archivo no es una copia de Recreo.');
  expect(error('{"name":"otra cosa"}')).toBe('Este archivo no es una copia de Recreo.');
  expect(error(with_({ version: 2 }))).toBe('Esta copia es de una versión más nueva de Recreo. Actualizá la app.');
  expect(error(with_({ version: '1' }))).toBe('El archivo está cortado o dañado.');
  expect(error(with_({ rows: {} }))).toBe('El archivo está cortado o dañado.');
  expect(error(with_({ made: 'ayer' }))).toBe('El archivo está cortado o dañado.');
  for (const c of ['future', '__proto__', 'constructor'])
    expect(error(with_({ rows: [{ ...row, c }] }))).toBe('La copia tiene datos que esta versión no conoce. Actualizá la app.');
  for (const bad of [
    null,
    7,
    { ...row, id: '' },
    { ...row, id: 'con espacio' },
    { ...row, id: '__proto__' },
    { ...row, d: null },
    { ...row, d: [] },
    { ...row, d: 'x' },
    { ...row, at: 0 },
    { ...row, c: 'plan' },
  ])
    expect(error(with_({ rows: [bad] }))).toBe('El archivo está cortado o dañado.');
  expect(error(with_({ rows: [row, row] }))).toBe('El archivo está cortado o dañado.');
  expect(error(with_({ rows: [row] }).replace('"name":"x"', '"__proto__":{"polluted":1}'))).toBe('El archivo está cortado o dañado.');
  expect(({} as { polluted?: number }).polluted).toBeUndefined();
});
