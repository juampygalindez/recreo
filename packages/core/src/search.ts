import type { C, S } from './queries.ts';
import { casualName, courseName, courses, fullName, students } from './queries.ts';
import type { Store } from './store.ts';
import { norm } from './text.ts';

/** A course, or a student as seen from one of their courses. */
export type Hit = { course: C; student?: S };

const MOST = 20;
const collator = new Intl.Collator('es');
const words = (s: string) =>
  norm(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
/** "3° B" is also typed "3b". */
const index = (db: Store) =>
  db.memo('search', () => ({
    courses: courses(db).map(c => ({ course: c, words: [...words(courseName(c)), words(c.name).join('')] })),
    students: courses(db)
      .flatMap(c => students(db, c).map(s => ({ student: s, course: c, words: words(casualName(s)) })))
      .sort((a, b) => collator.compare(fullName(a.student), fullName(b.student))),
  }));

/** Courses first. A course answers to the start of its words; a name to any part of it, those that start so before the rest. */
export function searchAll(db: Store, query: string): Hit[] {
  const q = words(query);
  if (!q.length) return [];
  const all = index(db),
    starts = (w: string[]) => q.every(x => w.some(y => y.startsWith(x))),
    has = (w: string[]) => q.every(x => w.some(y => y.includes(x))),
    people = all.students.filter(x => has(x.words));
  return [
    ...all.courses.filter(x => starts(x.words)).map(({ course }) => ({ course })),
    ...[...people.filter(x => starts(x.words)), ...people.filter(x => !starts(x.words))].map(({ course, student }) => ({
      course,
      student,
    })),
  ].slice(0, MOST);
}
