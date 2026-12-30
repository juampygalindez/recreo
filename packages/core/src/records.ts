import type { AttendanceMark, Change, NoteKind, Reached, Sign, Table, With } from './model.ts';
import { closeKey, RESTRICTED } from './model.ts';
import { REACHED_WORDS } from './contents.ts';
import { EVENTS } from './events.ts';
import type { C, S } from './queries.ts';
import { shortDate } from './dates.ts';
import { assessments, courses, markValue, rawMark, schoolOf, typeName } from './queries.ts';
import type { Store } from './store.ts';
import { category } from './work.ts';

export type EntryKind = 'work' | 'attendance' | 'mark' | 'note' | 'content';
/** One thing that happened to a student, whatever table it lives in. */
export interface Entry {
  id: string;
  kind: EntryKind;
  /** Empty for an assessment without a date. */
  date: string;
  student: S;
  /** Observations belong to the student, not to a course. */
  course?: C;
  title: string;
  detail: string;
  /** The number of a mark that is on the scale. */
  n?: number;
  /** Assessment or content id. */
  of?: string;
  sign?: Sign;
  note?: NoteKind;
  state?: Reached;
  away?: AttendanceMark;
  /** What to say instead of the title, when the title alone misses the point. */
  headline?: string;
  /** How many classes a line of `story` stands for, and the day of the first one. */
  times?: number;
  from?: string;
}
export const AWAY: Record<AttendanceMark, string> = { A: 'Ausente', T: 'Llegó tarde', J: 'Ausente con justificación' };
export const coursesFor = (db: Store, s: S) => courses(db).filter(c => c.group === s.group);

export const ENTRY_KINDS: readonly EntryKind[] = ['work', 'attendance', 'mark', 'note', 'content'];
/** The newest first, and without a date last. */
export const newest = (a: Entry, b: Entry) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1);

/**
 * What one table says about a student, in no order. Only between the dates asked for, so that a search does not build
 * what it is going to drop. Nothing of a PPI is here: it is read apart, behind the lock.
 */
export function entriesOf(db: Store, s: S, kind: EntryKind, from = '', to = ''): Entry[] {
  const mine = db.memo('coursesFor/' + s.group, () => new Map(coursesFor(db, s).map(c => [c.id, c]))),
    out = (date: string) => date < from || (!!to && (!date || date > to)),
    L: Entry[] = [];
  if (kind === 'work')
    for (const x of db.by('work', 'student', s.id)) {
      if (out(x.date)) continue;
      const c = mine.get(x.course),
        k = c && category(db, x.v);
      if (c && k) L.push({ id: x.id, kind, date: x.date, student: s, course: c, title: k.name, detail: '', sign: k.sign });
    }
  else if (kind === 'attendance')
    for (const x of db.by('attendance', 'student', s.id)) {
      const c = !out(x.date) && mine.get(x.course);
      if (c) L.push({ id: x.id, kind, date: x.date, student: s, course: c, title: AWAY[x.v], detail: '', away: x.v });
    }
  else if (kind === 'note')
    for (const x of db.by('note', 'student', s.id)) {
      if (out(x.date)) continue;
      L.push({
        id: x.id,
        kind,
        date: x.date,
        student: s,
        title: x.kind ? EVENTS[x.kind].name : 'Observación',
        detail: x.text,
        ...(x.kind ? { note: x.kind } : {}),
      });
    }
  else if (kind === 'content') {
    // The day each content started to be pending, walking from the oldest
    const open = new Map<string, string>();
    for (const x of db.by('progress', 'student', s.id).sort((a, b) => (a.date < b.date ? -1 : 1))) {
      const since = open.get(x.content);
      if (x.state === 'done') open.delete(x.content);
      else if (!since) open.set(x.content, x.date);
      if (out(x.date)) continue;
      const c = mine.get(x.course),
        content = c && db.get('content', x.content);
      if (c && content)
        L.push({
          id: x.id,
          kind,
          date: x.date,
          student: s,
          course: c,
          title: `${REACHED_WORDS[x.state]}: ${content.name}`,
          detail: x.text ?? '',
          of: content.id,
          state: x.state,
          ...(x.state === 'done' && since ? { headline: `Logró ${content.name}, que estaba pendiente desde el ${shortDate(since)}` } : {}),
        });
    }
  } else
    for (const c of mine.values()) {
      const mark = (of: string, date: string, name: string, detail: string) => {
        if (out(date)) return;
        const v = rawMark(db, of, s.id);
        if (!v) return;
        const n = markValue(db, c, of, s.id);
        L.push({
          id: `${of}:${s.id}`,
          kind,
          date,
          student: s,
          course: c,
          title: `${name}: ${v}`,
          detail,
          of,
          ...(n == null ? {} : { n }),
        });
      };
      for (const a of assessments(db, c.id)) mark(a.id, a.date, a.name, typeName(a));
      schoolOf(db, c).terms.forEach((t, i) => mark(closeKey(c.id, i), t.to, `Cierre del ${t.name}`, ''));
    }
  return L;
}
/** Everything recorded about a student, the newest first. */
export const timeline = (db: Store, s: S): Entry[] =>
  db.memo('timeline/' + s.id, () => ENTRY_KINDS.flatMap(k => entriesOf(db, s, k)).sort(newest));

