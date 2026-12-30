import { addDays, daysBetween, relative, shortDate, weekday, weekdayLong, weekdayShort } from './dates.ts';
import type { AssessmentKind } from './model.ts';
import type { A, Action, C, CalendarItem, Level, Now, S } from './queries.ts';
import {
  assessments,
  average,
  calendar,
  casualName,
  closed,
  closesOn,
  corrected,
  courseName,
  courses,
  currentTerm,
  due,
  followsPlan,
  groupName,
  issues,
  kindOf,
  level,
  readMark,
  schoolOf,
  streaks,
  students,
  tasks,
  turnsOn,
  unloaded,
} from './queries.ts';
import type { Store } from './store.ts';
import { norm, fmt, fmt1, mean, plural } from './text.ts';

// ---- what happened in class ----
const topics = (db: Store, c: C) => db.by('topic', 'course', c.id).sort((a, b) => b.date.localeCompare(a.date));
export function lastClass(db: Store, c: C, now: Now): { date: string; topic: string } | null {
  const t = topics(db, c).find(t => t.date < now.today);
  return t ? { date: t.date, topic: t.text } : null;
}
export function previousClassDate(db: Store, c: C, now: Now): string | null {
  for (let i = 1; i <= 14; i++) {
    const d = addDays(now.today, -i);
    if (turnsOn(db, c.id, d).length) return d;
  }
  return null;
}
export const recentTopics = (db: Store, c: C, now: Now, n = 5): { date: string; text: string }[] =>
  topics(db, c)
    .filter(t => t.date <= now.today)
    .slice(0, n)
    .map(t => ({ date: t.date, text: t.text }));
export const nextAssessments = (db: Store, c: C, now: Now, n = 3): { a: A; kind: AssessmentKind; days: number }[] =>
  assessments(db, c.id)
    .filter(a => a.date >= now.today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, n)
    .map(a => ({ a, kind: kindOf(a), days: daysBetween(now.today, a.date) }));

