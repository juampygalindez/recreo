import { describe, expect, test } from 'vitest';
import * as r from './index.ts';

// A Thursday, after class
const now = { today: '2026-11-19', time: '18:00' };

function setup() {
  const db = new r.Store();
  const school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '3A Lengua, 2B Historia');
  const [a, b] = r.courses(db) as [r.C, r.C];
  r.addStudents(db, a.group, [
    { last: 'Benítez', first: 'Sofía' },
    { last: 'Gómez', first: 'Bruno' },
    { last: 'Vázquez', first: 'Ximena' },
    { last: 'Paz', first: 'Ciro' },
    { last: 'Fernández', first: 'Juan Pablo' },
    { last: 'De la Fuente', first: 'Agustín' },
    { last: 'Ríos', first: 'Uma' },
    { last: 'Sosa', first: 'Sol' },
    { last: 'Herrera', first: 'Yamila' },
  ]);
  r.addStudents(db, b.group, [{ last: 'Luna', first: 'Tomás' }]);
  const ev = r.saveAssessment(db, null, { course: a.id, term: 1, name: 'Prueba 2', date: '2026-11-10', kind: 'eval' })!;
  const tp = r.saveAssessment(db, null, { course: a.id, term: 1, name: 'TP Fábulas', date: '2026-11-12', kind: 'tp' })!;
  r.setRoll(db, a.id, true);
  db.forgetUndo();
  return { db, a, b, ev, tp };
}
type World = ReturnType<typeof setup>;
const parse = (w: World, text: string, of?: string) => r.parseVoice(w.db, text, w.a.id, now, of);
/** One line per item: kind, who or what, and the detail that matters. */
const lines = (d: r.VoiceDraft) =>
  d.items.map(x => `${x.kind} ${x.title}${['mark', 'absent', 'late'].includes(x.kind) ? '' : ` | ${x.detail}`}${x.problem ? ' !' : ''}`);

const B = 'Benítez, Sofía',
  G = 'Gómez, Bruno',
  X = 'Vázquez, Ximena',
  P = 'Paz, Ciro';

const table: [string, string[], string?][] = [
  ['benítez ocho', [`mark ${B}: 8`]],
  ['sofía siete y medio', [`mark ${B}: 7,5`]],
  ['bruno 7 y medio', [`mark ${G}: 7,5`]],
  ['bruno siete coma cinco', [`mark ${G}: 7,5`]],
  ['bruno siete con cincuenta', [`mark ${G}: 7,5`]],
  ['bruno 8,50', [`mark ${G}: 8,5`]],
  ['bruno diez', [`mark ${G}: 10`]],
  ['bruno un ocho', [`mark ${G}: 8`]],
  ['ximena se sacó un nueve', [`mark ${X}: 9`]],
  ['jimena vasquez tiene seis', [`mark ${X}: 6`]],
  ['venites ocho', [`mark ${B}: 8`]],
  ['benites ocho bruno nueve', [`mark ${B}: 8`, `mark ${G}: 9`]],
  ['gomez bruno seis', [`mark ${G}: 6`]],
  ['agustín de la fuente siete', ['mark De la Fuente, Agustín: 7']],
  ['llamila herrera ocho', ['mark Herrera, Yamila: 8']],
  ['juan pablo nueve', ['mark Fernández, Juan Pablo: 9']],
  ['paz ocho sol siete', [`mark ${P}: 8`, 'mark Sosa, Sol: 7']],
  ['bruno ausente', [`absent ${G}: ausente`]],
  ['bruno no vino', [`absent ${G}: ausente`]],
  ['hoy faltó bruno', [`absent ${G}: ausente`]],
  ['faltaron bruno y sofía', [`absent ${G}: ausente`, `absent ${B}: ausente`]],
  ['bruno y sofía llegaron tarde', [`late ${G}: tarde`, `late ${B}: tarde`]],
  ['sofía llegó tarde', [`late ${B}: tarde`]],
  ['bruno no trajo la carpeta', [`note ${G} | No trajo la carpeta`]],
  ['bruno no trajo la carpeta sofía participó mucho', [`note ${G} | No trajo la carpeta`, `note ${B} | Participó mucho`]],
  ['bruno molestó a sofía', [`note ${G} | Molestó a sofía`]],
  ['bruno faltó entregar el tp', [`note ${G} | Faltó entregar el tp`]],
  ['ponele un siete a bruno', [`mark ${G}: 7`]],
  ['un ocho para sofía', [`mark ${B}: 8`]],
  ['anotale a sofía que participó muy bien', [`note ${B} | Participó muy bien`]],
  ['tema fracciones bruno no trajo la carpeta', ['topic Tema de hoy | Fracciones', `note ${G} | No trajo la carpeta`]],
  ['ayer vimos porcentajes', ['topic Tema de ayer | Porcentajes']],
  ['bueno bruno ocho', [`mark ${G}: 8`]],
  ['en tercero a bruno 8', [`mark ${G}: 8`]],
  ['bruno no entendió el tema', [`note ${G} | No entendió el tema`]],
  ['bruno aprobó', [`note ${G} | Aprobó`]],
  ['bruno tiene 3 materias', [`note ${G} | Tiene 3 materias`]],
  ['tema ecuaciones de segundo grado', ['topic Tema de hoy | Ecuaciones de segundo grado']],
  ['el tema de hoy fue la revolución de mayo', ['topic Tema de hoy | La revolución de mayo']],
  ['hoy vimos fracciones bruno ocho', ['topic Tema de hoy | Fracciones', `mark ${G}: 8`]],
  ['dimos la célula y sus partes', ['topic Tema de hoy | La célula y sus partes']],
  ['prueba de fracciones el jueves', ['assessment Prueba de fracciones | Evaluación nueva, 26 nov']],
  [
    'evaluación de la célula para el 12 de marzo',
    ['assessment Evaluación de la célula | Evaluación nueva, 12 mar, fuera del 2° cuatrimestre'],
  ],
  ['tp 3 para el lunes', ['assessment TP 3 | Trabajo práctico nuevo, 23 nov']],
  ['trabajo práctico de mitos la semana que viene', ['assessment TP de mitos | Trabajo práctico nuevo, 26 nov']],
  ['mañana hay prueba de verbos', ['assessment Prueba de verbos | Evaluación nueva, 20 nov']],
  ['prueba de verbos', ['assessment Prueba de verbos | Evaluación nueva, sin fecha']],
  ['recordame llevar las fotocopias pasado mañana', ['reminder Llevar las fotocopias | Aviso para el 21 nov']],
  ['acordate de hablar con la mamá de bruno el 25', ['reminder Hablar con la mamá de bruno | Aviso para el 25 nov']],
  ['avisame que tengo reunión', ['reminder Tengo reunión | Aviso para mañana']],
];