/**
 * The history as it is read: classes in a row that only say the same sign of work are one line, so that the ordinary
 * ones do not bury what matters. Anything else that day in that course, or an observation, ends the run.
 */
export function story(entries: Entry[]): Entry[] {
  const days = new Map<string, Entry[]>();
  for (const e of entries) {
    const day = days.get(e.date);
    if (day) day.push(e);
    else days.set(e.date, [e]);
  }
  const out: Entry[] = [],
    runs = new Map<string, { at: number; title: string; to: string; times: number }>();
  for (const day of days.values()) {
    const noted = day.some(e => !e.course);
    if (noted) runs.clear();
    for (const e of day) {
      const course = e.course?.id;
      if (!course) {
        out.push(e);
        continue;
      }
      if (e.kind !== 'work' || noted || day.filter(x => x.course?.id === course).length > 1) {
        runs.delete(course);
        out.push(e);
        continue;
      }
      const run = runs.get(course);
      if (run?.title !== e.title) {
        runs.set(course, { at: out.length, title: e.title, to: e.date, times: 1 });
        out.push(e);
        continue;
      }
      const times = ++run.times,
        first = e.date.slice(0, 7) === run.to.slice(0, 7) ? String(+e.date.slice(8)) : shortDate(e.date);
      out[run.at] = {
        ...out[run.at]!,
        times,
        from: e.date,
        headline: `${e.title} en ${times} clases, del ${first} al ${shortDate(run.to)}`,
      };
    }
  }
  return out;
}

export interface ChangeLine {
  id: string;
  at: number;
  student?: S;
  course?: C;
  /** What was changed: "Nota de TP 2". */
  what: string;
  was: string;
  /** What it says after that change. Empty when it was deleted. */
  is: string;
}
const WHAT: Record<string, string> = {
  mark: 'Nota',
  attendance: 'Asistencia',
  work: 'Trabajo en clase',
  note: 'Observación',
  progress: 'Contenido',
  closure: 'Confirmación de notas',
  plan: 'PPI',
  planNote: 'Seguimiento del PPI',
};
const words = (db: Store, c: string, v: string) =>
  c === 'attendance'
    ? (AWAY[v as AttendanceMark] ?? v)
    : c === 'work'
      ? (category(db, v)?.name ?? v)
      : c === 'progress'
        ? (REACHED_WORDS[v as Reached] ?? v)
        : v;
/**
 * The record of corrections, the newest first. What was put back as it was is left out. Those of a PPI already say that
 * there is one, so they only come when `open`: when the lock is.
 */
export const changes = (db: Store, open = false): ChangeLine[] =>
  db.memo(`changes/${open}`, () => {
    const next = new Map<string, string>(),
      L = db.all('change').sort((a, b) => b.at - a.at);
    const current = (x: With<Change>) => {
      const d = db.get(x.c as 'mark', x.row) as { v?: string; text?: string; state?: string; on?: string } | undefined;
      return (x.c === 'note' ? d?.text : (d?.v ?? d?.state ?? d?.on)) ?? '';
    };
    return L.flatMap(x => {
      const k = `${x.c}/${x.row}`,
        restricted = RESTRICTED.includes(x.c as Table),
        is = restricted ? '' : (next.get(k) ?? current(x));
      next.set(k, x.was);
      if (restricted ? !open : is === x.was) return [];
      const student = x.student ? db.get('student', x.student) : undefined,
        course = x.course ? db.get('course', x.course) : undefined,
        of = x.of && (db.get('assessment', x.of) ?? db.get('content', x.of))?.name,
        closing = x.c === 'mark' && x.of?.endsWith('.F');
      return [
        {
          id: x.id,
          at: x.at,
          ...(student ? { student } : {}),
          ...(course ? { course } : {}),
          what: closing ? 'Nota de cierre' : `${WHAT[x.c] ?? x.c}${of ? ` de ${of}` : ''}`,
          was: words(db, x.c, x.was),
          is: words(db, x.c, is),
        },
      ];
    });
  });
