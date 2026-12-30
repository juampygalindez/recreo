import { closeKey } from './model.ts';
import { contentCounts, pendingContents, progressOf, reached, REACHED_WORDS, contents } from './contents.ts';
import { monthName, shortDate } from './dates.ts';
import { EVENTS } from './events.ts';
import { handIns, periodOf, presence, type Period } from './insights.ts';
import type { C, Now, S } from './queries.ts';
import {
  absences,
  assessments,
  average,
  casualName,
  closed,
  courseName,
  currentTerm,
  followsPlan,
  fullName,
  groupName,
  markValue,
  notesOf,
  rawMark,
  schoolOf,
  stats,
  students,
  usesRoll,
} from './queries.ts';
import { timeline, type Entry, type EntryKind } from './records.ts';
import type { Store } from './store.ts';
import { fmt, fmt1, mean, norm, plural } from './text.ts';
import { category, categories, dailySheet, workTally } from './work.ts';

export type DocKind = 'planilla' | 'listado' | 'rendimiento' | 'asistencia' | 'diario' | 'pendientes' | 'individual';
export interface DocInfo {
  kind: DocKind;
  title: string;
  detail: string;
}
/** The documents of a whole course. */
export const DOCS: DocInfo[] = [
  { kind: 'planilla', title: 'Planilla de calificaciones', detail: 'Todas las notas del período, promedio y cierre' },
  { kind: 'listado', title: 'Listado de estudiantes', detail: 'Nombres, faltas y materias pendientes' },
  { kind: 'rendimiento', title: 'Informe de rendimiento', detail: 'Aprobación, promedios y notas de cada evaluación' },
  { kind: 'asistencia', title: 'Planilla de asistencia', detail: 'Fecha por fecha: A ausente, J justificada, T tarde, y los totales' },
  { kind: 'diario', title: 'Seguimiento diario', detail: 'El signo de cada clase, los totales y los puntos' },
  { kind: 'pendientes', title: 'Contenidos pendientes', detail: 'Quién tiene qué sin lograr, desde cuándo y qué falta' },
];
/** The one of a single student. */
export const STUDENT_DOC: DocInfo = {
  kind: 'individual',
  title: 'Registro individual',
  detail: 'Notas, asistencia, trabajo, contenidos y observaciones, por fecha',
};
export const docInfo = (kind: DocKind) => (kind === 'individual' ? STUDENT_DOC : DOCS.find(d => d.kind === kind)!);
/** The same list, saying only what this course keeps track of. */
export const docsFor = (db: Store, c: C) =>
  DOCS.filter(d => d.kind !== 'asistencia' || usesRoll(db, c) || db.by('work', 'course', c.id).length > 0).map(d =>
    d.kind === 'listado' && !usesRoll(db, c) ? { ...d, detail: 'Nombres y materias pendientes' } : d,
  );
type Cells = (string | number)[];
export interface Doc {
  title: string;
  subtitle: string;
  file: string;
  head: string[];
  rows: Cells[];
  /** Too wide for an upright page. */
  landscape?: boolean;
  /** For paper, when the dates do not fit one page: the same table cut in blocks, each with the names. */
  parts?: { title: string; head: string[]; rows: Cells[] }[];
  /** Said instead of the table when nothing was recorded. */
  empty?: string;
}
/** How many date columns fit beside the names on a landscape page. */
export const DATES_PER_PAGE = 24;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Students by dates, with their totals. Numbers and names lead every block. */
function byDates(dates: { date: string; head: string }[], totals: string[], rows: { name: string; cells: string[]; sums: Cells }[]) {
  const table = (from: number, to: number, sums: boolean) => ({
    head: ['N°', 'Estudiante', ...dates.slice(from, to).map(d => d.head), ...(sums ? totals : [])],
    rows: rows.map((r, i): Cells => [i + 1, r.name, ...r.cells.slice(from, to), ...(sums ? r.sums : [])]),
  });
  const whole = { ...table(0, dates.length, true), landscape: true };
  if (dates.length + totals.length <= DATES_PER_PAGE) return whole;
  const parts: NonNullable<Doc['parts']> = [];
  for (let from = 0, to = 0; from < dates.length; from = to) {
    const month = dates[from]!.date.slice(0, 7);
    while (to < dates.length && to - from < DATES_PER_PAGE && dates[to]!.date.startsWith(month)) to++;
    parts.push({ title: monthName(month), ...table(from, to, false) });
  }
  parts.push({ title: 'Totales', ...table(0, 0, true) });
  return { ...whole, parts };
}
const TYPES: Record<EntryKind, string> = {
  work: 'Trabajo en clase',
  attendance: 'Asistencia',
  mark: 'Nota',
  note: 'Observación',
  content: 'Contenido',
};
const detailOf = (e: Entry) => (e.kind === 'note' ? e.detail : e.kind === 'content' && e.detail ? `${e.title}. ${e.detail}` : e.title);
/** Since when a content has been looked at and not reached. */
const since = (db: Store, content: string, student: string) => {
  const L = progressOf(db, content, student),
    done = L.findIndex(p => p.state === 'done');
  return L[(done < 0 ? L.length : done) - 1]!.date;
};

