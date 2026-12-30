import type { Assessment, AssessmentKind, Course, ReminderKind, School, Slot, Student, Table, With } from './model.ts';
import { attendanceId, closeKey, dayId, markId, rollId } from './model.ts';
import { daysBetween, minutes, relative, shortDate, weekday } from './dates.ts';
import type { Store } from './store.ts';
import { fmt, fmt1, mean, norm, parseMark, plural } from './text.ts';

/** The moment the screen is about. */
export interface Now {
  today: string;
  time: string;
}
export type S = With<Student>;
export type C = With<Course>;
export type E = With<School>;
export type A = With<Assessment>;

const byN = (a: { n: number }, b: { n: number }) => a.n - b.n;
const collator = new Intl.Collator('es');
export const fullName = (s: { last: string; first: string }) => (s.first ? `${s.last}, ${s.first}` : s.last);
export const casualName = (s: { last: string; first: string }) => `${s.first} ${s.last}`.trim();
/** "1° A" is stored short, and read as "1° año A". */
export const groupName = (c: { name: string }) => c.name.replace(/^(\d{1,2}°)(?! año)/, '$1 año');
export const courseName = (c: { name: string; subject: string }) => `${groupName(c)} ${c.subject}`;

export const schools = (db: Store) => db.memo('schools', () => db.all('school').sort(byN));
export const courses = (db: Store) =>
  db.memo('courses', () => {
    const order = new Map(schools(db).map((s, i) => [s.id, i]));
    return db
      .all('course')
      .filter(c => order.has(c.school))
      .sort((a, b) => order.get(a.school)! - order.get(b.school)! || byN(a, b));
  });
export const coursesOf = (db: Store, school: string) => courses(db).filter(c => c.school === school);
export const schoolOf = (db: Store, c: C) => db.get('school', c.school)!;
export const moduleOf = (s: E) => s.module ?? 40;
export const modulesOf = (db: Store, c: C, s: Slot) =>
  Math.max(1, Math.round((minutes(s.to) - minutes(s.from)) / moduleOf(schoolOf(db, c))) || 1);
/** What the teacher teaches everywhere: '' before the first course, null when it is more than one subject. */
export const onlySubject = (db: Store) => {
  const L = [...new Set(courses(db).map(c => c.subject))];
  return L.length > 1 ? null : (L[0] ?? '');
};
export const everyone = (db: Store, group: string) =>
  db.memo('group/' + group, () => db.by('student', 'group', group).sort((a, b) => collator.compare(fullName(a), fullName(b))));
export const students = (db: Store, c: C) => db.memo('students/' + c.group, () => everyone(db, c.group).filter(s => !s.left));
export const assessments = (db: Store, course: string, term?: number) =>
  db.memo(`assessments/${course}/${term}`, () =>
    db
      .by('assessment', 'course', course)
      .filter(a => term == null || a.term === term)
      .sort((a, b) => a.term - b.term || (a.date || '9').localeCompare(b.date || '9') || byN(a, b)),
  );
const TP = /^(t\.? ?p\.?(?![a-z])|trabajo|entrega|carpeta)/;
export const kindOf = (a: Pick<Assessment, 'name' | 'kind'>): AssessmentKind => a.kind ?? (TP.test(norm(a.name)) ? 'tp' : 'eval');
/** How an assessment is called: the teacher's own word, or what it is. */
export const typeName = (a: Pick<Assessment, 'name' | 'kind' | 'type'>) => a.type || (kindOf(a) === 'tp' ? 'TP' : 'Prueba');
export const currentTerm = (db: Store, c: C, now: Now) =>
  Math.max(
    0,
    schoolOf(db, c).terms.findLastIndex(t => t.from <= now.today),
  );
export const closesOn = (db: Store, c: C, now: Now) => schoolOf(db, c).terms[currentTerm(db, c, now)]!.to;
export const closed = (db: Store, course: string, term: number) => db.get('closure', closeKey(course, term))?.on;

