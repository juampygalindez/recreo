import { closeKey } from './model.ts';
import { shortDate } from './dates.ts';
import type { C, Now, S } from './queries.ts';
import {
  absences,
  assessments,
  average,
  casualName,
  closed,
  courseName,
  groupName,
  currentTerm,
  fullName,
  markValue,
  notesOf,
  rawMark,
  schoolOf,
  stats,
  students,
  usesRoll,
} from './queries.ts';
import type { Store } from './store.ts';
import { fmt, fmt1, norm, plural } from './text.ts';

export type DocKind = 'planilla' | 'listado' | 'rendimiento';
export const DOCS: { kind: DocKind; title: string; detail: string }[] = [
  { kind: 'planilla', title: 'Planilla de calificaciones', detail: 'Todas las notas del período, promedio y cierre' },
  { kind: 'listado', title: 'Listado de estudiantes', detail: 'Nombres, faltas y materias pendientes' },
  { kind: 'rendimiento', title: 'Informe de rendimiento', detail: 'Aprobación, promedios y qué evaluación costó más' },
];
/** The same list, saying only what this course keeps track of. */
export const docsFor = (db: Store, c: C) =>
  DOCS.map(d => (d.kind === 'listado' && !usesRoll(db, c) ? { ...d, detail: 'Nombres y materias pendientes' } : d));
export interface Doc {
  title: string;
  subtitle: string;
  file: string;
  head: string[];
  rows: (string | number)[][];
}
const round2 = (n: number) => Math.round(n * 100) / 100;
export function document(db: Store, kind: DocKind, c: C, term: number): Doc {
  const school = schoolOf(db, c),
    st = students(db, c),
    draft = kind === 'planilla' && !closed(db, c.id, term),
    P = school.terms[term]!,
    title = DOCS.find(d => d.kind === kind)!.title;
  const base = {
    title,
    subtitle: `${school.name}. ${courseName(c)}. ${P.name} ${P.from.slice(0, 4)}${draft ? '. BORRADOR sin confirmar' : ''}`,
    file: norm(`${title} ${courseName(c)}`).replace(/[^a-z0-9]+/g, '-'),
  };
  if (kind === 'planilla') {
    const evs = assessments(db, c.id, term),
      k = closeKey(c.id, term);
    return {
      ...base,
      head: ['N°', 'Estudiante', ...evs.map(e => e.name), 'Promedio', 'Cierre'],
      rows: st.map((s, i) => {
        const a = average(db, c, term, s.id);
        return [
          i + 1,
          fullName(s),
          ...evs.map(e => markValue(db, c, e.id, s.id) ?? rawMark(db, e.id, s.id)),
          a == null ? '' : round2(a),
          markValue(db, c, k, s.id) ?? '',
        ];
      }),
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
  const x = stats(db, c, term);
  return {
    ...base,
    head: ['Indicador', 'Valor'],
    rows: [
      ['Estudiantes', st.length],
      ['Con notas cargadas', x.list.length],
      ['Promedio general', x.mean == null ? '' : round2(x.mean)],
      ['Aprueban', `${x.passing} (${Math.round((x.passing / (x.list.length || 1)) * 100)}%)`],
      [`No llegan a ${fmt(x.pass)}`, x.below.length],
      ...x.evs.map(v => [`${v.e.name}: por debajo de ${fmt(x.pass)}`, `${v.low} de ${v.n}`]),
      [
        'Para acompañar',
        x.below
          .slice(0, 6)
          .map(a => fullName(a.s))
          .join('; '),
      ],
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
export function draftCourse(db: Store, c: C, now: Now): string {
  const x = stats(db, c, currentTerm(db, c, now)),
    h = x.hardest;
  if (!x.list.length || !h) return `Informe pedagógico de ${courseName(c)}\n\nTodavía no hay notas cargadas en este período.`;
  return `Informe pedagógico de ${courseName(c)}\n\nA la fecha, ${x.passing} de ${x.list.length} estudiantes (${Math.round((x.passing / x.list.length) * 100)}%) alcanzan la nota de aprobación. El promedio general es ${fmt1(x.mean)}.\n\n${h.low ? `La evaluación con mayor dificultad fue «${h.e.name}»: ${h.low} de ${h.n} estudiantes quedaron por debajo de ${fmt(x.pass)}. ` : ''}${
    x.below.length
      ? `Requieren acompañamiento cercano: ${x.below
          .slice(0, 5)
          .map(a => casualName(a.s))
          .join(', ')}.`
      : 'No hay estudiantes por debajo de la nota de aprobación.'
  }${h.low ? `\n\nPropuesta de trabajo: retomar los contenidos de «${h.e.name}» con actividades graduadas y una instancia de reescritura antes del cierre.` : ''}`;
}
export function draftNotes(db: Store, c: C): string {
  const g = new Map<string, string[]>();
  for (const s of students(db, c))
    for (const n of notesOf(db, s.id)) {
      const k = topic(n.text);
      g.set(k, [...(g.get(k) ?? []), `- ${casualName(s)} (${shortDate(n.date)}): ${n.text}`]);
    }
  return g.size
    ? `Observaciones de ${courseName(c)}, por tema\n\n${[...g].map(([k, v]) => `${k}\n${v.join('\n')}`).join('\n\n')}`
    : `Todavía no hay observaciones en ${groupName(c)}. Podés anotarlas desde la ficha de cada estudiante.`;
}
export function draftStudent(db: Store, c: C, s: S, now: Now): string {
  const term = currentTerm(db, c, now),
    P = schoolOf(db, c).terms[term]!,
    pass = schoolOf(db, c).pass,
    p = average(db, c, term, s.id),
    before = term ? markValue(db, c, closeKey(c.id, term - 1), s.id) : null;
  const ms = assessments(db, c.id, term)
      .flatMap(e => {
        const n = markValue(db, c, e.id, s.id);
        return n == null ? [] : [{ e, n }];
      })
      .sort((a, b) => b.n - a.n),
    best = ms[0],
    worst = ms.at(-1),
    notes = notesOf(db, s.id).reverse(),
    first = s.first || s.last;
  return [
    `Informe pedagógico de ${casualName(s)}\n${courseName(c)}`,
    p == null
      ? 'Todavía no tiene notas en este período.'
      : `En el ${P.name} su promedio es ${fmt1(p)}${before != null ? `, frente a un cierre de ${fmt(before)} en el período anterior` : ''}. ${p >= pass ? 'Alcanza' : 'Aún no alcanza'} los objetivos previstos para el período.${best && worst && best.n > worst.n ? ` Su mejor desempeño fue en «${best.e.name}» (${fmt(best.n)}) y el contenido a reforzar es «${worst.e.name}» (${fmt(worst.n)}).` : ''}`,
    [
      usesRoll(db, c) && `Asistencia: registra ${plural(absences(db, s), 'inasistencia', 'inasistencias')}.`,
      s.pending.length > 0 && `Tiene pendiente ${s.pending.join(' y ')}.`,
    ]
      .filter(Boolean)
      .join(' '),
    notes.length ? `Observaciones del período: ${notes.map(n => n.text).join(' ')}` : '',
    p != null && p < pass && worst
      ? `Próximo paso: acordar un plan breve de recuperación sobre «${worst.e.name}» y revisar los avances en dos semanas.`
      : `Próximo paso: proponerle a ${first} un desafío de mayor autonomía para sostener lo logrado.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
