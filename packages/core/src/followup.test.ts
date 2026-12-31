import { expect, test, vi } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-19', time: '08:05' },
  later = { today: '2026-11-26', time: '08:05' };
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
  return { db, c, ciro, uma };
}

test('a sign for several students is one change, and being away excludes having worked', () => {
  const { db, c, ciro, uma } = small();
  r.setDaily(db, c.id, now.today, [ciro.id, uma.id], 'yes');
  expect([ciro, uma].map(s => r.dailyOf(db, c.id, now.today, s.id))).toEqual(['yes', 'yes']);
  r.setDaily(db, c.id, now.today, [ciro.id], 'J');
  expect(r.dailyOf(db, c.id, now.today, ciro.id)).toBe('J');
  expect(db.get('work', r.workId(c.id, now.today, ciro.id))).toBeUndefined();
  expect([r.absences(db, ciro), r.justified(db, ciro)]).toEqual([1, 1]);
  r.setDaily(db, c.id, now.today, [ciro.id], 'part');
  expect(r.absences(db, ciro)).toBe(0);
  r.setDaily(db, c.id, now.today, [ciro.id], null);
  expect(r.dailyOf(db, c.id, now.today, ciro.id)).toBeNull();
  while (db.canUndo && db.all('work').length) db.undo();
  expect(db.all('work')).toEqual([]);
});
test('equivalences add up and what went wrong never takes away', () => {
  const { db, c, uma } = small();
  expect(r.saveCategory(db, 'yes', { ...r.CATEGORIES.yes, per: 5, points: 1 })).toBeNull();
  expect(r.saveCategory(db, 'no', { ...r.CATEGORIES.no, per: 1, points: 3 })).toBeNull();
  for (let i = 0; i < 11; i++) r.setDaily(db, c.id, r.addDays(now.today, -i), [uma.id], i < 10 ? 'yes' : 'no');
  expect(r.workTally(db, c.id, uma.id)).toMatchObject({ plus: 10, minus: 1, part: 0, points: 2 });
  expect(r.workTally(db, c.id, uma.id, r.addDays(now.today, -3)).points).toBe(0);
});
test('categories are the teacher’s own, by subject, and hiding one keeps its history', () => {
  const { db, c, uma } = small();
  expect(r.saveCategory(db, null, { name: 'Trajo material', sign: 'plus', mark: 'M', subject: 'Física' })).toBeNull();
  expect(r.categories(db, 'matematica').map(x => x.name)).not.toContain('Trajo material');
  expect(r.categories(db, 'fisica').map(x => x.name)).toContain('Trajo material');
  expect(r.saveCategory(db, null, { name: 'Otra', sign: 'plus', mark: 'A' })).toMatch('ausencias');
  expect(r.saveCategory(db, null, { name: 'Otra', sign: 'plus', mark: '+' })).toMatch('Trabajó');
  r.setDaily(db, c.id, now.today, [uma.id], 'part');
  r.saveCategory(db, 'part', { ...r.CATEGORIES.part, off: true });
  expect(r.categories(db).map(x => x.id)).not.toContain('part');
  expect(r.dailySheet(db, c)).toMatchObject({ dates: [now.today], rows: [{ cells: [''] }, { cells: ['P'] }] });
});
test('a content reached later keeps that it was pending before', () => {
  const { db, c, ciro, uma } = small();
  expect(r.addContents(db, c.id, 'Ecuaciones\nFunciones\n ecuaciones ', { kind: 'content', efi: true })).toBe(2);
  const [eq] = r.contents(db, c.id);
  r.setReached(db, eq!.id, [ciro.id, uma.id], 'todo', now, 'Pasaje de términos');
  r.setReached(db, eq!.id, [uma.id], 'done', later);
  expect(r.progressOf(db, eq!.id, uma.id).map(p => [p.date, p.state])).toEqual([
    [later.today, 'done'],
    [now.today, 'todo'],
  ]);
  expect(r.pendingContents(db, c, uma.id)).toEqual([]);
  expect(r.pendingContents(db, c, ciro.id)[0]!.p.text).toBe('Pasaje de términos');
  expect(r.contentCounts(db, c)[0]).toMatchObject({ done: [{ id: uma.id }], todo: [{ id: ciro.id }], none: [] });
  expect(r.timeline(db, uma).map(e => e.title)).toEqual(['Logrado: Ecuaciones', 'Pendiente: Ecuaciones']);
});
test('whoever follows a PPI is never compared with the course', () => {
  const { db, c, ciro, uma } = small(),
    of = ['Prueba 1', 'Prueba 2'].map(name => r.saveAssessment(db, null, { course: c.id, term: 1, name, date: now.today })!);
  for (const a of of) {
    r.setMark(db, c.id, a, uma.id, '3');
    r.setMark(db, c.id, a, ciro.id, '8');
  }
  const term = r.currentTerm(db, c, now);
  expect(term).toBe(1);
  expect(r.studentState(db, c, uma, now)).toMatchObject({ flag: 'risk', own: false });
  r.addContents(db, c.id, 'Ecuaciones\nFunciones', { kind: 'content' });
  const [eq] = r.contents(db, c.id);
  r.savePlan(db, uma.id, { goals: [r.newGoal('Resolver sumas'), r.newGoal(' ')], focus: [eq!.id], adaptations: 'Más tiempo' }, now);
  expect(r.studentState(db, c, uma, now)).toMatchObject({ flag: 'ok', own: true, level: 'none', trend: null });
  expect(r.stats(db, c, term)).toMatchObject({ passing: 1, below: [], list: [{ s: { id: ciro.id } }] });
  expect(r.watchList(db, now).filter(w => w.student?.id === uma.id)).toEqual([]);
  for (const x of r.contents(db, c.id)) r.setReached(db, x.id, [uma.id, ciro.id], 'todo', now);
  expect(r.pendingContents(db, c, uma.id).map(x => x.content.name)).toEqual(r.pendingContents(db, c, ciro.id).map(x => x.content.name));
  expect(r.document(db, 'pendientes', c, null).rows).toHaveLength(4);
  const [goal] = r.planOf(db, uma.id)!.goals;
  r.setGoalDone(db, uma.id, goal!.id, true, later);
  expect(r.planOf(db, uma.id)!.goals).toEqual([{ ...goal, done: later.today }]);
  r.endPlan(db, uma.id, later);
  expect(r.studentState(db, c, uma, now).flag).toBe('risk');
});
test('a correction made later is kept, and not what was being written', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-11-19T10:00:00'));
    const { db, c, ciro, uma } = small(),
      a = r.saveAssessment(db, null, { course: c.id, term: 1, name: 'TP 2', date: now.today })!;
    r.setMark(db, c.id, a, uma.id, '6');
    r.setMark(db, c.id, a, uma.id, '7');
    expect(r.changes(db)).toEqual([]);
    vi.setSystemTime(new Date('2026-11-20T10:00:00'));
    r.setMark(db, c.id, a, uma.id, '8');
    expect(r.changes(db)).toMatchObject([{ what: 'Nota de TP 2', was: '7', is: '8', student: { id: uma.id } }]);
    db.undo();
    expect(r.changes(db)).toEqual([]);
    r.savePlan(db, ciro.id, { goals: [], focus: [], adaptations: 'Lectura en voz alta' }, now);
    vi.setSystemTime(new Date('2026-11-21T10:00:00'));
    r.savePlan(db, ciro.id, { goals: [], focus: [], adaptations: 'Otra cosa' }, now);
    expect(r.changes(db)).toEqual([]);
    expect(r.changes(db, true)).toMatchObject([{ what: 'PPI', was: '', is: '' }]);
    expect(JSON.stringify(db.all('change'))).not.toContain('Lectura');
    r.setMark(db, c.id, a, uma.id, '');
    expect(r.changes(db)[0]).toMatchObject({ was: '7', is: '' });
    r.deleteStudent(db, uma.id);
    expect(db.all('change').every(x => x.student === ciro.id)).toBe(true);
    r.deleteStudent(db, ciro.id);
    expect(['change', 'plan', 'planNote', 'progress', 'work'].flatMap(t => db.all(t as r.Table))).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
});
test('after an update that adds tables, everything is asked for again once', async () => {
  const asked: number[] = [],
    db = new r.Store(),
    send = async (q: r.SyncRequest) => {
      asked.push(q.cursor);
      return { rows: [], cursor: 9, more: false, now: Date.now() };
    };
  db.setMeta({ cursor: '7' });
  const s = new r.Syncer(db, { send, online: () => true });
  s.start();
  await s.run();
  await s.run();
  s.stop();
  expect(asked[0]).toBe(0);
  expect(asked.at(-1)).toBe(9);
});
