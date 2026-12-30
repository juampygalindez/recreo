import { describe, expect, test } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-19', time: '08:05' };

/** Two schools: two courses in the first one, one in the second. */
function room() {
  const db = new r.Store(),
    a = r.addSchool(db, 'EES 1', now)!,
    b = r.addSchool(db, 'Instituto San Telmo', now)!;
  r.addCourses(db, a, '3B Lengua, 5A Literatura');
  r.addCourses(db, b, '2A Historia');
  const [c3, c5, c2] = r.courses(db) as [r.C, r.C, r.C];
  r.addStudents(db, c3.group, [
    { last: 'Benítez', first: 'Sofía' },
    { last: 'Acosta', first: 'Bruno' },
  ]);
  r.addStudents(db, c2.group, [{ last: 'Gómez Núñez', first: 'Ana Sofía' }]);
  const found = (q: string) => r.searchAll(db, q).map(h => (h.student ? r.casualName(h.student) : r.courseName(h.course)));
  return { db, c2, c3, c5, found };
}

describe('search', () => {
  test('nothing typed, nothing found', () => {
    const { found } = room();
    expect(found('')).toEqual([]);
    expect(found('  ,. ')).toEqual([]);
  });
  test('accents and case do not matter, in any school', () => {
    const { found } = room();
    expect(found('BENITEZ')).toEqual(['Sofía Benítez']);
    expect(found('nunez')).toEqual(['Ana Sofía Gómez Núñez']);
  });
  test('any part of the first or the last name, in any order', () => {
    const { found } = room();
    expect(found('beni sof')).toEqual(['Sofía Benítez']);
    expect(found('sofia benitez')).toEqual(['Sofía Benítez']);
    expect(found('ítez')).toEqual(['Sofía Benítez']);
    expect(found('sofia zzz')).toEqual([]);
  });
  test('names that start with what was typed come first, then by last name', () => {
    const { found } = room();
    expect(found('so')).toEqual(['Sofía Benítez', 'Ana Sofía Gómez Núñez']);
    expect(found('os')).toEqual(['Bruno Acosta']);
  });
  test('a result carries the course to open', () => {
    const { db, c2 } = room();
    expect(r.searchAll(db, 'ana')[0]!.course.id).toBe(c2.id);
  });
  test('courses are found by year, division and subject', () => {
    const { found } = room();
    expect(found('literatura')).toEqual(['5° año A Literatura']);
    expect(found('3b')).toEqual(['3° año B Lengua']);
    expect(found('2° a')).toEqual(['2° año A Historia']);
  });
  test('who left is not found', () => {
    const { db, c3, found } = room();
    const id = r.students(db, c3).find(s => s.first === 'Bruno')!.id;
    db.tx(w => w.patch('student', id, { left: '2026-11-01' }));
    expect(found('bruno')).toEqual([]);
  });
  test('never more than 20', () => {
    const { db, c5, found } = room();
    r.addStudents(
      db,
      c5.group,
      Array.from({ length: 30 }, (_, i) => ({ last: `Perez${String.fromCharCode(65 + (i % 26))}${i}`, first: 'Lu' })),
    );
    expect(found('perez')).toHaveLength(20);
  });
});

/** One course with a little of everything, and another one that must not get in the way. */
function year() {
  const db = new r.Store(),
    school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '3B Matemática, 5A Física');
  const [c, other] = r.courses(db) as [r.C, r.C];
  r.addStudents(db, c.group, [
    { last: 'Paz', first: 'Ciro' },
    { last: 'Sosa', first: 'Uma' },
    { last: 'Vera', first: 'Lola' },
  ]);
  r.addStudents(db, other.group, [{ last: 'Luna', first: 'Dante' }]);
  const [ciro, uma, lola] = r.students(db, c) as [r.S, r.S, r.S],
    dante = r.students(db, other)[0]!,
    on = (today: string) => ({ today, time: '08:05' });
  r.addContents(db, c.id, 'Ecuaciones\nFunciones', { kind: 'content' });
  const [eq, fn] = r.contents(db, c.id);
  r.setReached(db, eq!.id, [ciro.id, uma.id], 'todo', on('2026-03-12'));
  r.setReached(db, eq!.id, [lola.id], 'part', on('2026-03-12'), 'Despejar');
  r.setReached(db, eq!.id, [uma.id], 'done', on('2026-04-10'));
  r.setReached(db, fn!.id, [uma.id], 'todo', on('2026-04-10'));
  const tp = r.saveAssessment(db, null, { course: c.id, term: 1, name: 'TP 2', date: '2026-10-05' })!,
    oral = r.saveAssessment(db, null, { course: c.id, term: 1, name: 'Unidad 3', type: 'Oral', date: '2026-10-20' })!;
  r.setMark(db, c.id, tp, ciro.id, 'Aus');
  r.setMark(db, c.id, tp, uma.id, '8');
  r.setMark(db, c.id, tp, lola.id, '15');
  r.setMark(db, c.id, oral, ciro.id, '4');
  r.addNote(db, ciro.id, 'Explicó en el pizarrón', on('2026-09-02'));
  r.logEvent(db, [uma.id], 'conduct', on('2026-10-15'));
  r.addNote(db, dante.id, 'Trajo el informe', on('2026-10-16'));
  r.setDaily(db, c.id, '2026-11-03', [uma.id], 'A');
  r.setDaily(db, c.id, '2026-11-03', [ciro.id], 'yes');
  const find = (f: r.EntryFilter) => {
    const { entries, students } = r.findEntries(db, f);
    return { titles: entries.map(e => e.title), who: students.map(s => s.first), entries };
  };
  return { db, c, other, ciro, uma, lola, dante, eq: eq!, fn: fn!, tp, oral, find };
}

