import { describe, expect, test } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-20', time: '08:05' };
const on = (today: string) => ({ today, time: '08:05' });
function room() {
  const db = new r.Store(),
    school = r.addSchool(db, 'IPEM 1', now)!;
  r.addCourses(db, school, '3B Matemática, 3B Lengua');
  const [math, lang] = r.courses(db) as [r.C, r.C];
  r.addStudents(db, math.group, [{ last: 'Sosa', first: 'Uma' }]);
  const uma = r.students(db, math)[0]!;
  const work = (c: r.C, date: string, v = 'yes') => r.setDaily(db, c.id, date, [uma.id], v);
  const said = () => r.story(r.timeline(db, uma)).map(e => e.headline ?? e.title);
  return { db, math, lang, uma, work, said };
}

describe('history', () => {
  test('classes in a row that only say the same sign are one line', () => {
    const { math, work, said } = room();
    for (const d of ['03', '05', '10', '12', '17', '20']) work(math, `2026-11-${d}`);
    expect(said()).toEqual(['Trabajó en 6 clases, del 3 al 20 nov']);
  });
  test('a run that crosses a month says both, and one class stays as it is', () => {
    const { math, work, said } = room();
    work(math, '2026-10-28');
    work(math, '2026-11-03');
    work(math, '2026-11-05', 'no');
    expect(said()).toEqual(['No trabajó', 'Trabajó en 2 clases, del 28 oct al 3 nov']);
  });
  test('whatever else happened in between ends the run', () => {
    const { db, math, uma, work, said } = room();
    work(math, '2026-11-03');
    work(math, '2026-11-05');
    r.addNote(db, uma.id, 'Ayudó a un compañero', on('2026-11-05'));
    work(math, '2026-11-10');
    r.setDaily(db, math.id, '2026-11-12', [uma.id], 'A');
    work(math, '2026-11-17');
    expect(said()).toEqual(['Trabajó', 'Ausente', 'Trabajó', expect.any(String), expect.any(String), 'Trabajó']);
  });
  test('the classes of another course do not end it', () => {
    const { math, lang, work, said } = room();
    work(math, '2026-11-03');
    work(lang, '2026-11-04', 'part');
    work(math, '2026-11-05');
    work(lang, '2026-11-06', 'part');
    expect(said()).toEqual(['Trabajó a medias en 2 clases, del 4 al 6 nov', 'Trabajó en 2 clases, del 3 al 5 nov']);
  });
  test('a content reached after being pending says since when', () => {
    const { db, math, uma, said } = room();
    r.addContents(db, math.id, 'Ecuaciones\nFunciones', { kind: 'content' });
    const [eq, fn] = r.contents(db, math.id);
    r.setReached(db, eq!.id, [uma.id], 'todo', on('2026-03-12'));
    r.setReached(db, eq!.id, [uma.id], 'part', on('2026-04-02'));
    r.setReached(db, eq!.id, [uma.id], 'done', on('2026-04-20'));
    r.setReached(db, eq!.id, [uma.id], 'done', on('2026-05-04'));
    r.setReached(db, fn!.id, [uma.id], 'done', on('2026-05-05'));
    expect(said()).toEqual([
      'Logrado: Funciones',
      'Logrado: Ecuaciones',
      'Logró Ecuaciones, que estaba pendiente desde el 12 mar',
      'En proceso: Ecuaciones',
      'Pendiente: Ecuaciones',
    ]);
  });
  test('nothing of a PPI is in it', () => {
    const { db, uma } = room();
    r.savePlan(db, uma.id, { goals: [r.newGoal('Objetivo reservado')], focus: [], adaptations: 'Adecuación reservada' }, now);
    r.addPlanNote(db, uma.id, 'difficulty', 'Avance reservado', now);
    expect(r.timeline(db, uma)).toEqual([]);
  });
});