/** `term` null is the whole year. The individual one needs a student. */
export function document(db: Store, kind: DocKind, c: C, term: number | null, student?: string): Doc {
  const school = schoolOf(db, c),
    st = students(db, c),
    P = periodOf(db, c, term),
    title = docInfo(kind).title,
    s = student ? db.get('student', student) : undefined,
    dated = kind !== 'listado' && kind !== 'pendientes',
    draft = kind === 'planilla' && P.terms.some(t => !closed(db, c.id, t));
  const base = {
    title,
    subtitle: [
      school.name,
      courseName(c),
      ...(s ? [fullName(s)] : []),
      dated ? P.name : 'Al día de hoy',
      ...(draft ? ['BORRADOR sin confirmar'] : []),
    ].join('. '),
    file: norm(`${title} ${courseName(c)} ${s ? fullName(s) : ''}`)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
  };
  const nameOf = (t: number) => school.terms[t]!.name,
    year = P.terms.length > 1;
  if (kind === 'planilla') {
    const groups = P.terms.map(t => ({ t, k: closeKey(c.id, t), evs: assessments(db, c.id, t) })),
      head = groups.flatMap(g => [
        ...g.evs.map(e => e.name),
        year ? `Promedio ${nameOf(g.t)}` : 'Promedio',
        year ? `Cierre ${nameOf(g.t)}` : 'Cierre',
      ]);
    return {
      ...base,
      ...(head.length > 8 ? { landscape: true } : {}),
      head: ['N°', 'Estudiante', ...head],
      rows: st.map((s, i) => [
        i + 1,
        fullName(s),
        ...groups.flatMap(g => {
          const a = average(db, c, g.t, s.id);
          return [
            ...g.evs.map(e => markValue(db, c, e.id, s.id) ?? rawMark(db, e.id, s.id)),
            a == null ? '' : round2(a),
            markValue(db, c, g.k, s.id) ?? '',
          ];
        }),
      ]),
    };
  }
  if (kind === 'listado') {
    const roll = usesRoll(db, c);
    return {
      ...base,
      head: ['N°', 'Estudiante', ...(roll ? ['Faltas'] : []), 'Materias pendientes'],
      rows: st.map((s, i) => [i + 1, fullName(s), ...(roll ? [absences(db, s)] : []), s.pending.join(', ')]),
    };
  }
  if (kind === 'asistencia') {
    const p = presence(db, c, P.from, P.to),
      // Absences brought from before the app have no date: they only belong to the year
      undated = term == null && st.some(s => s.absences);
    return {
      ...base,
      ...byDates(
        p.sessions.map(k => ({ date: k.date, head: shortDate(k.date) + (k.turn ? ` (${k.turn + 1})` : '') })),
        ['Ausencias', 'Justificadas', 'Tarde', ...(undated ? ['Sin fecha'] : [])],
        p.rows.map(r => ({
          name: fullName(r.s),
          cells: r.marks,
          sums: [r.away, r.justified, r.late, ...(undated ? [r.s.absences] : [])],
        })),
      ),
      ...(p.sessions.length || undated ? {} : { empty: 'No hay asistencia registrada en este período.' }),
    };
  }
  if (kind === 'diario') {
    const sheet = dailySheet(db, c, P.from, P.to);
    return {
      ...base,
      ...byDates(
        sheet.dates.map(date => ({ date, head: shortDate(date) })),
        ['+', 'P', '-', 'Puntos'],
        sheet.rows.map(r => ({
          name: fullName(r.s),
          cells: r.cells,
          sums: [r.tally.plus, r.tally.part, r.tally.minus, r.tally.points],
        })),
      ),
      ...(sheet.dates.length ? {} : { empty: 'No hay nada en el registro diario de este período.' }),
    };
  }
  if (kind === 'pendientes') {
    const rows = st.flatMap(s =>
      pendingContents(db, c, s.id).map(({ content, p }): Cells => [
        fullName(s),
        content.name,
        REACHED_WORDS[p.state],
        shortDate(since(db, content.id, s.id)),
        p.text ?? '',
      ]),
    );
    return {
      ...base,
      head: ['Estudiante', 'Contenido', 'Estado', 'Desde', 'Qué falta trabajar'],
      rows,
      ...(rows.length ? {} : { empty: 'No hay contenidos pendientes.' }),
    };
  }
  if (kind === 'individual') {
    const rows = s
      ? timeline(db, { ...s, id: student! })
          .filter(e => !e.course || e.course.id === c.id)
          .filter(e =>
            // An assessment without a date still belongs to its term
            e.date ? e.date >= P.from && e.date <= P.to : P.terms.includes(db.get('assessment', e.of!)?.term ?? -1),
          )
          .reverse()
          .map((e): Cells => [shortDate(e.date), TYPES[e.kind], detailOf(e)])
      : [];
    return {
      ...base,
      head: ['Fecha', 'Tipo', 'Detalle'],
      rows,
      ...(rows.length ? {} : { empty: 'No hay nada registrado en este período.' }),
    };
  }
  const by = P.terms.map(t => ({ t, x: stats(db, c, t) }));
  return {
    ...base,
    head: ['Indicador', 'Valor'],
    rows: [
      ['Estudiantes', st.length],
      ...by.flatMap(({ t, x }) => {
        const at = year ? `${nameOf(t)}: ` : '';
        return [
          [`${at}con notas cargadas`, x.list.length],
          [`${at}promedio general`, x.mean == null ? '' : round2(x.mean)],
          [`${at}con ${fmt(x.pass)} o más`, `${x.passing} (${Math.round((x.passing / (x.list.length || 1)) * 100)}%)`],
          [`${at}con menos de ${fmt(x.pass)}`, x.below.length],
          ...x.evs.map(v => [`${v.e.name}: por debajo de ${fmt(x.pass)}`, `${v.low} de ${v.n}`]),
        ].map(([a, b]): Cells => [String(a)[0]!.toUpperCase() + String(a).slice(1), b!]);
      }),
    ],
  };
}

