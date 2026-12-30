import type { Assessment, AttendanceMark, Color, Course, Reminder, School, Slot, Student } from './model.ts';
import { attendanceId, closeKey, COLORS, dayId, markId, newId, rollId } from './model.ts';
import { addMinutes, defaultTerms, minutes } from './dates.ts';
import type { Now, C } from './queries.ts';
import {
  assessments,
  average,
  casualName,
  closed,
  courseName,
  courses,
  currentTerm,
  everyone,
  focus,
  fullName,
  groupName,
  moduleOf,
  rawMark,
  readMark,
  schoolOf,
  schools,
  students,
  turnAt,
} from './queries.ts';
import type { Store, Writer } from './store.ts';
import type { FullRow, Name, SheetMatch } from './text.ts';
import { clean, fmt, norm, parseCourses, parseMark, parseQuick } from './text.ts';
import { putNote } from './events.ts';

const nextN = (L: { n: number }[]) => Math.max(0, ...L.map(x => x.n)) + 1;
const same = (a: string, b: string) => norm(a) === norm(b);

// ---- schools and courses ----
export function addSchool(db: Store, name: string, now: Now): string | null {
  const n = clean(name, 60);
  if (!n) return null;
  const old = schools(db).find(s => same(s.name, n));
  if (old) return old.id;
  const id = newId();
  db.tx(w =>
    w.put('school', id, { name: n, place: '', min: 1, max: 10, pass: 7, terms: defaultTerms(2, now.today), n: nextN(schools(db)) }),
  );
  return id;
}
/** Returns what is wrong, or null after saving. */
export function saveSchool(db: Store, id: string | null, s: Omit<School, 'n'>): string | null {
  const name = clean(s.name, 60);
  if (!name) return 'Escribí el nombre de la escuela.';
  if (![s.min, s.max, s.pass].every(Number.isFinite) || !(s.min < s.pass && s.pass <= s.max))
    return `La nota para aprobar tiene que estar entre ${s.min} y ${s.max}.`;
  if (s.terms.some((t, i) => !t.from || !t.to || t.from >= t.to || (i > 0 && t.from <= s.terms[i - 1]!.to)))
    return 'Revisá las fechas: cada período empieza después de que cierra el anterior.';
  if (id && courses(db).some(c => c.school === id && assessments(db, c.id).some(a => a.term >= s.terms.length)))
    return 'Ya hay evaluaciones en el tercer trimestre. Borralas antes de pasar a cuatrimestres.';
  const old = id ? db.get('school', id) : undefined,
    module = s.module ?? old?.module;
  db.tx(w =>
    w.put('school', id ?? newId(), {
      ...s,
      name,
      place: clean(s.place, 60),
      ...(module ? { module } : {}),
      n: old?.n || nextN(schools(db)),
    }),
  );
  return null;
}
export function deleteSchool(db: Store, id: string) {
  db.tx(w => {
    for (const c of db.by('course', 'school', id)) dropCourse(db, w, c);
    for (const r of db.by('reminder', 'school', id)) w.del('reminder', r.id);
    w.del('school', id);
  });
}
function insertCourse(db: Store, w: Writer, school: string, name: string, subject: string): string {
  const cu = clean(name, 20),
    mat = clean(subject, 50) || 'Sin materia',
    L = db.all('course'),
    mates = L.filter(c => c.school === school && same(c.name, cu)),
    old = mates.find(c => same(c.subject, mat));
  if (old) return old.id;
  // Two subjects in the same course share the student list, so it is loaded once.
  const used = L.map(c => c.color),
    id = newId();
  w.put('course', id, {
    school,
    group: mates[0]?.group ?? newId(),
    name: cu,
    subject: mat,
    color: mates[0]?.color ?? COLORS.find(k => !used.includes(k)) ?? COLORS[L.length % COLORS.length]!,
    slots: [],
    n: nextN(L),
  });
  return id;
}
/** Adds what it understands; returns the pieces it could not read. */
export function addCourses(db: Store, school: string, text: string, subject = ''): { added: number; rest: string } {
  const L = parseCourses(text, subject),
    rest: string[] = [];
  let added = 0;
  db.tx(w => {
    for (const c of L)
      if (c.ok && c.subject) {
        insertCourse(db, w, school, c.name, c.subject);
        added++;
      } else rest.push(c.ok ? c.name : c.text);
  });
  return { added, rest: rest.join(', ') };
}
export function saveCourse(db: Store, id: string, d: { name: string; subject: string; color: Color }) {
  const c = db.get('course', id),
    [p, more] = parseCourses(d.name),
    name = p?.ok && !p.subject && !more ? p.name : clean(d.name, 20),
    subject = clean(d.subject, 50);
  if (!c || !name || !subject) return false;
  db.tx(w => {
    for (const x of db.by('course', 'group', c.group))
      w.patch('course', x.id, { name, color: d.color, ...(x.id === id ? { subject } : {}) });
  });
  return true;
}
export function setSlots(db: Store, id: string, slots: Slot[]) {
  db.tx(w => w.patch('course', id, { slots: [...slots].sort((a, b) => a.day - b.day || a.from.localeCompare(b.from)) }));
}
export const setRoll = (db: Store, course: string, on: boolean) => db.tx(w => w.patch('course', course, { roll: on }));
export function toggleDay(db: Store, id: string, day: number) {
  const c = db.get('course', id);
  if (!c) return;
  const last =
      c.slots.at(-1) ??
      courses(db)
        .filter(x => x.school === c.school)
        .flatMap(x => x.slots)
        .at(-1),
    from = last?.from ?? '07:40';
  setSlots(
    db,
    id,
    c.slots.some(s => s.day === day)
      ? c.slots.filter(s => s.day !== day)
      : [...c.slots, { day, from, to: last?.to ?? addMinutes(from, 2 * moduleOf(schoolOf(db, c))), room: c.slots[0]?.room ?? '' }],
  );
}
/** One more class on a day that already has one, starting where that one ends. */
export function addSlot(db: Store, id: string, day: number) {
  const c = db.get('course', id),
    last = c?.slots.findLast(s => s.day === day);
  if (c && last) setSlots(db, id, [...c.slots, { ...last, from: last.to, to: addMinutes(last.to, moduleOf(schoolOf(db, c))) }]);
}
/** `i` is the place in the course's own slots. A class that starts at another time lasts the same. */
export function changeSlot(db: Store, id: string, i: number, d: { from?: string; modules?: number; room?: string }) {
  const c = db.get('course', id),
    s = c?.slots[i];
  if (!c || !s) return;
  const from = d.from ?? s.from,
    module = moduleOf(schoolOf(db, c)),
    long = minutes(s.to) - minutes(s.from),
    to = d.modules ? addMinutes(from, d.modules * module) : d.from ? addMinutes(from, long > 0 ? long : module) : s.to;
  setSlots(
    db,
    id,
    c.slots.map(x => (x === s ? { ...s, from, to, room: d.room ?? s.room } : x)),
  );
}
export const removeSlot = (db: Store, id: string, i: number) =>
  setSlots(
    db,
    id,
    (db.get('course', id)?.slots ?? []).filter((_, k) => k !== i),
  );
