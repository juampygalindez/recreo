import type { Color, Reached, Tables } from './model.ts';
import { attendanceId, closeKey, dayId, markId, progressId, workId } from './model.ts';
import { addDays, daysBetween, weekday } from './dates.ts';
import { EVENTS, noteKind } from './events.ts';
import { Store } from './store.ts';
import { CATEGORIES } from './work.ts';
import { fmt, hash, mean, parseMark } from './text.ts';
import type { Now } from './queries.ts';

/** Invented schools, students and marks. The story happens on a Thursday near the end of term; every date moves with today. */
const DAY = '2026-11-19';
const LAST =
  'Acosta,Aguirre,Álvarez,Benítez,Blanco,Bravo,Cabrera,Cáceres,Castro,Córdoba,Correa,Díaz,Domínguez,Escobar,Farías,Fernández,Ferreyra,Flores,Franco,Giménez,Godoy,Gómez,Herrera,Ibarra,Juárez,Ledesma,López,Luna,Maidana,Medina,Molina,Morales,Moreno,Muñoz,Navarro,Núñez,Ojeda,Ortiz,Paz,Peralta,Pereyra,Ponce,Quiroga,Ramos,Ríos,Rojas,Roldán,Romero,Ruiz,Sosa,Suárez,Toledo,Vega,Vera,Villalba,Zárate'.split(
    ',',
  );
const FIRST =
  'Abril,Agustín,Ámbar,Ana,Bautista,Benjamín,Bianca,Bruno,Camila,Catalina,Ciro,Delfina,Dante,Elena,Emma,Facundo,Felipe,Francesca,Gael,Guadalupe,Ignacio,Isabella,Jazmín,Joaquín,Juana,Julieta,Lautaro,León,Lola,Lucía,Malena,Mateo,Mía,Milagros,Morena,Nahuel,Olivia,Pedro,Pilar,Renata,Rocío,Santino,Sofía,Thiago,Tobías,Uma,Valentín,Zoe'.split(
    ',',
  );
/** Second term marks set by hand: one student going down while passing, one clearly at risk. */
const STORY: Record<string, number[]> = { '3b-7': [9, 9, 6, 5], '3b-17': [5, 4, 4, 3] };
const shuffle = <T>(a: T[], k: number) =>
  a
    .map((v, i) => [hash(i + 1, k, 3), v] as const)
    .sort((x, y) => x[0] - y[0])
    .map(x => x[1]);
