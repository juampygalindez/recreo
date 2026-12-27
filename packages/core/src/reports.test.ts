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