describe('search of what was recorded', () => {
  test('Todos los estudiantes que tienen pendiente un contenido', () => {
    const { eq, find } = year();
    // Not reached yet is where they are today: who reached it later is left out
    expect(find({ content: eq.id, state: 'open' }).who).toEqual(['Ciro', 'Lola']);
    expect(find({ content: eq.id, state: 'todo' }).who).toEqual(['Ciro']);
    expect(find({ content: eq.id, state: 'part' }).who).toEqual(['Lola']);
    expect(find({ content: eq.id, state: 'done' }).who).toEqual(['Uma']);
    expect(find({ content: eq.id }).titles).toHaveLength(4);
  });
  test('las notas de una evaluación', () => {
    const { tp, find } = year();
    expect(find({ assessment: tp }).titles.sort()).toEqual(['TP 2: 15', 'TP 2: 8', 'TP 2: AUS']);
    // An absent mark and one out of the scale are not inside any range
    expect(find({ assessment: tp, min: 1, max: 10 }).titles).toEqual(['TP 2: 8']);
    expect(find({ min: 1, max: 6 }).titles).toEqual(['Unidad 3: 4']);
    expect(find({ type: 'oral' }).titles).toEqual(['Unidad 3: 4']);
    expect(find({ type: 'TP' }).titles).toHaveLength(3);
  });
  test('observaciones durante un período', () => {
    const { find } = year();
    const month = find({ kind: 'note', from: '2026-10-01', to: '2026-10-31' });
    expect(month.entries.map(e => e.date)).toEqual(['2026-10-16', '2026-10-15']);
    expect(month.who).toEqual(['Dante', 'Uma']);
    expect(find({ kind: 'note', note: 'conduct' }).who).toEqual(['Uma']);
    expect(find({ kind: 'note', note: 'plain' }).who).toEqual(['Dante', 'Ciro']);
  });
  test('a course, a kind and words without accents', () => {
    const { c, other, find } = year();
    expect(find({ course: other.id }).who).toEqual(['Dante']);
    expect(find({ course: c.id, kind: 'note' }).who).toEqual(['Ciro', 'Uma']);
    expect(find({ kind: 'attendance' }).titles).toEqual(['Ausente']);
    expect(find({ kind: 'work' }).titles).toEqual(['Trabajó']);
    expect(find({ text: 'PIZARRON' }).titles).toEqual(['Observación']);
    expect(find({ text: 'uma ecuaciones' }).titles).toEqual(['Logrado: Ecuaciones', 'Pendiente: Ecuaciones']);
    expect(find({ text: 'estaba pendiente' }).who).toEqual(['Uma']);
    expect(find({ text: 'zzz' }).who).toEqual([]);
  });
  test('who left is not there, and nothing of a PPI is', () => {
    const { db, uma, find } = year();
    r.savePlan(db, uma.id, { goals: [r.newGoal('Objetivo reservado')], focus: [], adaptations: 'Adecuación reservada' }, now);
    r.addPlanNote(db, uma.id, 'note', 'Avance reservado', now);
    expect(find({ text: 'reservado' }).entries).toEqual([]);
    expect(find({ text: 'reservada' }).entries).toEqual([]);
    expect(JSON.stringify(find({}).entries)).not.toMatch(/reservad/i);
    db.tx(w => w.patch('student', uma.id, { left: '2026-11-01' }));
    expect(find({}).who).not.toContain('Uma');
  });
});
