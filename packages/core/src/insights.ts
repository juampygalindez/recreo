import { addDays, weekday } from './dates.ts';
import { courseNotes, isGood } from './events.ts';
import type { C, Level, Now, S } from './queries.ts';
import { average, followsPlan, level, notesOf, students } from './queries.ts';
import type { Store } from './store.ts';

/** From Monday to Sunday, what was noted in one course. */
export interface Week {
  from: string;
  to: string;
  good: number;
  conduct: number;
  missing: number;
  help: number;
}
/** The last weeks, the oldest first and the current one last. */
export const weeks = (db: Store, c: C, now: Now, n = 8): Week[] =>
  db.memo(`weeks/${c.id}/${now.today}/${n}`, () => {
    const monday = addDays(now.today, -((weekday(now.today) + 6) % 7)),
      L = Array.from({ length: n }, (_, i): Week => {
        const from = addDays(monday, (i - n + 1) * 7);
        return { from, to: addDays(from, 6), good: 0, conduct: 0, missing: 0, help: 0 };
      });
    for (const { kind, date } of courseNotes(db, c, L[0]!.from)) {
      const w = L.find(w => date <= w.to);
      if (w && kind) w[isGood(kind) ? 'good' : (kind as 'conduct' | 'missing' | 'help')]++;
    }
    return L;
  });
/** Whom nothing was written about in the last days, so that the quiet ones are not forgotten. */
export const notLately = (db: Store, c: C, now: Now, days = 30): S[] => {
  const from = addDays(now.today, -days);
  return students(db, c).filter(s => !notesOf(db, s.id).some(n => n.date >= from));
};
/** How many students have their average of the term in each level. */
export function levelParts(db: Store, c: C, term: number) {
  const n: Record<Level, number> = { n1: 0, n2: 0, n3: 0, n4: 0, none: 0 };
  for (const s of students(db, c)) if (!followsPlan(db, s.id)) n[level(db, c, average(db, c, term, s.id))]++;
  return n;
}
