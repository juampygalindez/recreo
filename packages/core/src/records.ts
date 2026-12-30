import type { AttendanceMark, Change, NoteKind, Reached, Sign, With } from './model.ts';
import { closeKey } from './model.ts';
import { REACHED_WORDS } from './contents.ts';
import { EVENTS } from './events.ts';
import type { C, S } from './queries.ts';
import { assessments, courses, markValue, notesOf, rawMark, schoolOf, typeName } from './queries.ts';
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
}
export const AWAY: Record<AttendanceMark, string> = { A: 'Ausente', T: 'Llegó tarde', J: 'Ausente con justificación' };
export const coursesFor = (db: Store, s: S) => courses(db).filter(c => c.group === s.group);

/** Everything recorded about a student, the newest first. Nothing of a PPI is here: it is read apart, behind the lock. */
export const timeline = (db: Store, s: S): Entry[] =>
  db.memo('timeline/' + s.id, () => {
    const mine = new Map(coursesFor(db, s).map(c => [c.id, c])),
      L: Entry[] = [];
    for (const x of db.by('work', 'student', s.id)) {
      const c = mine.get(x.course),
        k = category(db, x.v);
      if (c && k) L.push({ id: x.id, kind: 'work', date: x.date, student: s, course: c, title: k.name, detail: '', sign: k.sign });
    }
    for (const x of db.by('attendance', 'student', s.id)) {
      const c = mine.get(x.course);
      if (c) L.push({ id: x.id, kind: 'attendance', date: x.date, student: s, course: c, title: AWAY[x.v], detail: '', away: x.v });
    }
    for (const x of notesOf(db, s.id))
      L.push({
        id: x.id,
        kind: 'note',
        date: x.date,
        student: s,
        title: x.kind ? EVENTS[x.kind].name : 'Observación',
        detail: x.text,
        ...(x.kind ? { note: x.kind } : {}),
      });
    for (const x of db.by('progress', 'student', s.id)) {
      const c = mine.get(x.course),
        content = db.get('content', x.content);
      if (c && content)
        L.push({
          id: x.id,
          kind: 'content',
          date: x.date,
          student: s,
          course: c,
          title: `${REACHED_WORDS[x.state]}: ${content.name}`,
          detail: x.text ?? '',
          of: content.id,
          state: x.state,
        });
    }
    for (const c of mine.values()) {
      const mark = (of: string, date: string, name: string, detail: string) => {
        const v = rawMark(db, of, s.id),
          n = markValue(db, c, of, s.id);
        if (v)
          L.push({
            id: `${of}:${s.id}`,
            kind: 'mark',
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
    // Without a date they go last
    return L.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  });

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
/** The record of corrections, the newest first. What was put back as it was is left out. */
export const changes = (db: Store): ChangeLine[] =>
  db.memo('changes', () => {
    const next = new Map<string, string>(),
      L = db.all('change').sort((a, b) => b.at - a.at);
    const current = (x: With<Change>) => {
      const d = db.get(x.c as 'mark', x.row) as { v?: string; text?: string; state?: string; on?: string } | undefined;
      return (x.c === 'note' ? d?.text : (d?.v ?? d?.state ?? d?.on)) ?? '';
    };
    return L.flatMap(x => {
      const k = `${x.c}/${x.row}`,
        restricted = x.c === 'plan' || x.c === 'planNote',
        is = restricted ? '' : (next.get(k) ?? current(x));
      next.set(k, x.was);
      if (!restricted && is === x.was) return [];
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
