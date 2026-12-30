import { expect, test } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-19', time: '08:05' };

/** One course with one student who was absent once; `roll` says whether attendance is taken. */
function room(roll: boolean) {
  const db = new r.Store(),
    school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '3B Lengua');
  const c = () => r.courses(db)[0]!;
  r.addStudents(db, c().group, [{ last: 'Acosta', first: 'Sol' }]);
  const s = () => r.students(db, c())[0]!;
  r.cycleAttendance(db, c().id, '2026-11-12', s().id);
  r.saveRoll(db, c().id, '2026-11-12');
  r.setRoll(db, c().id, roll);
  const list = () => r.document(db, 'listado', c(), 1),
    detail = () => r.docsFor(db, c()).find(d => d.kind === 'listado')!.detail,
    report = () => r.draftStudent(db, c(), s(), now);
  return { list, detail, report };
}

test('with attendance on, the reports count absences', () => {
  const { list, detail, report } = room(true);
  expect(list().head).toEqual(['N°', 'Estudiante', 'Faltas', 'Materias pendientes']);
  expect(list().rows).toEqual([[1, 'Acosta, Sol', 1, '']]);
  expect(detail()).toBe('Nombres, faltas y materias pendientes');
  expect(report()).toContain('Asistencia: registra 1 inasistencia.');
});

test('with attendance off, the reports say nothing about absences', () => {
  const { list, detail, report } = room(false);
  expect(list().head).toEqual(['N°', 'Estudiante', 'Materias pendientes']);
  expect(list().rows).toEqual([[1, 'Acosta, Sol', '']]);
  expect(detail()).toBe('Nombres y materias pendientes');
  expect(report()).not.toMatch(/Asistencia|inasistencia|falta/i);
});

const JUDGING = [
  'objetivos previstos',
  'alcanza los',
  'aún no alcanza',
  'acompañamiento',
  'acompañar',
  'reforzar',
  'próximo paso',
  'propuesta de trabajo',
  'proponerle',
  'desafío',
  'autonomía',
  'mejor desempeño',
  'bajo rendimiento',
  'mayor dificultad',
  'en riesgo',
  'preocupa',
  'sostener lo logrado',
  'recuperación',
];

test('no draft or document judges anybody, over the whole example', () => {
  const db = r.demoStore(now),
    out: string[] = [];
  for (const c of r.courses(db))
    for (const term of [0, 1, null]) {
      out.push(r.draftCourse(db, c, now, term), JSON.stringify(r.document(db, 'rendimiento', c, term)));
      for (const s of r.students(db, c)) out.push(r.draftStudent(db, c, s, now, term));
    }
  const all = out.join('\n').toLowerCase();
  expect(JUDGING.filter(w => all.includes(w))).toEqual([]);
  expect(all).not.toMatch(/undefined|nan\b|null|ppi|proyecto pedagógico/);
});

/** One course with two students and a little of everything. */
function full() {
  const db = new r.Store(),
    school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '3B Lengua');
  const c = r.courses(db)[0]!;
  r.addStudents(db, c.group, [
    { last: 'Acosta', first: 'Sol' },
    { last: 'Baez', first: 'Tomás' },
  ]);
  const [sol, tom] = r.students(db, c) as [r.S, r.S];
  const test = (term: number, name: string, date: string) => r.saveAssessment(db, null, { course: c.id, term, name, date })!;
  r.setMark(db, c.id, test(1, 'Crónica', '2026-09-10'), sol.id, '9');
  r.setMark(db, c.id, test(1, 'Oral', '2026-11-12'), sol.id, '5');
  r.setMark(db, c.id, r.closeKey(c.id, 0), sol.id, '8');
  r.setDaily(db, c.id, '2026-11-12', [sol.id], 'yes');
  r.setDaily(db, c.id, '2026-11-12', [tom.id], 'J');
  r.addContents(db, c.id, 'Ecuaciones\nFunciones', { kind: 'content' });
  const [eq, fn] = r.contents(db, c.id);
  r.setReached(db, eq!.id, [sol.id], 'todo', { ...now, today: '2026-10-01' }, 'Pasaje de términos');
  r.setReached(db, eq!.id, [sol.id], 'part', { ...now, today: '2026-11-01' }, 'Signos');
  r.setReached(db, fn!.id, [sol.id], 'done', now);
  r.addNote(db, sol.id, 'Trajo el libro nuevo', now);
  r.logEvent(db, [sol.id], 'good', now);
  return { db, c, sol, tom };
}