/** Classes made of whole modules keep how many they have; one with its own length is left alone. */
export function setModule(db: Store, school: string, module: number) {
  const s = db.get('school', school);
  if (!s) return;
  const old = moduleOf(s);
  db.tx(w => {
    w.patch('school', school, { module });
    for (const c of db.by('course', 'school', school))
      w.patch('course', c.id, {
        slots: c.slots.map(x => {
          const n = (minutes(x.to) - minutes(x.from)) / old;
          return n > 0 && Number.isInteger(n) ? { ...x, to: addMinutes(x.from, n * module) } : x;
        }),
      });
  });
}
export const slotError = (s: Slot) =>
  !s.from || !s.to ? 'Falta la hora' : minutes(s.to) <= minutes(s.from) ? 'Termina antes de empezar' : null;
function dropCourse(db: Store, w: Writer, c: C) {
  for (const t of [
    'mark',
    'assessment',
    'closure',
    'attendance',
    'roll',
    'topic',
    'reminder',
    'work',
    'content',
    'progress',
    'change',
  ] as const)
    for (const r of db.by(t, 'course' as never, c.id)) w.del(t, r.id);
  w.del('course', c.id);
  if (!db.by('course', 'group', c.group).length) for (const s of everyone(db, c.group)) dropStudent(db, w, s.id);
}
export function deleteCourse(db: Store, id: string) {
  const c = db.get('course', id);
  if (c) db.tx(w => dropCourse(db, w, c));
}