test.each(table)('%s', (text, expected, rest = '') => {
  const d = parse(setup(), text);
  expect(lines(d)).toEqual(expected);
  expect(d.rest).toBe(rest);
});

test('the corridor note: everything lands in one breath and saves as one change', () => {
  const w = setup();
  const d = parse(w, 'benítez ocho sofía siete y medio bruno no trajo la carpeta tema ecuaciones de segundo grado');
  expect(lines(d)).toEqual([
    `mark ${B}: 8`,
    `mark ${B}: 7,5`,
    `note ${G} | No trajo la carpeta`,
    'topic Tema de hoy | Ecuaciones de segundo grado',
  ]);
  expect(d.items[1]!.detail).toBe('Prueba 2, en lugar de 8');
  expect(r.saveVoice(w.db, d.items)).toBe(4);
  const sofia = d.items[0]!.student!;
  expect(r.rawMark(w.db, w.ev, sofia.id)).toBe('7,5');
  expect(r.topicOf(w.db, w.a.id, now.today)).toBe('Ecuaciones de segundo grado');
  expect(w.db.all('note')).toHaveLength(1);
  expect(w.db.undo()).toBe(true);
  expect([w.db.all('mark'), w.db.all('note'), w.db.all('topic')]).toEqual([[], [], []]);
  expect(w.db.canUndo).toBe(false);
});

test('thirty marks in one breath', () => {
  const db = new r.Store();
  const school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '3A Lengua');
  const c = r.courses(db)[0]!;
  const names =
    'Ana Bruno Carla Dario Elena Fabian Gina Hugo Irene Julian Karen Lucas Marta Nicolas Olga Pedro Quimey Rocio Simon Tamara Ulises Valeria Walter Ximena Yamila Zoe Abril Benjamin Candela Delfina'.split(
      ' ',
    );
  r.addStudents(
    db,
    c.group,
    names.map(first => ({ last: `${first}ez`, first })),
  );
  r.saveAssessment(db, null, { course: c.id, term: 1, name: 'Prueba 1', date: now.today });
  db.forgetUndo();
  const d = r.parseVoice(db, names.map((n, i) => `${n.toLowerCase()} ${['seis', 'siete', 'ocho'][i % 3]}`).join(' '), c.id, now);
  expect(d.items.filter(x => x.write)).toHaveLength(30);
  expect(d.rest).toBe('');
  expect(r.saveVoice(db, d.items)).toBe(30);
  expect(db.all('mark')).toHaveLength(30);
  db.undo();
  expect(db.all('mark')).toHaveLength(0);
});

