import { expect, test } from 'vitest';
import * as r from './index.ts';

const day = (today: string) => ({ today, time: '08:05' }),
  march = day('2026-03-10'),
  april = day('2026-04-14'),
  may = day('2026-05-05');
function small() {
  const db = new r.Store(),
    s = r.addSchool(db, 'IPEM 1', march)!;
  r.addCourses(db, s, '3B Matemática');
  const c = r.courses(db)[0]!;
  r.addStudents(db, c.group, [
    { last: 'Paz', first: 'Ciro' },
    { last: 'Sosa', first: 'Uma' },
  ]);
  const [ciro, uma] = r.students(db, c) as [r.S, r.S];
  r.addContents(db, c.id, 'Ecuaciones\nFunciones', { kind: 'content' });
  const [eq, fn] = r.contents(db, c.id);
  return { db, c, ciro, uma, eq: eq!, fn: fn! };
}

test('the history of a student with a content is the newest first, whatever the order it was written in', () => {
  const { db, uma, eq } = small();
  r.setReached(db, eq.id, [uma.id], 'part', april);
  r.setReached(db, eq.id, [uma.id], 'todo', march);
  r.setReached(db, eq.id, [uma.id], 'done', may);
  expect(r.progressOf(db, eq.id, uma.id).map(p => p.date)).toEqual([may.today, april.today, march.today]);
  expect(r.reached(db, eq.id, uma.id)!.state).toBe('done');
});
test('priorities of a PPI change neither who is counted nor what is pending: they are only read behind the lock', () => {
  const { db, c, ciro, uma, eq, fn } = small();
  r.setReached(db, fn.id, [ciro.id, uma.id], 'todo', march);
  expect(r.contentCounts(db, c)[1]!.todo).toHaveLength(2);
  expect(r.pendingContents(db, c, uma.id)).toHaveLength(1);
  r.savePlan(db, uma.id, { goals: [], focus: [eq.id], adaptations: '' }, march);
  expect(r.contentCounts(db, c)[1]!.todo.map(s => s.id)).toEqual([ciro.id, uma.id]);
  expect(r.pendingContents(db, c, uma.id)).toHaveLength(1);
});
test('a plan keeps contents that are elsewhere or gone, and shows only the ones that exist', () => {
  const { db, c, uma, eq, fn } = small();
  r.addCourses(db, db.get('course', c.id)!.school, '3B Física');
  const other = r.courses(db).find(x => x.id !== c.id)!;
  r.addContents(db, other.id, 'Cinemática', { kind: 'content' });
  const [far] = r.contents(db, other.id);
  const ids = [far!.id, 'gone', fn.id];
  r.savePlan(db, uma.id, { goals: [{ ...r.newGoal('Resolver sumas'), contents: ids }], focus: ids, adaptations: '' }, march);
  r.deleteContent(db, fn.id);
  r.setReached(db, far!.id, [uma.id], 'part', april);
  const p = r.planOf(db, uma.id)!,
    focus = r.toggled(p.focus, eq.id);
  expect(focus).toEqual([far!.id, 'gone', fn.id, eq.id]);
  expect(r.toggled(focus, eq.id)).toEqual(ids);
  r.savePlan(db, uma.id, { goals: p.goals, focus, adaptations: '' }, april);
  expect(r.planOf(db, uma.id)!.goals[0]!.contents).toEqual(ids);
  expect(r.linkedContents(db, focus, uma.id).map(x => [x.content.name, x.p?.state ?? null])).toEqual([
    ['Cinemática', 'part'],
    ['Ecuaciones', null],
  ]);
  // Outside the lock nothing is shorter for whoever has priorities
  expect(r.contentCounts(db, c).map(n => n.none.length + n.part.length)).toEqual(r.contents(db, c.id).map(() => 2));
});
test('a touch marks today, a second one takes it away, and earlier days stay', () => {
  const { db, uma, eq } = small();
  r.setReached(db, eq.id, [uma.id], 'todo', march);
  r.touchReached(db, eq.id, uma.id, 'todo', april, 'Despejar');
  expect(r.progressOf(db, eq.id, uma.id).map(p => p.date)).toEqual([april.today, march.today]);
  r.touchReached(db, eq.id, uma.id, 'todo', april, 'Signos');
  expect(r.reached(db, eq.id, uma.id)!.text).toBe('Signos');
  r.touchReached(db, eq.id, uma.id, 'todo', april);
  expect(r.progressOf(db, eq.id, uma.id).map(p => p.date)).toEqual([march.today]);
});
test('who is where is said in words', () => {
  const { db, c, ciro, uma, eq, fn } = small();
  expect(r.countWords(r.contentCounts(db, c)[0]!)).toBe('2 sin registrar');
  r.setReached(db, eq.id, [ciro.id], 'done', march);
  r.setReached(db, eq.id, [uma.id], 'todo', march);
  r.setReached(db, fn.id, [ciro.id, uma.id], 'part', march);
  const [a, b] = r.contentCounts(db, c);
  expect(r.countWords(a!)).toBe('1 logró, 1 pendiente');
  expect(r.countWords(b!)).toBe('2 en proceso');
  expect(r.mostPending([a!, b!]).map(n => n.content.name)).toEqual(['Funciones', 'Ecuaciones']);
});
