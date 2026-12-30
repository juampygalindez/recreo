import type { AttendanceMark, Category } from './model.ts';
import { attendanceId, newId, workId } from './model.ts';
import type { C, S } from './queries.ts';
import { attendance, students } from './queries.ts';
import type { Store } from './store.ts';
import { clean, norm } from './text.ts';

/** The signs everybody starts with. A saved row with the same id takes the place of one. */
export const CATEGORIES: Record<'yes' | 'part' | 'no', Category> = {
  yes: { name: 'Trabajó', sign: 'plus', mark: '+', n: 0 },
  part: { name: 'Trabajó a medias', sign: 'part', mark: 'P', n: 1 },
  no: { name: 'No trabajó', sign: 'minus', mark: '-', n: 2 },
};
export type Cat = Category & { id: string };
const allCategories = (db: Store): Cat[] =>
  db.memo('categories', () => {
    const L = new Map<string, Cat>(Object.entries(CATEGORIES).map(([id, c]) => [id, { ...c, id }]));
    for (const c of db.all('category')) L.set(c.id, c);
    return [...L.values()].sort((a, b) => a.n - b.n);
  });
/** Also the ones that are not offered any more, for what was recorded with them. */
export const category = (db: Store, id: string) => allCategories(db).find(c => c.id === id);
/** What can be recorded in a course of this subject. Without a subject, every one that is in use. */
export const categories = (db: Store, subject?: string) =>
  allCategories(db).filter(c => !c.off && (!c.subject || subject == null || norm(c.subject) === norm(subject)));
/** Returns what is wrong, or null after saving. */
export function saveCategory(db: Store, id: string | null, d: Omit<Category, 'n'>): string | null {
  const name = clean(d.name, 30),
    mark = clean(d.mark, 3),
    subject = clean(d.subject, 50),
    { per, points } = d;
  if (!name) return 'Escribí un nombre.';
  if (!mark) return 'Escribí el signo que va en la planilla.';
  if (/^[AJ]$/i.test(mark)) return 'La A y la J ya son para las ausencias.';
  const same = categories(db, subject || undefined).find(c => c.id !== id && (norm(c.name) === norm(name) || c.mark === mark));
  if (same) return `Ya usás ${same.mark === mark ? `el signo ${mark}` : 'ese nombre'} en «${same.name}».`;
  // What went wrong is information for the teacher: it never takes points away
  const worth = d.sign !== 'minus' && per && points ? { per: Math.max(1, Math.floor(per)), points } : {};
  db.tx(w =>
    w.put('category', id ?? newId(), {
      name,
      sign: d.sign,
      mark,
      ...worth,
      ...(subject ? { subject } : {}),
      ...(d.off ? { off: true } : {}),
      n: (id ? category(db, id)?.n : undefined) ?? Math.max(...allCategories(db).map(c => c.n)) + 1,
    }),
  );
  return null;
}

/** What the sheet says for a student on a day: a category id, or that they were away. */
export function dailyOf(db: Store, course: string, date: string, student: string, turn = 0): string | null {
  const a = attendance(db, course, date, student, turn);
  return a === 'A' || a === 'J' ? a : (db.get('work', workId(course, date, student))?.v ?? null);
}
/** The same sign for one or several students, as one change. Whoever is away has not worked, and whoever worked was there. */
export function setDaily(db: Store, course: string, date: string, who: string[], v: string | null, turn = 0) {
  db.tx(w => {
    for (const student of who) {
      const id = attendanceId(course, date, student, turn),
        a = db.get('attendance', id)?.v,
        out = v === 'A' || v === 'J';
      if (out) w.put('attendance', id, { course, date, ...(turn ? { turn } : {}), student, v: v as AttendanceMark });
      else if (a === 'A' || a === 'J') w.del('attendance', id);
      if (v && !out) w.put('work', workId(course, date, student), { course, date, student, v });
      else w.del('work', workId(course, date, student));
    }
  });
}
export interface WorkTally {
  plus: number;
  minus: number;
  part: number;
  /** By category id. */
  by: Record<string, number>;
  /** What the equivalences add up to. The teacher decides whether to use it. */
  points: number;
}
export function workTally(db: Store, course: string, student: string, from = '', to = '9'): WorkTally {
  const t: WorkTally = { plus: 0, minus: 0, part: 0, by: {}, points: 0 };
  for (const x of db.by('work', 'student', student)) {
    if (x.course !== course || x.date < from || x.date > to) continue;
    t.by[x.v] = (t.by[x.v] ?? 0) + 1;
    const sign = category(db, x.v)?.sign;
    if (sign && sign !== 'none') t[sign]++;
  }
  for (const [id, n] of Object.entries(t.by)) {
    const c = category(db, id);
    if (c?.per && c.points && c.sign !== 'minus') t.points += Math.floor(n / c.per) * c.points;
  }
  return t;
}
export interface DailySheet {
  dates: string[];
  rows: { s: S; cells: string[]; tally: WorkTally }[];
}
/** Students by dates, with the sign of each day. Only the days with something recorded. */
export function dailySheet(db: Store, c: C, from = '', to = '9'): DailySheet {
  const dates = [
    ...new Set(
      [...db.by('work', 'course', c.id), ...db.by('attendance', 'course', c.id).filter(a => a.v !== 'T')]
        .map(x => x.date)
        .filter(d => d >= from && d <= to),
    ),
  ].sort();
  // With several classes in a day, being away from any of them is seen
  const away = new Map(db.by('attendance', 'course', c.id).flatMap(a => (a.v === 'T' ? [] : [[`${a.date}/${a.student}`, a.v] as const])));
  return {
    dates,
    rows: students(db, c).map(s => ({
      s,
      cells: dates.map(d => {
        const v = db.get('work', workId(c.id, d, s.id))?.v;
        return v ? (category(db, v)?.mark ?? '') : (away.get(`${d}/${s.id}`) ?? '');
      }),
      tally: workTally(db, c.id, s.id, from, to),
    })),
  };
}