export const rawMark = (db: Store, of: string, student: string) => db.get('mark', markId(of, student))?.v ?? '';
export const readMark = (db: Store, c: C, of: string, student: string) => {
  const s = schoolOf(db, c);
  return parseMark(rawMark(db, of, student), s.min, s.max);
};
export const markValue = (db: Store, c: C, of: string, student: string) => {
  const m = readMark(db, c, of, student);
  return m.kind === 'mark' ? m.n : null;
};
export const average = (db: Store, c: C, term: number, student: string) =>
  db.memo(`avg/${c.id}/${term}/${student}`, () => mean(assessments(db, c.id, term).flatMap(a => markValue(db, c, a.id, student) ?? [])));

export type Level = 'n1' | 'n2' | 'n3' | 'n4' | 'none';
export const level = (db: Store, c: C, n: number | null): Level => {
  const p = schoolOf(db, c).pass;
  return n == null ? 'none' : n < p - 3 ? 'n1' : n < p ? 'n2' : n < 9 ? 'n3' : 'n4';
};
/** What a person in the classroom shows in marks view: a level for the clothes and a short label. */
export function badge(db: Store, c: C, student: string, of: string | 'avg', now: Now): { level: Level | 'bad'; text: string } {
  if (of === 'avg') {
    const v = average(db, c, currentTerm(db, c, now), student);
    return { level: followsPlan(db, student) ? 'none' : level(db, c, v), text: fmt1(v) };
  }
  const m = readMark(db, c, of, student);
  return m.kind === 'error'
    ? { level: 'bad', text: rawMark(db, of, student) }
    : m.kind === 'absent'
      ? { level: 'none', text: 'Aus.' }
      : m.kind === 'mark'
        ? { level: followsPlan(db, student) ? 'none' : level(db, c, m.n), text: fmt1(m.n) }
        : { level: 'none', text: '' };
}
export function legend(db: Store, c: C, of: string | 'avg', now: Now) {
  const p = schoolOf(db, c).pass,
    n: Record<Level, number> = { n1: 0, n2: 0, n3: 0, n4: 0, none: 0 },
    t = currentTerm(db, c, now);
  for (const s of students(db, c))
    if (!followsPlan(db, s.id)) n[level(db, c, of === 'avg' ? average(db, c, t, s.id) : markValue(db, c, of, s.id))]++;
  const rows: [Level, string][] = [
    ['n4', '9 a 10'],
    ['n3', `${p} a 8,99`],
    ['n2', `${p - 3} a ${fmt(p - 0.01)}`],
    ['n1', `Menos de ${p - 3}`],
    ['none', 'Sin nota'],
  ];
  return rows.filter(([k]) => n[k]).map(([k, text]) => ({ level: k, text, count: n[k] }));
}

/** Somebody already has a grade. An "Aus." alone does not mean it was corrected. */
export const corrected = (db: Store, c: C, a: A) =>
  db.memo('corrected/' + a.id, () =>
    students(db, c).some(s => {
      const k = readMark(db, c, a.id, s.id).kind;
      return k === 'mark' || k === 'error';
    }),
  );
/** Already taken: by its date, or without one, because it is being corrected. */
export const due = (db: Store, c: C, a: A, today: string) => (a.date ? a.date <= today : corrected(db, c, a));
/** Empty cells of assessments already taken. */
export const unloaded = (db: Store, c: C, term: number, today: string) =>
  assessments(db, c.id, term)
    .filter(a => due(db, c, a, today))
    .reduce((n, a) => n + students(db, c).filter(s => readMark(db, c, a.id, s.id).kind === 'empty').length, 0);

/** Without an answer, a course that already has rolls takes attendance. */
export const usesRoll = (db: Store, c: C) => c.roll ?? db.by('roll', 'course', c.id).length > 0;
export const attendance = (db: Store, course: string, date: string, student: string, turn = 0) =>
  db.get('attendance', attendanceId(course, date, student, turn))?.v;
const away = (db: Store, s: S, which: string) =>
  new Set(
    db
      .by('attendance', 'student', s.id)
      .filter(a => which.includes(a.v))
      .map(a => a.date),
  ).size;