test('two that fit are offered, and the choice writes', () => {
  const w = setup();
  r.addStudents(w.db, w.a.group, [{ last: 'Luna', first: 'Sofía' }]);
  const d = parse(w, 'sofía nueve');
  expect(d.items[0]!.problem).toContain('¿Quién es?');
  expect(d.items[0]!.write).toBeUndefined();
  expect(d.items[0]!.options!.map(r.fullName)).toEqual([B, 'Luna, Sofía']);
  const luna = d.items[0]!.options![1]!;
  const picked = r.parseVoice(w.db, 'sofía nueve', w.a.id, now, null, { [d.items[0]!.key]: luna.id });
  expect(lines(picked)).toEqual(['mark Luna, Sofía: 9']);
  r.saveVoice(w.db, picked.items);
  expect(r.rawMark(w.db, w.ev, luna.id)).toBe('9');
  // The full name is not ambiguous
  expect(lines(parse(w, 'sofía benítez nueve'))).toEqual([`mark ${B}: 9`]);
});

test('out of scale, closed term and no assessment keep the item without a write', () => {
  const w = setup();
  const out = parse(w, 'bruno 75').items[0]!;
  expect(out.problem).toBe('75 está fuera de la escala 1 a 10. ¿Era 7,5?');
  expect(out.write).toBeUndefined();
  r.confirmTerm(w.db, w.a.id, 1, now);
  expect(parse(w, 'bruno 8').items[0]!.problem).toContain('confirmadas');
  const none = r.parseVoice(w.db, 'en segundo b tomás ocho', w.a.id, now);
  expect(none.course!.id).toBe(w.b.id);
  expect(none.of).toBeNull();
  expect(none.items[0]!.problem).toContain('Primero agregá una evaluación');
});

test('which assessment gets the marks', () => {
  const w = setup();
  // The first of the term with that mark empty
  expect(parse(w, 'bruno 8').of!.id).toBe(w.ev);
  const bruno = parse(w, 'bruno 8').items[0]!.student!;
  r.setMark(w.db, w.a.id, w.ev, bruno.id, '6');
  expect(parse(w, 'bruno 8').items[0]!.detail).toBe('TP Fábulas');
  expect(parse(w, 'bruno 8', w.ev).items[0]!.detail).toBe('Prueba 2, en lugar de 6');
  for (const text of ['en la prueba 2 bruno 8', 'bruno 8 en la prueba dos', 'prueba 2 bruno 8', 'en la prueba bruno 8']) {
    const d = parse(w, text);
    expect([text, d.of!.id, d.items.length, d.rest]).toEqual([text, w.ev, 1, '']);
  }
  for (const text of ['notas del tp fábulas bruno 8', 'en el trabajo práctico de fábulas bruno 8'])
    expect(parse(w, text).of!.id).toBe(w.tp);
});

test('a second topic is added to the first', () => {
  const w = setup();
  r.setTopic(w.db, w.a.id, now.today, 'Repaso.');
  const d = parse(w, 'tema fracciones hoy vimos decimales');
  expect(d.items[0]!.detail).toBe('Fracciones. Se agrega a lo que ya estaba anotado');
  r.saveVoice(w.db, d.items);
  expect(r.topicOf(w.db, w.a.id, now.today)).toBe('Repaso. Fracciones. Decimales');
});

test('rows are the same the screens write', () => {
  const w = setup();
  const d = parse(w, 'bruno ausente sofía llegó tarde tp 3 para el lunes recordame corregir');
  r.saveVoice(w.db, d.items);
  const id = d.items[0]!.student!.id;
  expect(r.attendance(w.db, w.a.id, now.today, id, r.turnAt(w.db, w.a.id, now))).toBe('A');
  expect(w.db.all('roll')).toEqual([]);
  expect(w.db.all('assessment').find(a => a.name === 'TP 3')).toMatchObject({ kind: 'tp', term: 1, date: '2026-11-23', n: 3 });
  expect(w.db.all('reminder')[0]).toMatchObject({ title: 'Corregir', date: '2026-11-20' });
});

describe('nothing to work with', () => {
  test('empty class', () => {
    const db = new r.Store();
    const school = r.addSchool(db, 'EES 1', now)!;
    r.addCourses(db, school, '3A Lengua');
    const d = r.parseVoice(db, 'bruno ocho', null, now);
    expect([d.items, d.rest]).toEqual([[], 'bruno ocho']);
  });
  test('no courses', () => {
    const db = new r.Store();
    const d = r.parseVoice(db, 'tema fracciones recordame comprar tizas', null, now);
    expect(d.course).toBeNull();
    expect(d.items.map(x => [x.kind, !!x.write])).toEqual([
      ['topic', false],
      ['reminder', true],
    ]);
    expect(r.parseVoice(db, 'bruno ocho', null, now).rest).toBe('bruno ocho');
    expect(r.parseVoice(db, '', null, now)).toMatchObject({ items: [], rest: '' });
  });
  test('text with nothing usable comes back whole', () => {
    const w = setup();
    expect(parse(w, 'qué calor hace en el aula').rest).toBe('qué calor hace en el aula');
    // A name with nothing said about it is not swallowed
    expect(parse(w, 'bruno').rest).toBe('bruno');
    expect(parse(w, 'pereyra ocho bruno 9').rest).toBe('pereyra ocho');
  });
});