// ---- students ----
function insertStudent(db: Store, w: Writer, group: string, n: Name): string | null {
  const a = clean(n.last, 50),
    b = clean(n.first, 50);
  if (!a && !b) return null;
  const s = { last: a || b, first: a ? b : '' };
  if (db.by('student', 'group', group).some(x => !x.left && same(fullName(x), fullName(s)))) return null;
  const id = newId();
  w.put('student', id, { group, ...s, absences: 0, pending: [], history: [] });
  return id;
}
export const addStudents = (db: Store, group: string, L: Name[]) => db.tx(w => L.filter(n => insertStudent(db, w, group, n)).length);
export function saveStudent(db: Store, id: string, d: Pick<Student, 'last' | 'first' | 'absences' | 'pending' | 'group'>) {
  if (!clean(d.last)) return false;
  db.tx(w =>
    w.patch('student', id, {
      last: clean(d.last, 50),
      first: clean(d.first, 50),
      absences: Math.max(0, Math.floor(d.absences) || 0),
      pending: d.pending.map(p => clean(p, 50)).filter(Boolean),
      group: d.group,
    }),
  );
  return true;
}
export const leaveCourse = (db: Store, id: string, now: Now) => db.tx(w => w.patch('student', id, { left: now.today }));
export const rejoin = (db: Store, id: string) => {
  const s = db.get('student', id);
  if (s) {
    const { id: _, left: __, ...d } = s;
    db.tx(w => w.put('student', id, d));
  }
};
function dropStudent(db: Store, w: Writer, id: string) {
  for (const t of ['mark', 'attendance', 'note', 'work', 'progress', 'planNote', 'change'] as const)
    for (const r of db.by(t, 'student' as never, id)) w.del(t, r.id);
  w.del('plan', id);
  w.del('student', id);
}
export const deleteStudent = (db: Store, id: string) => db.tx(w => dropStudent(db, w, id));

export interface Review extends Name {
  repeated: boolean;
}
/** Names ready to check before saving: known ones out, repeated ones flagged. */
export function reviewNames(db: Store, group: string, L: Name[]): { list: Review[]; known: number } {
  const have = new Set(
      everyone(db, group)
        .filter(s => !s.left)
        .map(s => norm(fullName(s))),
    ),
    seen = new Set<string>(),
    list: Review[] = [];
  let known = 0;
  for (const n of L.slice(0, 120)) {
    const s = { last: clean(n.last, 50), first: clean(n.first, 50) },
      k = norm(fullName(s));
    if (!s.last && !s.first) continue;
    if (have.has(k)) {
      known++;
      continue;
    }
    list.push({ ...s, repeated: seen.has(k) });
    seen.add(k);
  }
  return { list, known };
}
export interface Plan {
  name: string;
  courses: { name: string; subject: string; students: Name[] }[];
}
export function planImport(rows: FullRow[]): Plan[] {
  const S = new Map<string, Plan>();
  for (const r of rows) {
    const p = parseCourses(`${r.course} ${r.subject}`)[0],
      c = p?.ok
        ? { name: p.name, subject: p.subject || 'Sin materia' }
        : { name: clean(r.course, 20), subject: clean(r.subject, 50) || 'Sin materia' },
      k = norm(r.school);
    let s = S.get(k);
    if (!s) S.set(k, (s = { name: clean(r.school, 60), courses: [] }));
    let x = s.courses.find(y => same(y.name, c.name) && same(y.subject, c.subject));
    if (!x) s.courses.push((x = { ...c, students: [] }));
    x.students.push({ last: r.last, first: r.first });
  }
  return [...S.values()];
}
export function runImport(db: Store, plan: Plan[], now: Now): number {
  return db.tx(w => {
    let n = 0;
    for (const p of plan) {
      let id = db.all('school').find(s => same(s.name, p.name))?.id;
      if (!id) {
        id = newId();
        w.put('school', id, {
          name: p.name,
          place: '',
          min: 1,
          max: 10,
          pass: 7,
          terms: defaultTerms(2, now.today),
          n: nextN(db.all('school')),
        });
      }
      for (const c of p.courses) {
        const cid = insertCourse(db, w, id, c.name, c.subject),
          group = db.get('course', cid)!.group;
        for (const s of c.students) if (insertStudent(db, w, group, s)) n++;
      }
    }
    return n;
  });
}

// ---- marks ----
/** Only between digits: "Aus." keeps its dot. */
const DECIMAL = /(?<=\d)\.(?=\d)/;
const writeMark = (w: Writer, course: string, of: string, student: string, v: string) =>
  v ? w.put('mark', markId(of, student), { course, of, student, v }) : w.del('mark', markId(of, student));
