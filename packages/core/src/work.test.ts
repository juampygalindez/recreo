import { expect, test } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-19', time: '08:05' };
function small() {
  const db = new r.Store(),
    s = r.addSchool(db, 'IPEM 1', now)!;
  r.addCourses(db, s, '3B Matemática');
  const c = r.courses(db)[0]!;
  r.addStudents(db, c.group, [
    { last: 'Paz', first: 'Ciro' },
    { last: 'Ríos', first: 'Ana' },
    { last: 'Sosa', first: 'Uma' },
  ]);
  const [ciro, ana, uma] = r.students(db, c) as [r.S, r.S, r.S];
  return { db, c, ciro, ana, uma };
}

test('hidden signs are still listed, by subject, to show them again', () => {
  const { db } = small();
  r.saveCategory(db, 'part', { ...r.CATEGORIES.part, off: true });
  r.saveCategory(db, null, { name: 'Trajo material', sign: 'plus', mark: 'M', subject: 'Física' });
  expect(r.allCategories(db, 'Matemática').map(x => x.id)).toEqual(['yes', 'part', 'no']);
  expect(r.allCategories(db, 'Matemática')[1]!.off).toBe(true);
});
test('an equivalence never takes points away', () => {
  const { db } = small();
  expect(r.saveCategory(db, 'yes', { ...r.CATEGORIES.yes, per: 5, points: -1 })).toBeNull();
  expect(r.category(db, 'yes')!.points).toBeUndefined();
});
test('more points than the server takes are not saved', () => {
  const { db } = small();
  expect(r.saveCategory(db, null, { name: 'Extra', sign: 'plus', mark: 'E', per: 5, points: 150 })).toContain('100');
  expect(db.all('category')).toEqual([]);
});
test('whoever has neither a sign nor an absence is still to be recorded', () => {
  const { db, c, ciro, ana, uma } = small();
  r.setDaily(db, c.id, now.today, [ciro.id], 'yes');
  r.setDaily(db, c.id, now.today, [ana.id], 'J');
  r.setAttendance(db, c.id, now.today, uma.id, 'T');
  expect(r.unsigned(db, c, now.today).map(s => s.id)).toEqual([uma.id]);
});
test('the counts of a day go in the order of the signs, the absences last', () => {
  const { db, c, ciro, ana, uma } = small();
  r.setDaily(db, c.id, now.today, [ciro.id], 'A');
  r.setDaily(db, c.id, now.today, [ana.id], 'no');
  r.setDaily(db, c.id, now.today, [uma.id], 'yes');
  expect(r.dayCounts(db, c, now.today)).toEqual([
    { mark: '+', n: 1 },
    { mark: '-', n: 1 },
    { mark: 'A', n: 1 },
  ]);
});
test('one mark for several students is one change', () => {
  const { db, c, ciro, ana, uma } = small(),
    of = r.saveAssessment(db, null, { course: c.id, term: 1, name: 'Prueba 1', date: now.today })!;
  r.setMark(db, c.id, of, uma.id, '4');
  r.setMarks(db, c.id, of, [ciro.id, uma.id], ' 7.5 ');
  expect([ciro, ana, uma].map(s => r.rawMark(db, of, s.id))).toEqual(['7,5', '', '7,5']);
  db.undo();
  expect([ciro, uma].map(s => r.rawMark(db, of, s.id))).toEqual(['', '4']);
});
test('a past day is read in the class somebody was away from', () => {
  const { db, c, ciro, ana } = small(),
    past = '2026-11-18';
  expect(r.turnOf(db, c.id, past, now)).toBe(0);
  r.setDaily(db, c.id, past, [ciro.id], 'J', 1);
  r.setAttendance(db, c.id, past, ana.id, 'T', 2);
  const turn = r.turnOf(db, c.id, past, now);
  expect(turn).toBe(1);
  expect(r.unsigned(db, c, past, turn).map(s => s.id)).not.toContain(ciro.id);
});