test('no spoken word disappears', () => {
  const w = setup();
  const text = 'bueno zarlanga benítez ocho xilofón faltaron bruno y ximena tema verbos recordame murciélagos el viernes';
  const d = parse(w, text);
  const seen = r.norm([d.rest, ...d.items.flatMap(x => [x.said, x.title, x.detail])].join(' '));
  for (const word of r
    .norm(text)
    .split(' ')
    .filter(x => !['bueno', 'y', 'el', 'viernes'].includes(x)))
    expect(seen).toContain(word);
  expect(d.rest).toBe('bueno zarlanga · xilofón');
});

test('hints for the recognizer', () => {
  const w = setup();
  const h = r.voiceHints(w.db, w.a);
  expect(h).toEqual(expect.arrayContaining(['tema', 'ausente', 'TP', 'Benítez', 'Sofía']));
  expect(h.length).toBeLessThanOrEqual(100);
});

test('without a roll, who was missing stays as a note', () => {
  const w = setup();
  r.setRoll(w.db, w.a.id, false);
  const d = parse(w, 'faltó bruno, sofía llegó tarde');
  expect(lines(d)).toEqual([`note ${G} | Faltó a clase`, `note ${B} | Llegó tarde`]);
  r.saveVoice(w.db, d.items);
  expect(w.db.all('attendance')).toHaveLength(0);
  expect(w.db.all('note').map(n => n.text)).toEqual(['Faltó a clase', 'Llegó tarde']);
});

test('a note keeps the name of the assessment it talks about', () => {
  const w = setup();
  expect(lines(parse(w, 'a sofía le falta entregar el trabajo de fábulas'))).toEqual([
    `note ${B} | Le falta entregar el trabajo de fábulas`,
  ]);
  expect(lines(parse(w, 'bruno no trajo la carpeta en la prueba 2 sofía ocho'))).toEqual([
    `note ${G} | No trajo la carpeta`,
    `mark ${B}: 8`,
  ]);
  expect(lines(parse(w, 'explicamos fracciones'))).toEqual(['topic Tema de hoy | Fracciones']);
});