/** In days: missing two classes of the same day is one absence. The justified ones are counted too: see `justified`. */
export const absences = (db: Store, s: S) => s.absences + away(db, s, 'AJ');
export const justified = (db: Store, s: S) => away(db, s, 'J');
/** Follows a PPI: assessed by their own goals, never against the criteria of the course. */
export const followsPlan = (db: Store, student: string) => {
  const p = db.get('plan', student);
  return !!p && !p.ended;
};
export const rollTaken = (db: Store, course: string, date: string, turn = 0) => !!db.get('roll', rollId(course, date, turn));
export function rollCount(db: Store, c: C, date: string, turn = 0) {
  const all = students(db, c);
  let absent = 0,
    late = 0;
  for (const s of all) {
    const v = attendance(db, c.id, date, s.id, turn);
    if (v === 'A' || v === 'J') absent++;
    else if (v === 'T') late++;
  }
  return { total: all.length, absent, late, present: all.length - absent };
}
export const rollButton = (n: { absent: number; late: number }) =>
  n.absent || n.late
    ? `Guardar: ${[n.absent && plural(n.absent, 'ausente', 'ausentes'), n.late && `${n.late} tarde`].filter(Boolean).join(', ')}`
    : 'Están todos';

// ---- what is wrong or missing before closing a term ----
export type Action =
  | { do: 'mark'; course: string; of: string; student: string }
  | { do: 'setMark'; course: string; of: string; student: string; v: string }
  | { do: 'assessment'; course: string; id: string | null }
  | { do: 'term'; course: string; term: number }
  | { do: 'roster'; course: string }
  | { do: 'averages'; course: string; term: number }
  | { do: 'course'; course: string; tab: Tab; turn?: number }
  | { do: 'student'; student: string; course: string }
  | { do: 'reminderDone'; id: string }
  | { do: 'editCourse'; course: string }
  | { do: 'voice'; course?: string }
  | { do: 'exitDemo' }
  /** The daily record: how each one worked today. */
  | { do: 'daily'; course: string }
  | { do: 'contents'; course: string };