// ---- how each student is doing ----
export interface StudentState {
  average: number | null;
  level: Level;
  trend: 'up' | 'down' | 'flat' | null;
  missing: A[];
  /** Was away for these: pending to retake. */
  absentAt: A[];
  marks: { a: A; n: number }[];
  flag: 'risk' | 'watch' | 'ok' | 'new';
  why: string;
  /** Follows a PPI: the marks are shown and never judged against the course. */
  own: boolean;
}
/** "TP 2", "TP 2 y Prueba 1", "TP 2, Prueba 1 y 2 más". */
const names = (L: A[]) => {
  const n = L.map(a => a.name),
    shown = n.length > 3 ? [...n.slice(0, 2), `${n.length - 2} más`] : n;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} y ${shown.at(-1)}` : (shown[0] ?? '');
};
const lacks = (L: A[]) => `le ${L.length > 1 ? 'faltan' : 'falta'} ${names(L)}`;
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** The last two marks against the ones before them. */
function swing(marks: { n: number }[]) {
  if (marks.length < 3) return null;
  return { from: mean(marks.slice(0, -2).map(m => m.n))!, to: mean(marks.slice(-2).map(m => m.n))! };
}
export function studentState(db: Store, c: C, s: S, now: Now): StudentState {
  return db.memo(`state/${c.id}/${s.id}/${now.today}`, () => {
    const term = currentTerm(db, c, now),
      pass = schoolOf(db, c).pass,
      marks: { a: A; n: number }[] = [],
      missing: A[] = [],
      absentAt: A[] = [];
    for (const a of assessments(db, c.id, term)) {
      const m = readMark(db, c, a.id, s.id);
      if (m.kind === 'mark') marks.push({ a, n: m.n });
      else if (m.kind === 'absent') absentAt.push(a);
      else if (m.kind === 'empty' && due(db, c, a, now.today) && corrected(db, c, a)) missing.push(a);
    }
    const avg = average(db, c, term, s.id),
      w = swing(marks),
      trend = !w ? null : w.to - w.from >= 1 ? 'up' : w.from - w.to >= 1 ? 'down' : 'flat',
      last = marks.at(-1),
      low = marks.slice(-2),
      under = marks.length >= 2 && avg! < pass,
      twoLow = low.length === 2 && low.every(m => m.n < pass),
      single = marks.length === 1 && last!.n < pass,
      own = followsPlan(db, s.id),
      summary = avg == null ? 'Todavía sin notas' : `Promedio ${fmt1(avg)} en ${plural(marks.length, 'nota', 'notas')}`;
    const flag: StudentState['flag'] =
      !own && (under || twoLow)
        ? 'risk'
        : missing.length || absentAt.length || (!own && (trend === 'down' || single))
          ? 'watch'
          : marks.length
            ? 'ok'
            : 'new';
    let why = summary;
    if (flag === 'risk') {
      if (!under) why = `Dos notas bajas seguidas: ${fmt(low[0]!.n)} y ${fmt(low[1]!.n)}`;
    } else if (missing.length) why = capital(lacks(missing));
    else if (absentAt.length) why = `Debe recuperar ${names(absentAt)}`;
    else if (own) why = summary;
    else if (trend === 'down')
      why = `Bajó: venía de ${fmt1(w!.from)} y ${last!.n < w!.from ? `sacó ${fmt(last!.n)}` : `ahora promedia ${fmt1(w!.to)}`}`;
    else if (single) why = `Sacó ${fmt(last!.n)} en ${last!.a.name}`;
    return { average: avg, level: own ? 'none' : level(db, c, avg), trend: own ? null : trend, own, missing, absentAt, marks, flag, why };
  });
}
export function courseMood(db: Store, c: C, now: Now) {
  const L = students(db, c).map(s => studentState(db, c, s, now)),
    count = (f: StudentState['flag']) => L.filter(x => x.flag === f).length;
  return {
    total: L.length,
    risk: count('risk'),
    watch: count('watch'),
    ok: count('ok'),
    fresh: count('new'),
    average: mean(L.flatMap(x => x.average ?? [])),
  };
}

// ---- what deserves the teacher's attention ----
export interface Watch {
  id: string;
  kind: 'ungraded' | 'missing' | 'risk' | 'drop' | 'topic' | 'soon' | 'scale' | 'absences';
  /** Higher goes first. */
  weight: number;
  course: C;
  student?: S;
  title: string;
  detail: string;
  button: string;
  action: Action;
}
const WEIGHT = { scale: 90, today: 80, missing: 70, topic: 60, ungraded: 50, risk: 40, drop: 30, absences: 20, later: 10 };
/** `also` is how an item reads when it is added to another one about the same student. */
type Found = Watch & { also?: string };

function marksToWatch(db: Store, c: C, now: Now, out: Found[]) {
  const term = currentTerm(db, c, now),
    course = c.id,
    all = students(db, c),
    name = courseName(c);
  if (closed(db, course, term) || schoolOf(db, c).terms[term]!.from > now.today) return;
  issues(db, c, term, now).forEach((i, n) => {
    if (i.kind !== 'scale' || (i.action.do !== 'mark' && i.action.do !== 'setMark')) return;
    out.push({
      id: `scale.${course}.${i.action.of}.${i.action.student}.${n}`,
      kind: 'scale',
      weight: WEIGHT.scale,
      course: c,
      student: db.get('student', i.action.student)!,
      title: i.text,
      detail: name,
      button: i.button,
      action: i.action,
      also: 'tiene una nota fuera de escala',
    });
  });

  const few = new Set<string>();
  for (const a of assessments(db, course, term)) {
    if (!due(db, c, a, now.today)) continue;
    const empty = all.filter(s => readMark(db, c, a.id, s.id).kind === 'empty');
    if (!empty.length) continue;
    const base = {
      course: c,
      action: { do: 'mark', course, of: a.id, student: empty[0]!.id } as const,
    };
    if (!corrected(db, c, a)) {
      // Today's is still being taken.
      if (a.date < now.today)
        out.push({
          ...base,
          id: `ungraded.${course}.${a.id}`,
          kind: 'ungraded',
          weight: WEIGHT.ungraded,
          title: `${a.name} sin corregir`,
          detail: `${groupName(c)}, se tomó ${relative(a.date, now.today)}`,
          button: 'Poner notas',
        });
    } else if (empty.length <= 5 || empty.length < all.length * 0.3) few.add(a.id);
    else
      out.push({
        ...base,
        id: `ungraded.${course}.${a.id}`,
        kind: 'ungraded',
        weight: WEIGHT.ungraded,
        title: `${a.name}: faltan ${plural(empty.length, 'nota', 'notas')}`,
        detail: name,
        button: 'Completar',
      });
  }

  for (const s of all) {
    const x = studentState(db, c, s, now),
      who = casualName(s),
      one = { course: c, student: s },
      see = { button: 'Ver', action: { do: 'student', student: s.id, course } as const },
      missing = x.missing.filter(a => few.has(a.id)),
      w = swing(x.marks);
    if (missing.length)
      out.push({
        ...one,
        id: `missing.${course}.${s.id}`,
        kind: 'missing',
        weight: WEIGHT.missing,
        title: `A ${who} ${lacks(missing)}`,
        detail: name,
        button: 'Poner nota',
        action: { do: 'mark', course, of: missing[0]!.id, student: s.id },
        also: lacks(missing),
      });
    if (x.flag === 'risk') {
      const also = x.average! < schoolOf(db, c).pass ? `está en ${fmt1(x.average)}` : 'sacó dos notas bajas seguidas';
      out.push({
        ...one,
        ...see,
        id: `risk.${course}.${s.id}`,
        kind: 'risk',
        weight: WEIGHT.risk,
        title: `${who} ${also}`,
        detail: `${x.why}, ${name}`,
        also,
      });
    } else if (x.trend === 'down' && x.average! >= schoolOf(db, c).pass) {
      const also = `bajó de ${fmt1(w!.from)} a ${fmt1(w!.to)}`;
      out.push({
        ...one,
        ...see,
        id: `drop.${course}.${s.id}`,
        kind: 'drop',
        weight: WEIGHT.drop,
        title: `${who} ${also}`,
        detail: name,
        also,
      });
    }
  }
}

function classesToWatch(db: Store, c: C, now: Now, out: Found[]) {
  const course = c.id,
    name = courseName(c);
  for (const { a, days } of nextAssessments(db, c, now, Infinity)) {
    if (days > 3) break;
    out.push({
      id: `soon.${course}.${a.id}`,
      kind: 'soon',
      weight: days <= 1 ? WEIGHT.today : WEIGHT.later,
      course: c,
      title: `${days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `El ${weekdayLong(weekday(a.date))}`}: ${a.name}`,
      detail: name,
      button: 'Ver',
      action: { do: 'course', course, tab: 'notas' },
    });
  }
  // Only to who writes topics, and not about holidays.
  const d = previousClassDate(db, c, now),
    P = schoolOf(db, c).terms[currentTerm(db, c, now)]!,
    written = topics(db, c);
  if (d && daysBetween(d, now.today) <= 7 && d >= P.from && d <= P.to && written.length && !written.some(t => t.date === d))
    out.push({
      id: `topic.${course}.${d}`,
      kind: 'topic',
      weight: WEIGHT.topic,
      course: c,
      title: `¿Qué diste el ${weekdayLong(weekday(d))}?`,
      detail: name,
      button: 'Anotar',
      action: { do: 'course', course, tab: 'lista' },
    });
  for (const s of streaks(db, c, now))
    out.push({
      id: `absences.${course}.${s.id}`,
      kind: 'absences',
      weight: WEIGHT.absences,
      course: c,
      student: s,
      title: `${casualName(s)} faltó tres clases seguidas`,
      detail: `${groupName(c)}, conviene avisar a preceptoría`,
      button: 'Ver',
      action: { do: 'student', student: s.id, course },
      also: 'faltó tres clases seguidas',
    });
}

/** Everything worth a look, most useful first, one item per student and course. */
export function watchList(db: Store, now: Now): Watch[] {
  return db.memo('watch/' + now.today, () => {
    const found: Found[] = [];
    for (const c of courses(db)) {
      marksToWatch(db, c, now, found);
      classesToWatch(db, c, now, found);
    }
    // The keys once per item: comparing words by locale is slow on the phone and this runs after every change
    const closes = new Map(courses(db).map(c => [c.id, closesOn(db, c, now)])),
      ranked = found.map(w => ({ w, by: `${closes.get(w.course.id)} ${norm(w.student ? casualName(w.student) : w.title)}` }));
    ranked.sort((a, b) => b.w.weight - a.w.weight || (a.by < b.by ? -1 : +(a.by > b.by)));
    const seen = new Map<string, Watch>(),
      out: Watch[] = [];
    for (const {
      w: { also, ...w },
    } of ranked) {
      const key = w.student && `${w.course.id}/${w.student.id}`,
        first = key ? seen.get(key) : undefined;
      if (!first) {
        out.push(w);
        if (key) seen.set(key, w);
      } else if (first.kind === 'scale') first.detail += `. Además ${also}`;
      else first.title += `${first.title.includes(' y ') ? '; además ' : ' y '}${also}`;
    }
    return out;
  });
}
export const watchOf = (db: Store, c: C, now: Now) => watchList(db, now).filter(w => w.course.id === c.id);

// ---- what is coming ----
/** The next dates within two weeks. Today's and the pending ones are on the page already. */
export function comingUp(db: Store, now: Now, n = 3): CalendarItem[] {
  const pending = new Set(tasks(db, now).map(t => t.id)),
    until = addDays(now.today, 14),
    closing = courses(db).flatMap(c => (pending.has('w' + c.id) ? `${c.school} ${closesOn(db, c, now)}` : []));
  return calendar(db)
    .filter(i => i.date > now.today && i.date <= until && !i.done && !pending.has(i.id))
    .filter(i => i.kind !== 'close' || !closing.includes(`${i.school} ${i.date}`))
    .slice(0, n);
}
const OFFERED = ['Oral', 'Recuperatorio', 'Carpeta'];
/** The words to call an assessment: the ones used in any course, most used first, then the ones offered. */
export function typeChoices(db: Store): string[] {
  const used = new Map<string, { word: string; n: number }>();
  // By id, so that the last way of writing a word is the one that stays
  for (const a of courses(db)
    .flatMap(c => assessments(db, c.id))
    .sort((a, b) => a.id.localeCompare(b.id))) {
    if (!a.type) continue;
    const k = norm(a.type);
    used.set(k, { word: capital(a.type), n: (used.get(k)?.n ?? 0) + 1 });
  }
  return [...[...used.values()].sort((a, b) => b.n - a.n).map(x => x.word), ...OFFERED.filter(x => !used.has(norm(x)))];
}

// ---- phone notifications ----
/** A lock screen is public: counts, never names. */
function weekBeforeClosing(db: Store, now: Now) {
  return courses(db).flatMap(c => {
    const term = currentTerm(db, c, now),
      on = addDays(closesOn(db, c, now), -7);
    if (on < now.today || closed(db, c.id, term)) return [];
    const risk = students(db, c).filter(s => studentState(db, c, s, now).flag === 'risk').length,
      empty = unloaded(db, c, term, now.today),
      body = [
        risk && plural(risk, 'estudiante en riesgo', 'estudiantes en riesgo'),
        empty && plural(empty, 'nota sin cargar', 'notas sin cargar'),
      ]
        .filter(Boolean)
        .join(', ');
    return body ? [{ id: `week.${c.id}.${term}`, on, title: `Cierra en una semana: ${groupName(c)}`, body }] : [];
  });
}
/** One warning for all the assessments of a date. Only counts and courses: their names are free text and could name somebody. */
function dayBeforeAssessments(db: Store) {
  const days = new Map<string, C[]>();
  for (const c of courses(db)) for (const a of assessments(db, c.id)) if (a.date) days.set(a.date, [...(days.get(a.date) ?? []), c]);
  return [...days].map(([date, L]) => ({
    id: `eve.${date}`,
    on: addDays(date, -1),
    title: L.length > 1 ? `Mañana hay ${L.length} evaluaciones` : 'Mañana hay una evaluación',
    body: `${[...new Set(L.map(courseName))].join(', ')}: ${weekdayShort(weekday(date))} ${shortDate(date)}`,
  }));
}
/** Phone notifications to have scheduled: a morning notice per reminder and per term close, one the day before assessments, and a warning a week before closing. */
export const notices = (db: Store, now: Now) =>
  [
    ...calendar(db)
      .filter(i => i.kind !== 'assessment' && !i.done)
      .map(i => ({
        id: i.id,
        on: addDays(i.date, -(i.remind ?? 0)),
        title: i.title,
        body: [i.school && db.get('school', i.school)?.name, shortDate(i.date)].filter(Boolean).join(', '),
      })),
    ...dayBeforeAssessments(db),
    ...weekBeforeClosing(db, now),
  ]
    .filter(n => n.on >= now.today)
    .sort((a, b) => a.on.localeCompare(b.on));

const SAME: Partial<Record<Watch['kind'], (n: number) => string>> = {
  missing: n => `A ${n} estudiantes les falta una nota`,
  risk: n => `${n} estudiantes en riesgo`,
  drop: n => `${n} estudiantes bajaron sus notas`,
  absences: n => `${n} estudiantes con faltas seguidas`,
};
/** The watch list for a glance: three or more of the same in one course become a single line. */
export const digest = (db: Store, now: Now): Watch[] =>
  db.memo(`digest/${now.today}`, () => {
    const groups = new Map<string, Watch[]>();
    for (const w of watchList(db, now)) {
      const k = SAME[w.kind] ? `${w.course.id}/${w.kind}` : w.id;
      groups.set(k, [...(groups.get(k) ?? []), w]);
    }
    return [...groups].flatMap(([id, L]) => {
      const first = L[0]!,
        course = first.course;
      if (L.length < 3) return L;
      const names = L.slice(0, 2).map(w => w.student!.last);
      return [
        {
          ...first,
          id,
          title: SAME[first.kind]!(L.length),
          detail: `${groupName(course)}: ${names.join(', ')} y ${L.length - 2} más`,
          button: 'Ver',
          action: { do: 'course', course: course.id, tab: 'gente' } as Action,
        },
      ].map(({ student: _, ...w }) => w);
    });
  });