// The way it comes out between two classes, without a single comma
const spoken: [string, string[], string?][] = [
  // From the phone: what nobody claimed never goes to the next student
  [
    'bruno seis y una no rindió en el recreo ciro le pegó a otro hay que llamar a la mamá de bruno el lunes',
    [
      `mark ${G}: 6`,
      'mark Ríos, Uma: ausente',
      'note Paz, Ciro | En el recreo le pegó a otro',
      'reminder Llamar a la mamá de bruno | Aviso para el 23 nov',
    ],
  ],
  ['zarlanga no rindió en el recreo ciro le pegó a otro', ['note Paz, Ciro | En el recreo le pegó a otro'], 'zarlanga no rindió'],
  ['una ocho bruno siete', ['mark Ríos, Uma: 8', `mark ${G}: 7`]],
  ['ponele una nota ocho a bruno', [`mark ${G}: 8`]],
  ['a bruno hay que ayudarlo con la lectura', [`note ${G} | Hay que ayudarlo con la lectura`]],
  ['pero', []],
  ['siete para sofía y ocho para bruno', ['mark Benítez, Sofía: 7', 'mark Gómez, Bruno: 8']],
  ['siete para sofía ocho para bruno nueve para ximena', ['mark Benítez, Sofía: 7', 'mark Gómez, Bruno: 8', 'mark Vázquez, Ximena: 9']],
  ['ocho sofía siete bruno', ['mark Benítez, Sofía: 8', 'mark Gómez, Bruno: 7']],
  ['ocho sofía bruno siete', ['mark Gómez, Bruno: 7'], 'ocho sofía'],
  ['sofía y bruno los dos ocho', ['mark Benítez, Sofía: 8', 'mark Gómez, Bruno: 8']],
  ['sofía ocho no perdón nueve', ['mark Benítez, Sofía: 9']],
  ['cambiá la nota de bruno a seis', ['mark Gómez, Bruno: 6']],
  ['bruno aprobó con ocho', ['mark Gómez, Bruno: 8']],
  ['bruno siete cincuenta', ['mark Gómez, Bruno: 7,5']],
  ['bruno seis y sofía también', ['mark Gómez, Bruno: 6', 'mark Benítez, Sofía: 6']],
  ['bruno no entregó el tp y sofía tampoco', ['note Gómez, Bruno | No entregó el tp', 'note Benítez, Sofía | No entregó el tp']],
  ['sofía ocho en el tp y siete en la prueba', ['mark Benítez, Sofía: 8', 'mark Benítez, Sofía: 7']],
  ['bruno estuvo ausente en la prueba 2', ['mark Gómez, Bruno: ausente']],
  ['sofi ocho juampi nueve', ['mark Benítez, Sofía: 8', 'mark Fernández, Juan Pablo: 9']],
  ['la prueba de sofía estuvo muy bien le puse nueve', ['note Benítez, Sofía | La prueba estuvo muy bien', 'mark Benítez, Sofía: 9']],
  ['bruno se sacó un uno porque se copió', ['mark Gómez, Bruno: 1', 'note Gómez, Bruno | Se copió']],
  ['bruno faltó mucho este mes', ['note Gómez, Bruno | Faltó mucho este mes']],
  ['bruno faltó por enfermedad', ['absent Gómez, Bruno: ausente', 'note Gómez, Bruno | Faltó por enfermedad']],
  ['faltaron tres sofía bruno y uma', ['absent Benítez, Sofía: ausente', 'absent Gómez, Bruno: ausente', 'absent Ríos, Uma: ausente']],
  ['hoy no vinieron ni sofía ni bruno', ['absent Benítez, Sofía: ausente', 'absent Gómez, Bruno: ausente']],
  ['ponele ausente a bruno', ['absent Gómez, Bruno: ausente']],
  ['no faltó nadie', ['present Están todos | Asistencia de hoy']],
  [
    'no entregaron el trabajo bruno sofía y ximena',
    [
      'note Gómez, Bruno | No entregaron el trabajo',
      'note Benítez, Sofía | No entregaron el trabajo',
      'note Vázquez, Ximena | No entregaron el trabajo',
    ],
  ],
  ['en el recreo bruno le pegó a un compañero', ['note Gómez, Bruno | En el recreo le pegó a un compañero']],
  ['hablé con la mamá de bruno', ['note Gómez, Bruno | Hablé con la mamá']],
  ['muy bien sofía', ['note Benítez, Sofía | Muy bien']],
  [
    'hoy leímos un cuento de borges y después hicimos una actividad',
    ['topic Tema de hoy | Leímos un cuento de borges', 'topic Tema de hoy | Hicimos una actividad. Se agrega a lo que ya estaba anotado'],
  ],
  ['en la clase de hoy vimos el cuento policial', ['topic Tema de hoy | El cuento policial']],
  ['el lunes vimos oraciones subordinadas', ['topic Tema del 16 nov | Oraciones subordinadas']],
  ['hoy vimos los números del uno al diez', ['topic Tema de hoy | Los números del uno al diez']],
  ['hoy no di clase porque hubo paro', ['topic Tema de hoy | No di clase porque hubo paro']],
  [
    'hoy vimos la guerra tarea leer la página dos el viernes tomo prueba de verbos',
    [
      'topic Tema de hoy | La guerra',
      'topic Tema de hoy | Tarea: leer la página dos. Se agrega a lo que ya estaba anotado',
      'assessment Prueba de verbos | Evaluación nueva, 20 nov',
    ],
  ],
  [
    'terminamos el quijote y la semana que viene empezamos poesía',
    ['topic Tema de hoy | Terminamos el quijote', 'reminder Empezamos poesía | Aviso para el 26 nov'],
  ],
  ['hay que llamar a la mamá de bruno el lunes', ['reminder Llamar a la mamá de bruno | Aviso para el 23 nov']],
  ['el viernes hay reunión de padres', ['reminder Reunión de padres | Aviso para mañana']],
  ['el tp de mitos se entrega el 30 de noviembre', ['assessment TP de mitos | Trabajo práctico nuevo, 30 nov']],
  ['el martes es el recuperatorio', ['assessment Recuperatorio | Evaluación nueva, 24 nov']],
];
test.each(spoken)('as spoken: %s', (text, expected, rest = '') => {
  const d = parse(setup(), text);
  expect(lines(d)).toEqual(expected);
  expect(d.rest).toBe(rest);
});

test('a mark for everyone only reaches who has none', () => {
  const w = setup();
  const id = (first: string) => w.db.all('student').find(s => s.first === first)!.id;
  r.setMark(w.db, w.a.id, w.ev, id('Uma'), '10');
  const d = parse(w, 'en la prueba 2 sofía nueve todos siete menos bruno que tiene cuatro');
  expect(r.saveVoice(w.db, d.items)).toBe(3);
  const mark = (first: string) => r.rawMark(w.db, w.ev, id(first));
  expect(['Uma', 'Sofía', 'Bruno', 'Ximena', 'Sol'].map(mark)).toEqual(['10', '9', '4', '7', '7']);
  w.db.undo();
  expect(['Uma', 'Sofía', 'Ximena'].map(mark)).toEqual(['10', '', '']);
});