export type Tab = 'notas' | 'lista' | 'gente' | 'resumen';
export interface Issue {
  kind: 'empty' | 'term' | 'date' | 'scale' | 'missing' | 'close';
  blocks?: boolean;
  count?: number;
  of?: string;
  text: string;
  button: string;
  action: Action;
}
export function issues(db: Store, c: C, term: number, now: Now): Issue[] {
  return db.memo(`issues/${c.id}/${term}/${now.today}`, () => {
    if (closed(db, c.id, term)) return [];
    const out: Issue[] = [],
      st = students(db, c),
      P = schoolOf(db, c).terms[term]!,
      course = c.id,
      evs = assessments(db, c.id, term),
      current = currentTerm(db, c, now);
    if (!st.length)
      return [
        {
          kind: 'empty',
          blocks: true,
          text: 'Este curso todavía no tiene estudiantes.',
          button: 'Cargar lista',
          action: { do: 'roster', course },
        },
      ];
    if (!evs.length)
      return [
        {
          kind: 'empty',
          blocks: true,
          text: 'Todavía no hay evaluaciones en este período.',
          button: 'Agregar la primera',
          action: { do: 'assessment', course, id: null },
        },
      ];
    if (term !== current && P.to < now.today)
      out.push({
        kind: 'term',
        text: `Este es el ${P.name}, que terminó el ${shortDate(P.to)}.`,
        button: 'Ir al actual',
        action: { do: 'term', course, term: current },
      });
    for (const e of evs) {
      if (!e.date)
        out.push({
          kind: 'date',
          text: `«${e.name}» no tiene fecha.`,
          button: 'Poner fecha',
          action: { do: 'assessment', course, id: e.id },
        });
      else if (e.date < P.from || e.date > P.to)
        out.push({
          kind: 'term',
          text: `«${e.name}» es del ${shortDate(e.date)}, fuera del ${P.name}.`,
          button: 'Corregir',
          action: { do: 'assessment', course, id: e.id },
        });
      const missing: S[] = [];
      for (const s of st) {
        const m = readMark(db, c, e.id, s.id);
        if (m.kind === 'empty') missing.push(s);
        if (m.kind === 'error')
          out.push({
            kind: 'scale',
            blocks: true,
            text: `${fullName(s)}, ${e.name}: ${m.message}.`,
            button: m.suggestion ? `Poner ${fmt(m.suggestion)}` : 'Corregir',
            action: m.suggestion
              ? { do: 'setMark', course, of: e.id, student: s.id, v: fmt(m.suggestion) }
              : { do: 'mark', course, of: e.id, student: s.id },
          });
      }
      if (missing.length)
        out.push({
          kind: 'missing',
          count: missing.length,
          of: e.id,
          text: `${e.name}: ${plural(missing.length, 'estudiante', 'estudiantes')} sin nota.`,
          button: 'Completar',
          action: { do: 'mark', course, of: e.id, student: missing[0]!.id },
        });
    }
    const k = closeKey(c.id, term),
      noClose = st.filter(s => readMark(db, c, k, s.id).kind === 'empty').length;
    for (const s of st) {
      const m = readMark(db, c, k, s.id);
      if (m.kind === 'error')
        out.push({
          kind: 'scale',
          blocks: true,
          text: `${fullName(s)}, cierre: ${m.message}.`,
          button: 'Corregir',
          action: { do: 'mark', course, of: k, student: s.id },
        });
    }
    if (noClose)
      out.push({
        kind: 'close',
        blocks: true,
        count: noClose,
        text: `${plural(noClose, 'nota', 'notas')} de cierre por poner.`,
        button: 'Usar promedios',
        action: { do: 'averages', course, term },
      });
    const far = st.filter(s => {
      const f = markValue(db, c, k, s.id),
        a = average(db, c, term, s.id);
      return f != null && a != null && Math.abs(f - a) >= 1;
    });
    if (far.length)
      out.push({
        kind: 'close',
        count: far.length,
        text: `Cierre a un punto o más del promedio: ${far
          .slice(0, 3)
          .map(s => s.last)
          .join(', ')}${far.length > 3 ? ` y ${far.length - 3} más` : ''}.`,
        button: 'Revisar',
        action: { do: 'mark', course, of: k, student: far[0]!.id },
      });
    return out.sort((a, b) => +(b.kind === 'scale') - +(a.kind === 'scale'));
  });
}
export const pendingWork = (db: Store, c: C, now: Now) =>
  issues(db, c, currentTerm(db, c, now), now)
    .filter(i => i.kind !== 'close' && i.kind !== 'empty')
    .reduce((n, i) => n + (i.count ?? 1), 0);

// ---- today ----
export interface Class {
  course: C;
  from: string;
  to: string;
  room: string;
  /** 0 for the first class of this course on the day. */
  turn: number;
}
export const classesOn = (db: Store, date: string): Class[] =>
  db.memo('classes/' + date, () =>
    courses(db)
      .flatMap(c =>
        c.slots
          .filter(s => s.day === weekday(date))
          .sort((a, b) => a.from.localeCompare(b.from))
          .map((s, turn) => ({ course: c, from: s.from, to: s.to, room: s.room, turn })),
      )
      .sort((a, b) => minutes(a.from) - minutes(b.from)),
  );