const topic = (t: string) => {
  const n = norm(t);
  return /falt|ausent|preceptor/.test(n)
    ? 'Asistencia'
    : /entreg|tp|carpeta|tarea|borrador/.test(n)
      ? 'Entregas'
      : /lectura|ortograf|escrib|escritura|palabras/.test(n)
        ? 'Lectura y escritura'
        : /particip|debate|oral|companer|exposic/.test(n)
          ? 'Participación'
          : 'Otras';
};
const MINE = 'Apreciación del docente:\n';
const NOTHING = 'Todavía no hay nada registrado en este período.';
const report = (head: string, parts: string[]) => [head, ...(parts.some(Boolean) ? parts.filter(Boolean) : [NOTHING]), MINE].join('\n\n');
const lines = (title: string, L: string[]) => (L.length ? `${title}:\n${L.map(x => `- ${x}`).join('\n')}` : '');
const within = (P: Period) => (x: { date: string }) => x.date >= P.from && x.date <= P.to;
/** An observation in the teacher's own words, not the line one touch writes. */
const worded = (n: { text: string; kind?: keyof typeof EVENTS }) => !n.kind || n.text !== EVENTS[n.kind].text;
const signs = (db: Store, by: Record<string, number>) =>
  categories(db)
    .concat(Object.keys(by).flatMap(id => (category(db, id)?.off ? [category(db, id)!] : [])))
    .flatMap(k => (by[k.id] ? [`${k.name} (${k.mark}): ${by[k.id]}`] : []))
    .join(', ');
const noted = (n: Record<keyof typeof EVENTS, number>) => {
  const L = Object.entries(n).flatMap(([k, v]) => (v ? [`${EVENTS[k as keyof typeof EVENTS].name}: ${v}`] : []));
  return L.length ? `Anotaciones: ${L.join(', ')}.` : '';
};