test('a mark can be taken back by voice', () => {
  const w = setup();
  const bruno = w.db.all('student').find(s => s.first === 'Bruno')!.id;
  expect(parse(w, 'borrá la nota de bruno').items[0]!.problem).toBe('No tiene una nota para borrar.');
  r.setMark(w.db, w.a.id, w.ev, bruno, '6');
  const d = parse(w, 'borrá la nota de bruno');
  expect(d.items[0]!.detail).toBe('Prueba 2, tiene 6');
  r.saveVoice(w.db, d.items);
  expect(r.rawMark(w.db, w.ev, bruno)).toBe('');
});

test('what was not understood is settled with one touch', () => {
  const w = setup();
  const sofia = w.db.all('student').find(s => s.first === 'Sofía')!.id;
  const settle = (text: string, what: string) => {
    const [x] = parse(w, text).loose;
    const d = r.parseVoice(w.db, text, w.a.id, now, null, { [x!.key]: what });
    expect([d.rest, d.loose]).toEqual(['', []]);
    return lines(d);
  };
  expect(settle('qué calor hace en el aula', 'topic')).toEqual(['topic Tema de hoy | Qué calor hace en el aula']);
  expect(settle('qué calor hace en el aula', 'reminder')).toEqual(['reminder Qué calor hace en el aula | Aviso para mañana']);
  expect(settle('qué calor hace en el aula', sofia)).toEqual([`note ${B} | Qué calor hace en el aula`]);
  // A name that was heard wrong keeps its mark
  expect(settle('pereyra ocho bruno 9', sofia)).toEqual([`mark ${B}: 8`, `mark ${G}: 9`]);
});

test('of what the recognizer heard, the one that makes sense', () => {
  const w = setup();
  const best = (heard: string[], before = '') => r.bestHeard(w.db, before, heard, w.a.id, now);
  expect(best(['uno ocho', 'bruno ocho', 'bueno ocho'])).toBe('bruno ocho');
  expect(best(['bruno ocho', 'bruno 8'])).toBe('bruno ocho');
  expect(best(['siente y medio', 'siete y medio'], 'bruno')).toBe('siete y medio');
  expect(best([])).toBe('');
});

// ---- the daily record, justified absences and contents ----
function daily() {
  const db = new r.Store();
  const school = r.addSchool(db, 'IPEM 1', now)!;
  r.addCourses(db, school, '3B Matemática');
  const c = r.courses(db)[0]!;
  r.addStudents(db, c.group, [
    { last: 'Pérez', first: 'Juan' },
    { last: 'Gómez', first: 'María' },
    { last: 'Ríos', first: 'Pedro' },
    { last: 'Sosa', first: 'Tomás' },
    { last: 'Luna', first: 'Ana' },
    { last: 'Díaz', first: 'Uma' },
    { last: 'Vera', first: 'Sofía' },
    { last: 'Coria', first: 'Bruno' },
  ]);
  r.saveAssessment(db, null, { course: c.id, term: 1, name: 'Prueba 1', date: '2026-11-10', kind: 'eval' });
  r.setRoll(db, c.id, true);
  r.saveCategory(db, null, { name: 'Trajo material', sign: 'plus', mark: 'M', subject: 'Matemática' });
  r.addContents(db, c.id, 'Ecuaciones\nFunciones lineales\nFunciones cuadráticas', { kind: 'content' });
  db.forgetUndo();
  const id = (first: string) => r.students(db, c).find(s => s.first === first)!.id;
  const say = (text: string, picks = {}) => r.parseVoice(db, text, c.id, now, null, picks);
  const on = (first: string, date = now.today) => r.dailyOf(db, c.id, date, id(first), date === now.today ? r.turnAt(db, c.id, now) : 0);
  return { db, c, id, say, on };
}
const kinds = (d: r.VoiceDraft) => d.items.map(x => `${x.kind} ${x.title}${x.problem ? ' !' : ''}`);
const JP = 'Pérez, Juan',
  MG = 'Gómez, María',
  PR = 'Ríos, Pedro',
  TS = 'Sosa, Tomás',
  AL = 'Luna, Ana',
  UD = 'Díaz, Uma',
  SV = 'Vera, Sofía',
  BC = 'Coria, Bruno';