export const turnsOn = (db: Store, course: string, date: string) => classesOn(db, date).filter(k => k.course.id === course);
/** The class of the day a roll taken now belongs to: the current or next one, or the last once they are over. */
export function turnAt(db: Store, course: string, now: Now): number {
  const L = turnsOn(db, course, now.today),
    i = L.findIndex(k => minutes(k.to) > minutes(now.time));
  return i < 0 ? Math.max(0, L.length - 1) : i;
}
export type When = 'now' | 'next' | 'work';
/** The course the app opens on: the class of the moment, or once classes are over, what closes first. */
export function focus(db: Store, now: Now): { course: C; when: When; slot?: Class } | null {
  const t = minutes(now.time),
    next = classesOn(db, now.today).find(k => minutes(k.to) > t);
  if (next) return { course: next.course, when: minutes(next.from) <= t ? 'now' : 'next', slot: next };
  const work = courses(db)
    .filter(c => pendingWork(db, c, now))
    .sort((a, b) => closesOn(db, a, now).localeCompare(closesOn(db, b, now)) || pendingWork(db, b, now) - pendingWork(db, a, now))[0];
  return work ? { course: work, when: 'work' } : null;
}
export interface Task {
  id: string;
  rank: number;
  course?: C;
  title: string;
  detail: string;
  button: string;
  action: Action;
}
export function tasks(db: Store, now: Now): Task[] {
  const L: Task[] = [],
    all = courses(db);
  if (db.ephemeral)
    L.push({
      id: 'demo',
      rank: -99,
      title: 'Estás viendo un ejemplo',
      detail: 'Escuelas y estudiantes inventados. No se guarda nada',
      button: 'Salir',
      action: { do: 'exitDemo' },
    });
  if (all.length && !all.some(c => c.slots.length))
    L.push({
      id: 'slots',
      rank: 0.5,
      title: 'Poné tus horarios',
      detail: 'Así Recreo abre en la clase del momento',
      button: 'Poner',
      action: { do: 'editCourse', course: all[0]!.id },
    });
  for (const c of all) {
    const term = currentTerm(db, c, now),
      to = closesOn(db, c, now),
      d = daysBetween(now.today, to),
      school = schoolOf(db, c);
    if (closed(db, c.id, term)) continue;
    const when = `${school.name} ${to < now.today ? 'cerró' : 'cierra'} ${relative(to, now.today)}`;
    if (!students(db, c).length) {
      L.push({
        id: 'st' + c.id,
        rank: 0.2,
        course: c,
        title: `${courseName(c)} no tiene estudiantes`,
        detail: 'Con un Excel o pegando la lista alcanza',
        button: 'Cargar',
        action: { do: 'roster', course: c.id },
      });
      continue;
    }
    if (school.terms[term]!.from > now.today) continue;
    if (!assessments(db, c.id, term).length) {
      L.push({
        id: 'ev' + c.id,
        rank: d,
        course: c,
        title: `${courseName(c)} no tiene evaluaciones`,
        detail: when,
        button: 'Agregar',
        action: { do: 'course', course: c.id, tab: 'notas' },
      });
      continue;
    }
    if (d > 14) continue;
    const found = issues(db, c, term, now),
      empty = unloaded(db, c, term, now.today),
      wrong = found.filter(i => i.kind === 'scale' || i.kind === 'date' || i.kind === 'term').length,
      finals = found.find(i => i.kind === 'close' && i.blocks)?.count,
      left = [
        empty && plural(empty, 'nota sin cargar', 'notas sin cargar'),
        wrong && plural(wrong, 'dato por revisar', 'datos por revisar'),
        finals && plural(finals, 'nota de cierre por poner', 'notas de cierre por poner'),
      ].filter(Boolean);
    if (left.length)
      L.push({
        id: 'w' + c.id,
        rank: d,
        course: c,
        title: `${d < 0 ? 'Cerró' : 'Cierra'} ${relative(to, now.today)}: ${groupName(c)}`,
        detail: `${c.subject}: ${left.join(', ')}`,
        button: 'Completar',
        action: { do: 'course', course: c.id, tab: 'notas' },
      });
  }
  for (const r of db.all('reminder')) {
    const d = daysBetween(now.today, r.date);
    if (!r.done && d >= 0 && d <= r.remind)
      L.push({
        id: r.id,
        rank: d - 0.5,
        ...(r.course && db.get('course', r.course) ? { course: db.get('course', r.course)! } : {}),
        title: r.title,
        detail: [relative(r.date, now.today), r.school && db.get('school', r.school)?.name].filter(Boolean).join(', '),
        button: 'Listo',
        action: { do: 'reminderDone', id: r.id },
      });
  }
  return L.sort((a, b) => a.rank - b.rank);
}
/** Absent in each of the last three rolls, the latest one within ten days. */
export function streaks(db: Store, c: C, now: Now): S[] {
  if (!usesRoll(db, c)) return [];
  const L = db
    .by('roll', 'course', c.id)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.turn ?? 0) - (b.turn ?? 0))
    .slice(-3);
  if (L.length < 3 || daysBetween(L[2]!.date, now.today) > 10) return [];
  return students(db, c).filter(s => L.every(r => 'AJ'.includes(attendance(db, c.id, r.date, s.id, r.turn) ?? '-')));
}
export const topicOf = (db: Store, course: string, date: string) => db.get('topic', dayId(course, date))?.text ?? '';
export const lastTopic = (db: Store, course: string, date: string) =>
  db
    .by('topic', 'course', course)
    .filter(t => t.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.text ?? '';

// ---- calendar ----
export interface CalendarItem {
  id: string;
  date: string;
  title: string;
  kind: 'close' | 'assessment' | 'reminder';
  /** What a reminder is for, when the teacher said. */
  what?: ReminderKind;
  course?: string;
  school?: string;
  done?: boolean;
  remind?: number;
}
export const calendar = (db: Store): CalendarItem[] =>
  db.memo('calendar', () =>
    [
      ...schools(db).flatMap(s =>
        s.terms.map((t, i): CalendarItem => ({
          id: `close.${s.id}.${i}`,
          date: t.to,
          title: 'Cierre de notas',
          kind: 'close',
          school: s.id,
          remind: t.remind,
        })),
      ),
      ...courses(db).flatMap(c =>
        assessments(db, c.id)
          .filter(a => a.date)
          .map((a): CalendarItem => ({ id: a.id, date: a.date, title: `${a.name}, ${groupName(c)}`, kind: 'assessment', course: c.id })),
      ),
      ...db.all('reminder').map((r): CalendarItem => ({
        id: r.id,
        date: r.date,
        title: r.title,
        kind: 'reminder',
        remind: r.remind,
        ...(r.kind ? { what: r.kind } : {}),
        ...(r.course ? { course: r.course } : {}),
        ...(r.school ? { school: r.school } : {}),
        ...(r.done ? { done: true } : {}),
      })),
    ].sort((a, b) => a.date.localeCompare(b.date)),
  );
/** What a course has on the calendar: its own dates and those of its school. Without a course, everything. */
export function ofCourse(db: Store, L: CalendarItem[], course: string): CalendarItem[] {
  const c = db.get('course', course);
  return c ? L.filter(i => (i.course ? i.course === c.id : i.school === c.school)) : L;
}
// ---- statistics ----
export function stats(db: Store, c: C, term: number) {
  return db.memo(`stats/${c.id}/${term}`, () => {
    // Whoever follows a PPI is not compared with the course
    const st = students(db, c).filter(s => !followsPlan(db, s.id)),
      pass = schoolOf(db, c).pass;
    const list = st.flatMap(s => {
      const n = average(db, c, term, s.id);
      return n == null ? [] : [{ s, n }];
    });
    const evs = assessments(db, c.id, term).flatMap(e => {
      const n = st.flatMap(s => markValue(db, c, e.id, s.id) ?? []);
      return n.length ? [{ e, n: n.length, mean: mean(n)!, low: n.filter(x => x < pass).length }] : [];
    });
    return {
      pass,
      list,
      mean: mean(list.map(x => x.n)),
      passing: list.filter(x => x.n >= pass).length,
      evs,
      hardest: [...evs].sort((a, b) => b.low / b.n - a.low / a.n)[0] ?? null,
      below: list.filter(x => x.n < pass).sort((a, b) => a.n - b.n),
      histogram: Array.from({ length: 10 }, (_, i) => list.filter(x => Math.min(10, Math.max(1, Math.floor(x.n))) === i + 1).length),
    };
  });
}
export const trajectory = (db: Store, c: C, s: S) => [
  ...s.history,
  ...assessments(db, c.id).flatMap(a => {
    const n = markValue(db, c, a.id, s.id);
    return n == null ? [] : [{ t: a.name, n }];
  }),
];
export const notesOf = (db: Store, student: string) =>
  db.by('note', 'student', student).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
export const markCount = (db: Store, course: string) => db.by('mark', 'course', course).length;
export const overlap = (db: Store, course: string, slot: Slot) =>
  courses(db).find(c =>
    c.slots.some(
      s =>
        !(c.id === course && s === slot) && s.day === slot.day && minutes(s.from) < minutes(slot.to) && minutes(slot.from) < minutes(s.to),
    ),
  );
export type { Table };
