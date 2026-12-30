import { contentCounts } from './contents.ts';
import { addDays, weekday } from './dates.ts';
import { courseNotes, isGood } from './events.ts';
import type { A, C, Level, Now, S } from './queries.ts';
import {
  assessments,
  attendance,
  average,
  corrected,
  due,
  followsPlan,
  kindOf,
  level,
  notesOf,
  readMark,
  schoolOf,
  students,
  usesRoll,
} from './queries.ts';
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

export interface Period {
  name: string;
  from: string;
  to: string;
  /** The terms it covers. */
  terms: number[];
}
/** A term of the school or, with null, its whole calendar year, also what was recorded between terms. */
export function periodOf(db: Store, c: C, term: number | null): Period {
  const { terms } = schoolOf(db, c),
    t = terms[term ?? 0]!,
    year = t.from.slice(0, 4);
  return term == null
    ? { name: `Todo el año ${year}`, from: `${year}-01-01`, to: `${year}-12-31`, terms: terms.map((_, i) => i) }
    : { name: `${t.name} ${year}`, from: t.from, to: t.to, terms: [term] };
}

/** One class that left something written: a roll taken, or only a day of the daily record. */
export interface Session {
  date: string;
  turn: number;
  roll: boolean;
}
export interface Attended {
  /** Classes this student was recorded in, and how many of them they were there. */
  recorded: number;
  present: number;
  /** In days, the justified ones among them. */
  away: number;
  justified: number;
  late: number;
}
export interface Presence extends Attended {
  /** Whether this course keeps attendance at all, by rolls or in the daily record. */
  tracked: boolean;
  sessions: Session[];
  /** "A", "J", "T", "" for there, "s/d" for a day without roll and nothing about them. */
  rows: (Attended & { s: S; marks: string[] })[];
  percent: number | null;
}
export const presence = (db: Store, c: C, from: string, to: string): Presence =>
  db.memo(`presence/${c.id}/${from}/${to}`, () => {
    const inside = (x: { date: string }) => x.date >= from && x.date <= to,
      rolls = db.by('roll', 'course', c.id).filter(inside),
      work = db.by('work', 'course', c.id).filter(inside),
      worked = new Set(work.map(w => `${w.date}/${w.student}`)),
      found = new Map<string, Session>(),
      add = (date: string, turn: number, roll: boolean) => {
        const k = `${date}/${turn}`;
        if (!found.has(k)) found.set(k, { date, turn, roll });
      };
    for (const x of rolls) add(x.date, x.turn ?? 0, true);
    for (const x of db.by('attendance', 'course', c.id).filter(inside)) add(x.date, x.turn ?? 0, false);
    const days = new Set([...found.values()].map(x => x.date));
    for (const x of work) if (!days.has(x.date)) add(x.date, 0, false);
    const sessions = [...found.values()].sort((a, b) => a.date.localeCompare(b.date) || a.turn - b.turn);
    const rows = students(db, c).map(s => {
      const away = new Set<string>(),
        excused = new Set<string>();
      let recorded = 0,
        present = 0,
        late = 0;
      const marks = sessions.map(k => {
        const v = attendance(db, c.id, k.date, s.id, k.turn);
        if (!v && !k.roll && (k.turn || !worked.has(`${k.date}/${s.id}`))) return 's/d';
        recorded++;
        if (v === 'A' || v === 'J') {
          away.add(k.date);
          if (v === 'J') excused.add(k.date);
        } else present++;
        if (v === 'T') late++;
        return v ?? '';
      });
      return { s, marks, recorded, present, away: away.size, justified: excused.size, late };
    });
    const sum = (k: keyof Attended) => rows.reduce((n, x) => n + x[k], 0),
      recorded = sum('recorded'),
      present = sum('present');
    return {
      tracked: usesRoll(db, c) || work.length > 0,
      sessions,
      rows,
      recorded,
      present,
      away: sum('away'),
      justified: sum('justified'),
      late: sum('late'),
      // Rounded down: one absence is never shown as 100%
      percent: recorded ? Math.floor((present / recorded) * 100) : null,
    };
  });

export interface HandIns {
  list: { e: A; delivered: number; total: number }[];
  delivered: number;
  total: number;
  /** "No entregó" noted in the period. They are not tied to a TP, so they are counted apart. */
  notes: number;
}
/** TPs already being corrected: whoever has a mark handed it in. */
export function handIns(db: Store, c: C, term: number | null, now: Now): HandIns {
  const P = periodOf(db, c, term),
    st = students(db, c),
    list = P.terms
      .flatMap(t => assessments(db, c.id, t))
      .filter(e => kindOf(e) === 'tp' && due(db, c, e, now.today) && corrected(db, c, e))
      .map(e => ({
        e,
        delivered: st.filter(s => ['mark', 'error'].includes(readMark(db, c, e.id, s.id).kind)).length,
        total: st.length,
      }));
  return {
    list,
    delivered: list.reduce((n, x) => n + x.delivered, 0),
    total: list.reduce((n, x) => n + x.total, 0),
    notes: st.reduce((n, s) => n + notesOf(db, s.id).filter(x => x.kind === 'missing' && x.date >= P.from && x.date <= P.to).length, 0),
  };
}

/** The contents somebody was looked at in, most not reached first. Whoever follows a PPI is not counted. */
export function hardContents(db: Store, c: C) {
  const L = contentCounts(db, c).map(x => {
    const own = (l: S[]) => l.filter(s => !followsPlan(db, s.id));
    return { content: x.content, done: own(x.done).length, part: own(x.part).length, todo: own(x.todo).length };
  });
  return L.filter(x => x.done + x.part + x.todo).sort((a, b) => b.todo + b.part - (a.todo + a.part) || b.todo - a.todo);
}