const SCHOOLS = [
  { id: 'e14', name: 'E.E.S. N° 14', place: 'Villa Mitre', pass: 7, to: '2026-11-27' },
  { id: 'ist', name: 'Instituto San Telmo', place: 'Centro', pass: 6, to: '2026-11-24' },
  { id: 't3', name: 'Técnica N° 3', place: 'Barrio Norte', pass: 7, to: '2026-12-01' },
];
type Ev = [string, string][];
const COURSES: {
  id: string;
  school: string;
  name: string;
  subject: string;
  n: number;
  color: Color;
  group?: string;
  slots: [number, string, string, string][];
  evs: [Ev, Ev];
  /** Whether attendance is taken; unset leaves it to the rolls. */
  roll?: boolean;
  /** Last classes, by date. */
  topics: [string, string][];
}[] = [
  {
    id: '3b',
    school: 'e14',
    name: '3° B',
    subject: 'Lengua y Literatura',
    n: 28,
    color: 'rosa',
    slots: [
      [1, '09:10', '10:30', ''],
      [4, '07:40', '09:00', 'Aula 12'],
    ],
    topics: [
      ['2026-11-02', 'Texto argumentativo: tesis y argumentos'],
      ['2026-11-05', 'Conectores y contraargumentos'],
      ['2026-11-09', 'La noticia y la crónica: diferencias'],
      ['2026-11-12', 'Crónica periodística: estructura'],
      ['2026-11-16', 'La voz del cronista: primera persona y testimonios'],
    ],
    evs: [
      [
        ['Cuento fantástico', '2026-04-16'],
        ['TP Poesía', '2026-05-21'],
        ['Integradora', '2026-07-02'],
      ],
      [
        ['Texto argumentativo', '2026-08-27'],
        ['TP Reseña', '2026-09-24'],
        ['Oral', '2026-10-22'],
        ['Crónica', '2026-11-12'],
      ],
    ],
  },
  {
    id: '5a',
    school: 'e14',
    name: '5° A',
    subject: 'Literatura',
    n: 24,
    color: 'amarillo',
    roll: false,
    slots: [
      [2, '09:10', '10:30', ''],
      [4, '09:10', '10:30', 'Aula 4'],
    ],
    topics: [
      ['2026-11-03', 'El Boom latinoamericano: autores y época'],
      ['2026-11-05', 'Exposiciones orales'],
      ['2026-11-10', 'Lectura de «Casa tomada»'],
      ['2026-11-12', 'Realismo mágico: contexto'],
    ],
    evs: [
      [
        ['Gauchesca', '2026-04-23'],
        ['Ensayo', '2026-06-18'],
      ],
      [
        ['Vanguardias', '2026-09-03'],
        ['TP Boom', '2026-10-08'],
        ['Oral', '2026-11-05'],
      ],
    ],
  },
  {
    id: '2a',
    school: 'ist',
    name: '2° A',
    subject: 'Prácticas del Lenguaje',
    n: 26,
    color: 'verde',
    roll: true,
    slots: [
      [2, '11:00', '12:20', ''],
      [4, '11:00', '12:20', 'Aula 7'],
    ],
    topics: [
      ['2026-11-03', 'Sujeto y predicado: repaso'],
      ['2026-11-05', 'Policial de enigma y policial negro'],
      ['2026-11-10', 'El cuento policial: indicios'],
      ['2026-11-12', 'Repaso para la integradora'],
      ['2026-11-17', 'Integradora escrita'],
    ],
    evs: [
      [
        ['Narrador', '2026-04-14'],
        ['TP Leyendas', '2026-06-09'],
      ],
      [
        ['Sintaxis', '2026-09-08'],
        ['TP Policial', '2026-10-13'],
        ['Integradora', '2026-11-17'],
      ],
    ],
  },
  {
    id: '4a',
    school: 'ist',
    name: '4° A',
    subject: 'Literatura',
    n: 22,
    color: 'naranja',
    slots: [
      [1, '11:00', '12:20', ''],
      [3, '09:10', '10:30', ''],
    ],
    topics: [
      ['2026-11-04', 'Devolución de la puesta en escena'],
      ['2026-11-09', 'El grotesco criollo'],
      ['2026-11-11', 'Lectura de «Stéfano», acto único'],
      ['2026-11-16', 'Teatro: texto y puesta'],
      ['2026-11-18', 'Las didascalias y el espacio escénico'],
    ],
    evs: [
      [
        ['Tragedia', '2026-05-05'],
        ['Integradora', '2026-07-07'],
      ],
      [
        ['Comedia', '2026-09-15'],
        ['Puesta en escena', '2026-10-27'],
      ],
    ],
  },
  {
    id: '4ac',
    school: 'ist',
    name: '4° A',
    subject: 'Comunicación',
    n: 22,
    color: 'naranja',
    group: '4a',
    slots: [[3, '11:00', '12:20', '']],
    topics: [
      ['2026-10-21', 'Géneros radiales'],
      ['2026-10-28', 'La entrevista'],
      ['2026-11-04', 'Guion de podcast'],
      ['2026-11-11', 'Grabación de los podcasts'],
      ['2026-11-18', 'Escucha y devolución entre grupos'],
    ],
    evs: [
      [
        ['Noticia', '2026-05-12'],
        ['Integradora', '2026-07-08'],
      ],
      [
        ['Publicidad', '2026-09-10'],
        ['Podcast', '2026-11-10'],
      ],
    ],
  },
  {
    id: '1c',
    school: 't3',
    name: '1° C',
    subject: 'Prácticas del Lenguaje',
    n: 30,
    color: 'lila',
    roll: false,
    slots: [
      [4, '13:30', '14:50', 'Aula 2'],
      [5, '09:10', '10:30', ''],
    ],
    topics: [
      ['2026-10-30', 'La descripción de personas'],
      ['2026-11-05', 'Uso de los signos de puntuación'],
      ['2026-11-06', 'Sustantivos y adjetivos'],
      ['2026-11-12', 'Concordancia de género y número'],
      ['2026-11-13', 'Verbos en pretérito: perfecto e imperfecto'],
    ],
    evs: [
      [
        ['Ortografía', '2026-04-28'],
        ['TP Fábulas', '2026-06-16'],
      ],
      [
        ['Descripción', '2026-09-01'],
        ['TP Retrato', '2026-10-20'],
        ['Dictado', ''],
      ],
    ],
  },
];

/** What each course has to reach: the name, whether it is part of the EFI, and how hard it is, from 0 to 1. */
const CONTENTS: Record<string, [string, boolean, number][]> = {
  '3b': [
    ['Reconoce la estructura de la crónica', true, 0.25],
    ['Sostiene una opinión con argumentos', true, 0.5],
    ['Usa conectores al escribir', false, 0.35],
    ['Lee en voz alta con fluidez', true, 0.2],
  ],
  '1c': [
    ['Respeta la concordancia de género y número', true, 0.4],
    ['Usa los signos de puntuación', true, 0.55],
    ['Distingue sustantivos y adjetivos', false, 0.15],
  ],
};

