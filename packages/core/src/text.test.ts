import { expect, test } from 'vitest';
import { findStudent, parseClip, parseCourses, parseMark, parseQuick, readRoster, readSheet, splitName } from './index.ts';
const st = [
  { last: 'Benítez', first: 'Ana' },
  { last: 'Benítez', first: 'Luca' },
  { last: 'Sosa', first: 'Sofía' },
] as const;
const S = [...st];
test('marks', () => {
  expect(parseMark('')).toEqual({ kind: 'empty' });
  expect(parseMark('7,5')).toEqual({ kind: 'mark', n: 7.5 });
  expect(parseMark('A')).toEqual({ kind: 'absent' });
  expect(parseMark('75')).toMatchObject({ kind: 'error', suggestion: 7.5 });
  for (const x of ['0', 'hola', '11']) expect(parseMark(x).kind).toBe('error');
  expect(parseClip('8\t9\r\n7\t\r\n')).toEqual([
    ['8', '9'],
    ['7', ''],
  ]);
});
test('ambiguous names never pick somebody', () => {
  expect(findStudent('Benitez', S)).toBeNull();
  expect(findStudent('BENITEZ, luca', S)).toBe(st[1]);
});
test('quick notes', () => {
  expect(parseQuick('sofia 8.5', S)).toEqual({ who: st[2], kind: 'mark', value: '8,5' });
  expect(parseQuick('Sofía llegó tarde', S)?.kind).toBe('T');
  expect(parseQuick('luca benitez no trajo la carpeta', S)).toMatchObject({ value: 'No trajo la carpeta' });
});
test('sheets with marks', () => {
  const m = readSheet(
    [
      ['Apellido y nombre', 'TP 3'],
      ['Sosa, Sofía', 9],
      ['Nadie, Juan', 4],
      ['Benítez, Ana', '7,5'],
    ],
    S,
  )!;
  expect(m.cols).toEqual([{ c: 1, name: 'TP 3' }]);
  expect(m.rows.map(r => r.student)).toEqual([st[2], null, st[0]]);
  expect(readSheet([['x', 1]], S)).toBeNull();
});
test('courses as teachers write them', () => {
  const t = (s: string) => parseCourses(s).map(c => (c.ok ? `${c.name}|${c.subject}` : `?${c.text}`));
  expect(t('3B Lengua, 5° A Literatura')).toEqual(['3° B|Lengua', '5° A|Literatura']);
  expect(t('3b, 3C y 4a matemática')).toEqual(['3° B|Matemática', '3° C|Matemática', '4° A|Matemática']);
  expect(t('3° 2ª Historia; 1ro C Prácticas del Lenguaje')).toEqual(['3° 2ª|Historia', '1° C|Prácticas del Lenguaje']);
  expect(t('5to Física')).toEqual(['5°|Física']);
  expect(t('2B')).toEqual(['2° B|']);
  expect(t('3B 3C y 4A Lengua')).toEqual(['3° B|Lengua', '3° C|Lengua', '4° A|Lengua']);
  expect(t('3B Lengua 5° A Literatura')).toEqual(['3° B|Lengua', '5° A|Literatura']);
  expect(t('Taller')).toEqual(['?Taller']);
  expect(t('1A: Matemática, 1B: Matemática')).toEqual(['1° A|Matemática', '1° B|Matemática']);
  expect(t('2B : Matemática; 4° C - Historia')).toEqual(['2° B|Matemática', '4° C|Historia']);
  expect(t('5to: Física, 1° año A')).toEqual(['5°|Física', '1° A|Física']);
});
test('a teacher of one subject writes only the courses', () => {
  const t = (s: string) => parseCourses(s, 'Matemática').map(c => c.ok && `${c.name}|${c.subject}`);
  expect(t('1A, 1B')).toEqual(['1° A|Matemática', '1° B|Matemática']);
  expect(t('1A, 5A Física, 1B')).toEqual(['1° A|Matemática', '5° A|Física', '1° B|Matemática']);
});
test('rosters', () => {
  expect(splitName('12. BENÍTEZ, ANA SOFÍA')).toEqual({ last: 'Benítez', first: 'Ana Sofía' });
  expect(splitName('de la Fuente Bruno')).toEqual({ last: 'De la Fuente', first: 'Bruno' });
  expect(splitName('Bruno de la Fuente', true)).toEqual({ last: 'De la Fuente', first: 'Bruno' });
  expect(readRoster('Listado de alumnos\nApellido y Nombre\n1 Sosa, Uma\n\n2 Paz, Ciro 45123456').rows).toEqual([
    { last: 'Sosa', first: 'Uma' },
    { last: 'Paz', first: 'Ciro' },
  ]);
  expect(
    readRoster([
      ['N°', 'Nombre', 'Apellido', 'DNI'],
      [1, 'uma', 'SOSA', 45123456],
    ]).rows,
  ).toEqual([{ last: 'Sosa', first: 'Uma' }]);
  expect(
    readRoster([
      ['Escuela', 'Curso', 'Materia', 'Apellido', 'Nombre'],
      ['EES 1', '3B', 'Lengua', 'Sosa', 'Uma'],
      ['', '', '', '', ''],
    ]),
  ).toEqual({ all: true, rows: [{ school: 'EES 1', course: '3B', subject: 'Lengua', last: 'Sosa', first: 'Uma' }] });
  const hard = [
    'Navarro, Ana',
    'Núñez, Luz',
    'Ordóñez, Ian',
    'Cursio, Leo',
    'Nombela, Eva',
    'Listorti, Paz',
    'Alumni, Teo',
    'Materazzi, Gino',
    'Documet, Lis',
  ];
  expect(readRoster('N° Apellido y nombre\n' + hard.join('\n')).rows.map(f => `${f.last}, ${f.first}`)).toEqual(hard);
});
