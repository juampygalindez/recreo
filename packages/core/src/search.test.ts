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