test('the student draft gathers what is recorded, with numbers and dates, and ends for the teacher', () => {
  const { db, c, sol } = full(),
    text = r.draftStudent(db, c, sol, now);
  for (const line of [
    'Crónica (10 sep): 9',
    'Oral (12 nov): 5',
    'Promedio: 7.',
    'El 1er cuatrimestre cerró con 8.',
    'Primera nota del período: 9',
    'Última: 5',
    'Trabajó (+): 1',
    'Participó: 1',
    '19 nov: Trajo el libro nuevo',
    'Funciones (19 nov)',
    'Ecuaciones: en proceso desde 1 oct. Falta trabajar: Signos',
  ])
    expect(text).toContain(line);
  expect(text.endsWith('Apreciación del docente:\n')).toBe(true);
});

test('a part with nothing recorded is left out', () => {
  const { db, c, tom } = full(),
    text = r.draftStudent(db, c, tom, now);
  expect(text).toContain('Asistencia: registra 1 inasistencia, 1 justificada.');
  expect(text).not.toMatch(/Notas|Contenidos|Observaciones|Registro diario|Evolución/);
  expect(r.draftStudent(db, c, tom, now, 0)).toContain('Todavía no hay nada registrado en este período.');
});

test('the course draft states how many reach the pass mark as a fact', () => {
  const { db, c } = full(),
    text = r.draftCourse(db, c, now);
  expect(text).toContain('1 de 1 estudiante con notas tiene promedio de 7 o más.');
  expect(text).toContain('Ecuaciones: logrado 0, en proceso 1, pendiente 0');
  expect(text.endsWith('Apreciación del docente:\n')).toBe(true);
});

test('the attendance sheet has the dates, their letters and totals', () => {
  const { db, c } = full(),
    d = r.document(db, 'asistencia', c, 1);
  expect(d.head).toEqual(['N°', 'Estudiante', '12 nov', 'Ausencias', 'Justificadas', 'Tarde']);
  expect(d.rows).toEqual([
    [1, 'Acosta, Sol', '', 0, 0, 0],
    [2, 'Baez, Tomás', 'J', 1, 1, 0],
  ]);
  expect(d.landscape).toBe(true);
});

test('a long term is split by month, repeating the names', () => {
  const { db, c, sol } = full();
  for (let i = 0; i < 30; i++) r.setDaily(db, c.id, r.addDays('2026-09-01', i * 2), [sol.id], 'yes');
  const d = r.document(db, 'diario', c, 1),
    parts = d.parts!;
  expect(parts.map(p => p.title)).toEqual(['septiembre de 2026', 'octubre de 2026', 'noviembre de 2026', 'Totales']);
  for (const p of parts) expect(p.head.slice(0, 2)).toEqual(['N°', 'Estudiante']);
  for (const p of parts) expect(p.head.length).toBeLessThanOrEqual(2 + r.DATES_PER_PAGE);
  expect(parts.at(-1)!.head).toEqual(['N°', 'Estudiante', '+', 'P', '-', 'Puntos']);
  expect(parts.at(-1)!.rows[0]).toEqual([1, 'Acosta, Sol', 31, 0, 0, 0]);
});

test('pending contents say since when and what still needs work', () => {
  const { db, c } = full(),
    d = r.document(db, 'pendientes', c, null);
  expect(d.head).toEqual(['Estudiante', 'Contenido', 'Estado', 'Desde', 'Qué falta trabajar']);
  expect(d.rows).toEqual([['Acosta, Sol', 'Ecuaciones', 'En proceso', '1 oct', 'Signos']]);
});

test('the record of one student is rows of date, type and detail, the oldest first', () => {
  const { db, c, sol } = full(),
    d = r.document(db, 'individual', c, 1, sol.id);
  expect(d.head).toEqual(['Fecha', 'Tipo', 'Detalle']);
  expect(d.subtitle).toContain('Acosta, Sol');
  expect(d.rows[0]).toEqual(['10 sep', 'Nota', 'Crónica: 9']);
  expect(d.rows).toContainEqual(['12 nov', 'Trabajo en clase', 'Trabajó']);
  expect(d.rows).toContainEqual(['1 nov', 'Contenido', 'En proceso: Ecuaciones. Signos']);
  expect(d.rows.map(x => x[0])).not.toContain('sin fecha');
});

test('the performance report names nobody', () => {
  const { db, c, sol } = full();
  r.setMark(db, c.id, r.assessments(db, c.id, 1)[0]!.id, sol.id, '2');
  expect(JSON.stringify(r.document(db, 'rendimiento', c, 1))).not.toContain('Acosta');
});