const work: [string, string[]][] = [
  [
    'Juan Pérez trabajó María estuvo ausente Pedro obtuvo un ocho Tomás interrumpió la clase',
    [`work ${JP}: trabajó`, `absent ${MG}: ausente`, `mark ${PR}: 8`, `note ${TS}`],
  ],
  ['juan trabajó maría no trabajó', [`work ${JP}: trabajó`, `work ${MG}: no trabajó`]],
  ['juan no trabajó sofía sí', [`work ${JP}: no trabajó`, `work ${SV}: trabajó`]],
  ['juan trabajó sofía no y pedro sí', [`work ${JP}: trabajó`, `work ${SV}: no trabajó`, `work ${PR}: trabajó`]],
  ['juan trabajó sofía no entregó el tp', [`work ${JP}: trabajó`, `note ${SV}`]],
  ['pedro trabajó a medias', [`work ${PR}: trabajó a medias`]],
  ['pedro trabajó poco', [`work ${PR}: trabajó a medias`]],
  ['pedro trabajó más o menos', [`work ${PR}: trabajó a medias`]],
  ['sofía y bruno trabajaron', [`work ${SV}: trabajó`, `work ${BC}: trabajó`]],
  ['no trabajaron sofía ni bruno', [`work ${SV}: no trabajó`, `work ${BC}: no trabajó`]],
  ['hoy trabajó bien sofía', [`work ${SV}: trabajó`]],
  ['juan trabajó muy bien', [`work ${JP}: trabajó`, `note ${JP}`]],
  ['juan no trabajó porque charló toda la hora', [`work ${JP}: no trabajó`, `note ${JP}`]],
  ['ana trajo material', [`work ${AL}: trajo material`]],
  ['ana y uma trajeron material', [`work ${AL}: trajo material`, `work ${UD}: trajo material`]],
  ['ana no trajo material', [`note ${AL}`]],
  ['juan trabajó en grupo con uma', [`work ${JP}: trabajó`, `note ${JP}`]],
  ['juan no trabajó mucho', [`note ${JP}`]],
  ['juan trabajó mal', [`note ${JP}`]],
  ['creo que juan trabajó', [`note ${JP}`]],
  ['juan casi no trabajó', [`note ${JP}`]],
  ['juan no sé si trabajó', [`note ${JP}`]],
  ['juan hizo el trabajo', [`note ${JP}`]],
  ['juan entregó el trabajo', [`note ${JP}`]],
  ['juan no entregó el trabajo', [`note ${JP}`]],
  ['juan no trajo la carpeta', [`note ${JP}`]],
  ['trabajamos con ecuaciones', ['topic Tema de hoy']],
  ['hoy vimos fracciones juan trabajó', ['topic Tema de hoy', `work ${JP}: trabajó`]],
  ['maría faltó con justificación', [`absent ${MG}: ausente justificada`]],
  ['maría ausente justificada', [`absent ${MG}: ausente justificada`]],
  ['maría faltó pero trajo certificado', [`absent ${MG}: ausente justificada`]],
  ['falta justificada de juan', [`absent ${JP}: ausente justificada`]],
  ['faltaron con justificación sofía y bruno', [`absent ${SV}: ausente justificada`, `absent ${BC}: ausente justificada`]],
  ['maría faltó sin justificación', [`absent ${MG}: ausente`]],
  ['maría no tiene falta justificada', [`note ${MG}`]],
  ['ana logró ecuaciones', [`content ${AL}: logrado`]],
  ['pedro todavía no logró ecuaciones', [`content ${PR}: pendiente`]],
  ['ecuaciones pendiente para ana y bruno', [`content ${AL}: pendiente`, `content ${BC}: pendiente`]],
  ['ana logró atarse los cordones', [`note ${AL}`]],
  ['ana casi logró ecuaciones', [`note ${AL}`]],
  ['trabajaron todos menos juan y maría', ['work Todos: trabajó']],
  ['juan uma y sofía no trabajaron', [`work ${JP}: no trabajó`, `work ${UD}: no trabajó`, `work ${SV}: no trabajó`]],
  ['una trabajó todo el módulo', [`work ${UD}: trabajó`]],
  ['ana logró ecuaciones y funciones lineales', [`content ${AL}: logrado`, `content ${AL}: logrado`]],
];
test.each(work)('the day: %s', (text, expected) => {
  const d = daily().say(text);
  expect(kinds(d)).toEqual(expected);
  expect(d.rest).toBe('');
});

test('what a note keeps beyond the sign', () => {
  const w = daily();
  const notes = (text: string) =>
    w
      .say(text)
      .items.filter(x => x.kind === 'note')
      .map(x => x.detail);
  expect(notes('juan trabajó muy bien')).toEqual(['Trabajó muy bien']);
  expect(notes('juan no trabajó porque charló toda la hora')).toEqual(['Charló toda la hora']);
  expect(notes('juan trabajó en grupo con uma')).toEqual(['Trabajó en grupo con uma']);
  expect(notes('creo que juan trabajó')).toEqual(['Creo que trabajó']);
  expect(notes('juan trabajó bien')).toEqual([]);
});