export function setMark(db: Store, course: string, of: string, student: string, v: string) {
  db.tx(w => writeMark(w, course, of, student, clean(v, 12).replace(DECIMAL, ',').toUpperCase()));
}
/** The same mark for several students, written once: one change, so one undo. */
export function setMarks(db: Store, course: string, of: string, students: string[], v: string) {
  const x = clean(v, 12).replace(DECIMAL, ',').toUpperCase();
  db.tx(w => students.forEach(student => writeMark(w, course, of, student, x)));
}
/** Pastes a block copied from a spreadsheet, starting at one cell. Returns how many cells changed. */
export function pasteMarks(db: Store, c: C, cols: string[], from: { row: number; col: number }, cells: string[][]): number {
  const st = students(db, c);
  let n = 0;
  db.tx(w =>
    cells.forEach((r, i) =>
      r.forEach((v, j) => {
        const s = st[from.row + i],
          of = cols[from.col + j];
        if (s && of) {
          writeMark(w, c.id, of, s.id, clean(v, 12).replace(DECIMAL, ','));
          n++;
        }
      }),
    ),
  );
  return n;
}
export function useAverages(db: Store, c: C, term: number): number {
  const k = closeKey(c.id, term);
  let n = 0;
  db.tx(w => {
    for (const s of students(db, c)) {
      const a = average(db, c, term, s.id);
      if (a != null && readMark(db, c, k, s.id).kind === 'empty') {
        writeMark(w, c.id, k, s.id, String(Math.round(a)));
        n++;
      }
    }
  });
  return n;
}
export const confirmTerm = (db: Store, course: string, term: number, now: Now) =>
  db.tx(w => w.put('closure', closeKey(course, term), { course, term, on: now.today }));
export const reopenTerm = (db: Store, course: string, term: number) => db.tx(w => w.del('closure', closeKey(course, term)));
export function saveAssessment(
  db: Store,
  id: string | null,
  d: Pick<Assessment, 'course' | 'term' | 'name' | 'date' | 'kind' | 'type'>,
): string | null {
  const name = clean(d.name, 40);
  if (!name) return null;
  const key = id ?? newId();
  const old = id ? db.get('assessment', id) : undefined,
    // A screen that does not know about kinds must not erase one.
    kind = d.kind ?? old?.kind,
    { type: asked = old?.type, ...rest } = d,
    type = clean(asked, 30);
  db.tx(w =>
    w.put('assessment', key, {
      ...rest,
      ...(kind ? { kind } : {}),
      ...(type ? { type } : {}),
      name,
      n: old?.n || nextN(assessments(db, d.course)),
    }),
  );
  return key;
}
export const deleteAssessment = (db: Store, id: string) =>
  db.tx(w => {
    const a = db.get('assessment', id);
    if (!a) return;
    for (const m of db.by('mark', 'course', a.course)) if (m.of === id) w.del('mark', m.id);
    w.del('assessment', id);
  });
/** `to` says, per sheet column: an assessment id, 'new', or 'skip'. */
export function importMarks<S extends { id: string } & Name>(
  db: Store,
  c: C,
  term: number,
  m: SheetMatch<S>,
  to: string[],
  now: Now,
): number {
  return db.tx(w => {
    let n = 0;
    m.cols.forEach((col, i) => {
      let of = to[i];
      if (!of || of === 'skip') return;
      if (of === 'new') {
        of = newId();
        w.put('assessment', of, {
          course: c.id,
          term,
          name: clean(col.name, 40),
          date: now.today,
          n: nextN(db.by('assessment', 'course', c.id)),
        });
      }
      for (const r of m.rows) {
        const v = clean(r.cells[col.c], 12);
        if (r.student && v) {
          writeMark(w, c.id, of, r.student.id, v.replace(DECIMAL, ','));
          n++;
        }
      }
    });
    return n;
  });
}

// ---- daily work ----
export function setAttendance(db: Store, course: string, date: string, student: string, v: AttendanceMark | null, turn = 0) {
  const id = attendanceId(course, date, student, turn);
  db.tx(w => (v ? w.put('attendance', id, { course, date, ...(turn ? { turn } : {}), student, v }) : w.del('attendance', id)));
}
/** Present, absent, late, absent but justified, present again. */
export function cycleAttendance(db: Store, course: string, date: string, student: string, turn = 0) {
  const now = db.get('attendance', attendanceId(course, date, student, turn))?.v;
  setAttendance(db, course, date, student, now === 'A' ? 'T' : now === 'T' ? 'J' : now === 'J' ? null : 'A', turn);
}
export const saveRoll = (db: Store, course: string, date: string, turn = 0) =>
  db.tx(w => w.put('roll', rollId(course, date, turn), { course, date, ...(turn ? { turn } : {}) }));
