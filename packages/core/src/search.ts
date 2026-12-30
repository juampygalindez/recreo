import type { NoteKind, Reached } from './model.ts';
import { reached } from './contents.ts';
import type { C, S } from './queries.ts';
import { casualName, courseName, courses, fullName, students } from './queries.ts';
import type { Entry, EntryKind } from './records.ts';
import { ENTRY_KINDS, entriesOf, newest } from './records.ts';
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

/** Every condition given has to hold. */
export interface EntryFilter {
  /** Words of the student, the title or the detail. */
  text?: string;
  course?: string;
  from?: string;
  to?: string;
  kind?: EntryKind;
  /** Where the student is today with a content. `open` is not reached yet: in process or pending. */
  state?: Reached | 'open';
  content?: string;
  assessment?: string;
  /** The word of `typeName`. */
  type?: string;
  min?: number;
  max?: number;
  /** `plain` is an observation without a kind. */
  note?: NoteKind | 'plain';
}
export interface Found {
  /** The newest first. */
  entries: Entry[];
  /** Whose they are, each one once, by last name. */
  students: S[];
}
/** The one kind of entry a condition can be true of. */
const kindAsked = (f: EntryFilter): EntryKind | undefined =>
  f.state || f.content ? 'content' : f.assessment || f.type || f.min != null || f.max != null ? 'mark' : f.note ? 'note' : undefined;

/** Searches the history of every student of the courses chosen. Like the history, it holds nothing of a PPI. */
export function findEntries(db: Store, f: EntryFilter): Found {
  return db.memo('find/' + JSON.stringify(f), () => {
    const only = kindAsked(f),
      kinds = ENTRY_KINDS.filter(k => (!f.kind || k === f.kind) && (!only || k === only)),
      chosen = courses(db).filter(c => !f.course || c.id === f.course),
      // Courses of the same group share their students
      everybody = new Map(chosen.flatMap(c => students(db, c)).map(s => [s.id, s])),
      q = words(f.text ?? ''),
      // Titles repeat a lot: each text is folded once
      folded = new Map<string, string>(),
      fold = (t: string) => {
        let out = folded.get(t);
        if (out === undefined) folded.set(t, (out = norm(t)));
        return out;
      },
      type = f.type && norm(f.type),
      entries: Entry[] = [],
      found: S[] = [];
    for (const s of everybody.values()) {
      const name = q.length ? fold(casualName(s)) : '',
        left = q.filter(w => !name.includes(w)),
        before = entries.length;
      for (const kind of kinds)
        for (const e of entriesOf(db, s, kind, f.from, f.to)) {
          if (f.course && e.course && e.course.id !== f.course) continue;
          if (f.content && e.of !== f.content) continue;
          if (f.assessment && e.of !== f.assessment) continue;
          if (type && fold(e.detail) !== type) continue;
          if ((f.min != null || f.max != null) && (e.n == null || e.n < (f.min ?? -Infinity) || e.n > (f.max ?? Infinity))) continue;
          if (f.note && (e.note ?? 'plain') !== f.note) continue;
          if (f.state) {
            const now = reached(db, e.of!, s.id);
            if (now?.id !== e.id || (f.state === 'open' ? now.state === 'done' : now.state !== f.state)) continue;
          }
          if (
            left.length &&
            !left.every(w => fold(e.title).includes(w) || fold(e.detail).includes(w) || fold(e.headline ?? '').includes(w))
          )
            continue;
          entries.push(e);
        }
      if (entries.length > before) found.push(s);
    }
    return { entries: entries.sort(newest), students: found.sort((a, b) => collator.compare(fullName(a), fullName(b))) };
  });
}
