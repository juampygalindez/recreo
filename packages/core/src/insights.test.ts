import { expect, test } from 'vitest';
import * as r from './index.ts';

// A Thursday: its week starts on Monday the 16th.
const now = { today: '2026-11-19', time: '09:12' };
const on = (today: string) => ({ ...now, today });
function room() {
  const db = new r.Store(),
    school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '5A Literatura');
  const c = r.courses(db)[0]!;
  r.addStudents(db, c.group, [
    { last: 'Pérez', first: 'Juan' },
    { last: 'Gómez', first: 'María' },
    { last: 'Sosa', first: 'Ana' },
  ]);
  const [maria, juan, ana] = r.students(db, c) as [r.S, r.S, r.S];
  return { db, c, maria, juan, ana };
}

test('weeks start on Monday, the oldest first and the current one last', () => {
  const { db, c } = room(),
    L = r.weeks(db, c, now);
  expect(L).toHaveLength(8);
  expect(L[0]).toMatchObject({ from: '2026-09-28', to: '2026-10-04' });
  expect(L[7]).toMatchObject({ from: '2026-11-16', to: '2026-11-22' });
  expect(r.weeks(db, c, on('2026-11-22'), 1)[0]!.from).toBe('2026-11-16');
});

test('each week counts good and the rest apart, and nothing older or without a kind', () => {
  const { db, c, maria, juan } = room();
  r.logEvent(db, [maria.id, juan.id], 'good', on('2026-11-16'));
  r.logEvent(db, [maria.id], 'extra', now);
  r.logEvent(db, [juan.id], 'conduct', on('2026-11-15'));
  r.logEvent(db, [juan.id], 'missing', on('2026-11-09'));
  r.logEvent(db, [juan.id], 'help', on('2026-11-09'));
  r.logEvent(db, [juan.id], 'good', on('2026-09-27'));
  r.addNote(db, maria.id, 'Vino con el libro nuevo', now);
  const [before, current] = r.weeks(db, c, now, 2);
  expect(current).toMatchObject({ good: 3, conduct: 0, missing: 0, help: 0 });
  expect(before).toMatchObject({ good: 0, conduct: 1, missing: 1, help: 1 });
  expect(r.weeks(db, c, now).reduce((n, w) => n + w.good, 0)).toBe(3);
});

test('who was not noted in the last 30 days, in the order of the list', () => {
  const { db, c, maria, juan, ana } = room();
  r.logEvent(db, [maria.id], 'good', on('2026-10-20'));
  r.logEvent(db, [juan.id], 'good', on('2026-10-19'));
  expect(r.notLately(db, c, now).map(s => s.id)).toEqual([juan.id, ana.id]);
  r.addNote(db, ana.id, 'Vino con el libro nuevo', now);
  expect(r.notLately(db, c, now).map(s => s.id)).toEqual([juan.id]);
});

test('students by the level of their average in a term, also those without marks', () => {
  const { db, c, maria, juan } = room(),
    a = r.saveAssessment(db, null, { course: c.id, term: 1, name: 'Prueba 1', date: '2026-11-02' })!;
  r.setMark(db, c.id, a, maria.id, '9');
  r.setMark(db, c.id, a, juan.id, '5');
  expect(r.levelParts(db, c, 1)).toEqual({ n1: 0, n2: 1, n3: 0, n4: 1, none: 1 });
  expect(r.levelParts(db, c, 0)).toEqual({ n1: 0, n2: 0, n3: 0, n4: 0, none: 3 });
});