export const reopenRoll = (db: Store, course: string, date: string, turn = 0) => db.tx(w => w.del('roll', rollId(course, date, turn)));
export function setTopic(db: Store, course: string, date: string, text: string) {
  const t = clean(text, 200),
    id = dayId(course, date);
  db.tx(w => (t ? w.put('topic', id, { course, date, text: t }) : w.del('topic', id)));
}
export function addNote(db: Store, student: string, text: string, now: Now) {
  const t = clean(text, 600);
  if (t) db.tx(w => putNote(w, student, now.today, t));
}
export const deleteNote = (db: Store, id: string) => db.tx(w => w.del('note', id));
export function saveReminder(db: Store, id: string | null, d: Reminder) {
  const title = clean(d.title, 120);
  if (!title || !d.date) return false;
  db.tx(w => w.put('reminder', id ?? newId(), { ...d, title }));
  return true;
}
export const deleteReminder = (db: Store, id: string) => db.tx(w => w.del('reminder', id));
export const setReminderDone = (db: Store, id: string, done: boolean) => db.tx(w => w.patch('reminder', id, { done }));

/** The course used last on this device, for when no class says which one. It is only a place to start: nothing is written in it. */
export const rememberCourse = (db: Store, id: string) => {
  if (db.meta.lastCourse !== id) db.setMeta({ lastCourse: id });
};
export const lastCourse = (db: Store) => db.get('course', db.meta.lastCourse ?? '');

// ---- quick note ----
export type Interpretation =
  { ok: false; text: string } | { ok: true; text: string; done?: string; run?: () => void; open?: { student: string; course: string } };
export function interpret(db: Store, text: string, near: string | null, now: Now): Interpretation | null {
  if (!text.trim()) return null;
  const here = (near && db.get('course', near)) || focus(db, now)?.course,
    L = [...(here ? [here] : []), ...courses(db).filter(c => c.id !== here?.id)];
  for (const c of L) {
    const r = parseQuick(text, students(db, c));
    if (!r) continue;
    const who = `${casualName(r.who)} (${groupName(c)})`,
      id = r.who.id;
    if (r.kind === 'open') return { ok: true, text: `Abrir la ficha de ${who}`, open: { student: id, course: c.id } };
    if (r.kind === 'A' || r.kind === 'T') {
      const v = r.kind;
      return {
        ok: true,
        text: `Marcar ${v === 'A' ? 'ausente' : 'tarde'} a ${who}`,
        done: 'Asistencia guardada',
        run: () => setAttendance(db, c.id, now.today, id, v, turnAt(db, c.id, now)),
      };
    }
    if (r.kind === 'note') {
      const v = r.value;
      return { ok: true, text: `Anotar en ${who}: «${v}»`, done: 'Observación guardada', run: () => addNote(db, id, v, now) };
    }
    const term = currentTerm(db, c, now),
      evs = assessments(db, c.id, term),
      v = r.value,
      school = schoolOf(db, c);
    if (closed(db, c.id, term)) return { ok: false, text: `Las notas de ${groupName(c)} ya están confirmadas` };
    if (!evs.length) return { ok: false, text: `Primero agregá una evaluación en ${courseName(c)}` };
    const e = evs.find(x => readMark(db, c, x.id, id).kind === 'empty') ?? evs.at(-1)!,
      m = parseMark(v, school.min, school.max),
      old = rawMark(db, e.id, id);
    return m.kind === 'error'
      ? { ok: false, text: m.message }
      : {
          ok: true,
          text: `Poner ${v} a ${who} en ${e.name}${old ? `, en lugar de ${old}` : ''}`,
          done: 'Nota guardada',
          run: () => setMark(db, c.id, e.id, id, v),
        };
  }
  return {
    ok: false,
    text: courses(db).length
      ? 'Empezá con el nombre. Si hay dos iguales, sumá el apellido.'
      : 'Primero cargá un curso con sus estudiantes.',
  };
}
export { fmt };
export type { Course };
