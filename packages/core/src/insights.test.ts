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

// The second term of the room starts on the 3rd of August.
const TERM = ['2026-08-03', '2026-12-01'] as const;

test('a period is a term of the school or the whole year', () => {
  const { db, c } = room();
  expect(r.periodOf(db, c, 1)).toEqual({ name: '2° cuatrimestre 2026', from: TERM[0], to: TERM[1], terms: [1] });
  expect(r.periodOf(db, c, null)).toEqual({ name: 'Todo el año 2026', from: '2026-01-01', to: '2026-12-31', terms: [0, 1] });
});

test('attendance is measured over the rolls taken, by student and class', () => {
  const { db, c, maria, juan } = room();
  r.cycleAttendance(db, c.id, '2026-11-12', maria.id);
  r.saveRoll(db, c.id, '2026-11-12');
  r.setDaily(db, c.id, '2026-11-19', [juan.id], 'J');
  r.saveRoll(db, c.id, '2026-11-19');
  const p = r.presence(db, c, ...TERM);
  expect(p).toMatchObject({ recorded: 6, present: 4, percent: 66, away: 2, justified: 1, late: 0, tracked: true });
  expect(p.rows.map(x => x.marks)).toEqual([
    ['A', ''],
    ['', 'J'],
    ['', ''],
  ]);
  expect(r.presence(db, c, '2026-08-03', '2026-11-15').recorded).toBe(3);
});

test('without a roll, a day of the daily record counts only who has something recorded', () => {
  const { db, c, maria, juan } = room();
  r.setDaily(db, c.id, '2026-11-18', [maria.id], 'yes');
  r.setDaily(db, c.id, '2026-11-18', [juan.id], 'A');
  const p = r.presence(db, c, ...TERM);
  expect(p).toMatchObject({ recorded: 2, present: 1, percent: 50, tracked: true });
  expect(p.rows.map(x => x.marks[0])).toEqual(['', 'A', 's/d']);
});

test('nothing recorded has no percentage', () => {
  const { db, c } = room();
  expect(r.presence(db, c, ...TERM)).toMatchObject({ recorded: 0, percent: null, tracked: false });
});

test('a TP counts as handed in with a mark, and only once it is being corrected', () => {
  const { db, c, maria, juan, ana } = room(),
    add = (name: string, date: string) => r.saveAssessment(db, null, { course: c.id, term: 1, name, date })!,
    one = add('TP Uno', '2026-11-02');
  add('TP Sin corregir', '2026-11-03');
  add('Prueba', '2026-11-04');
  const later = add('TP Futuro', '2026-12-01');
  r.setMark(db, c.id, one, maria.id, '8');
  r.setMark(db, c.id, one, juan.id, 'Aus');
  r.setMark(db, c.id, later, ana.id, '8');
  r.logEvent(db, [juan.id], 'missing', on('2026-11-09'));
  const h = r.handIns(db, c, 1, now);
  expect(h.list.map(x => [x.e.name, x.delivered, x.total])).toEqual([['TP Uno', 1, 3]]);
  expect(h).toMatchObject({ delivered: 1, total: 3, notes: 1 });
});

test('contents with most pending come first, without who is not compared', () => {
  const { db, c, maria, juan, ana } = room();
  r.addContents(db, c.id, 'Uno\nDos\nTres', { kind: 'content' });
  const [uno, dos] = r.contents(db, c.id);
  r.setReached(db, uno!.id, [maria.id], 'todo', now);
  r.setReached(db, dos!.id, [maria.id, juan.id], 'todo', now);
  r.setReached(db, dos!.id, [ana.id], 'part', now);
  expect(r.hardContents(db, c).map(x => [x.content.name, x.todo, x.part, x.done])).toEqual([
    ['Dos', 2, 1, 0],
    ['Uno', 1, 0, 0],
  ]);
  r.savePlan(db, ana.id, { goals: [], focus: [], adaptations: 'x' }, now);
  expect(r.hardContents(db, c)[0]).toMatchObject({ todo: 2, part: 0 });
});