export function demoStore(now: Now): Store {
  const db = new Store(null),
    delta = daysBetween(DAY, now.today),
    day = (d: string) => (d ? addDays(d, delta) : ''),
    turn = weekday(now.today) - weekday(DAY);
  db.tx(w => {
    SCHOOLS.forEach((s, n) =>
      w.put('school', s.id, {
        name: s.name,
        place: s.place,
        min: 1,
        max: 10,
        pass: s.pass,
        n,
        terms: [
          { name: '1er cuatrimestre', from: day('2026-03-09'), to: day('2026-07-17'), remind: 3 },
          { name: '2° cuatrimestre', from: day('2026-08-03'), to: day(s.to), remind: 3 },
        ],
      }),
    );
    COURSES.forEach((c, k) => {
      const group = c.group ?? c.id;
      w.put('course', c.id, {
        school: c.school,
        group,
        name: c.name,
        subject: c.subject,
        color: c.color,
        n: k,
        ...(c.roll == null ? {} : { roll: c.roll }),
        slots: c.slots.map(([d, from, to, room]) => ({ day: (d + turn + 14) % 7, from, to, room })),
      });
      for (const [d, text] of c.topics) w.put('topic', dayId(c.id, day(d)), { course: c.id, date: day(d), text });
      const k0 = COURSES.findIndex(x => x.id === group),
        names = shuffle(FIRST, k0 + 21),
        last = shuffle(LAST, k0 + 5)
          .slice(0, c.n)
          .sort((a, b) => a.localeCompare(b, 'es'));
      const base = last.map((_, i) => 5.3 + hash(i * 3, k0, 13) * 4.2);
      if (!c.group)
        last.forEach((l, i) => {
          const b = base[i]!,
            first = c.id === '1c',
            s: Tables['student'] = {
              group,
              last: l,
              first: names[i]!,
              absences: Math.floor(hash(i, k, 31) ** 2 * 17),
              pending: first ? [] : b < 6 ? ['Matemática', ...(b < 5.6 ? ['Historia'] : [])] : hash(i, k, 77) > 0.93 ? ['Inglés'] : [],
              history: first
                ? []
                : [0, 1].map(j => ({
                    t: String(+now.today.slice(0, 4) - 2 + j),
                    n: Math.max(3, Math.min(10, Math.round(b + (hash(i, k, 40 + j) - 0.5) * 2))),
                  })),
            };
          w.put('student', `${group}-${i}`, s);
        });
      c.evs.forEach((evs, term) => {
        const marks: string[][] = last.map(() => []);
        evs.forEach(([name, date], ei) => {
          const of = `${c.id}-${term}-${ei}`;
          w.put('assessment', of, { course: c.id, term, name, date: day(date), ...(name.startsWith('TP') ? { kind: 'tp' } : {}), n: ei });
          last.forEach((_, i) => {
            const h = hash(i, k * 9 + ei, 50 + term * 7),
              fixed = term ? STORY[`${group}-${i}`]?.[ei] : undefined,
              x =
                fixed ?? Math.max(2, Math.min(10, Math.round((base[i]! + 0.9 + (h - 0.45) * 3.6 - (ei === 1 && term ? 0.7 : 0)) * 2) / 2));
            const gap =
              (of === '3b-1-3' && [3, 9, 14, 20, 25].includes(i)) ||
              of === '2a-1-2' ||
              (of === '4ac-1-1' && [2, 11, 17].includes(i)) ||
              (of === '1c-1-2' && [5, 8, 22, 23].includes(i));
            const v = of === '3b-1-3' && i === 6 ? '75' : !fixed && h > 0.975 ? 'A' : fmt(x);
            marks[i]!.push(v);
            if (!gap) w.put('mark', markId(of, `${group}-${i}`), { course: c.id, of, student: `${group}-${i}`, v });
          });
        });
        const of = closeKey(c.id, term);
        if (!term || c.id === '5a' || c.id === '4a')
          marks.forEach((m, i) =>
            w.put('mark', markId(of, `${group}-${i}`), {
              course: c.id,
              of,
              student: `${group}-${i}`,
              v: String(
                Math.round(
                  mean(
                    m.flatMap(v => {
                      const p = parseMark(v);
                      return p.kind === 'mark' ? p.n : [];
                    }),
                  ) ?? 1,
                ),
              ),
            }),
          );
        if (!term || c.id === '4a') w.put('closure', of, { course: c.id, term, on: day(term ? '2026-11-17' : '2026-07-15') });
      });
    });
    // Coming up, so nobody has a mark yet.
    w.put('assessment', '1c-1-3', { course: '1c', term: 1, name: 'Oral', date: day('2026-11-20'), n: 3 });
    for (const d of ['2026-11-10', '2026-11-12', '2026-11-17'].map(day)) {
      w.put('roll', dayId('2a', d), { course: '2a', date: d });
      w.put('attendance', attendanceId('2a', d, '2a-4'), { course: '2a', date: d, student: '2a-4', v: 'A' });
    }
    const notes: [string, string, string][] = [
      ['3b-3', '2026-10-29', 'Participa mucho en los debates orales y ayuda a su grupo.'],
      ['3b-3', '2026-11-05', 'No entregó el borrador de la crónica.'],
      ['3b-14', '2026-10-15', 'Le cuesta sostener la lectura en voz alta. Acordamos practicar en casa.'],
      ['5a-7', '2026-11-05', 'Excelente exposición oral, muy buen manejo de fuentes.'],
      ['1c-12', '2026-10-27', 'Mejoró la ortografía desde que usa el cuaderno de palabras.'],
    ];
    notes.forEach(([student, d, text], i) => {
      const kind = noteKind(text);
      w.put('note', 'n' + i, { student, date: day(d), text, ...(kind ? { kind } : {}) });
    });
    // Two months of class, so that the example has what to count
    COURSES.forEach((c, k) => {
      if (c.group) return;
      for (let week = 1; week < 8; week++)
        for (let i = 0; i < c.n; i++) {
          const h = hash(i, week, 91 + k),
            kind = h > 0.97 ? 'extra' : h > 0.84 ? 'good' : h < 0.015 ? 'conduct' : h < 0.04 ? 'missing' : h < 0.05 ? 'help' : null;
          if (kind)
            w.put('note', `w${k}.${week}.${i}`, {
              student: `${c.id}-${i}`,
              date: addDays(now.today, -7 * week),
              text: EVENTS[kind].text,
              kind,
            });
        }
    });
    w.put('category', 'yes', { ...CATEGORIES.yes, per: 5, points: 1 });
    COURSES.forEach((c, k) => {
      const dates = c.topics.map(([d]) => day(d));
      dates.forEach((date, j) => {
        for (let i = 0; i < c.n; i++) {
          const h = hash(i, j, 140 + k),
            student = `${c.group ?? c.id}-${i}`;
          if (h < 0.04 && c.id !== '2a')
            w.put('attendance', attendanceId(c.id, date, student), { course: c.id, date, student, v: h < 0.015 ? 'J' : 'A' });
          else w.put('work', workId(c.id, date, student), { course: c.id, date, student, v: h < 0.12 ? 'no' : h < 0.26 ? 'part' : 'yes' });
        }
      });
      (CONTENTS[c.id] ?? []).forEach(([name, efi, hard], n) => {
        const content = `${c.id}-c${n}`;
        w.put('content', content, { course: c.id, name, kind: 'content', ...(efi ? { efi } : {}), n });
        for (let i = 0; i < c.n; i++) {
          const h = hash(i, n, 170 + k),
            student = `${c.id}-${i}`,
            put = (date: string, state: Reached) =>
              w.put('progress', progressId(content, date, student), { content, course: c.id, student, date, state });
          if (h < hard) put(dates[0]!, 'todo');
          // Some of those who had it pending reached it later
          if (h > hard || h < hard / 3) put(dates.at(-2)!, 'done');
          else if (h < hard / 1.5) put(dates.at(-2)!, 'part');
        }
      });
    });
    w.put('plan', '1c-12', {
      student: '1c-12',
      from: day('2026-08-10'),
      goals: [
        { id: 'g1', text: 'Escribir un párrafo de tres oraciones con ayuda de un esquema', contents: ['1c-c1'], done: day('2026-10-27') },
        { id: 'g2', text: 'Revisar su texto con una lista de control', contents: ['1c-c0', '1c-c1'] },
      ],
      focus: ['1c-c0', '1c-c1'],
      adaptations: 'Consignas de a una por vez, más tiempo en las pruebas y letra más grande.',
    });
    w.put('planNote', 'pn1', {
      student: '1c-12',
      date: day('2026-10-27'),
      kind: 'advance',
      text: 'Usó el cuaderno de palabras sin que se lo recordara.',
      goal: 'g1',
    });
    const rem: Tables['reminder'][] = [
      { date: '2026-11-19', title: 'Entregar planificación a dirección', school: 'e14', kind: 'handin', remind: 3 },
      { date: '2026-11-20', title: 'Devolver los TP de 5° A', course: '5a', remind: 1 },
      { date: '2026-11-25', title: 'Informes de trayectoria', school: 'ist', kind: 'handin', remind: 7 },
      { date: '2026-12-03', title: 'Mesa de intensificación', school: 't3', kind: 'retake', remind: 7 },
      { date: '2026-12-10', title: 'Acto de fin de año', school: 'e14', remind: 3 },
    ];
    rem.forEach((r, i) => w.put('reminder', 'r' + i, { ...r, date: day(r.date) }));
  });
  db.forgetUndo();
  return db;
}