test('everyone who has nothing yet, but who was away or left out', () => {
  const w = daily();
  r.setDaily(w.db, w.c.id, now.today, [w.id('Ana')], 'part', r.turnAt(w.db, w.c.id, now));
  w.db.forgetUndo();
  const d = w.say('todos trabajaron menos tomás maría estuvo ausente');
  expect(kinds(d)).toEqual(['work Todos: trabajó', `absent ${MG}: ausente`]);
  expect(d.items[0]!.detail).toBe('Trabajo de hoy, 5 estudiantes sin registro');
  r.saveVoice(w.db, d.items);
  expect(['Juan', 'María', 'Tomás', 'Ana', 'Bruno'].map(n => w.on(n))).toEqual(['yes', 'A', null, 'part', 'yes']);
  w.db.undo();
  expect(w.db.all('work')).toHaveLength(1);
  const other = w.say('todos trabajaron menos tomás que no trabajó');
  expect(kinds(other)).toEqual(['work Todos: trabajó', `work ${TS}: no trabajó`]);
});

test('being away takes the work of the day, having worked takes the absence, and the preview says what is replaced', () => {
  const w = daily();
  r.saveVoice(w.db, w.say('juan trabajó a medias maría faltó con certificado').items);
  expect([w.on('Juan'), w.on('María')]).toEqual(['part', 'J']);
  const d = w.say('juan estuvo ausente maría trabajó');
  expect(d.items.map(x => x.detail)).toEqual(['Asistencia de hoy, en lugar de P', 'Trabajo de hoy, en lugar de J']);
  r.saveVoice(w.db, d.items);
  expect([w.on('Juan'), w.on('María')]).toEqual(['A', 'yes']);
  expect(w.db.all('work')).toHaveLength(1);
});

test('a day that already was', () => {
  const w = daily();
  for (const text of ['ayer juan no trabajó', 'juan ayer no trabajó', 'juan no trabajó ayer']) {
    const d = w.say(text);
    expect([text, kinds(d), d.items[0]!.date, d.rest]).toEqual([text, [`work ${JP}: no trabajó`], '2026-11-18', '']);
  }
  const d = w.say('el lunes maría faltó con justificación juan trabajó hoy ana trabajó');
  expect(d.items.map(x => x.date)).toEqual(['2026-11-16', '2026-11-16', undefined]);
  expect(d.items[1]!.detail).toBe('Trabajo del 16 nov');
  r.saveVoice(w.db, d.items);
  expect([w.on('María', '2026-11-16'), w.on('Juan', '2026-11-16'), w.on('Ana')]).toEqual(['J', 'yes', 'yes']);
});

test('without a roll, work and a justified absence still go to the daily record', () => {
  const w = daily();
  r.setRoll(w.db, w.c.id, false);
  const d = w.say('juan trabajó maría faltó con justificación pedro faltó');
  expect(kinds(d)).toEqual([`work ${JP}: trabajó`, `absent ${MG}: ausente justificada`, `note ${PR}`]);
  r.saveVoice(w.db, d.items);
  expect([w.on('Juan'), w.on('María'), w.on('Pedro')]).toEqual(['yes', 'J', null]);
});

test('two Juan are asked about, and the choice writes', () => {
  const w = daily();
  r.addStudents(w.db, w.c.group, [{ last: 'Arias', first: 'Juan' }]);
  const d = w.say('juan trabajó');
  expect(d.items[0]!.problem).toContain('¿Quién es?');
  const chosen = d.items[0]!.options!.find(s => s.last === 'Arias')!;
  const picked = w.say('juan trabajó', { [d.items[0]!.key]: chosen.id });
  r.saveVoice(w.db, picked.items);
  expect(w.db.all('work').map(x => x.student)).toEqual([chosen.id]);
});

test('a content is written like a touch, and several that fit are asked about', () => {
  const w = daily();
  r.saveVoice(w.db, w.say('pedro todavía no logró ecuaciones').items);
  const [eq, lin] = r.contents(w.db, w.c.id);
  expect(r.reached(w.db, eq!.id, w.id('Pedro'))).toMatchObject({ date: now.today, state: 'todo', course: w.c.id });
  expect(w.say('pedro logró ecuaciones').items[0]!.detail).toBe('Ecuaciones, en lugar de Pendiente');
  const d = w.say('ana logró funciones');
  expect(d.items[0]!.problem).toBeTruthy();
  expect(d.items[0]!.write).toBeUndefined();
  expect(d.items[0]!.choices!.map(x => x[1])).toEqual(['Funciones lineales', 'Funciones cuadráticas']);
  r.saveVoice(w.db, w.say('ana logró funciones', { [d.items[0]!.choiceKey!]: lin!.id }).items);
  expect(r.reached(w.db, lin!.id, w.id('Ana'))).toMatchObject({ state: 'done' });
  expect(kinds(w.say('ana logró funciones lineales'))).toEqual([`content ${AL}: logrado`]);
});

test('the recognizer is told about the signs', () => {
  const w = daily();
  expect(r.voiceHints(w.db, w.c)).toEqual(expect.arrayContaining(['trabajó', 'a medias', 'Trajo material']));
});