/** Facts of a course for a period: without a term, the current one; null is the whole year. */
export function draftCourse(db: Store, c: C, now: Now, term: number | null = currentTerm(db, c, now)): string {
  const P = periodOf(db, c, term),
    school = schoolOf(db, c),
    st = students(db, c),
    ids = new Set(st.map(s => s.id));
  const marks = P.terms.map(t => {
    const x = stats(db, c, t),
      closing = st.flatMap(s => (followsPlan(db, s.id) ? [] : (markValue(db, c, closeKey(c.id, t), s.id) ?? [])));
    if (!x.list.length && !closing.length) return '';
    const n = x.list.length;
    return [
      `${school.terms[t]!.name}:`,
      n
        ? `Promedio general ${fmt1(x.mean)}. ${x.passing} de ${plural(n, 'estudiante', 'estudiantes')} con notas ${x.passing === 1 || n === 1 ? 'tiene' : 'tienen'} promedio de ${fmt(x.pass)} o más.`
        : '',
      closing.length ? `Promedio de las notas de cierre: ${fmt1(mean(closing))}.` : '',
      ...x.evs.map(
        v =>
          `- ${v.e.name} (${shortDate(v.e.date)}): ${plural(v.n, 'nota', 'notas')}, promedio ${fmt1(v.mean)}, ${v.low} por debajo de ${fmt(x.pass)}.`,
      ),
    ]
      .filter(Boolean)
      .join('\n');
  });
  const t0 = P.terms[0]!,
    before = t0 ? st.flatMap(s => (followsPlan(db, s.id) ? [] : (markValue(db, c, closeKey(c.id, t0 - 1), s.id) ?? []))) : [];
  const p = presence(db, c, P.from, P.to),
    at =
      p.tracked && p.percent != null
        ? `Asistencia: ${p.percent}% de presencias sobre lo registrado en ${plural(p.sessions.length, 'clase', 'clases')}. ${plural(p.away, 'inasistencia', 'inasistencias')}, ${plural(p.justified, 'justificada', 'justificadas')}; ${plural(p.late, 'llegada tarde', 'llegadas tarde')}.`
        : '';
  const by: Record<string, number> = {};
  for (const w of db.by('work', 'course', c.id).filter(within(P))) if (ids.has(w.student)) by[w.v] = (by[w.v] ?? 0) + 1;
  const kinds = { good: 0, extra: 0, missing: 0, conduct: 0, help: 0 },
    said: { date: string; line: string }[] = [];
  for (const s of st)
    for (const n of notesOf(db, s.id).filter(within(P))) {
      if (n.kind) kinds[n.kind]++;
      if (worded(n)) said.push({ date: n.date, line: `${shortDate(n.date)}, ${casualName(s)}: ${n.text}` });
    }
  const h = handIns(db, c, term, now),
    looked = contentCounts(db, c).flatMap(x => {
      const n = (L: S[]) => L.filter(s => !followsPlan(db, s.id)).length,
        [done, part, todo] = [n(x.done), n(x.part), n(x.todo)];
      return done + part + todo ? [`${x.content.name}: logrado ${done}, en proceso ${part}, pendiente ${todo}`] : [];
    });
  const parts = [
    ...marks,
    before.length ? `Evolución: el ${school.terms[t0 - 1]!.name} cerró con un promedio de ${fmt1(mean(before))}.` : '',
    at,
    Object.keys(by).length ? `Registro diario: ${signs(db, by)}.` : '',
    noted(kinds),
    h.total ? `TP ya corregidos: ${h.delivered} de ${h.total} entregas (cuenta como entregado el que tiene nota).` : '',
    lines('Contenidos, al día de hoy', looked),
    lines(
      'Observaciones',
      said.sort((a, b) => a.date.localeCompare(b.date)).map(x => x.line),
    ),
  ];
  return report(`Informe pedagógico de ${courseName(c)}\n${P.name}. ${plural(st.length, 'estudiante', 'estudiantes')}.`, parts);
}
export function draftNotes(db: Store, c: C, term?: number | null): string {
  const P = term === undefined ? null : periodOf(db, c, term),
    g = new Map<string, string[]>();
  for (const s of students(db, c))
    for (const n of notesOf(db, s.id)) {
      if (P && !within(P)(n)) continue;
      const k = topic(n.text);
      g.set(k, [...(g.get(k) ?? []), `- ${casualName(s)} (${shortDate(n.date)}): ${n.text}`]);
    }
  return g.size
    ? `Observaciones de ${courseName(c)}, por tema\n\n${[...g].map(([k, v]) => `${k}\n${v.join('\n')}`).join('\n\n')}`
    : `Todavía no hay observaciones en ${groupName(c)}. Podés anotarlas desde la ficha de cada estudiante.`;
}
/** Facts about one student: nothing is compared with the pass mark, and nothing is said about them. */
export function draftStudent(db: Store, c: C, s: S, now: Now, term: number | null = currentTerm(db, c, now)): string {
  const P = periodOf(db, c, term),
    school = schoolOf(db, c);
  // The assessments with a number, in order: the first and the last tell the evolution
  const graded: { name: string; date: string; v: string }[] = [],
    marks = P.terms.map(t => {
      const L = assessments(db, c.id, t).flatMap(e => {
          const v = rawMark(db, e.id, s.id);
          if (!v) return [];
          // Without a date it cannot be told whether it was the first or the last
          if (e.date && markValue(db, c, e.id, s.id) != null) graded.push({ name: e.name, date: e.date, v });
          return [`- ${e.name}${e.date ? ` (${shortDate(e.date)})` : ''}: ${v}`];
        }),
        avg = average(db, c, t, s.id),
        close = rawMark(db, closeKey(c.id, t), s.id);
      if (!L.length && !close) return '';
      return [`Notas del ${school.terms[t]!.name}:`, ...L, avg == null ? '' : `Promedio: ${fmt1(avg)}.`, close ? `Cierre: ${close}.` : '']
        .filter(Boolean)
        .join('\n');
    });
  const t0 = P.terms[0]!,
    before = t0 ? rawMark(db, closeKey(c.id, t0 - 1), s.id) : '',
    one = (x: { name: string; date: string; v: string }) => `${x.v} (${x.name}${x.date ? `, ${shortDate(x.date)}` : ''})`,
    evolution = [
      before ? `El ${school.terms[t0 - 1]!.name} cerró con ${before}.` : '',
      graded.length > 1 ? `Primera nota del período: ${one(graded[0]!)}. Última: ${one(graded.at(-1)!)}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  const p = presence(db, c, P.from, P.to),
    mine = p.rows.find(r => r.s.id === s.id),
    undated = usesRoll(db, c) ? s.absences : 0,
    there = !!mine && p.tracked && mine.recorded > 0,
    attendance = [
      there &&
        `Asistencia: registra ${plural(mine.away, 'inasistencia', 'inasistencias')}${mine.justified ? `, ${plural(mine.justified, 'justificada', 'justificadas')}` : ''}${mine.late ? ` y ${plural(mine.late, 'llegada tarde', 'llegadas tarde')}` : ''}.`,
      undated > 0 &&
        `${there ? 'Además, ' : 'Asistencia: '}${plural(undated, 'inasistencia cargada', 'inasistencias cargadas')} sin fecha.`,
      s.pending.length > 0 && `Tiene pendiente ${s.pending.join(' y ')}.`,
    ]
      .filter(Boolean)
      .join(' ');
  const w = workTally(db, c.id, s.id, P.from, P.to),
    daily = Object.keys(w.by).length
      ? `Registro diario: ${signs(db, w.by)}.${w.points ? ` Según las equivalencias: ${plural(w.points, 'punto', 'puntos')}.` : ''}`
      : '';
  const notes = notesOf(db, s.id).filter(within(P)).reverse(),
    kinds = { good: 0, extra: 0, missing: 0, conduct: 0, help: 0 };
  for (const n of notes) if (n.kind) kinds[n.kind]++;
  const done = contents(db, c.id).flatMap(x => {
      const p = reached(db, x.id, s.id);
      return p?.state === 'done' && within(P)(p) ? [`${x.name} (${shortDate(p.date)})`] : [];
    }),
    open = pendingContents(db, c, s.id).map(
      ({ content, p }) =>
        `${content.name}: ${REACHED_WORDS[p.state].toLowerCase()} desde ${shortDate(since(db, content.id, s.id))}${p.text ? `. Falta trabajar: ${p.text}` : ''}`,
    );
  return report(`Informe pedagógico de ${casualName(s)}\n${courseName(c)}. ${P.name}.`, [
    ...marks,
    evolution ? `Evolución: ${evolution}` : '',
    attendance,
    daily,
    noted(kinds),
    lines(
      'Observaciones',
      notes.filter(worded).map(n => `${shortDate(n.date)}: ${n.text}`),
    ),
    lines('Contenidos logrados en el período', done),
    lines('Contenidos pendientes, al día de hoy', open),
  ]);
}
