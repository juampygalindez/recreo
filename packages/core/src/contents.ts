import type { Content, Progress, Reached, With } from './model.ts';
import { newId, progressId } from './model.ts';
import { planOf } from './plan.ts';
import type { C, Now, S } from './queries.ts';
import { students } from './queries.ts';
import type { Store } from './store.ts';
import { clean, norm, plural } from './text.ts';

export const REACHED_WORDS: Record<Reached, string> = { done: 'Logrado', part: 'En proceso', todo: 'Pendiente' };
export const contents = (db: Store, course: string): With<Content>[] =>
  db.memo('contents/' + course, () => db.by('content', 'course', course).sort((a, b) => a.n - b.n));
const nextN = (db: Store, course: string) => Math.max(0, ...contents(db, course).map(c => c.n)) + 1;
/** One for each line. The ones that are already there are left alone. Returns how many were added. */
export function addContents(db: Store, course: string, text: string, d: Pick<Content, 'kind' | 'efi'>): number {
  const have = new Set(contents(db, course).map(c => norm(c.name)));
  let n = nextN(db, course);
  return db.tx(w => {
    let added = 0;
    for (const line of text.split('\n')) {
      const name = clean(line, 120);
      if (!name || have.has(norm(name))) continue;
      have.add(norm(name));
      w.put('content', newId(), { course, name, kind: d.kind, ...(d.efi ? { efi: true } : {}), n: n++ });
      added++;
    }
    return added;
  });
}
export function saveContent(db: Store, id: string, d: Pick<Content, 'name' | 'kind' | 'efi'>): boolean {
  const old = db.get('content', id),
    name = clean(d.name, 120);
  if (!old || !name) return false;
  db.tx(w => w.put('content', id, { course: old.course, name, kind: d.kind, ...(d.efi ? { efi: true } : {}), n: old.n }));
  return true;
}
/** With everything that was recorded about it. */
export const deleteContent = (db: Store, id: string) =>
  db.tx(w => {
    for (const p of db.by('progress', 'content', id)) w.del('progress', p.id);
    w.del('content', id);
  });
/** The list of another course, without what its students did. */
export const copyContents = (db: Store, from: string, to: string): number => {
  const have = new Set(contents(db, to).map(c => norm(c.name)));
  let n = nextN(db, to);
  return db.tx(w => {
    const L = contents(db, from).filter(c => !have.has(norm(c.name)));
    for (const { id: _, ...c } of L) w.put('content', newId(), { ...c, course: to, n: n++ });
    return L.length;
  });
};

/** What was recorded about a student and a content, the newest first. */
export const progressOf = (db: Store, content: string, student: string): With<Progress>[] =>
  db
    .by('progress', 'content', content)
    .filter(p => p.student === student)
    .sort((a, b) => b.date.localeCompare(a.date));
/** Where they are now. Null when it was never looked at, which is not the same as pending. */
export const reached = (db: Store, content: string, student: string): With<Progress> | null =>
  db
    .memo('reached/' + content, () => {
      const L = new Map<string, With<Progress>>();
      for (const p of db.by('progress', 'content', content)) if ((L.get(p.student)?.date ?? '') < p.date) L.set(p.student, p);
      return L;
    })
    .get(student) ?? null;
/** The state of today for one or several students, as one change. Earlier dates stay as they were. Null takes today's away. */
export function setReached(db: Store, content: string, who: string[], state: Reached | null, now: Now, text = '') {
  const c = db.get('content', content);
  if (!c) return;
  const t = clean(text, 600);
  db.tx(w => {
    for (const student of who) {
      const id = progressId(content, now.today, student);
      if (state) w.put('progress', id, { content, course: c.course, student, date: now.today, state, ...(t ? { text: t } : {}) });
      else w.del('progress', id);
    }
  });
}
/** One touch on a student: today gets that state, and touching the same one again takes today's away. */
export function touchReached(db: Store, content: string, student: string, state: Reached, now: Now, text = '') {
  const p = reached(db, content, student),
    t = clean(text, 600),
    again = p?.date === now.today && p.state === state && (!t || t === p.text);
  setReached(db, content, [student], again ? null : state, now, t);
}
/** What this student works on: the prioritized contents of their PPI in this course, or all of them. */
export function contentsFor(db: Store, c: C, student: string): With<Content>[] {
  const L = contents(db, c.id),
    focus = planOf(db, student)?.focus,
    mine = focus && L.filter(x => focus.includes(x.id));
  return mine?.length ? mine : L;
}
/** Looked at and not reached yet. */
export const pendingContents = (db: Store, c: C, student: string) =>
  contentsFor(db, c, student).flatMap(content => {
    const p = reached(db, content.id, student);
    return p && p.state !== 'done' ? [{ content, p }] : [];
  });
export interface ContentCount {
  content: With<Content>;
  done: S[];
  part: S[];
  todo: S[];
  /** Nothing recorded yet. */
  none: S[];
}
/** Who is where with each content of the course. Whoever has other priorities in their PPI is left out. */
export const contentCounts = (db: Store, c: C): ContentCount[] =>
  db.memo('contentCounts/' + c.id, () =>
    contents(db, c.id).map(content => {
      const n: ContentCount = { content, done: [], part: [], todo: [], none: [] };
      for (const s of students(db, c))
        if (contentsFor(db, c, s.id).includes(content)) n[reached(db, content.id, s.id)?.state ?? 'none'].push(s);
      return n;
    }),
  );
const COUNT_WORDS = [
  ['done', 'logró', 'lograron'],
  ['part', 'en proceso', 'en proceso'],
  ['todo', 'pendiente', 'pendientes'],
  ['none', 'sin registrar', 'sin registrar'],
] as const;
export const countWords = (n: ContentCount): string =>
  COUNT_WORDS.flatMap(([k, one, many]) => (n[k].length ? [plural(n[k].length, one, many)] : [])).join(', ') || 'Sin estudiantes';
/** Who has not got there yet weighs: pending first, then in process. */
export const mostPending = (L: ContentCount[]) =>
  [...L].sort((a, b) => b.todo.length + b.part.length - a.todo.length - a.part.length || b.todo.length - a.todo.length);
/** The contents a plan refers to that still exist, of any course, with where the student is. */
export const linkedContents = (db: Store, ids: string[], student: string) =>
  ids.flatMap(id => {
    const c = db.get('content', id);
    return c ? [{ content: { ...c, id }, p: reached(db, id, student) }] : [];
  });
